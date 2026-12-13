from datetime import date

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.planner import (
    AttachmentLinkCreate,
    AttachmentLinkResponse,
    AttachmentListResponse,
    AttachmentResponse,
    AttachmentStatistics,
    AttachmentUpdate,
)
from app.services.attachments import (
    add_attachment_version,
    attachment_download_path,
    attachment_statistics,
    attachment_to_response,
    create_attachment_link,
    delete_attachment,
    get_attachment,
    list_attachment_links,
    list_attachments,
    remove_attachment_link,
    update_attachment,
    upload_attachment,
)


router = APIRouter()


@router.get("", response_model=AttachmentListResponse)
def attachments_index(
    q: str | None = Query(default=None, max_length=300),
    project_id: str | None = Query(default=None),
    category: str | None = Query(default=None),
    stage: str | None = Query(default=None),
    extension: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    resource_id: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> AttachmentListResponse:
    return list_attachments(
        db,
        query=q,
        project_id=project_id,
        category=category,
        stage=stage,
        extension=extension,
        resource_type=resource_type,
        resource_id=resource_id,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
    )


@router.get("/statistics", response_model=AttachmentStatistics)
def attachments_statistics(db: Session = Depends(get_db)) -> AttachmentStatistics:
    return attachment_statistics(db)


@router.post("/upload", response_model=AttachmentResponse, status_code=status.HTTP_201_CREATED)
def attachments_upload(
    file: UploadFile = File(...),
    category: str = Form(default="research_materials"),
    stage: str = Form(default="in_progress"),
    description: str = Form(default=""),
    notes: str = Form(default=""),
    project_id: str | None = Form(default=None),
    resource_type: str | None = Form(default=None),
    resource_id: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> AttachmentResponse:
    return upload_attachment(
        db,
        upload=file,
        category=category,
        stage=stage,
        description=description,
        notes=notes,
        project_id=project_id,
        resource_type=resource_type,
        resource_id=resource_id,
    )


@router.get("/{attachment_id}", response_model=AttachmentResponse)
def attachments_show(
    attachment_id: str,
    db: Session = Depends(get_db),
) -> AttachmentResponse:
    return attachment_to_response(db, get_attachment(db, attachment_id))


@router.patch("/{attachment_id}", response_model=AttachmentResponse)
def attachments_update(
    attachment_id: str,
    payload: AttachmentUpdate,
    db: Session = Depends(get_db),
) -> AttachmentResponse:
    return update_attachment(db, attachment_id, payload)


@router.delete("/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def attachments_delete(
    attachment_id: str,
    force: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> Response:
    delete_attachment(db, attachment_id, force=force)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{attachment_id}/download")
def attachments_download(
    attachment_id: str,
    db: Session = Depends(get_db),
) -> FileResponse:
    path, filename = attachment_download_path(db, attachment_id)
    return FileResponse(
        path,
        filename=filename,
        media_type="application/octet-stream",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.post("/{attachment_id}/versions", response_model=AttachmentResponse)
def attachments_add_version(
    attachment_id: str,
    file: UploadFile = File(...),
    version_note: str = Form(default=""),
    db: Session = Depends(get_db),
) -> AttachmentResponse:
    return add_attachment_version(db, attachment_id, file, version_note)


@router.get("/{attachment_id}/versions/{version_id}/download")
def attachments_version_download(
    attachment_id: str,
    version_id: str,
    db: Session = Depends(get_db),
) -> FileResponse:
    path, filename = attachment_download_path(db, attachment_id, version_id)
    return FileResponse(
        path,
        filename=filename,
        media_type="application/octet-stream",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/{attachment_id}/links", response_model=list[AttachmentLinkResponse])
def attachments_links(
    attachment_id: str,
    db: Session = Depends(get_db),
) -> list[AttachmentLinkResponse]:
    return list_attachment_links(db, attachment_id)


@router.post(
    "/{attachment_id}/links",
    response_model=AttachmentLinkResponse,
    status_code=status.HTTP_201_CREATED,
)
def attachments_create_link(
    attachment_id: str,
    payload: AttachmentLinkCreate,
    db: Session = Depends(get_db),
) -> AttachmentLinkResponse:
    return create_attachment_link(db, attachment_id, payload)


@router.delete("/{attachment_id}/links/{link_id}", status_code=status.HTTP_204_NO_CONTENT)
def attachments_delete_link(
    attachment_id: str,
    link_id: str,
    db: Session = Depends(get_db),
) -> Response:
    remove_attachment_link(db, attachment_id, link_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
