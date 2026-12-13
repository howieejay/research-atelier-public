import hashlib
import json
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import text, func, or_, select
from sqlalchemy.orm import Session

from app.services.tasks import HISTORICAL_TASK
from app.models import (
    Attachment,
    AttachmentLink,
    Project,
    Task,
    WeeklyGoal,
    WorkLog,
    WorkReport,
    WorkReportVersion,
    work_report_log_links,
    work_report_task_links,
)
from app.schemas.planner import WorkReportUpdate
from app.services.attachments import attachments_for_resource


REPORT_STATUSES = {"draft", "reviewed", "confirmed", "archived"}


def _week_bounds(selected: date) -> tuple[date, date]:
    start = selected.fromordinal(selected.toordinal() - selected.weekday())
    return start, start.fromordinal(start.toordinal() + 6)


def _period(
    report_type: Literal["daily", "weekly"],
    selected: date,
) -> tuple[date, date]:
    if report_type == "daily":
        return selected, selected
    return _week_bounds(selected)


def _period_tasks(db: Session, start: date, end: date) -> list[Task]:
    linked = select(work_report_task_links.c.task_id)
    del linked
    goal_ids = list(
        db.scalars(
            select(WeeklyGoal.id).where(
                WeeklyGoal.week_start == start,
                WeeklyGoal.archived_at.is_(None),
                WeeklyGoal.deleted_at.is_(None),
            )
        ).all()
    )
    linked_task_ids: set[str] = set()
    if goal_ids:
        from app.models import weekly_goal_tasks

        linked_task_ids = set(
            db.scalars(
                select(weekly_goal_tasks.c.task_id).where(
                    weekly_goal_tasks.c.goal_id.in_(goal_ids)
                )
            ).all()
        )
    filters = [
        Task.deleted_at.is_(None),
        HISTORICAL_TASK,
        or_(
            Task.start_date.between(start, end),
            Task.due_date.between(start, end),
            func.date(Task.completed_at, "localtime").between(start.isoformat(), end.isoformat()),
            Task.id.in_(linked_task_ids),
        ),
    ]
    return list(
        db.scalars(
            select(Task)
            .where(*filters)
            .order_by(Task.due_date.asc(), Task.created_at.asc())
        ).all()
    )


def _period_logs(db: Session, start: date, end: date) -> list[WorkLog]:
    return list(
        db.scalars(
            select(WorkLog)
            .where(
                WorkLog.archived_at.is_(None),
                WorkLog.deleted_at.is_(None),
                WorkLog.log_date.between(start, end),
            )
            .order_by(WorkLog.log_date.asc(), WorkLog.created_at.asc())
        ).all()
    )


def _period_goals(db: Session, start: date, end: date) -> list[WeeklyGoal]:
    return list(
        db.scalars(
            select(WeeklyGoal)
            .where(
                WeeklyGoal.archived_at.is_(None),
                WeeklyGoal.deleted_at.is_(None),
                WeeklyGoal.week_start <= end,
                WeeklyGoal.week_start >= start,
            )
            .order_by(WeeklyGoal.created_at.asc())
        ).all()
    )


def _source_signature(
    db: Session,
    *,
    start: date,
    end: date,
    report_id: str | None = None,
) -> str:
    tasks = _period_tasks(db, start, end)
    logs = _period_logs(db, start, end)
    goals = _period_goals(db, start, end)
    attachment_rows = db.execute(
        select(AttachmentLink, Attachment)
        .join(Attachment, Attachment.id == AttachmentLink.attachment_id)
        .where(
            or_(
                AttachmentLink.resource_type == "task",
                AttachmentLink.resource_type == "work_log",
            ),
            AttachmentLink.resource_id.in_(
                [row.id for row in tasks] + [row.id for row in logs]
            ),
        )
        .order_by(AttachmentLink.attachment_id.asc())
    ).all()
    report_attachment_rows = (
        db.execute(
            select(AttachmentLink, Attachment)
            .join(Attachment, Attachment.id == AttachmentLink.attachment_id)
            .where(
                AttachmentLink.resource_type == "report",
                AttachmentLink.resource_id == report_id,
            )
            .order_by(AttachmentLink.attachment_id.asc())
        ).all()
        if report_id
        else []
    )
    source = {
        "tasks": [
            [row.id, row.status, row.updated_at.isoformat(), row.project_id]
            for row in tasks
        ],
        "logs": [[row.id, row.updated_at.isoformat()] for row in logs],
        "goals": [[row.id, row.status, row.updated_at.isoformat()] for row in goals],
        "attachments": [
            [
                link.id,
                attachment.id,
                attachment.updated_at.isoformat(),
                attachment.current_version,
            ]
            for link, attachment in attachment_rows
        ],
        "report_attachments": [
            [link.id, attachment.id, attachment.current_version]
            for link, attachment in report_attachment_rows
        ],
    }
    return hashlib.sha256(
        json.dumps(source, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()


def _format_minutes(minutes: int | None, language: str) -> str:
    if minutes is None:
        return "-"
    if minutes < 60:
        return f"{minutes} 分钟" if language == "zh-CN" else f"{minutes} min"
    hours, remaining = divmod(minutes, 60)
    if language == "zh-CN":
        return f"{hours} 小时 {remaining} 分钟" if remaining else f"{hours} 小时"
    return f"{hours} hr {remaining} min" if remaining else f"{hours} hr"


def _clean(value: str | None, fallback: str = "-") -> str:
    return (value or "").strip() or fallback


def _task_line(task: Task, language: str) -> str:
    project = f" [{task.project.name}]" if task.project else ""
    due = task.due_date.isoformat() if task.due_date else "-"
    status_labels = {
        "zh-CN": {
            "todo": "待开始",
            "in_progress": "进行中",
            "completed": "已完成",
            "cancelled": "已取消",
        },
        "en-US": {
            "todo": "To Do",
            "in_progress": "In Progress",
            "completed": "Completed",
            "cancelled": "Cancelled",
        },
    }[language]
    return (
        f"- {task.title}{project} · "
        f"{status_labels.get(task.status, task.status)} · {due}"
    )


def _report_markdown(
    db: Session,
    *,
    report_type: Literal["daily", "weekly"],
    start: date,
    end: date,
    language: Literal["zh-CN", "en-US"],
) -> tuple[str, str, list[Task], list[WorkLog], list[dict[str, object]]]:
    tasks = _period_tasks(db, start, end)
    logs = _period_logs(db, start, end)
    goals = _period_goals(db, start, end)
    attachments = attachments_for_resource(
        db, "task", [task.id for task in tasks]
    ) + attachments_for_resource(db, "work_log", [log.id for log in logs])
    attachments = list({item.id: item for item in attachments}.values())
    project_ids = {
        task.project_id for task in tasks if task.project_id
    } | {log.project_id for log in logs if log.project_id}
    projects = {
        project.id: project
        for project_id in project_ids
        if (project := db.get(Project, project_id))
    }
    status_labels = {
        "zh-CN": {
            "todo": "待开始",
            "in_progress": "进行中",
            "completed": "已完成",
            "cancelled": "已取消",
        },
        "en-US": {
            "todo": "To Do",
            "in_progress": "In Progress",
            "completed": "Completed",
            "cancelled": "Cancelled",
        },
    }[language]
    work_type_labels = {
        "zh-CN": {
            "research": "科研",
            "experiment": "实验",
            "data_processing": "数据处理",
            "programming": "编程",
            "paper_reading": "论文阅读",
            "writing": "写作",
            "meeting": "会议",
            "learning": "学习",
            "other": "其他",
        },
        "en-US": {
            "research": "Research",
            "experiment": "Experiment",
            "data_processing": "Data Processing",
            "programming": "Programming",
            "paper_reading": "Paper Reading",
            "writing": "Writing",
            "meeting": "Meeting",
            "learning": "Learning",
            "other": "Other",
        },
    }[language]
    attachment_category_labels = {
        "zh-CN": {
            "research_materials": "科研资料",
            "raw_data": "原始数据",
            "processed_data": "处理结果",
            "code_scripts": "代码与脚本",
            "experiment_records": "实验记录",
            "literature": "文献",
            "figures_images": "图表与图片",
            "intermediate_results": "中间结果",
            "final_reports": "最终报告",
            "final_deliverables": "最终交付",
            "other": "其他",
        },
        "en-US": {
            "research_materials": "Research Materials",
            "raw_data": "Raw Data",
            "processed_data": "Processed Data",
            "code_scripts": "Code & Scripts",
            "experiment_records": "Experiment Records",
            "literature": "Literature",
            "figures_images": "Figures & Images",
            "intermediate_results": "Intermediate Results",
            "final_reports": "Final Reports",
            "final_deliverables": "Final Deliverables",
            "other": "Other",
        },
    }[language]

    is_daily = report_type == "daily"
    if language == "en-US":
        title_prefix = "Daily Research Report" if is_daily else "Weekly Research Report"
        title = f"{title_prefix} · {start.isoformat()}" + ("" if is_daily else f" – {end.isoformat()}")
        labels = {
            "basic": "## Basic Information",
            "period": "Period",
            "projects": "Research Projects",
            "plan": "## Planned Work",
            "actual": "## Recorded Work",
            "outcomes": "## Explicit Outcomes",
            "problems": "## Problems and Solutions",
            "unfinished": "## Unfinished Work",
            "next": "## Next Plan",
            "attachments": "## Related Attachments",
            "goals": "## Weekly Goals",
            "none": "No persisted record in this section.",
        }
    else:
        title_prefix = "科研日报" if is_daily else "科研周报"
        title = f"{title_prefix} · {start.isoformat()}" + ("" if is_daily else f" 至 {end.isoformat()}")
        labels = {
            "basic": "## 基本信息",
            "period": "周期",
            "projects": "关联科研项目",
            "plan": "## 工作计划",
            "actual": "## 实际工作记录",
            "outcomes": "## 阶段性成果",
            "problems": "## 问题与解决过程",
            "unfinished": "## 未完成事项",
            "next": "## 后续计划",
            "attachments": "## 相关附件",
            "goals": "## 本周目标",
            "none": "此部分暂无真实记录。",
        }

    lines = [f"# {title}", "", labels["basic"], ""]
    lines.extend(
        [
            f"- {labels['period']}: {start.isoformat()} – {end.isoformat()}",
            f"- {labels['projects']}: "
            + (", ".join(project.name for project in projects.values()) or "-"),
            "",
            labels["plan"],
            "",
        ]
    )
    lines.extend(_task_line(task, language) for task in tasks)
    if not tasks:
        lines.append(labels["none"])

    completed_tasks = [task for task in tasks if task.status == "completed"]
    lines.extend(["", labels["actual"], ""])
    if completed_tasks:
        lines.extend(
            f"- {task.title} · {status_labels['completed']}"
            for task in completed_tasks
        )
    for log in logs:
        duration = _format_minutes(log.duration_minutes, language)
        lines.append(
            f"- {log.log_date.isoformat()} · {log.title} · "
            f"{work_type_labels.get(log.work_type, log.work_type)} · {duration}"
        )
        if log.content:
            lines.extend(["", log.content, ""])
    if not completed_tasks and not logs:
        lines.append(labels["none"])

    explicit_outcomes = [log for log in logs if log.achievements.strip()]
    lines.extend(["", labels["outcomes"], ""])
    if explicit_outcomes:
        for log in explicit_outcomes:
            lines.append(f"### {log.title}")
            lines.append(log.achievements)
            lines.append("")
    else:
        lines.append(labels["none"])

    problem_logs = [log for log in logs if log.problems.strip() or log.solutions.strip()]
    lines.extend(["", labels["problems"], ""])
    if problem_logs:
        for log in problem_logs:
            lines.append(f"### {log.title}")
            lines.append(f"- {log.problems or '-'}")
            lines.append(f"- {log.solutions or '-'}")
            lines.append("")
    else:
        lines.append(labels["none"])

    unfinished = [
        task for task in tasks if task.status in {"todo", "in_progress", "cancelled"}
    ]
    lines.extend(["", labels["unfinished"], ""])
    lines.extend(
        f"- {task.title} · {status_labels.get(task.status, task.status)}"
        for task in unfinished
    )
    lines.extend(
        f"- {log.title}: {log.unfinished_items}"
        for log in logs
        if log.unfinished_items.strip()
    )
    if not unfinished and not any(log.unfinished_items.strip() for log in logs):
        lines.append(labels["none"])

    next_items = [log.next_plan for log in logs if log.next_plan.strip()]
    lines.extend(["", labels["next"], ""])
    if next_items:
        lines.extend(f"- {item}" for item in next_items)
    else:
        lines.append(labels["none"])

    if not is_daily:
        lines.extend(["", labels["goals"], ""])
        if goals:
            lines.extend(
                f"- {goal.title} · "
                f"{status_labels.get(goal.status, goal.status)} · "
                f"{goal.completion_note or '-'}"
                for goal in goals
            )
        else:
            lines.append(labels["none"])
        lines.extend(
            [
                "",
                "## Work Logs by Type" if language == "en-US" else "## 按工作类型记录",
                "",
            ]
        )
        grouped: dict[str, list[WorkLog]] = {}
        for log in logs:
            grouped.setdefault(log.work_type, []).append(log)
        if grouped:
            for work_type, grouped_logs in grouped.items():
                lines.append(
                    f"### {work_type_labels.get(work_type, work_type)}"
                )
                lines.extend(f"- {log.title}" for log in grouped_logs)
        else:
            lines.append(labels["none"])

    lines.extend(["", labels["attachments"], ""])
    if attachments:
        lines.extend(
            f"- {item.display_name} · "
            f"{attachment_category_labels.get(item.category, item.category)} · "
            f"{item.size_bytes} {'字节' if language == 'zh-CN' else 'bytes'}"
            for item in attachments
        )
    else:
        lines.append(labels["none"])

    return (
        title,
        "\n".join(lines).strip() + "\n",
        tasks,
        logs,
        [item.model_dump() for item in attachments],
    )


def generate_report(
    db: Session,
    *,
    report_type: Literal["daily", "weekly"],
    selected: date,
    language: Literal["zh-CN", "en-US"],
) -> WorkReport:
    start, end = _period(report_type, selected)
    title, markdown, tasks, logs, attachment_data = _report_markdown(
        db,
        report_type=report_type,
        start=start,
        end=end,
        language=language,
    )
    row = WorkReport(
        report_type=report_type,
        period_start=start,
        period_end=end,
        title=title,
        body_markdown=markdown,
        status="draft",
        generated_at=datetime.now(timezone.utc),
        source_signature=_source_signature(db, start=start, end=end),
    )
    db.add(row)
    db.flush()
    for task in tasks:
        db.execute(
            work_report_task_links.insert().values(report_id=row.id, task_id=task.id)
        )
    for log in logs:
        db.execute(
            work_report_log_links.insert().values(
                report_id=row.id, work_log_id=log.id
            )
        )
    for attachment in attachment_data:
        db.add(
            AttachmentLink(
                attachment_id=str(attachment["id"]),
                resource_type="report",
                resource_id=row.id,
            )
        )
    db.add(
        WorkReportVersion(
            report_id=row.id,
            version_number=1,
            title=row.title,
            body_markdown=row.body_markdown,
            status=row.status,
            notes=row.notes,
        )
    )
    db.flush()
    row.source_signature = _source_signature(
        db,
        start=start,
        end=end,
        report_id=row.id,
    )
    db.commit()
    return row


def _report_task_ids(db: Session, report_id: str) -> list[str]:
    return list(
        db.scalars(
            select(work_report_task_links.c.task_id).where(
                work_report_task_links.c.report_id == report_id
            )
        ).all()
    )


def _report_log_ids(db: Session, report_id: str) -> list[str]:
    return list(
        db.scalars(
            select(work_report_log_links.c.work_log_id).where(
                work_report_log_links.c.report_id == report_id
            )
        ).all()
    )


def report_to_response(db: Session, row: WorkReport):
    from app.schemas.planner import WorkReportResponse

    version_count = db.scalar(
        select(func.count(WorkReportVersion.id)).where(
            WorkReportVersion.report_id == row.id
        )
    ) or 0
    current_signature = _source_signature(
        db,
        start=row.period_start,
        end=row.period_end,
        report_id=row.id,
    )
    return WorkReportResponse(
        id=row.id,
        report_type=row.report_type,
        period_start=row.period_start,
        period_end=row.period_end,
        title=row.title,
        body_markdown=row.body_markdown,
        status=row.status,
        generated_at=row.generated_at,
        confirmed_at=row.confirmed_at,
        notes=row.notes,
        is_stale=current_signature != row.source_signature,
        version_count=int(version_count),
        source_task_ids=_report_task_ids(db, row.id),
        source_log_ids=_report_log_ids(db, row.id),
        attachments=attachments_for_resource(db, "report", [row.id]),
        created_at=row.created_at,
        updated_at=row.updated_at,
        archived_at=row.archived_at,
    )


def get_report(db: Session, report_id: str) -> WorkReport:
    row = db.get(WorkReport, report_id)
    if not row or row.archived_at is not None:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Work report not found", "code": "WORK_REPORT_NOT_FOUND"},
        )
    return row


def list_reports(
    db: Session,
    *,
    report_type: str | None = None,
    report_status: str | None = None,
    project_id: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[WorkReport], int]:
    filters = [WorkReport.archived_at.is_(None)]
    if report_type and report_type != "all":
        filters.append(WorkReport.report_type == report_type)
    if report_status and report_status != "all":
        filters.append(WorkReport.status == report_status)
    if project_id:
        task_reports = (
            select(work_report_task_links.c.report_id)
            .join(Task, Task.id == work_report_task_links.c.task_id)
            .where(Task.project_id == project_id)
        )
        log_reports = (
            select(work_report_log_links.c.report_id)
            .join(WorkLog, WorkLog.id == work_report_log_links.c.work_log_id)
            .where(WorkLog.project_id == project_id)
        )
        filters.append(
            WorkReport.id.in_(task_reports.union(log_reports))
        )
    rows = list(
        db.scalars(
            select(WorkReport)
            .where(*filters)
            .order_by(WorkReport.period_start.desc(), WorkReport.updated_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    total = db.scalar(select(func.count(WorkReport.id)).where(*filters)) or 0
    return rows, int(total)


def update_report(
    db: Session,
    report_id: str,
    payload: WorkReportUpdate,
) -> WorkReport:
    row = get_report(db, report_id)
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        return row
    if row.status == "confirmed":
        row.status = "draft"
        row.confirmed_at = None
    for field, value in changes.items():
        setattr(row, field, value)
    max_version = db.scalar(
        select(func.max(WorkReportVersion.version_number)).where(
            WorkReportVersion.report_id == row.id
        )
    ) or 0
    db.add(
        WorkReportVersion(
            report_id=row.id,
            version_number=max_version + 1,
            title=row.title,
            body_markdown=row.body_markdown,
            status=row.status,
            notes=row.notes,
        )
    )
    db.commit()
    return row


def confirm_report(db: Session, report_id: str) -> WorkReport:
    row = get_report(db, report_id)
    row.status = "confirmed"
    row.confirmed_at = datetime.now(timezone.utc)
    db.commit()
    return row


def archive_report(db: Session, report_id: str) -> None:
    db.execute(text("BEGIN IMMEDIATE"))
    row = get_report(db, report_id)
    if row.status != "draft":
        raise HTTPException(
            status_code=409,
            detail={"detail": "Only drafts can be deleted", "code": "WORK_REPORT_NOT_DRAFT"},
        )
    row.status = "archived"
    row.archived_at = datetime.now(timezone.utc)
    db.commit()


def list_report_versions(db: Session, report_id: str) -> list[WorkReportVersion]:
    get_report(db, report_id)
    return list(
        db.scalars(
            select(WorkReportVersion)
            .where(WorkReportVersion.report_id == report_id)
            .order_by(WorkReportVersion.version_number.desc())
        ).all()
    )
