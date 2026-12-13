from sqlalchemy.orm import Session

from app.models import OperationLog


def log_operation(
    db: Session,
    *,
    action: str,
    entity_type: str,
    entity_id: str | None,
    summary: str,
) -> None:
    db.add(
        OperationLog(
            actor="local-user",
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            summary=summary[:500],
        )
    )

