from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.services.tasks import HISTORICAL_TASK
from app.models import (
    Attachment,
    Conference,
    Note,
    Project,
    SpecialIssue,
    Task,
    WeeklyGoal,
    WorkLog,
    WorkReport,
    weekly_goal_tasks,
    work_log_note_links,
    work_log_task_links,
)
from app.schemas.planner import (
    DailyPlannerResponse,
    PlannerOverviewResponse,
    WeeklyGoalCreate,
    WeeklyGoalResponse,
    WeeklyGoalUpdate,
    WeeklyPlannerResponse,
    WorkLogCounts,
    WorkLogCreate,
    WorkLogListResponse,
    WorkLogResponse,
    WorkLogUpdate,
)
from app.schemas.task import TaskCreate, VenueDeadlineTaskRequest
from app.services.attachments import (
    attachments_for_resource,
    list_attachments,
)
from app.services.audit import log_operation
from app.services.tasks import TASK_ORDER, create_task, task_to_response


WORK_TYPES = {
    "research",
    "experiment",
    "data_processing",
    "programming",
    "paper_reading",
    "writing",
    "meeting",
    "learning",
    "other",
}


def _assert_project(db: Session, project_id: str | None) -> None:
    if not project_id:
        return
    project = db.get(Project, project_id)
    if not project or project.archived_at is not None or project.deleted_at is not None:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Project is not available", "code": "PROJECT_UNAVAILABLE"},
        )


def _assert_tasks(db: Session, task_ids: list[str]) -> list[Task]:
    if not task_ids:
        return []
    rows = list(db.scalars(select(Task).where(Task.id.in_(task_ids))).all())
    available = {
        row.id: row
        for row in rows
        if row.deleted_at is None and (row.archived_at is None or row.status == "completed")
    }
    if len(available) != len(set(task_ids)):
        raise HTTPException(
            status_code=422,
            detail={"detail": "One or more tasks are unavailable", "code": "TASK_UNAVAILABLE"},
        )
    return [available[task_id] for task_id in dict.fromkeys(task_ids)]


def _assert_notes(db: Session, note_ids: list[str]) -> None:
    if not note_ids:
        return
    rows = list(db.scalars(select(Note).where(Note.id.in_(note_ids))).all())
    if len(rows) != len(set(note_ids)):
        raise HTTPException(
            status_code=422,
            detail={"detail": "One or more notes are unavailable", "code": "NOTE_UNAVAILABLE"},
        )


def _replace_goal_tasks(db: Session, goal_id: str, task_ids: list[str]) -> None:
    db.execute(delete(weekly_goal_tasks).where(weekly_goal_tasks.c.goal_id == goal_id))
    for task_id in dict.fromkeys(task_ids):
        db.execute(
            weekly_goal_tasks.insert().values(goal_id=goal_id, task_id=task_id)
        )


def _goal_tasks(db: Session, goal_id: str) -> list[Task]:
    return list(
        db.scalars(
            select(Task)
            .join(weekly_goal_tasks, weekly_goal_tasks.c.task_id == Task.id)
            .where(
                weekly_goal_tasks.c.goal_id == goal_id,
                Task.deleted_at.is_(None),
                HISTORICAL_TASK,
            )
            .order_by(Task.due_date.asc(), Task.created_at.asc())
        ).all()
    )


def goal_to_response(db: Session, row: WeeklyGoal) -> WeeklyGoalResponse:
    tasks = _goal_tasks(db, row.id)
    completed = sum(task.status == "completed" for task in tasks)
    project = db.get(Project, row.project_id) if row.project_id else None
    return WeeklyGoalResponse(
        id=row.id,
        title=row.title,
        description=row.description,
        project_id=row.project_id,
        project_name=project.name if project else None,
        week_start=row.week_start,
        due_date=row.due_date,
        priority=row.priority,
        status=row.status,
        completion_note=row.completion_note,
        completed_at=row.completed_at,
        task_ids=[task.id for task in tasks],
        task_count=len(tasks),
        completed_task_count=completed,
        progress_percent=round((completed / len(tasks)) * 100) if tasks else 0,
        attachments=attachments_for_resource(db, "weekly_goal", [row.id]),
        created_at=row.created_at,
        updated_at=row.updated_at,
        archived_at=row.archived_at,
    )


def get_goal(db: Session, goal_id: str) -> WeeklyGoal:
    row = db.get(WeeklyGoal, goal_id)
    if not row or row.archived_at is not None or row.deleted_at is not None:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Weekly goal not found", "code": "WEEKLY_GOAL_NOT_FOUND"},
        )
    return row


def list_weekly_goals(
    db: Session,
    *,
    week_start: date | None = None,
    project_id: str | None = None,
    status_value: str | None = None,
) -> list[WeeklyGoalResponse]:
    filters = [WeeklyGoal.archived_at.is_(None), WeeklyGoal.deleted_at.is_(None)]
    if week_start:
        filters.append(WeeklyGoal.week_start == week_start)
    if project_id:
        filters.append(WeeklyGoal.project_id == project_id)
    if status_value and status_value != "all":
        filters.append(WeeklyGoal.status == status_value)
    rows = db.scalars(
        select(WeeklyGoal)
        .where(*filters)
        .order_by(WeeklyGoal.week_start.desc(), WeeklyGoal.created_at.asc())
    ).all()
    return [goal_to_response(db, row) for row in rows]


def create_weekly_goal(db: Session, payload: WeeklyGoalCreate) -> WeeklyGoalResponse:
    _assert_project(db, payload.project_id)
    _assert_tasks(db, payload.task_ids)
    row = WeeklyGoal(**payload.model_dump(exclude={"task_ids"}))
    if row.status == "completed":
        row.completed_at = datetime.now(timezone.utc)
    db.add(row)
    db.flush()
    _replace_goal_tasks(db, row.id, payload.task_ids)
    log_operation(
        db,
        action="weekly_goal.create",
        entity_type="weekly_goal",
        entity_id=row.id,
        summary=f"Created weekly goal: {row.title}",
    )
    db.commit()
    return goal_to_response(db, row)


def update_weekly_goal(
    db: Session,
    goal_id: str,
    payload: WeeklyGoalUpdate,
) -> WeeklyGoalResponse:
    row = get_goal(db, goal_id)
    changes = payload.model_dump(exclude_unset=True)
    task_ids = changes.pop("task_ids", None)
    if "project_id" in changes and changes["project_id"] != row.project_id:
        _assert_project(db, changes["project_id"])
    previous_status = row.status
    for field, value in changes.items():
        setattr(row, field, value)
    if row.status == "completed" and previous_status != "completed":
        row.completed_at = datetime.now(timezone.utc)
    elif row.status != "completed" and previous_status == "completed":
        row.completed_at = None
    if task_ids is not None:
        _assert_tasks(db, task_ids)
        _replace_goal_tasks(db, row.id, task_ids)
    log_operation(
        db,
        action="weekly_goal.update",
        entity_type="weekly_goal",
        entity_id=row.id,
        summary=f"Updated weekly goal: {row.title}",
    )
    db.commit()
    return goal_to_response(db, row)


def archive_weekly_goal(db: Session, goal_id: str) -> None:
    row = get_goal(db, goal_id)
    row.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="weekly_goal.archive",
        entity_type="weekly_goal",
        entity_id=row.id,
        summary=f"Archived weekly goal: {row.title}",
    )
    db.commit()


def _log_task_ids(db: Session, log_id: str) -> list[str]:
    return list(
        db.scalars(
            select(work_log_task_links.c.task_id).where(
                work_log_task_links.c.work_log_id == log_id
            )
        ).all()
    )


def _log_note_ids(db: Session, log_id: str) -> list[str]:
    return list(
        db.scalars(
            select(work_log_note_links.c.note_id).where(
                work_log_note_links.c.work_log_id == log_id
            )
        ).all()
    )


def work_log_to_response(db: Session, row: WorkLog) -> WorkLogResponse:
    task_ids = _log_task_ids(db, row.id)
    note_ids = _log_note_ids(db, row.id)
    tasks = list(db.scalars(select(Task).where(Task.id.in_(task_ids))).all()) if task_ids else []
    project = db.get(Project, row.project_id) if row.project_id else None
    return WorkLogResponse(
        id=row.id,
        title=row.title,
        log_date=row.log_date,
        content=row.content,
        work_type=row.work_type,
        project_id=row.project_id,
        project_name=project.name if project else None,
        duration_minutes=row.duration_minutes,
        achievements=row.achievements,
        problems=row.problems,
        solutions=row.solutions,
        unfinished_items=row.unfinished_items,
        next_plan=row.next_plan,
        task_ids=task_ids,
        note_ids=note_ids,
        tags=row.tags or [],
        tasks=[{"id": task.id, "title": task.title, "status": task.status} for task in tasks],
        attachments=attachments_for_resource(db, "work_log", [row.id]),
        created_at=row.created_at,
        updated_at=row.updated_at,
        archived_at=row.archived_at,
    )


def get_work_log(db: Session, log_id: str) -> WorkLog:
    row = db.get(WorkLog, log_id)
    if not row or row.archived_at is not None or row.deleted_at is not None:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Work log not found", "code": "WORK_LOG_NOT_FOUND"},
        )
    return row


def count_work_logs(db: Session) -> WorkLogCounts:
    active, archived = db.execute(select(
        func.count().filter(WorkLog.archived_at.is_(None)),
        func.count().filter(WorkLog.archived_at.is_not(None)),
    ).where(WorkLog.deleted_at.is_(None))).one()
    return WorkLogCounts(active=active, archived=archived)


def list_work_logs(
    db: Session,
    *,
    date_value: date | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    project_id: str | None = None,
    task_id: str | None = None,
    work_type: str | None = None,
    tag: str | None = None,
    query: str | None = None,
    archived: bool = False,
    limit: int = 100,
    offset: int = 0,
) -> WorkLogListResponse:
    archive_filter = WorkLog.archived_at.is_not(None) if archived else WorkLog.archived_at.is_(None)
    filters = [archive_filter, WorkLog.deleted_at.is_(None)]
    if date_value:
        filters.append(WorkLog.log_date == date_value)
    if date_from:
        filters.append(WorkLog.log_date >= date_from)
    if date_to:
        filters.append(WorkLog.log_date <= date_to)
    if project_id:
        filters.append(WorkLog.project_id == project_id)
    if task_id:
        linked = select(work_log_task_links.c.work_log_id).where(
            work_log_task_links.c.task_id == task_id
        )
        filters.append(WorkLog.id.in_(linked))
    if work_type and work_type != "all":
        filters.append(WorkLog.work_type == work_type)
    if tag:
        filters.append(func.json_extract(WorkLog.tags, "$").like(f"%{tag}%"))
    if query:
        term = f"%{query.strip()}%"
        filters.append(
            or_(
                WorkLog.title.ilike(term),
                WorkLog.content.ilike(term),
                WorkLog.achievements.ilike(term),
            )
        )
    rows = list(
        db.scalars(
            select(WorkLog)
            .where(*filters)
            .order_by(WorkLog.log_date.desc(), WorkLog.created_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    total = db.scalar(select(func.count(WorkLog.id)).where(*filters)) or 0
    return WorkLogListResponse(
        items=[work_log_to_response(db, row) for row in rows],
        total=int(total),
        limit=limit,
        offset=offset,
    )


def create_work_log(db: Session, payload: WorkLogCreate) -> WorkLogResponse:
    _assert_project(db, payload.project_id)
    _assert_tasks(db, payload.task_ids)
    _assert_notes(db, payload.note_ids)
    row = WorkLog(**payload.model_dump(exclude={"task_ids", "note_ids"}))
    db.add(row)
    db.flush()
    for task_id in dict.fromkeys(payload.task_ids):
        db.execute(
            work_log_task_links.insert().values(work_log_id=row.id, task_id=task_id)
        )
    for note_id in dict.fromkeys(payload.note_ids):
        db.execute(
            work_log_note_links.insert().values(work_log_id=row.id, note_id=note_id)
        )
    log_operation(
        db,
        action="work_log.create",
        entity_type="work_log",
        entity_id=row.id,
        summary=f"Created work log: {row.title}",
    )
    db.commit()
    return work_log_to_response(db, row)


def update_work_log(
    db: Session,
    log_id: str,
    payload: WorkLogUpdate,
) -> WorkLogResponse:
    row = get_work_log(db, log_id)
    changes = payload.model_dump(exclude_unset=True)
    task_ids = changes.pop("task_ids", None)
    note_ids = changes.pop("note_ids", None)
    if "project_id" in changes and changes["project_id"] != row.project_id:
        _assert_project(db, changes["project_id"])
    for field, value in changes.items():
        setattr(row, field, value)
    if task_ids is not None:
        _assert_tasks(db, task_ids)
        db.execute(
            delete(work_log_task_links).where(
                work_log_task_links.c.work_log_id == row.id
            )
        )
        for task_id in dict.fromkeys(task_ids):
            db.execute(
                work_log_task_links.insert().values(work_log_id=row.id, task_id=task_id)
            )
    if note_ids is not None:
        _assert_notes(db, note_ids)
        db.execute(
            delete(work_log_note_links).where(
                work_log_note_links.c.work_log_id == row.id
            )
        )
        for note_id in dict.fromkeys(note_ids):
            db.execute(
                work_log_note_links.insert().values(work_log_id=row.id, note_id=note_id)
            )
    log_operation(
        db,
        action="work_log.update",
        entity_type="work_log",
        entity_id=row.id,
        summary=f"Updated work log: {row.title}",
    )
    db.commit()
    return work_log_to_response(db, row)


def archive_work_log(db: Session, log_id: str) -> None:
    row = get_work_log(db, log_id)
    row.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="work_log.archive",
        entity_type="work_log",
        entity_id=row.id,
        summary=f"Archived work log: {row.title}",
    )
    db.commit()


def week_start_for(value: date) -> date:
    return value - timedelta(days=value.weekday())


def _planner_tasks(
    db: Session,
    *,
    date_from: date,
    date_to: date,
) -> list[Task]:
    rows = db.scalars(
        select(Task)
        .where(
            Task.deleted_at.is_(None),
            HISTORICAL_TASK,
            or_(
                Task.start_date.between(date_from, date_to),
                Task.due_date.between(date_from, date_to),
                func.date(Task.completed_at, "localtime").between(str(date_from), str(date_to)),
            ),
        )
        .order_by(*TASK_ORDER)
    ).all()
    return list(rows)


def daily_planner(db: Session, selected_date: date) -> DailyPlannerResponse:
    tasks = _planner_tasks(db, date_from=selected_date, date_to=selected_date)
    logs = list_work_logs(db, date_value=selected_date, limit=500).items
    completed = sum(task.status == "completed" for task in tasks)
    in_progress = sum(task.status == "in_progress" for task in tasks)
    recorded_minutes = sum(log.duration_minutes or 0 for log in logs)
    return DailyPlannerResponse(
        date=selected_date,
        tasks=[task_to_response(task) for task in tasks],
        logs=logs,
        summary={
            "total_tasks": len(tasks),
            "completed_tasks": completed,
            "in_progress_tasks": in_progress,
            "incomplete_tasks": sum(
                task.status in {"todo", "in_progress"} for task in tasks
            ),
            "completion_rate": round((completed / len(tasks)) * 100) if tasks else 0,
            "recorded_minutes": recorded_minutes if logs else None,
        },
    )


def weekly_planner(db: Session, selected_week_start: date) -> WeeklyPlannerResponse:
    start = week_start_for(selected_week_start)
    end = start + timedelta(days=6)
    goals = list_weekly_goals(db, week_start=start)
    goal_task_ids = {
        task_id for goal in goals for task_id in goal.task_ids
    }
    tasks = _planner_tasks(db, date_from=start, date_to=end)
    if goal_task_ids:
        linked = db.scalars(
            select(Task).where(
                Task.id.in_(goal_task_ids),
                Task.deleted_at.is_(None),
                HISTORICAL_TASK,
            )
        ).all()
        task_map = {task.id: task for task in tasks + list(linked)}
        tasks = list(task_map.values())
    logs = list_work_logs(db, date_from=start, date_to=end, limit=500).items
    return WeeklyPlannerResponse(
        week_start=start,
        week_end=end,
        goals=goals,
        tasks=[task_to_response(task) for task in tasks],
        logs=logs,
    )


def planner_overview(db: Session, selected_date: date) -> PlannerOverviewResponse:
    start = week_start_for(selected_date)
    end = start + timedelta(days=6)
    today = daily_planner(db, selected_date)
    week = weekly_planner(db, start)
    upcoming = db.scalars(
        select(Task)
        .where(
            Task.deleted_at.is_(None),
            HISTORICAL_TASK,
            Task.due_date > selected_date,
            Task.due_date <= selected_date + timedelta(days=7),
            Task.status.not_in({"completed", "cancelled"}),
        )
        .order_by(Task.due_date.asc(), Task.priority.desc())
        .limit(20)
    ).all()
    focus = [task for task in today.tasks if task.status != "cancelled"][:6]
    recent_logs = list_work_logs(db, limit=5).items
    report_rows = db.scalars(
        select(WorkReport)
        .where(WorkReport.archived_at.is_(None))
        .order_by(WorkReport.updated_at.desc())
        .limit(4)
    ).all()
    from app.services.reports import report_to_response

    week_completed_tasks = sum(
        task.status == "completed" for task in week.tasks
    )
    week_projects = {
        task.project_id for task in week.tasks if task.project_id
    } | {log.project_id for log in week.logs if log.project_id}
    return PlannerOverviewResponse(
        date=selected_date,
        week_start=start,
        today_summary=today.summary,
        week_summary={
            "planned_goals": len(week.goals),
            "completed_goals": sum(goal.status == "completed" for goal in week.goals),
            "tasks": len(week.tasks),
            "completed_tasks": week_completed_tasks,
            "completion_rate": (
                round(week_completed_tasks / len(week.tasks) * 100)
                if week.tasks
                else 0
            ),
            "work_logs": len(week.logs),
            "projects": len(week_projects),
        },
        focus_tasks=focus,
        upcoming_tasks=[task_to_response(task) for task in upcoming],
        recent_logs=recent_logs,
        recent_reports=[report_to_response(db, row) for row in report_rows],
        recent_attachments=list_attachments(db, limit=6).items,
    )


def create_task_from_venue_deadline(
    db: Session,
    payload: VenueDeadlineTaskRequest,
):
    deadline_map: dict[str, str | None] = {
        "abstract": "abstract_deadline",
        "paper": "paper_deadline",
        "supplementary": "supplementary_deadline",
        "notification": "notification_date",
        "camera_ready": "camera_ready_date",
        "submission": "submission_deadline",
        "rebuttal": None,
        "decision": None,
        "special_issue": None,
    }
    field_name = deadline_map.get(payload.deadline_kind)
    if field_name is None:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Unsupported deadline kind", "code": "DEADLINE_KIND_INVALID"},
        )
    if payload.source_type == "conference":
        source = db.get(Conference, payload.source_id)
        if not source or source.archived_at is not None:
            raise HTTPException(
                status_code=404,
                detail={"detail": "Conference not found", "code": "CONFERENCE_NOT_FOUND"},
            )
        due_date = (
            getattr(source, field_name, None)
            if field_name
            else None
        ) or payload.deadline_date
        title = payload.title or f"{source.short_name}: {payload.deadline_kind} deadline"
        source_url = source.source_url or source.official_website or payload.source_url
    else:
        source = db.get(SpecialIssue, payload.source_id)
        if not source or source.archived_at is not None:
            raise HTTPException(
                status_code=404,
                detail={"detail": "Special issue not found", "code": "SPECIAL_ISSUE_NOT_FOUND"},
            )
        due_date = (
            getattr(source, field_name, None)
            if field_name
            else None
        ) or payload.deadline_date
        title = payload.title or f"{source.special_issue_name}: submission deadline"
        source_url = source.official_source_url or source.source_url or payload.source_url
    if due_date is None:
        raise HTTPException(
            status_code=422,
            detail={"detail": "Deadline date is not available", "code": "DEADLINE_DATE_MISSING"},
        )
    return create_task(
        db,
        TaskCreate(
            title=title,
            description=(
                f"Created from {payload.source_type} deadline: "
                f"{payload.deadline_kind}"
            ),
            project_id=payload.project_id,
            priority="high",
            start_date=due_date,
            due_date=due_date,
            venue_source_type=payload.source_type,
            venue_source_id=payload.source_id,
            venue_source_url=source_url,
        ),
    )
