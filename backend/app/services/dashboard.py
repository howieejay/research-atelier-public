from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.services.tasks import HISTORICAL_TASK
from app.models import Dataset, Experiment, Literature, Project, Task
from app.schemas.dashboard import (
    ActivityPoint,
    DashboardResponse,
    DashboardSummary,
    RecentDataset,
    RecentExperiment,
    RecentLiterature,
)
from app.schemas.project import ProjectResponse
from app.schemas.task import TaskResponse
from app.services.projects import project_to_response
from app.services.tasks import PENDING_TASK_STATUSES, task_to_response


def _local_date(value: datetime | None) -> date | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone().date()


def get_dashboard(db: Session) -> DashboardResponse:
    today = date.today()
    week_start = today - timedelta(days=6)
    week_end = today + timedelta(days=1)
    upcoming_end = today + timedelta(days=8)

    active_projects = db.scalar(
        select(func.count(Project.id)).where(
            Project.status == "active",
            Project.archived_at.is_(None),
            Project.deleted_at.is_(None),
        )
    ) or 0
    pending_tasks = db.scalar(
        select(func.count(Task.id)).where(
            Task.status.in_(PENDING_TASK_STATUSES),
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
        )
    ) or 0
    literature_count = db.scalar(
        select(func.count(Literature.id)).where(Literature.archived_at.is_(None))
    ) or 0
    experiment_count = db.scalar(
        select(func.count(Experiment.id)).where(Experiment.archived_at.is_(None))
    ) or 0
    completed_tasks = db.scalar(
        select(func.count(Task.id)).where(
            Task.status == "completed",
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
        )
    ) or 0
    due_today_count = db.scalar(
        select(func.count(Task.id)).where(
            Task.due_date == today,
            Task.status.in_(PENDING_TASK_STATUSES),
            HISTORICAL_TASK,
            Task.deleted_at.is_(None),
        )
    ) or 0
    recent_literature_count = db.scalar(
        select(func.count(Literature.id)).where(
            func.date(Literature.created_at) >= (today - timedelta(days=6)).isoformat(),
            Literature.archived_at.is_(None),
        )
    ) or 0
    running_experiment_count = db.scalar(
        select(func.count(Experiment.id)).where(
            Experiment.status.in_(("queued", "running")),
            Experiment.archived_at.is_(None),
        )
    ) or 0

    recent_projects = list(
        db.scalars(
            select(Project)
            .where(Project.archived_at.is_(None), Project.deleted_at.is_(None))
            .order_by(Project.updated_at.desc())
            .limit(5)
        ).all()
    )
    recent_project_responses: list[ProjectResponse] = []
    for project in recent_projects:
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
        recent_project_responses.append(
            project_to_response(
                project,
                task_count=int(task_count),
                completed_task_count=int(completed_count),
            )
        )

    today_tasks = list(
        db.scalars(
            select(Task)
            .options(selectinload(Task.project))
            .where(
                Task.due_date == today,
                Task.status.in_(PENDING_TASK_STATUSES),
                HISTORICAL_TASK,
                Task.deleted_at.is_(None),
            )
            .order_by(Task.priority.desc(), Task.updated_at.desc())
        ).all()
    )
    upcoming_tasks = list(
        db.scalars(
            select(Task)
            .options(selectinload(Task.project))
            .where(
                Task.due_date >= today,
                Task.due_date < upcoming_end,
                Task.status.in_(PENDING_TASK_STATUSES),
                HISTORICAL_TASK,
                Task.deleted_at.is_(None),
            )
            .order_by(Task.due_date.asc(), Task.priority.desc())
            .limit(12)
        ).all()
    )

    experiments = list(
        db.scalars(
            select(Experiment)
            .where(Experiment.archived_at.is_(None))
            .order_by(Experiment.updated_at.desc())
            .limit(5)
        ).all()
    )
    project_ids = {experiment.project_id for experiment in experiments if experiment.project_id}
    projects_by_id = {
        project.id: project
        for project in (
            db.scalars(select(Project).where(Project.id.in_(project_ids))).all()
            if project_ids
            else []
        )
    }
    recent_experiment_responses = [
        RecentExperiment(
            id=experiment.id,
            name=experiment.name,
            project_name=(
                projects_by_id[experiment.project_id].name
                if experiment.project_id in projects_by_id
                else None
            ),
            status=experiment.status,
            started_at=experiment.started_at.isoformat() if experiment.started_at else None,
            updated_at=experiment.updated_at.isoformat(),
        )
        for experiment in experiments
    ]
    recent_literature = list(
        db.scalars(
            select(Literature)
            .where(Literature.archived_at.is_(None))
            .order_by(Literature.updated_at.desc())
            .limit(4)
        ).all()
    )
    recent_datasets = list(
        db.scalars(
            select(Dataset)
            .where(Dataset.archived_at.is_(None))
            .order_by(Dataset.updated_at.desc())
            .limit(4)
        ).all()
    )

    start_dt = datetime.combine(week_start, time.min, tzinfo=timezone.utc)
    projects_created = db.scalars(
        select(Project).where(Project.created_at >= start_dt, Project.deleted_at.is_(None))
    ).all()
    tasks_completed = db.scalars(
        select(Task).where(
            Task.completed_at.is_not(None),
            Task.completed_at >= start_dt,
            Task.deleted_at.is_(None),
        )
    ).all()
    literature_added = db.scalars(
        select(Literature).where(Literature.created_at >= start_dt)
    ).all()
    experiments_started = db.scalars(
        select(Experiment).where(Experiment.created_at >= start_dt)
    ).all()

    activity_counts: dict[date, dict[str, int]] = defaultdict(
        lambda: {
            "project_created": 0,
            "task_completed": 0,
            "literature_added": 0,
            "experiment_started": 0,
        }
    )
    for project in projects_created:
        bucket = _local_date(project.created_at)
        if bucket:
            activity_counts[bucket]["project_created"] += 1
    for task in tasks_completed:
        bucket = _local_date(task.completed_at)
        if bucket:
            activity_counts[bucket]["task_completed"] += 1
    for literature in literature_added:
        bucket = _local_date(literature.created_at)
        if bucket:
            activity_counts[bucket]["literature_added"] += 1
    for experiment in experiments_started:
        bucket = _local_date(experiment.created_at)
        if bucket:
            activity_counts[bucket]["experiment_started"] += 1

    activity = []
    for day_offset in range(7):
        current = week_start + timedelta(days=day_offset)
        activity.append(ActivityPoint(date=current, **activity_counts[current]))

    has_activity = any(
        point.project_created
        or point.task_completed
        or point.literature_added
        or point.experiment_started
        for point in activity
    )

    return DashboardResponse(
        summary=DashboardSummary(
            active_projects=int(active_projects),
            pending_tasks=int(pending_tasks),
            literature_count=int(literature_count),
            experiment_count=int(experiment_count),
            completed_tasks=int(completed_tasks),
            due_today_count=int(due_today_count),
            recent_literature_count=int(recent_literature_count),
            running_experiment_count=int(running_experiment_count),
        ),
        recent_projects=recent_project_responses,
        today_tasks=[task_to_response(task) for task in today_tasks],
        upcoming_deadlines=[task_to_response(task) for task in upcoming_tasks],
        recent_experiments=recent_experiment_responses,
        recent_literature=[
            RecentLiterature(
                id=literature.id,
                title=literature.title,
                authors=literature.authors or [],
                journal=literature.journal,
                year=literature.year,
                reading_status=literature.reading_status,
                updated_at=literature.updated_at.isoformat(),
            )
            for literature in recent_literature
        ],
        recent_datasets=[
            RecentDataset(
                id=dataset.id,
                name=dataset.name,
                format=dataset.format,
                updated_at=dataset.updated_at.isoformat(),
            )
            for dataset in recent_datasets
        ],
        activity=activity,
        has_activity=has_activity,
    )

