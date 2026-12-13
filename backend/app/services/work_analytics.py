from collections import defaultdict
from datetime import date, timedelta
from typing import Literal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.services.tasks import HISTORICAL_TASK
from app.models import Attachment, Note, Project, Task, WorkLog
from app.schemas.planner import (
    AnalyticsAttachmentItem,
    AnalyticsOverview,
    AnalyticsProjectItem,
    AnalyticsTrendPoint,
    ResearchHeatmapPoint,
)

AnalyticsTaskGroup = Literal["all", "completed", "incomplete", "overdue"]


def _range_tasks(db: Session, start: date, end: date) -> list[Task]:
    return list(
        db.scalars(
            select(Task).where(
                Task.deleted_at.is_(None),
                HISTORICAL_TASK,
                or_(
                    Task.start_date.between(start, end),
                    Task.due_date.between(start, end),
                    func.date(Task.completed_at, "localtime").between(start.isoformat(), end.isoformat()),
                ),
            )
        ).all()
    )


def _range_logs(db: Session, start: date, end: date) -> list[WorkLog]:
    return list(
        db.scalars(
            select(WorkLog).where(
                WorkLog.archived_at.is_(None),
                WorkLog.deleted_at.is_(None),
                WorkLog.log_date.between(start, end),
            )
        ).all()
    )


def _is_overdue(task: Task, today: date) -> bool:
    return (
        task.status not in {"completed", "cancelled"}
        and task.due_date is not None
        and task.due_date < today
    )


def analytics_tasks(
    db: Session, start: date, end: date, group: AnalyticsTaskGroup
) -> list[Task]:
    rows = _range_tasks(db, start, end)
    if group == "overdue":
        today = date.today()
        rows = [task for task in rows if _is_overdue(task, today)]
    elif group == "completed":
        rows = [task for task in rows if task.status == "completed"]
    elif group == "incomplete":
        rows = [task for task in rows if task.status != "completed"]
    return sorted(rows, key=lambda task: (task.due_date or date.max, task.title, task.id))


def analytics_overview(db: Session, start: date, end: date) -> AnalyticsOverview:
    tasks = _range_tasks(db, start, end)
    logs = _range_logs(db, start, end)
    completed = sum(task.status == "completed" for task in tasks)
    priority_distribution: dict[str, int] = defaultdict(int)
    for task in tasks:
        priority_distribution[task.priority] += 1
    today = date.today()
    overdue = sum(_is_overdue(task, today) for task in tasks)
    return AnalyticsOverview(
        task_total=len(tasks),
        task_completed=completed,
        task_incomplete=len(tasks) - completed,
        task_overdue=overdue,
        task_completion_rate=round(completed / len(tasks) * 100, 1) if tasks else 0,
        priority_distribution=dict(priority_distribution),
        work_log_count=len(logs),
        recorded_minutes=sum(log.duration_minutes or 0 for log in logs),
    )


def analytics_trends(
    db: Session,
    start: date,
    end: date,
    granularity: str,
) -> list[AnalyticsTrendPoint]:
    tasks = _range_tasks(db, start, end)
    logs = _range_logs(db, start, end)
    buckets: dict[str, dict[str, int]] = {}
    cursor = start
    while cursor <= end:
        if granularity == "week":
            bucket_start = cursor - timedelta(days=cursor.weekday())
            key = bucket_start.isoformat()
            cursor = bucket_start + timedelta(days=7)
        else:
            key = cursor.isoformat()
            cursor += timedelta(days=1)
        buckets.setdefault(
            key,
            {"tasks_completed": 0, "logs_created": 0, "recorded_minutes": 0},
        )
    for task in tasks:
        if task.status != "completed" or task.completed_at is None:
            continue
        completed_date = task.completed_at.date()
        key = (
            (completed_date - timedelta(days=completed_date.weekday())).isoformat()
            if granularity == "week"
            else completed_date.isoformat()
        )
        if key in buckets:
            buckets[key]["tasks_completed"] += 1
    for log in logs:
        key = (
            (log.log_date - timedelta(days=log.log_date.weekday())).isoformat()
            if granularity == "week"
            else log.log_date.isoformat()
        )
        if key in buckets:
            buckets[key]["logs_created"] += 1
            buckets[key]["recorded_minutes"] += log.duration_minutes or 0
    return [
        AnalyticsTrendPoint(period=key, **values)
        for key, values in sorted(buckets.items())
    ]


def analytics_projects(db: Session, start: date, end: date) -> list[AnalyticsProjectItem]:
    tasks = _range_tasks(db, start, end)
    logs = _range_logs(db, start, end)
    attachment_counts = dict(
        db.execute(
            select(Attachment.project_id, func.count(Attachment.id))
            .where(
                Attachment.archived_at.is_(None),
                Attachment.status == "active",
                Attachment.project_id.is_not(None),
            )
            .group_by(Attachment.project_id)
        ).all()
    )
    project_ids = {
        row.project_id for row in tasks if row.project_id
    } | {row.project_id for row in logs if row.project_id}
    projects = {
        project.id: project
        for project_id in project_ids
        if (project := db.get(Project, project_id)) and project.deleted_at is None
    }
    result: list[AnalyticsProjectItem] = []
    for project_id, project in projects.items():
        project_tasks = [row for row in tasks if row.project_id == project_id]
        project_logs = [row for row in logs if row.project_id == project_id]
        result.append(
            AnalyticsProjectItem(
                project_id=project_id,
                project_name=project.name,
                task_count=len(project_tasks),
                completed_task_count=sum(
                    row.status == "completed" for row in project_tasks
                ),
                work_log_count=len(project_logs),
                recorded_minutes=sum(row.duration_minutes or 0 for row in project_logs),
                attachment_count=int(attachment_counts.get(project_id, 0)),
            )
        )
    unassigned_tasks = [row for row in tasks if row.project_id not in projects]
    unassigned_logs = [row for row in logs if row.project_id not in projects]
    if unassigned_tasks or unassigned_logs:
        result.append(
            AnalyticsProjectItem(
                project_name="Unassigned",
                task_count=len(unassigned_tasks),
                completed_task_count=sum(
                    row.status == "completed" for row in unassigned_tasks
                ),
                work_log_count=len(unassigned_logs),
                recorded_minutes=sum(
                    row.duration_minutes or 0 for row in unassigned_logs
                ),
                attachment_count=int(attachment_counts.get(None, 0)),
            )
        )
    return sorted(result, key=lambda item: item.task_count, reverse=True)


def analytics_attachments(db: Session) -> AnalyticsAttachmentItem:
    rows = list(
        db.scalars(
            select(Attachment).where(
                Attachment.archived_at.is_(None),
                Attachment.status == "active",
            )
        ).all()
    )
    by_category: dict[str, int] = defaultdict(int)
    by_stage: dict[str, int] = defaultdict(int)
    by_extension: dict[str, int] = defaultdict(int)
    for row in rows:
        by_category[row.category] += 1
        by_stage[row.stage] += 1
        by_extension[row.extension or "unknown"] += 1
    return AnalyticsAttachmentItem(
        total_count=len(rows),
        total_size_bytes=sum(row.size_bytes for row in rows),
        by_category=dict(by_category),
        by_stage=dict(by_stage),
        by_extension=dict(by_extension),
    )


def research_heatmap(db: Session, end: date) -> list[ResearchHeatmapPoint]:
    start = end - timedelta(days=83)
    task_day = func.date(Task.completed_at, "localtime")
    note_day = func.coalesce(Note.note_date, func.date(Note.created_at, "localtime"))

    def counts(day, *filters):
        return {
            str(key): amount
            for key, amount in db.execute(
                select(day, func.count()).where(
                    *filters, day.between(start.isoformat(), end.isoformat())
                ).group_by(day)
            )
        }

    tasks = counts(
        task_day,
        Task.status == "completed",
        Task.deleted_at.is_(None),
        HISTORICAL_TASK,
        Task.is_demo.is_(False),
    )
    logs = counts(WorkLog.log_date, WorkLog.archived_at.is_(None) & WorkLog.deleted_at.is_(None))
    notes = counts(note_day, Note.archived_at.is_(None))
    days = [start + timedelta(days=offset) for offset in range(84)]
    return [
        ResearchHeatmapPoint(
            date=day,
            tasks_completed=tasks.get(day.isoformat(), 0),
            work_logs=logs.get(day.isoformat(), 0),
            notes=notes.get(day.isoformat(), 0),
        )
        for day in days
    ]
