from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.project import (
    ProjectArchiveRestore,
    ProjectCounts,
    ProjectCreate,
    ProjectListResponse,
    ProjectResponse,
    ProjectUpdate,
)
from app.services.projects import (
    archive_project,
    count_projects,
    create_project,
    get_project_response,
    list_projects,
    restore_project_archive,
    update_project,
)


router = APIRouter()


@router.get("", response_model=ProjectListResponse)
def projects_index(
    q: str | None = Query(default=None, max_length=200),
    project_status: str | None = Query(default=None, alias="status"),
    sort: str = Query(default="updated_at"),
    order: str = Query(default="desc", pattern="^(asc|desc)$"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> ProjectListResponse:
    items, total = list_projects(
        db,
        query=q,
        project_status=project_status,
        sort=sort,
        order=order,
        limit=limit,
        offset=offset,
    )
    return ProjectListResponse(items=items, total=total, limit=limit, offset=offset)


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def projects_create(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    return create_project(db, payload)


@router.get("/counts", response_model=ProjectCounts)
def projects_counts(db: Session = Depends(get_db)) -> ProjectCounts:
    return count_projects(db)


@router.get("/{project_id}", response_model=ProjectResponse)
def projects_show(
    project_id: str,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    return get_project_response(db, project_id)


@router.patch("/{project_id}", response_model=ProjectResponse)
def projects_update(
    project_id: str,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    return update_project(db, project_id, payload)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def projects_archive(
    project_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_project(db, project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{project_id}/restore-archive", response_model=ProjectResponse)
def projects_restore_archive(
    project_id: str,
    payload: ProjectArchiveRestore | None = None,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    return restore_project_archive(db, project_id, fallback_status=payload.status if payload else None)

