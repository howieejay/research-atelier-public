from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.services.settings import get_settings
from app.services.tasks import HISTORICAL_TASK
from app.models import Project, Task
from app.schemas.project import ProjectCounts, ProjectCreate, ProjectResponse, ProjectUpdate, ProjectWorkingStatus
from app.services.audit import log_operation


PROJECT_SORT_COLUMNS = {
    "updated_at": Project.updated_at,
    "created_at": Project.created_at,
    "name": Project.name,
    "deadline": Project.deadline,
    "progress": Project.progress,
}
PROJECT_ARCHIVED = or_(Project.status == "archived", Project.archived_at.is_not(None))


def _task_counts_subqueries():
    task_count = (
        select(func.count(Task.id))
        .where(
            Task.project_id == Project.id,
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
        )
        .correlate(Project)
        .scalar_subquery()
    )
    completed_count = (
        select(func.count(Task.id))
        .where(
            Task.project_id == Project.id,
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
            Task.status == "completed",
        )
        .correlate(Project)
        .scalar_subquery()
    )
    return task_count, completed_count


def project_to_response(
    project: Project,
    *,
    task_count: int = 0,
    completed_task_count: int = 0,
) -> ProjectResponse:
    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        category=project.category,
        status="archived" if project.archived_at is not None else project.status,
        start_date=project.start_date,
        deadline=project.deadline,
        color=project.color,
        progress=project.progress,
        created_at=project.created_at,
        updated_at=project.updated_at,
        archived_at=project.archived_at,
        archive_previous_status=project.archive_previous_status,
        task_count=task_count,
        completed_task_count=completed_task_count,
    )


def list_projects(
    db: Session,
    *,
    query: str | None = None,
    project_status: str | None = None,
    sort: str = "updated_at",
    order: str = "desc",
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[ProjectResponse], int]:
    task_count, completed_count = _task_counts_subqueries()
    statement = select(Project, task_count, completed_count)
    count_statement = select(func.count(Project.id))

    filters = [Project.deleted_at.is_(None)]
    if project_status == "archived":
        filters.append(PROJECT_ARCHIVED)
    elif project_status == "completed":
        filters.append(or_(
            (~PROJECT_ARCHIVED) & (Project.status == "completed"),
            PROJECT_ARCHIVED & (Project.archive_previous_status == "completed"),
        ))
    else:
        filters.append(~PROJECT_ARCHIVED)
        if project_status and project_status != "all":
            filters.append(Project.status == project_status)

    if query:
        term = f"%{query.strip()}%"
        filters.append(
            or_(
                Project.name.ilike(term),
                Project.description.ilike(term),
                Project.category.ilike(term),
            )
        )

    if filters:
        statement = statement.where(*filters)
        count_statement = count_statement.where(*filters)

    sort_column = PROJECT_SORT_COLUMNS.get(sort, Project.updated_at)
    statement = statement.order_by(
        sort_column.desc() if order == "desc" else sort_column.asc()
    )
    rows = db.execute(statement.limit(limit).offset(offset)).all()
    total = db.scalar(count_statement) or 0

    return [
        project_to_response(
            project,
            task_count=int(project_task_count or 0),
            completed_task_count=int(project_completed_count or 0),
        )
        for project, project_task_count, project_completed_count in rows
    ], int(total)


def count_projects(db: Session) -> ProjectCounts:
    unarchived, archived = db.execute(
        select(func.count().filter(~PROJECT_ARCHIVED), func.count().filter(PROJECT_ARCHIVED))
        .select_from(Project)
        .where(Project.deleted_at.is_(None))
    ).one()
    return ProjectCounts(unarchived=unarchived, archived=archived)


def get_project(db: Session, project_id: str) -> Project:
    project = db.get(Project, project_id)
    if not project or project.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Project not found", "code": "PROJECT_NOT_FOUND"},
        )
    return project


def get_project_response(db: Session, project_id: str) -> ProjectResponse:
    project = get_project(db, project_id)
    task_count = db.scalar(
        select(func.count(Task.id)).where(
            Task.project_id == project.id,
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
        )
    ) or 0
    completed_count = db.scalar(
        select(func.count(Task.id)).where(
            Task.project_id == project.id,
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
            Task.status == "completed",
        )
    ) or 0
    return project_to_response(
        project,
        task_count=int(task_count),
        completed_task_count=int(completed_count),
    )


def create_project(db: Session, payload: ProjectCreate) -> ProjectResponse:
    project = Project(**payload.model_dump())
    if payload.status == "archived" or (
        payload.status == "completed" and get_settings(db)["general.auto_archive_completed"]
    ):
        mark_project_archived(project)
    db.add(project)
    db.flush()
    log_operation(
        db,
        action="project.create",
        entity_type="project",
        entity_id=project.id,
        summary=f"Created project: {project.name}",
    )
    db.commit()
    db.refresh(project)
    return get_project_response(db, project.id)


def update_project(db: Session, project_id: str, payload: ProjectUpdate) -> ProjectResponse:
    project = get_project(db, project_id)
    changes = payload.model_dump(exclude_unset=True)
    proposed_start = changes.get("start_date", project.start_date)
    proposed_deadline = changes.get("deadline", project.deadline)
    if proposed_start and proposed_deadline and proposed_deadline < proposed_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Deadline cannot be before the start date",
                "code": "PROJECT_DATE_INVALID",
            },
        )

    requested_status = changes.pop("status", None)
    for field, value in changes.items():
        setattr(project, field, value)

    previous_status = project.archive_previous_status or project.status
    if requested_status == "archived":
        mark_project_archived(project)
    elif requested_status and not (requested_status == previous_status == "completed"):
        project.status = requested_status
        project.archived_at = None
        project.archive_previous_status = None
        if requested_status == "completed" and get_settings(db)["general.auto_archive_completed"]:
            mark_project_archived(project)

    log_operation(
        db,
        action="project.update",
        entity_type="project",
        entity_id=project.id,
        summary=f"Updated project: {project.name}",
    )
    db.commit()
    return get_project_response(db, project.id)


def mark_project_archived(project: Project) -> None:
    if project.status != "archived" and project.archived_at is None:
        project.archive_previous_status = project.status
    project.status = "archived"
    if project.archived_at is None:
        project.archived_at = datetime.now(timezone.utc)


def archive_project(db: Session, project_id: str) -> None:
    project = get_project(db, project_id)
    mark_project_archived(project)
    log_operation(
        db,
        action="project.archive",
        entity_type="project",
        entity_id=project.id,
        summary=f"Archived project: {project.name}",
    )
    db.commit()


def restore_project_archive(
    db: Session, project_id: str, *, fallback_status: ProjectWorkingStatus | None = None
) -> ProjectResponse:
    project = get_project(db, project_id)
    if project.status != "archived" and project.archived_at is None:
        raise HTTPException(
            409, detail={"detail": "Project is not archived", "code": "PROJECT_NOT_ARCHIVED"}
        )
    previous_status = project.archive_previous_status or fallback_status
    if previous_status is None:
        raise HTTPException(
            409, detail={"detail": "Choose a status to restore", "code": "PROJECT_RESTORE_STATUS_REQUIRED"}
        )
    project.status = previous_status
    project.archived_at = None
    project.archive_previous_status = None
    log_operation(
        db,
        action="project.restore_archive",
        entity_type="project",
        entity_id=project.id,
        summary=f"Restored archived project: {project.name}",
    )
    db.commit()
    return get_project_response(db, project.id)

