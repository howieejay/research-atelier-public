import hashlib
import os
import re
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Attachment,
    AttachmentLink,
    AttachmentVersion,
    Note,
    Project,
    StorageLocation,
    Task,
    WeeklyGoal,
    WorkLog,
    WorkReport,
)
from app.schemas.planner import (
    AttachmentLinkCreate,
    AttachmentLinkResponse,
    AttachmentListResponse,
    AttachmentResponse,
    AttachmentStatistics,
    AttachmentSummary,
    AttachmentUpdate,
    AttachmentVersionResponse,
)
from app.services.audit import log_operation


ATTACHMENT_CATEGORIES = {
    "research_materials",
    "raw_data",
    "processed_data",
    "code_scripts",
    "experiment_records",
    "literature",
    "figures_images",
    "intermediate_results",
    "final_reports",
    "final_deliverables",
    "other",
}
ATTACHMENT_STAGES = {"initial", "in_progress", "final"}
RESOURCE_MODELS = {
    "project": Project,
    "task": Task,
    "weekly_goal": WeeklyGoal,
    "work_log": WorkLog,
    "report": WorkReport,
    "note": Note,
}


def _clean_filename(filename: str) -> str:
    name = Path(filename.replace("\\", "/")).name
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    return name[:512] or "attachment"


def _safe_extension(filename: str) -> str:
    suffix = Path(filename).suffix.lower()
    if not suffix or suffix == ".":
        return ""
    match = re.fullmatch(r"\.[a-z0-9][a-z0-9_-]{0,18}", suffix)
    return match.group(0) if match else ""


def attachment_root(db: Session) -> tuple[Path, StorageLocation | None]:
    configured = db.scalar(
        select(StorageLocation)
        .where(
            StorageLocation.kind == "attachments",
            StorageLocation.archived_at.is_(None),
        )
        .order_by(StorageLocation.is_default.desc(), StorageLocation.created_at.asc())
    )
    if configured:
        root = Path(configured.path).resolve()
    else:
        root = settings.attachment_directory.resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root, configured


def _resolve_relative(root: Path, relative_path: str) -> Path:
    target = (root / relative_path).resolve()
    if not target.is_relative_to(root):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid attachment path", "code": "ATTACHMENT_PATH_INVALID"},
        )
    return target


def _resource_title(
    db: Session, resource_type: str, resource_id: str, *, require_available: bool = False
) -> str:
    model = RESOURCE_MODELS.get(resource_type)
    if model is None:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Unsupported attachment resource", "code": "ATTACHMENT_RESOURCE_INVALID"},
        )
    row = db.get(model, resource_id)
    if not row and not require_available:
        return resource_type
    if not row or (
        require_available
        and (getattr(row, "deleted_at", None) is not None or (row.archived_at is not None
             and not (isinstance(row, Task) and row.status == "completed")))
    ):
        raise HTTPException(
            status_code=404,
            detail={"detail": "Linked resource not found", "code": "ATTACHMENT_RESOURCE_NOT_FOUND"},
        )
    title = (
        getattr(row, "name", None)
        or getattr(row, "title", None)
        or getattr(row, "journal_name", None)
        or getattr(row, "special_issue_name", None)
        or resource_type
    )
    return str(title)


def _link_response(db: Session, link: AttachmentLink) -> AttachmentLinkResponse:
    return AttachmentLinkResponse(
        id=link.id,
        attachment_id=link.attachment_id,
        resource_type=link.resource_type,
        resource_id=link.resource_id,
        title=_resource_title(db, link.resource_type, link.resource_id),
        created_at=link.created_at,
    )


def _summary(db: Session, row: Attachment) -> AttachmentSummary:
    project = db.get(Project, row.project_id) if row.project_id else None
    return AttachmentSummary(
        id=row.id,
        original_filename=row.original_filename,
        display_name=row.display_name,
        extension=row.extension,
        mime_type=row.mime_type,
        size_bytes=row.size_bytes,
        sha256=row.sha256,
        category=row.category,
        stage=row.stage,
        description=row.description,
        notes=row.notes,
        project_id=row.project_id,
        project_name=project.name if project else None,
        current_version=row.current_version,
        status=row.status,
        created_at=row.created_at,
        updated_at=row.updated_at,
        download_url=f"/api/v1/attachments/{row.id}/download",
    )


def attachment_to_response(db: Session, row: Attachment) -> AttachmentResponse:
    version_rows = list(
        db.scalars(
            select(AttachmentVersion)
            .where(AttachmentVersion.attachment_id == row.id)
            .order_by(AttachmentVersion.version_number.desc())
        ).all()
    )
    link_rows = list(
        db.scalars(
            select(AttachmentLink)
            .where(AttachmentLink.attachment_id == row.id)
            .order_by(AttachmentLink.created_at.asc())
        ).all()
    )
    summary = _summary(db, row)
    return AttachmentResponse(
        **summary.model_dump(),
        versions=[
            AttachmentVersionResponse(
                id=version.id,
                attachment_id=version.attachment_id,
                version_number=version.version_number,
                original_filename=version.original_filename,
                mime_type=version.mime_type,
                size_bytes=version.size_bytes,
                sha256=version.sha256,
                version_note=version.version_note,
                is_current=version.is_current,
                uploaded_at=version.uploaded_at,
                download_url=f"/api/v1/attachments/{row.id}/versions/{version.id}/download",
            )
            for version in version_rows
        ],
        links=[_link_response(db, link) for link in link_rows],
    )


def get_attachment(db: Session, attachment_id: str) -> Attachment:
    row = db.get(Attachment, attachment_id)
    if not row or row.archived_at is not None or row.status == "deleted":
        raise HTTPException(
            status_code=404,
            detail={"detail": "Attachment not found", "code": "ATTACHMENT_NOT_FOUND"},
        )
    return row


def _consume_upload(
    *,
    root: Path,
    upload: UploadFile,
    max_bytes: int,
) -> dict[str, object]:
    filename = _clean_filename(upload.filename or "attachment")
    extension = _safe_extension(filename)
    stored_filename = f"{uuid4().hex}{extension}"
    now = datetime.now(timezone.utc)
    relative = Path(f"{now.year:04d}") / f"{now.month:02d}" / stored_filename
    destination = _resolve_relative(root, relative.as_posix())
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(f"{destination.suffix}.part")
    digest = hashlib.sha256()
    size = 0
    try:
        with temporary.open("wb") as handle:
            while chunk := upload.file.read(1024 * 1024):
                size += len(chunk)
                if size > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail={
                            "detail": f"Attachment exceeds the {max_bytes} byte limit",
                            "code": "ATTACHMENT_TOO_LARGE",
                        },
                    )
                digest.update(chunk)
                handle.write(chunk)
        os.replace(temporary, destination)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise

    return {
        "filename": filename,
        "extension": extension.lstrip("."),
        "stored_filename": stored_filename,
        "relative_path": relative.as_posix(),
        "mime_type": (upload.content_type or "application/octet-stream")[:160],
        "size_bytes": size,
        "sha256": digest.hexdigest(),
    }


def _apply_initial_link(
    db: Session,
    attachment: Attachment,
    *,
    resource_type: str | None,
    resource_id: str | None,
) -> AttachmentLink | None:
    if not resource_type and not resource_id:
        return None
    if not resource_type or not resource_id:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Both resource type and ID are required", "code": "ATTACHMENT_LINK_INVALID"},
        )
    return create_attachment_link(
        db,
        attachment.id,
        AttachmentLinkCreate(
            resource_type=resource_type,
            resource_id=resource_id,
        ),
        commit=False,
    )


def upload_attachment(
    db: Session,
    *,
    upload: UploadFile,
    category: str = "research_materials",
    stage: str = "in_progress",
    description: str = "",
    notes: str = "",
    project_id: str | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
) -> AttachmentResponse:
    if category not in ATTACHMENT_CATEGORIES:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Invalid attachment category", "code": "ATTACHMENT_CATEGORY_INVALID"},
        )
    if stage not in ATTACHMENT_STAGES:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Invalid attachment stage", "code": "ATTACHMENT_STAGE_INVALID"},
        )
    if project_id:
        project = db.get(Project, project_id)
        if not project or project.archived_at is not None or project.deleted_at is not None:
            raise HTTPException(
                status_code=422,
                detail={"detail": "Project is not available", "code": "PROJECT_UNAVAILABLE"},
            )

    root, storage_location = attachment_root(db)
    file_data = _consume_upload(
        root=root,
        upload=upload,
        max_bytes=settings.attachment_max_bytes,
    )
    row = Attachment(
        original_filename=str(file_data["filename"]),
        display_name=str(file_data["filename"]),
        extension=str(file_data["extension"]),
        mime_type=str(file_data["mime_type"]),
        size_bytes=int(file_data["size_bytes"]),
        sha256=str(file_data["sha256"]),
        category=category,
        stage=stage,
        description=description.strip(),
        notes=notes.strip(),
        project_id=project_id,
        storage_location_id=storage_location.id if storage_location else None,
        relative_path=str(file_data["relative_path"]),
        status="active",
        current_version=1,
    )
    db.add(row)
    db.flush()
    version = AttachmentVersion(
        attachment_id=row.id,
        version_number=1,
        original_filename=row.original_filename,
        stored_filename=str(file_data["stored_filename"]),
        relative_path=row.relative_path,
        mime_type=row.mime_type,
        size_bytes=row.size_bytes,
        sha256=row.sha256,
        version_note="Initial upload",
        is_current=True,
    )
    db.add(version)
    if project_id:
        db.add(
            AttachmentLink(
                attachment_id=row.id,
                resource_type="project",
                resource_id=project_id,
            )
        )
    _apply_initial_link(
        db,
        row,
        resource_type=resource_type,
        resource_id=resource_id,
    )
    log_operation(
        db,
        action="attachment.upload",
        entity_type="attachment",
        entity_id=row.id,
        summary=f"Uploaded attachment: {row.original_filename}",
    )
    db.commit()
    return attachment_to_response(db, row)


def list_attachments(
    db: Session,
    *,
    query: str | None = None,
    project_id: str | None = None,
    category: str | None = None,
    stage: str | None = None,
    extension: str | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = 100,
    offset: int = 0,
) -> AttachmentListResponse:
    filters = [Attachment.archived_at.is_(None), Attachment.status == "active"]
    if query:
        term = f"%{query.strip()}%"
        filters.append(
            or_(
                Attachment.display_name.ilike(term),
                Attachment.original_filename.ilike(term),
                Attachment.description.ilike(term),
            )
        )
    if project_id:
        linked_ids = select(AttachmentLink.attachment_id).where(
            AttachmentLink.resource_type == "project",
            AttachmentLink.resource_id == project_id,
        )
        filters.append(or_(Attachment.project_id == project_id, Attachment.id.in_(linked_ids)))
    if category and category != "all":
        filters.append(Attachment.category == category)
    if stage and stage != "all":
        filters.append(Attachment.stage == stage)
    if extension:
        filters.append(Attachment.extension == extension.lower().lstrip("."))
    if resource_type and resource_id:
        linked_ids = select(AttachmentLink.attachment_id).where(
            AttachmentLink.resource_type == resource_type,
            AttachmentLink.resource_id == resource_id,
        )
        filters.append(Attachment.id.in_(linked_ids))
    if date_from:
        filters.append(func.date(Attachment.created_at) >= date_from.isoformat())
    if date_to:
        filters.append(func.date(Attachment.created_at) <= date_to.isoformat())
    rows = list(
        db.scalars(
            select(Attachment)
            .where(*filters)
            .order_by(Attachment.updated_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    total = db.scalar(select(func.count(Attachment.id)).where(*filters)) or 0
    total_size = int(db.scalar(select(func.coalesce(func.sum(Attachment.size_bytes), 0)).where(*filters)) or 0)
    return AttachmentListResponse(
        items=[attachment_to_response(db, row) for row in rows],
        total=int(total),
        limit=limit,
        offset=offset,
        total_size_bytes=total_size,
    )


def update_attachment(
    db: Session,
    attachment_id: str,
    payload: AttachmentUpdate,
) -> AttachmentResponse:
    row = get_attachment(db, attachment_id)
    changes = payload.model_dump(exclude_unset=True)
    if "project_id" in changes and changes["project_id"]:
        project = db.get(Project, changes["project_id"])
        if not project or project.archived_at is not None or project.deleted_at is not None:
            raise HTTPException(
                status_code=422,
                detail={"detail": "Project is not available", "code": "PROJECT_UNAVAILABLE"},
            )
    for field, value in changes.items():
        setattr(row, field, value)
    log_operation(
        db,
        action="attachment.update",
        entity_type="attachment",
        entity_id=row.id,
        summary=f"Updated attachment: {row.display_name}",
    )
    db.commit()
    return attachment_to_response(db, row)


def create_attachment_link(
    db: Session,
    attachment_id: str,
    payload: AttachmentLinkCreate,
    *,
    commit: bool = True,
) -> AttachmentLinkResponse:
    row = get_attachment(db, attachment_id)
    _resource_title(db, payload.resource_type, payload.resource_id, require_available=True)
    existing = db.scalar(
        select(AttachmentLink).where(
            AttachmentLink.attachment_id == attachment_id,
            AttachmentLink.resource_type == payload.resource_type,
            AttachmentLink.resource_id == payload.resource_id,
        )
    )
    if existing:
        return _link_response(db, existing)
    link = AttachmentLink(
        attachment_id=attachment_id,
        resource_type=payload.resource_type,
        resource_id=payload.resource_id,
    )
    db.add(link)
    if row.project_id is None and payload.resource_type in {"project", "task", "weekly_goal", "work_log"}:
        resource = db.get(RESOURCE_MODELS[payload.resource_type], payload.resource_id)
        inferred_project = (
            resource.id
            if payload.resource_type == "project"
            else getattr(resource, "project_id", None)
        )
        if inferred_project:
            row.project_id = inferred_project
    db.flush()
    if commit:
        db.commit()
    return _link_response(db, link)


def list_attachment_links(db: Session, attachment_id: str) -> list[AttachmentLinkResponse]:
    get_attachment(db, attachment_id)
    rows = db.scalars(
        select(AttachmentLink)
        .where(AttachmentLink.attachment_id == attachment_id)
        .order_by(AttachmentLink.created_at.asc())
    ).all()
    return [_link_response(db, row) for row in rows]


def remove_attachment_link(db: Session, attachment_id: str, link_id: str) -> None:
    get_attachment(db, attachment_id)
    link = db.get(AttachmentLink, link_id)
    if not link or link.attachment_id != attachment_id:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Attachment link not found", "code": "ATTACHMENT_LINK_NOT_FOUND"},
        )
    db.delete(link)
    db.commit()


def add_attachment_version(
    db: Session,
    attachment_id: str,
    upload: UploadFile,
    version_note: str = "",
) -> AttachmentResponse:
    row = get_attachment(db, attachment_id)
    root, _storage_location = attachment_root(db)
    file_data = _consume_upload(
        root=root,
        upload=upload,
        max_bytes=settings.attachment_max_bytes,
    )
    current_versions = db.scalars(
        select(AttachmentVersion).where(AttachmentVersion.attachment_id == row.id)
    ).all()
    for version in current_versions:
        version.is_current = False
    next_version = max((version.version_number for version in current_versions), default=0) + 1
    version = AttachmentVersion(
        attachment_id=row.id,
        version_number=next_version,
        original_filename=str(file_data["filename"]),
        stored_filename=str(file_data["stored_filename"]),
        relative_path=str(file_data["relative_path"]),
        mime_type=str(file_data["mime_type"]),
        size_bytes=int(file_data["size_bytes"]),
        sha256=str(file_data["sha256"]),
        version_note=version_note.strip(),
        is_current=True,
    )
    db.add(version)
    row.original_filename = str(file_data["filename"])
    row.display_name = str(file_data["filename"])
    row.extension = str(file_data["extension"])
    row.mime_type = str(file_data["mime_type"])
    row.size_bytes = int(file_data["size_bytes"])
    row.sha256 = str(file_data["sha256"])
    row.relative_path = str(file_data["relative_path"])
    row.current_version = next_version
    log_operation(
        db,
        action="attachment.version_add",
        entity_type="attachment",
        entity_id=row.id,
        summary=f"Added attachment version {next_version}: {row.display_name}",
    )
    db.commit()
    return attachment_to_response(db, row)


def attachment_download_path(db: Session, attachment_id: str, version_id: str | None = None) -> tuple[Path, str]:
    row = get_attachment(db, attachment_id)
    root, _storage_location = attachment_root(db)
    if version_id:
        version = db.get(AttachmentVersion, version_id)
        if not version or version.attachment_id != row.id:
            raise HTTPException(
                status_code=404,
                detail={"detail": "Attachment version not found", "code": "ATTACHMENT_VERSION_NOT_FOUND"},
            )
        path = _resolve_relative(root, version.relative_path)
        filename = version.original_filename
    else:
        path = _resolve_relative(root, row.relative_path)
        filename = row.original_filename
    if not path.is_file():
        raise HTTPException(
            status_code=410,
            detail={"detail": "Attachment file is missing from storage", "code": "ATTACHMENT_FILE_MISSING"},
        )
    return path, filename


def delete_attachment(db: Session, attachment_id: str, *, force: bool = False) -> None:
    row = get_attachment(db, attachment_id)
    links = list(
        db.scalars(
            select(AttachmentLink).where(AttachmentLink.attachment_id == row.id)
        ).all()
    )
    if any(link.resource_type == "report" for link in links):
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "Detach this attachment from reports before deleting it",
                "code": "ATTACHMENT_REPORT_REFERENCE",
            },
        )
    if links and not force:
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "Attachment still has linked resources",
                "code": "ATTACHMENT_HAS_LINKS",
            },
        )
    row.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="attachment.delete",
        entity_type="attachment",
        entity_id=row.id,
        summary=f"Moved attachment to Trash: {row.display_name}",
    )
    db.commit()


def attachment_statistics(db: Session) -> AttachmentStatistics:
    filters = [Attachment.archived_at.is_(None), Attachment.status == "active"]
    rows = list(db.scalars(select(Attachment).where(*filters)).all())
    by_category: dict[str, int] = {}
    by_stage: dict[str, int] = {}
    by_extension: dict[str, int] = {}
    by_project: dict[str, dict[str, str | int]] = {}
    for row in rows:
        by_category[row.category] = by_category.get(row.category, 0) + 1
        by_stage[row.stage] = by_stage.get(row.stage, 0) + 1
        key = row.extension or "unknown"
        by_extension[key] = by_extension.get(key, 0) + 1
        project_key = row.project_id or "__none__"
        entry = by_project.setdefault(
            project_key,
            {
                "project_id": row.project_id or "",
                "project_name": "Unassigned",
                "count": 0,
                "size_bytes": 0,
            },
        )
        entry["count"] = int(entry["count"]) + 1
        entry["size_bytes"] = int(entry["size_bytes"]) + row.size_bytes
    for key, entry in by_project.items():
        if key != "__none__":
            project = db.get(Project, key)
            if project:
                entry["project_name"] = project.name
    root, _storage_location = attachment_root(db)
    return AttachmentStatistics(
        total_count=len(rows),
        total_size_bytes=sum(row.size_bytes for row in rows),
        by_category=by_category,
        by_stage=by_stage,
        by_extension=by_extension,
        by_project=list(by_project.values()),
        storage_root_kind="attachments",
        storage_available=root.is_dir() and os.access(root, os.W_OK),
    )


def attachments_for_resource(
    db: Session,
    resource_type: str,
    resource_ids: list[str],
) -> list[AttachmentSummary]:
    if not resource_ids:
        return []
    rows = db.scalars(
        select(Attachment)
        .join(AttachmentLink, AttachmentLink.attachment_id == Attachment.id)
        .where(
            AttachmentLink.resource_type == resource_type,
            AttachmentLink.resource_id.in_(resource_ids),
            Attachment.archived_at.is_(None),
            Attachment.status == "active",
        )
        .order_by(Attachment.updated_at.desc())
    ).all()
    unique: dict[str, Attachment] = {row.id: row for row in rows}
    return [_summary(db, row) for row in unique.values()]
