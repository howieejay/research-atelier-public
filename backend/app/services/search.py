from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import (
    Attachment,
    Dataset,
    Experiment,
    Literature,
    Note,
    Project,
    Task,
    WorkLog,
)
from app.schemas.common import SearchResult


def search_all(db: Session, query: str, limit: int = 20) -> list[SearchResult]:
    term = f"%{query.strip()}%"
    results: list[SearchResult] = []

    for project in db.scalars(
        select(Project)
        .where(
            Project.archived_at.is_(None),
            Project.deleted_at.is_(None),
            or_(Project.name.ilike(term), Project.description.ilike(term)),
        )
        .order_by(Project.updated_at.desc())
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=project.id,
                type="project",
                title=project.name,
                subtitle=project.category or project.status.replace("_", " ").title(),
                href=f"/projects/{project.id}",
            )
        )

    for task in db.scalars(
        select(Task)
        .where(
            Task.archived_at.is_(None),
            Task.deleted_at.is_(None),
            or_(Task.title.ilike(term), Task.description.ilike(term)),
        )
        .order_by(Task.updated_at.desc())
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=task.id,
                type="task",
                title=task.title,
                subtitle=task.status.replace("_", " ").title(),
                href="/tasks",
            )
        )

    for literature in db.scalars(
        select(Literature)
        .where(
            Literature.archived_at.is_(None),
            or_(Literature.title.ilike(term), Literature.abstract.ilike(term)),
        )
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=literature.id,
                type="literature",
                title=literature.title,
                subtitle=f"Literature · {literature.year or 'Year unknown'}",
                href="/literature",
            )
        )

    for dataset in db.scalars(
        select(Dataset)
        .where(
            Dataset.archived_at.is_(None),
            Dataset.name.ilike(term),
        )
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=dataset.id,
                type="dataset",
                title=dataset.name,
                subtitle=f"Dataset · {dataset.format.upper()}",
                href="/data-library",
            )
        )

    for experiment in db.scalars(
        select(Experiment)
        .where(
            Experiment.archived_at.is_(None),
            Experiment.name.ilike(term),
        )
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=experiment.id,
                type="experiment",
                title=experiment.name,
                subtitle=f"Experiment · {experiment.status.replace('_', ' ').title()}",
                href="/ai-lab",
            )
        )

    for work_log in db.scalars(
        select(WorkLog)
        .where(
            WorkLog.archived_at.is_(None),
            WorkLog.deleted_at.is_(None),
            or_(
                WorkLog.title.ilike(term),
                WorkLog.content.ilike(term),
                WorkLog.achievements.ilike(term),
            ),
        )
        .order_by(WorkLog.log_date.desc())
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=work_log.id,
                type="work_log",
                title=work_log.title,
                subtitle=f"Work Log · {work_log.work_type.replace('_', ' ').title()}",
                href="/planner/logs",
            )
        )

    for attachment in db.scalars(
        select(Attachment)
        .where(
            Attachment.archived_at.is_(None),
            Attachment.status == "active",
            or_(
                Attachment.display_name.ilike(term),
                Attachment.description.ilike(term),
            ),
        )
        .order_by(Attachment.updated_at.desc())
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=attachment.id,
                type="attachment",
                title=attachment.display_name,
                subtitle=f"Attachment · {attachment.extension.upper() or 'Unknown'}",
                href="/attachments",
            )
        )

    for note in db.scalars(
        select(Note)
        .where(
            Note.archived_at.is_(None),
            or_(Note.title.ilike(term), Note.content.ilike(term), Note.research_field.ilike(term)),
        )
        .limit(limit)
    ).all():
        results.append(
            SearchResult(
                id=note.id,
                type="note",
                title=note.title or note.content[:100] or "Note",
                subtitle=note.research_field or "Note",
                href=f"/notes?note={note.id}",
            )
        )

    return results[:limit]

