from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, BaseModel
from sqlalchemy import delete, exists, func, literal, or_, select, text, union_all, update
from sqlalchemy.orm import Session

from app.db.base import utc_now
from app.db.session import get_db
from app.models import (
    Attachment, AttachmentLink, Conference, Journal, JournalEvaluation, Note,
    Project, PythonEnvironment, SpecialIssue, StorageLocation, Task, VenueDeadline,
    VenueProjectLink, VenueWatch, WeeklyGoal, WorkLog, WorkReport, work_report_log_links,
)
from app.services.audit import log_operation


router = APIRouter()
TrashResource = Literal["projects", "weekly-goals", "work-logs"]
TrashScope = Literal["trash", "archived"]
RESOURCES = {
    "projects": (Project, Project.name, "project"),
    "weekly-goals": (WeeklyGoal, WeeklyGoal.title, "weekly_goal"),
    "work-logs": (WorkLog, WorkLog.title, "work_log"),
}
RecoveryResource = Literal[
    "projects", "weekly-goals", "work-logs", "tasks", "notes", "reports", "storage",
    "interpreters", "attachments", "conferences", "journals", "evaluations", "issues",
]

REPORT_LINKED_LOG = exists().where(work_report_log_links.c.work_log_id == WorkLog.id)


class TrashItem(BaseModel):
    id: str
    title: str
    changed_at: datetime


class TrashPage(BaseModel):
    items: list[TrashItem]
    total: int
    limit: int
    offset: int
    snapshot_at: datetime


class EmptyTrashResult(BaseModel):
    deleted_count: int
    protected_count: int


# Notes, venues and draft reports have always used archived_at for their Delete action.
RECOVERY = {
    **{key: (model, title, model.deleted_at) for key, (model, title, _) in RESOURCES.items()},
    "tasks": (Task, Task.title, Task.deleted_at),
    "notes": (Note, func.coalesce(func.nullif(Note.title, ""), func.substr(Note.content, 1, 80)), Note.archived_at),
    "reports": (WorkReport, WorkReport.title, WorkReport.archived_at),
    "storage": (StorageLocation, StorageLocation.name, StorageLocation.archived_at),
    "interpreters": (PythonEnvironment, PythonEnvironment.name, PythonEnvironment.archived_at),
    "attachments": (Attachment, Attachment.display_name, Attachment.archived_at),
    "conferences": (Conference, Conference.short_name, Conference.archived_at),
    "journals": (Journal, Journal.journal_name, Journal.archived_at),
    "evaluations": (JournalEvaluation, JournalEvaluation.ranking_system + " · " + JournalEvaluation.ranking_category, JournalEvaluation.archived_at),
    "issues": (SpecialIssue, SpecialIssue.special_issue_name, SpecialIssue.archived_at),
}


ATTACHMENT_RESOURCE_TYPES = {
    "tasks": "task",
    "notes": "note",
    "reports": "report",
    **{resource: entity_type for resource, (_, _, entity_type) in RESOURCES.items()},
}
VENUE_RESOURCE_TYPES = {
    "conferences": "conference", "journals": "journal", "issues": "special_issue",
}
PURGE_GUARDS = {
    "work-logs": (REPORT_LINKED_LOG, "WORK_LOG_REPORT_LINKED"),
    "attachments": (
        exists().where(AttachmentLink.attachment_id == Attachment.id, AttachmentLink.resource_type == "report"),
        "ATTACHMENT_REPORT_REFERENCE",
    ),
    "journals": (
        exists().where(SpecialIssue.journal_id == Journal.id)
        | exists().where(JournalEvaluation.journal_id == Journal.id),
        "JOURNAL_HAS_RECORDS",
    ),
    "storage": (exists().where(Attachment.storage_location_id == StorageLocation.id), "STORAGE_HAS_ATTACHMENTS"),
}


class RecoveryItem(TrashItem):
    resource: str


class RecoveryPage(TrashPage):
    items: list[RecoveryItem]


class RestoreTrashResult(BaseModel):
    restored_count: int
    skipped_count: int


class ArchiveSnapshot(BaseModel):
    total: int
    snapshot_at: datetime


class ArchiveMoveResult(BaseModel):
    moved_count: int


def _recovery_scope(resource: RecoveryResource | None, task_date: date | None) -> tuple[str, ...]:
    if task_date is not None and resource != "tasks":
        raise HTTPException(422, detail={"detail": "Task date requires the tasks category", "code": "TRASH_FILTER_INVALID"})
    return (resource,) if resource else tuple(RECOVERY)


def _recovery_filters(resource: str, through: datetime, task_date: date | None) -> list:
    _, _, stamp = RECOVERY[resource]
    filters = [stamp <= through]
    if task_date is not None:
        filters.append(or_(
            Task.start_date == task_date,
            Task.due_date == task_date,
            func.date(Task.completed_at, "localtime") == task_date.isoformat(),
        ))
    return filters


def _restore_values(model, stamp) -> dict:
    return {stamp.key: None, "status": "draft"} if model is WorkReport else {stamp.key: None}


def _registration_conflict(db: Session, model, row) -> bool:
    matches = [model.path == row.path, model.archived_at.is_(None)]
    if model is StorageLocation:
        matches.append(model.kind == row.kind)
    return db.scalar(select(model.id).where(*matches).limit(1)) is not None


@router.get("/archived/tasks", response_model=ArchiveSnapshot)
def archived_task_snapshot(db: Session = Depends(get_db)) -> ArchiveSnapshot:
    snapshot = utc_now()
    total = db.scalar(select(func.count(Task.id)).where(
        Task.deleted_at.is_(None), Task.archived_at <= snapshot, Task.updated_at <= snapshot,
    )) or 0
    return ArchiveSnapshot(total=total, snapshot_at=snapshot)


@router.post("/archived/tasks", response_model=ArchiveMoveResult)
def move_archived_tasks_to_trash(through: AwareDatetime, db: Session = Depends(get_db)) -> ArchiveMoveResult:
    db.execute(text("BEGIN IMMEDIATE"))
    moved = db.execute(update(Task).where(
        Task.deleted_at.is_(None), Task.archived_at <= through, Task.updated_at <= through,
    ).values(deleted_at=utc_now())).rowcount
    if moved:
        log_operation(db, action="task.trash_archive", entity_type="task", entity_id=None,
                      summary=f"Moved {moved} archived tasks to Trash")
    db.commit()
    return ArchiveMoveResult(moved_count=moved)


@router.post("/restore", response_model=RestoreTrashResult)
def restore_workspace_trash(
    through: AwareDatetime,
    resource: RecoveryResource | None = None,
    task_date: date | None = None,
    db: Session = Depends(get_db),
) -> RestoreTrashResult:
    resources = _recovery_scope(resource, task_date)
    db.execute(text("BEGIN IMMEDIATE"))
    restored = skipped = 0
    for key in resources:
        model, _, stamp = RECOVERY[key]
        filters = _recovery_filters(key, through, task_date)
        if model in (StorageLocation, PythonEnvironment):
            rows = db.scalars(select(model).where(*filters).order_by(stamp.desc(), model.id)).all()
            for row in rows:
                if _registration_conflict(db, model, row):
                    skipped += 1
                    continue
                row.archived_at = None
                db.flush()
                restored += 1
        else:
            restored += db.execute(update(model).where(*filters).values(**_restore_values(model, stamp))).rowcount
    if restored:
        log_operation(db, action="record.restore_trash", entity_type="workspace", entity_id=None,
                      summary=f"Restored {restored} records from Trash")
    db.commit()
    return RestoreTrashResult(restored_count=restored, skipped_count=skipped)


@router.get("", response_model=RecoveryPage)
def recovery_index(
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    resource: RecoveryResource | None = None,
    task_date: date | None = None,
    db: Session = Depends(get_db),
) -> RecoveryPage:
    snapshot = utc_now()
    selections = []
    for key in _recovery_scope(resource, task_date):
        model, title, stamp = RECOVERY[key]
        selections.append(select(model.id, title.label("title"), stamp.label("changed_at"), literal(key).label("resource"))
                          .where(*_recovery_filters(key, snapshot, task_date)))
    records = union_all(*selections).subquery()
    rows = db.execute(select(records).order_by(
        records.c.changed_at.desc(), records.c.resource, records.c.id
    ).limit(limit).offset(offset)).mappings()
    return RecoveryPage(items=[RecoveryItem(**row) for row in rows],
                        total=db.scalar(select(func.count()).select_from(records)),
                        limit=limit, offset=offset, snapshot_at=snapshot)


@router.post("/recovery/{resource}/{record_id}", status_code=204)
def recover_record(resource: str, record_id: str, db: Session = Depends(get_db)) -> None:
    if resource not in RECOVERY:
        raise _not_found()
    model, _, stamp = RECOVERY[resource]
    if model in (StorageLocation, PythonEnvironment):
        db.execute(text("BEGIN IMMEDIATE"))
        row = db.get(model, record_id)
        if row and row.archived_at and _registration_conflict(db, model, row):
            raise HTTPException(409, detail={"detail": "Path already registered", "code": "RECOVERY_DUPLICATE"})
    values = _restore_values(model, stamp)
    changed = db.execute(update(model).where(model.id == record_id, stamp.is_not(None)).values(**values))
    if changed.rowcount:
        log_operation(db, action="record.restore", entity_type=resource, entity_id=record_id,
                      summary="Restored record from workspace Trash")
    elif db.get(model, record_id) is None:
        raise _not_found()
    db.commit()


def _purge_recovery_rows(db: Session, resource: str, conditions: list) -> EmptyTrashResult:
    model, _, _ = RECOVERY[resource]
    protected = 0
    if resource in PURGE_GUARDS:
        guard, _ = PURGE_GUARDS[resource]
        protected = db.scalar(select(func.count()).select_from(model).where(*conditions, guard)) or 0
        conditions = [*conditions, ~guard]

    candidate_ids = select(model.id).where(*conditions)
    # Use the same eligible set to clean links and records within the write transaction.
    if entity_type := ATTACHMENT_RESOURCE_TYPES.get(resource):
        db.execute(delete(AttachmentLink).where(
            AttachmentLink.resource_type == entity_type, AttachmentLink.resource_id.in_(candidate_ids)
        ).execution_options(synchronize_session=False))
    if venue_type := VENUE_RESOURCE_TYPES.get(resource):
        for linked_model in (VenueDeadline, VenueWatch, VenueProjectLink):
            db.execute(delete(linked_model).where(
                linked_model.entity_type == venue_type, linked_model.entity_id.in_(candidate_ids)
            ).execution_options(synchronize_session=False))
    deleted = db.execute(delete(model).where(*conditions).execution_options(synchronize_session=False)).rowcount
    return EmptyTrashResult(deleted_count=deleted, protected_count=protected)


@router.delete("", response_model=EmptyTrashResult)
def empty_workspace_trash(
    through: AwareDatetime,
    resource: RecoveryResource | None = None,
    task_date: date | None = None,
    db: Session = Depends(get_db),
) -> EmptyTrashResult:
    resources = _recovery_scope(resource, task_date)
    db.execute(text("BEGIN IMMEDIATE"))
    deleted = protected = 0
    # Remove dependent records included in this snapshot before rechecking their parents.
    order = ("reports", "issues", "evaluations", "attachments")
    for key in (*order, *(key for key in RECOVERY if key not in order)):
        if key not in resources:
            continue
        result = _purge_recovery_rows(db, key, _recovery_filters(key, through, task_date))
        deleted += result.deleted_count
        protected += result.protected_count
    if deleted:
        log_operation(db, action="record.empty_trash", entity_type="workspace", entity_id=None,
                      summary=f"Permanently deleted {deleted} records from workspace Trash")
    db.commit()
    return EmptyTrashResult(deleted_count=deleted, protected_count=protected)


@router.delete("/recovery/{resource}/{record_id}", status_code=204)
def purge_recovery_record(
    resource: str, record_id: str, changed_at: AwareDatetime, db: Session = Depends(get_db)
) -> None:
    if resource not in RECOVERY:
        raise _not_found()
    model, _, stamp = RECOVERY[resource]
    db.execute(text("BEGIN IMMEDIATE"))
    result = _purge_recovery_rows(db, resource, [model.id == record_id, stamp == changed_at])
    if result.protected_count:
        raise HTTPException(409, detail={"detail": "Record is referenced", "code": PURGE_GUARDS[resource][1]})
    if not result.deleted_count:
        if db.get(model, record_id) is None:
            raise _not_found()
        raise HTTPException(409, detail={"detail": "Trash record changed", "code": "TRASH_RECORD_CHANGED"})
    log_operation(db, action="record.purge", entity_type=resource, entity_id=record_id,
                  summary="Permanently deleted record from workspace Trash")
    db.commit()


@router.get("/{resource}", response_model=TrashPage)
def trash_index(
    resource: TrashResource,
    scope: TrashScope = "trash",
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> TrashPage:
    model, title, _ = RESOURCES[resource]
    changed_at = model.deleted_at if scope == "trash" else model.archived_at
    snapshot_at = utc_now()
    conditions = [changed_at.is_not(None)] if scope == "archived" else [changed_at <= snapshot_at]
    if scope == "archived":
        conditions.append(model.deleted_at.is_(None))
    rows = db.execute(
        select(model.id, title, changed_at)
        .where(*conditions)
        .order_by(changed_at.desc(), model.id)
        .limit(limit)
        .offset(offset)
    )
    return TrashPage(
        items=[TrashItem(id=id, title=name, changed_at=stamp) for id, name, stamp in rows],
        total=db.scalar(select(func.count(model.id)).where(*conditions)) or 0,
        limit=limit,
        offset=offset,
        snapshot_at=snapshot_at,
    )


def _not_found() -> HTTPException:
    return HTTPException(404, detail={"detail": "Record not found", "code": "TRASH_RECORD_NOT_FOUND"})


def _set_deleted(db: Session, resource: TrashResource, record_id: str, *, deleted: bool) -> None:
    model, _, entity_type = RESOURCES[resource]
    current_state = model.deleted_at.is_(None) if deleted else model.deleted_at.is_not(None)
    changed = db.execute(
        update(model)
        .where(model.id == record_id, current_state)
        .values(deleted_at=utc_now() if deleted else None)
    )
    if changed.rowcount:
        log_operation(
            db,
            action=f"{entity_type}.{'trash' if deleted else 'restore'}",
            entity_type=entity_type,
            entity_id=record_id,
            summary="Moved record to Trash" if deleted else "Restored record from Trash",
        )
    elif db.get(model, record_id) is None:
        raise _not_found()
    db.commit()


@router.post("/{resource}/{record_id}", status_code=204)
def move_to_trash(resource: TrashResource, record_id: str, db: Session = Depends(get_db)) -> None:
    _set_deleted(db, resource, record_id, deleted=True)


@router.post("/{resource}/{record_id}/restore", status_code=204)
def restore_from_trash(resource: TrashResource, record_id: str, db: Session = Depends(get_db)) -> None:
    _set_deleted(db, resource, record_id, deleted=False)


@router.delete("/{resource}", response_model=EmptyTrashResult)
def empty_record_trash(
    resource: TrashResource,
    through: AwareDatetime,
    db: Session = Depends(get_db),
) -> EmptyTrashResult:
    model, _, entity_type = RESOURCES[resource]
    in_snapshot = model.deleted_at <= through
    conditions = [in_snapshot]
    if resource == "work-logs":
        conditions.append(~REPORT_LINKED_LOG)

    # Delete the polymorphic links while the eligible records can still be selected.
    # Both writes run in one SQLite transaction.
    db.execute(
        delete(AttachmentLink)
        .where(
            AttachmentLink.resource_type == entity_type,
            AttachmentLink.resource_id.in_(select(model.id).where(*conditions)),
        )
        .execution_options(synchronize_session=False)
    )
    deleted = db.execute(
        delete(model).where(*conditions).execution_options(synchronize_session=False)
    ).rowcount
    protected = 0
    if resource == "work-logs":
        protected = db.scalar(
            select(func.count()).select_from(WorkLog).where(in_snapshot, REPORT_LINKED_LOG)
        ) or 0
    if deleted:
        log_operation(
            db,
            action=f"{entity_type}.empty_trash",
            entity_type=entity_type,
            entity_id=None,
            summary=f"Permanently deleted {deleted} records from Trash",
        )
    db.commit()
    return EmptyTrashResult(deleted_count=deleted, protected_count=protected)


@router.delete("/{resource}/{record_id}", status_code=204)
def purge_trashed_record(
    resource: TrashResource, record_id: str, db: Session = Depends(get_db)
) -> None:
    model, _, entity_type = RESOURCES[resource]
    statement = delete(model).where(model.id == record_id, model.deleted_at.is_not(None))
    if resource == "work-logs":
        # Evaluate the report guard in the same write as the state check.
        statement = statement.where(~REPORT_LINKED_LOG)
    if not db.execute(statement).rowcount:
        record = db.get(model, record_id)
        if record is None:
            raise _not_found()
        if record.deleted_at is None:
            raise HTTPException(
                409, detail={"detail": "Record must be in Trash", "code": "RECORD_NOT_TRASHED"}
            )
        raise HTTPException(
            409,
            detail={"detail": "Work log is linked to a report", "code": "WORK_LOG_REPORT_LINKED"},
        )
    # Resource links are polymorphic. Attachments and their versions stay in storage.
    db.execute(
        delete(AttachmentLink).where(
            AttachmentLink.resource_type == entity_type,
            AttachmentLink.resource_id == record_id,
        )
    )
    log_operation(
        db,
        action=f"{entity_type}.purge",
        entity_type=entity_type,
        entity_id=record_id,
        summary="Permanently deleted record from Trash",
    )
    db.commit()
