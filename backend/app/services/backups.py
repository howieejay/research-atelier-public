import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy.engine import Engine

from app.core.config import settings
from app.schemas.settings import BackupResponse


def _database_path(engine: Engine) -> Path:
    database = engine.url.database
    if not database:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Database path is unavailable", "code": "BACKUP_DB_UNAVAILABLE"},
        )
    return Path(database).resolve()


def _backup_dir() -> Path:
    settings.backup_directory.mkdir(parents=True, exist_ok=True)
    return settings.backup_directory.resolve()


def _backup_response(path: Path) -> BackupResponse:
    stat = path.stat()
    created_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc)
    return BackupResponse(
        id=path.stem,
        filename=path.name,
        size_bytes=stat.st_size,
        created_at=created_at,
    )


def list_backups() -> list[BackupResponse]:
    return [
        _backup_response(path)
        for path in sorted(
            _backup_dir().glob("research-atelier-*.db"),
            key=lambda item: item.stat().st_mtime,
            reverse=True,
        )
    ]


def create_backup(engine: Engine, label: str = "manual") -> BackupResponse:
    source_path = _database_path(engine)
    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    destination = _backup_dir() / f"research-atelier-{label}-{timestamp}.db"
    with closing(sqlite3.connect(source_path)) as source, closing(
        sqlite3.connect(destination)
    ) as target:
        source.backup(target)
        target.commit()
    return _backup_response(destination)


def _resolve_backup(backup_id: str) -> Path:
    if not backup_id or any(char not in "0123456789abcdefghijklmnopqrstuvwxyz-_" for char in backup_id.lower()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid backup identifier", "code": "BACKUP_ID_INVALID"},
        )
    path = (_backup_dir() / f"{backup_id}.db").resolve()
    if path.parent != _backup_dir() or not path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Backup not found", "code": "BACKUP_NOT_FOUND"},
        )
    return path


def restore_backup(engine: Engine, backup_id: str) -> BackupResponse:
    source_path = _resolve_backup(backup_id)
    create_backup(engine, label="pre-restore")
    database_path = _database_path(engine)
    with closing(sqlite3.connect(source_path)) as source, closing(
        sqlite3.connect(database_path)
    ) as target:
        source.backup(target)
        target.commit()
    return _backup_response(source_path)

