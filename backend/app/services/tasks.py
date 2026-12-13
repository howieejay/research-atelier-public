from datetime import date, datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import and_, bindparam, case, func, or_, select, text, update
from sqlalchemy.orm import Session, selectinload

from app.models import Project, Task, WorkTaskHistory
from app.schemas.task import TaskCreate, TaskOrderUpdate, TaskResponse, TaskUpdate
from app.services.audit import log_operation
from app.services.settings import get_settings


PENDING_TASK_STATUSES = ("todo", "in_progress")
HISTORICAL_TASK = or_(Task.archived_at.is_(None), Task.status == "completed")
TASK_ORDER = (Task.sort_position.asc().nulls_last(), Task.updated_at.desc(), Task.id)


def start_scheduled_tasks(db: Session, now: datetime | None = None) -> None:
    local_now = now or datetime.now()
    schedule_date = func.coalesce(Task.start_date, Task.due_date)
    db.execute(
        update(Task)
        .where(
            Task.status == "todo",
            Task.archived_at.is_(None),
            Task.deleted_at.is_(None),
            Task.auto_start_paused.is_(False),
            or_(Task.start_date.is_not(None), Task.start_time.is_not(None)),
            or_(
                schedule_date < local_now.date(),
                and_(
                    schedule_date == local_now.date(),
                    or_(
                        Task.start_time.is_(None),
                        Task.start_time <= local_now.strftime("%H:%M"),
                    ),
                ),
            ),
        )
        .values(status="in_progress", priority=case((Task.priority == "urgent", "urgent"), else_="high"))
    )
    db.commit()


def reorder_task(db: Session, task_id: str, payload: TaskOrderUpdate) -> TaskResponse:
    # Serialize the read and write so overlapping moves use the latest order.
    db.execute(text("BEGIN IMMEDIATE"))
    active = list(db.scalars(
        select(Task)
        .options(selectinload(Task.project))
        .where(Task.archived_at.is_(None), Task.deleted_at.is_(None))
        .order_by(*TASK_ORDER)
    ))
    by_id = {task.id: task for task in active}
    task = by_id.get(task_id)
    target = by_id.get(payload.target_id) if payload.target_id is not None else None
    if payload.status and payload.target_id and target is None:
        previous_target = db.get(Task, payload.target_id)
        if previous_target and not previous_target.deleted_at and previous_target.status != payload.status:
            raise HTTPException(status_code=409, detail="The task's destination changed")
    if task is None or (payload.target_id is not None and target is None):
        raise HTTPException(status_code=404, detail="Task or sort target is unavailable")
    if target is task:
        raise HTTPException(status_code=422, detail="A task cannot be moved relative to itself")
    if payload.status and target and target.status != payload.status:
        raise HTTPException(status_code=409, detail="The task's destination changed")
    if payload.status:
        _set_task_status(db, task, payload.status)
    active.remove(task)
    index = active.index(target) + int(payload.placement == "after") if target else len(active)
    active.insert(index, task)
    positions = [
        {"task_id": row.id, "position": position}
        for position, row in enumerate(active)
        if row.sort_position != position
    ]
    if positions:
        table = Task.__table__
        # Reordering alone leaves task edit times and report freshness unchanged.
        db.execute(
            table.update()
            .where(table.c.id == bindparam("task_id"))
            .values(sort_position=bindparam("position"), updated_at=table.c.updated_at),
            positions,
        )
    db.commit()
    return task_to_response(task)


def _complete_task(db: Session, task: Task) -> None:
    now = datetime.now(timezone.utc)
    task.completed_at = now
    day = task.start_date or task.due_date
    if day and task.start_time and task.actual_minutes is None:
        start = datetime.fromisoformat(f"{day}T{task.start_time}").astimezone(timezone.utc)
        minutes = int((now - start).total_seconds() // 60)
        if minutes >= 0:
            task.actual_minutes = minutes
    if get_settings(db)["general.auto_archive_completed"]:
        task.archived_at = now


def _set_task_status(db: Session, task: Task, new_status: str) -> None:
    if task.status == new_status:
        return
    if task.status == "completed":
        task.archived_at = None
    task.status = new_status
    if new_status == "completed":
        _complete_task(db, task)
    else:
        task.completed_at = None
    if new_status == "todo":
        day = task.start_date or task.due_date
        now = datetime.now()
        task.auto_start_paused = bool(day and (day, task.start_time or "00:00") <= (now.date(), now.strftime("%H:%M")))


def task_to_response(task: Task) -> TaskResponse:
    return TaskResponse(
        id=task.id,
        title=task.title,
        description=task.description,
        project_id=task.project_id,
        status=task.status,
        priority=task.priority,
        start_date=task.start_date,
        due_date=task.due_date,
        start_time=task.start_time,
        end_time=task.end_time,
        planned_minutes=task.planned_minutes,
        actual_minutes=task.actual_minutes,
        original_due_date=task.original_due_date,
        reschedule_count=task.reschedule_count or 0,
        reschedule_reason=task.reschedule_reason,
        venue_source_type=task.venue_source_type,
        venue_source_id=task.venue_source_id,
        venue_source_url=task.venue_source_url,
        tags=task.tags or [],
        completed_at=task.completed_at,
        created_at=task.created_at,
        updated_at=task.updated_at,
        archived_at=task.archived_at,
        deleted_at=task.deleted_at,
        project_name=task.project.name if task.project else None,
        project_color=task.project.color if task.project else None,
    )


def _assert_project_available(db: Session, project_id: str | None) -> None:
    if not project_id:
        return
    project = db.get(Project, project_id)
    if not project or project.archived_at is not None or project.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Project is not available", "code": "PROJECT_UNAVAILABLE"},
        )


def list_tasks(
    db: Session,
    *,
    query: str | None = None,
    project_id: str | None = None,
    task_status: str | None = None,
    priority: str | None = None,
    date_value: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    scope: str = "active",
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[TaskResponse], int]:
    filters = [Task.deleted_at.is_(None)]
    if scope == "archived":
        filters.append(Task.archived_at.is_not(None))
    elif scope == "trash":
        filters = [Task.deleted_at.is_not(None)]
    elif scope in {"calendar", "board"}:
        filters.append(HISTORICAL_TASK)
    else:
        filters.append(Task.archived_at.is_(None))
    if query:
        term = f"%{query.strip()}%"
        filters.append(or_(Task.title.ilike(term), Task.description.ilike(term)))
    if project_id:
        filters.append(Task.project_id == project_id)
    if task_status == "pending":
        filters.append(Task.status.in_(PENDING_TASK_STATUSES))
    elif task_status and task_status != "all":
        filters.append(Task.status == task_status)
    if priority and priority != "all":
        filters.append(Task.priority == priority)
    if date_value:
        filters.append(or_(Task.start_date == date_value, Task.due_date == date_value))
    if scope == "calendar" and date_from and date_to:
        filters.append(or_(
            Task.start_date.between(date_from, date_to),
            Task.due_date.between(date_from, date_to),
            func.date(Task.completed_at, "localtime").between(date_from, date_to),
        ))
        date_from = date_to = None
    if date_from:
        filters.append(Task.due_date >= date_from)
    if date_to:
        filters.append(Task.due_date <= date_to)

    order = TASK_ORDER if scope in {"active", "board"} else (Task.updated_at.desc(), Task.id)
    if scope == "board":
        order = (Task.archived_at.is_not(None).asc(), *order)
    statement = (
        select(Task)
        .options(selectinload(Task.project))
        .where(*filters)
        .order_by(*order)
    )
    count_statement = select(func.count(Task.id)).where(*filters)
    tasks = list(db.scalars(statement.limit(limit).offset(offset)).all())
    total = db.scalar(count_statement) or 0
    return [task_to_response(task) for task in tasks], int(total)


def get_task(db: Session, task_id: str, *, include_deleted: bool = False) -> Task:
    filters = [Task.id == task_id]
    if not include_deleted:
        filters.append(Task.deleted_at.is_(None))
    task = db.scalar(
        select(Task).options(selectinload(Task.project)).where(*filters)
    )
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Task not found", "code": "TASK_NOT_FOUND"},
        )
    return task


def get_task_response(db: Session, task_id: str) -> TaskResponse:
    return task_to_response(get_task(db, task_id))


def create_task(db: Session, payload: TaskCreate) -> TaskResponse:
    _assert_project_available(db, payload.project_id)
    task = Task(**payload.model_dump())
    if task.status == "completed":
        _complete_task(db, task)
    db.add(task)
    db.flush()
    log_operation(
        db,
        action="task.create",
        entity_type="task",
        entity_id=task.id,
        summary=f"Created task: {task.title}",
    )
    db.commit()
    return get_task_response(db, task.id)


def update_task(db: Session, task_id: str, payload: TaskUpdate) -> TaskResponse:
    db.execute(text("BEGIN IMMEDIATE"))
    task = get_task(db, task_id)
    changes = payload.model_dump(exclude_unset=True)
    if "project_id" in changes and changes["project_id"] != task.project_id:
        _assert_project_available(db, changes["project_id"])

    proposed_start = changes.get("start_date", task.start_date)
    proposed_due = changes.get("due_date", task.due_date)
    if proposed_start and proposed_due and proposed_due < proposed_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Due date cannot be before the start date",
                "code": "TASK_DATE_INVALID",
            },
        )

    requested_status = changes.pop("status", None)
    if any(
        field in changes and changes[field] != getattr(task, field)
        for field in ("start_date", "start_time", "due_date")
    ):
        task.auto_start_paused = False
    for field, value in changes.items():
        setattr(task, field, value)
    if requested_status is not None:
        _set_task_status(db, task, requested_status)

    log_operation(
        db,
        action="task.update",
        entity_type="task",
        entity_id=task.id,
        summary=f"Updated task: {task.title}",
    )
    db.commit()
    return get_task_response(db, task.id)


def archive_task(db: Session, task_id: str) -> None:
    task = get_task(db, task_id)
    task.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="task.archive",
        entity_type="task",
        entity_id=task.id,
        summary=f"Archived task: {task.title}",
    )
    db.commit()


def restore_archived_task(db: Session, task_id: str) -> TaskResponse:
    task = get_task(db, task_id)
    task.archived_at = None
    log_operation(
        db,
        action="task.restore_archive",
        entity_type="task",
        entity_id=task.id,
        summary=f"Restored archived task: {task.title}",
    )
    db.commit()
    return get_task_response(db, task.id)


def trash_task(db: Session, task_id: str) -> TaskResponse:
    task = get_task(db, task_id)
    task.deleted_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="task.trash",
        entity_type="task",
        entity_id=task.id,
        summary=f"Moved task to trash: {task.title}",
    )
    db.commit()
    return task_to_response(task)


def restore_task(db: Session, task_id: str) -> TaskResponse:
    task = get_task(db, task_id, include_deleted=True)
    if task.deleted_at is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "Task is not in trash", "code": "TASK_NOT_TRASHED"},
        )
    task.deleted_at = None
    log_operation(
        db,
        action="task.restore",
        entity_type="task",
        entity_id=task.id,
        summary=f"Restored task from trash: {task.title}",
    )
    db.commit()
    return get_task_response(db, task.id)


def purge_task(db: Session, task_id: str) -> None:
    task = get_task(db, task_id, include_deleted=True)
    if task.deleted_at is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "Task must be in trash before permanent deletion", "code": "TASK_NOT_TRASHED"},
        )
    log_operation(
        db,
        action="task.purge",
        entity_type="task",
        entity_id=task.id,
        summary=f"Permanently deleted task: {task.title}",
    )
    db.delete(task)
    db.commit()


def purge_all_trashed_tasks(db: Session) -> int:
    tasks = list(
        db.scalars(
            select(Task)
            .options(selectinload(Task.project))
            .where(Task.deleted_at.is_not(None))
        ).all()
    )
    if not tasks:
        return 0
    for task in tasks:
        db.delete(task)
    log_operation(
        db,
        action="task.purge_all",
        entity_type="task",
        entity_id=None,
        summary=f"Permanently deleted {len(tasks)} trashed tasks",
    )
    db.commit()
    return len(tasks)


def reschedule_task(
    db: Session,
    task_id: str,
    *,
    new_date: date,
    reason: str,
) -> TaskResponse:
    task = get_task(db, task_id)
    previous_date = task.due_date
    previous_schedule = previous_date or task.start_date
    if previous_schedule and new_date <= previous_schedule:
        raise HTTPException(status_code=422, detail="Choose a later day")
    if task.start_date and (previous_date is None or task.start_date == previous_date):
        task.start_date = new_date
        task.auto_start_paused = False
    if task.original_due_date is None:
        task.original_due_date = previous_date
    task.due_date = new_date
    if task.start_date is None and task.start_time and previous_date != new_date:
        task.auto_start_paused = False
    task.reschedule_count = (task.reschedule_count or 0) + 1
    task.reschedule_reason = reason.strip() or None
    db.add(
        WorkTaskHistory(
            task_id=task.id,
            action="reschedule",
            from_date=previous_date,
            to_date=new_date,
            reason=reason.strip(),
        )
    )
    log_operation(
        db,
        action="task.reschedule",
        entity_type="task",
        entity_id=task.id,
        summary=f"Rescheduled task: {task.title}",
    )
    db.commit()
    return get_task_response(db, task.id)


def list_task_history(db: Session, task_id: str) -> list[WorkTaskHistory]:
    get_task(db, task_id, include_deleted=True)
    return list(
        db.scalars(
            select(WorkTaskHistory)
            .where(WorkTaskHistory.task_id == task_id)
            .order_by(WorkTaskHistory.created_at.desc())
        ).all()
    )

