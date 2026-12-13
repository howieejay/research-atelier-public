from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.task import (
    PurgeTrashResponse,
    TaskCreate,
    TaskHistoryResponse,
    TaskListResponse,
    TaskOrderUpdate,
    TaskRescheduleRequest,
    TaskResponse,
    TaskUpdate,
    VenueDeadlineTaskRequest,
)
from app.services.tasks import (
    archive_task,
    create_task,
    purge_task,
    restore_archived_task,
    restore_task,
    get_task_response,
    list_task_history,
    list_tasks,
    purge_all_trashed_tasks,
    reorder_task,
    reschedule_task,
    trash_task,
    update_task,
)
from app.services.planner import create_task_from_venue_deadline


router = APIRouter()


@router.get("", response_model=TaskListResponse)
def tasks_index(
    q: str | None = Query(default=None, max_length=200),
    project_id: str | None = Query(default=None),
    task_status: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    date: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    scope: str = Query(default="active", pattern="^(active|archived|trash|calendar|board)$"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> TaskListResponse:
    items, total = list_tasks(
        db,
        query=q,
        project_id=project_id,
        task_status=task_status,
        priority=priority,
        date_value=date,
        date_from=date_from,
        date_to=date_to,
        scope=scope,
        limit=limit,
        offset=offset,
    )
    return TaskListResponse(items=items, total=total, limit=limit, offset=offset)


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def tasks_create(
    payload: TaskCreate,
    db: Session = Depends(get_db),
) -> TaskResponse:
    return create_task(db, payload)


@router.post(
    "/from-venue-deadline",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def tasks_from_venue_deadline(
    payload: VenueDeadlineTaskRequest,
    db: Session = Depends(get_db),
) -> TaskResponse:
    return create_task_from_venue_deadline(db, payload)


@router.delete("/trash", response_model=PurgeTrashResponse)
def tasks_purge_trash(db: Session = Depends(get_db)) -> PurgeTrashResponse:
    return PurgeTrashResponse(deleted_count=purge_all_trashed_tasks(db))


@router.get("/{task_id}", response_model=TaskResponse)
def tasks_show(task_id: str, db: Session = Depends(get_db)) -> TaskResponse:
    return get_task_response(db, task_id)


@router.patch("/{task_id}", response_model=TaskResponse)
def tasks_update(
    task_id: str,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
) -> TaskResponse:
    return update_task(db, task_id, payload)


@router.patch("/{task_id}/order", response_model=TaskResponse)
def tasks_order(
    task_id: str,
    payload: TaskOrderUpdate,
    db: Session = Depends(get_db),
) -> TaskResponse:
    return reorder_task(db, task_id, payload)


@router.post("/{task_id}/reschedule", response_model=TaskResponse)
def tasks_reschedule(
    task_id: str,
    payload: TaskRescheduleRequest,
    db: Session = Depends(get_db),
) -> TaskResponse:
    return reschedule_task(
        db,
        task_id,
        new_date=payload.new_date,
        reason=payload.reason,
    )


@router.get("/{task_id}/history", response_model=list[TaskHistoryResponse])
def tasks_history(
    task_id: str,
    db: Session = Depends(get_db),
) -> list[TaskHistoryResponse]:
    return [
        TaskHistoryResponse.model_validate(item)
        for item in list_task_history(db, task_id)
    ]


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def tasks_archive(task_id: str, db: Session = Depends(get_db)) -> Response:
    archive_task(db, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{task_id}/archive", response_model=TaskResponse)
def tasks_archive(task_id: str, db: Session = Depends(get_db)) -> TaskResponse:
    archive_task(db, task_id)
    return get_task_response(db, task_id)


@router.post("/{task_id}/restore-archive", response_model=TaskResponse)
def tasks_restore_archive(
    task_id: str,
    db: Session = Depends(get_db),
) -> TaskResponse:
    return restore_archived_task(db, task_id)


@router.post("/{task_id}/trash", response_model=TaskResponse)
def tasks_trash(task_id: str, db: Session = Depends(get_db)) -> TaskResponse:
    return trash_task(db, task_id)


@router.post("/{task_id}/restore", response_model=TaskResponse)
def tasks_restore(task_id: str, db: Session = Depends(get_db)) -> TaskResponse:
    return restore_task(db, task_id)


@router.delete("/{task_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def tasks_purge(task_id: str, db: Session = Depends(get_db)) -> Response:
    purge_task(db, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

