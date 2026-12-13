import json
from datetime import date, datetime, timedelta, timezone
from threading import Lock

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Project, SystemSetting, Task
from app.schemas.demo import DemoDataCreate, DemoDataResponse, DemoDataStatus
from app.services.audit import log_operation
from app.services.projects import mark_project_archived


DEMO_STATE_KEY = "demo_data.state"
DEMO_LOCK = Lock()


def _get_state_row(db: Session) -> SystemSetting | None:
    return db.scalar(select(SystemSetting).where(SystemSetting.key == DEMO_STATE_KEY))


def _read_state(db: Session) -> str:
    row = _get_state_row(db)
    if not row:
        return "uninitialized"
    try:
        value = json.loads(row.value_json)
    except json.JSONDecodeError:
        return "uninitialized"
    return value if value in {"skipped", "seeded", "cleared"} else "uninitialized"


def _set_state(db: Session, value: str) -> None:
    row = _get_state_row(db)
    serialized = json.dumps(value)
    if row:
        row.value_json = serialized
    else:
        db.add(SystemSetting(key=DEMO_STATE_KEY, value_json=serialized))


def _counts(db: Session) -> tuple[int, int, int, int]:
    demo_projects = db.scalar(
        select(func.count(Project.id)).where(
            Project.is_demo.is_(True),
            Project.archived_at.is_(None),
            Project.deleted_at.is_(None),
        )
    ) or 0
    demo_tasks = db.scalar(
        select(func.count(Task.id)).where(
            Task.is_demo.is_(True),
            Task.archived_at.is_(None),
        )
    ) or 0
    user_projects = db.scalar(
        select(func.count(Project.id)).where(
            Project.is_demo.is_(False),
            Project.archived_at.is_(None),
            Project.deleted_at.is_(None),
        )
    ) or 0
    user_tasks = db.scalar(
        select(func.count(Task.id)).where(
            Task.is_demo.is_(False),
            Task.archived_at.is_(None),
        )
    ) or 0
    return int(demo_projects), int(demo_tasks), int(user_projects), int(user_tasks)


def get_demo_status(db: Session) -> DemoDataStatus:
    state = _read_state(db)
    demo_projects, demo_tasks, user_projects, user_tasks = _counts(db)
    has_records = demo_projects + demo_tasks + user_projects + user_tasks > 0
    if state == "uninitialized" and not has_records:
        has_records = db.scalar(select(Project.id).limit(1)) is not None
    if state == "uninitialized" and has_records:
        state = "skipped"
        _set_state(db, state)
        db.commit()
    return DemoDataStatus(
        state=state,
        can_bootstrap=state == "uninitialized" and not has_records,
        can_create=demo_projects == 0 and demo_tasks == 0,
        demo_project_count=demo_projects,
        demo_task_count=demo_tasks,
        user_project_count=user_projects,
        user_task_count=user_tasks,
    )


def create_demo_data(
    db: Session,
    payload: DemoDataCreate,
    *,
    bootstrap: bool = False,
) -> DemoDataResponse:
    with DEMO_LOCK:
        current = get_demo_status(db)
        if bootstrap and not current.can_bootstrap:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": "Workspace is not eligible for automatic demo data",
                    "code": "DEMO_BOOTSTRAP_UNAVAILABLE",
                },
            )
        if current.demo_project_count or current.demo_task_count:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": "Demo data already exists",
                    "code": "DEMO_DATA_EXISTS",
                },
            )

        today = date.today()
        now = datetime.now(timezone.utc)
        project = Project(
            name=payload.project.name,
            description=payload.project.description,
            category=payload.project.category or None,
            status="active",
            start_date=today,
            deadline=today + timedelta(days=30),
            color="#5B67D8",
            progress=33,
            is_demo=True,
        )
        db.add(project)
        db.flush()

        tasks: list[Task] = []
        for item in payload.tasks:
            task = Task(
                title=item.title,
                description=item.description,
                project_id=project.id,
                status=item.status,
                priority=item.priority,
                start_date=today,
                due_date=today + timedelta(days=item.due_in_days),
                tags=item.tags,
                is_demo=True,
                completed_at=now if item.status == "completed" else None,
            )
            db.add(task)
            tasks.append(task)

        _set_state(db, "seeded")
        log_operation(
            db,
            action="demo.create",
            entity_type="workspace",
            entity_id=project.id,
            summary=f"Created generic demo data: {payload.language}",
        )
        db.commit()
        return DemoDataResponse(
            state="seeded",
            project_id=project.id,
            task_ids=[task.id for task in tasks],
        )


def clear_demo_data(db: Session) -> None:
    with DEMO_LOCK:
        now = datetime.now(timezone.utc)
        projects = list(
            db.scalars(
                select(Project).where(
                    Project.is_demo.is_(True),
                    Project.archived_at.is_(None),
                    Project.deleted_at.is_(None),
                )
            ).all()
        )
        tasks = list(
            db.scalars(
                select(Task).where(
                    Task.is_demo.is_(True),
                    Task.archived_at.is_(None),
                )
            ).all()
        )
        for project in projects:
            mark_project_archived(project)
        for task in tasks:
            task.archived_at = now
        _set_state(db, "cleared")
        log_operation(
            db,
            action="demo.clear",
            entity_type="workspace",
            entity_id=None,
            summary=f"Archived {len(projects)} demo projects and {len(tasks)} demo tasks",
        )
        db.commit()
