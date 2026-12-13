from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import OperationLog
from app.schemas.settings import BackupResponse, RestoreRequest
from app.services.audit import log_operation
from app.services.backups import create_backup, list_backups, restore_backup


router = APIRouter()


@router.get("", response_model=list[BackupResponse])
def backups_index() -> list[BackupResponse]:
    return list_backups()


@router.post("", response_model=BackupResponse, status_code=status.HTTP_201_CREATED)
def backups_create(db: Session = Depends(get_db)) -> BackupResponse:
    engine = db.get_bind()
    backup = create_backup(engine, label="manual")
    log_operation(
        db,
        action="backup.create",
        entity_type="backup",
        entity_id=backup.id,
        summary=f"Created database backup: {backup.filename}",
    )
    db.commit()
    return backup


@router.post("/{backup_id}/restore", response_model=BackupResponse)
def backups_restore(
    backup_id: str,
    payload: RestoreRequest,
    db: Session = Depends(get_db),
) -> BackupResponse:
    engine = db.get_bind()
    restored = restore_backup(engine, backup_id)
    db.rollback()
    db.add(
        OperationLog(
            actor="local-user",
            action="backup.restore",
            entity_type="backup",
            entity_id=restored.id,
            summary=f"Restored database backup: {restored.filename}",
        )
    )
    db.commit()
    return restored

