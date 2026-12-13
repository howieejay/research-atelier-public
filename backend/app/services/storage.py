from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import StorageLocation
from app.schemas.settings import (
    StorageLocationCreate,
    StorageLocationResponse,
    StorageLocationUpdate,
)
from app.services.audit import log_operation
from app.utils.paths import (
    PathValidationError,
    is_writable_directory,
    validate_directory,
)


def _validate_location_path(raw_path: str) -> Path:
    try:
        return validate_directory(raw_path)
    except PathValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "STORAGE_PATH_INVALID"},
        ) from exc


def _clear_other_defaults(db: Session, kind: str, exclude_id: str | None = None) -> None:
    rows = db.scalars(
        select(StorageLocation).where(
            StorageLocation.kind == kind,
            StorageLocation.archived_at.is_(None),
        )
    ).all()
    for row in rows:
        if row.id != exclude_id:
            row.is_default = False


def list_storage_locations(db: Session) -> list[StorageLocationResponse]:
    rows = db.scalars(
        select(StorageLocation)
        .where(StorageLocation.archived_at.is_(None))
        .order_by(StorageLocation.kind.asc(), StorageLocation.created_at.asc())
    ).all()
    return [StorageLocationResponse.model_validate(row) for row in rows]


def create_storage_location(
    db: Session,
    payload: StorageLocationCreate,
) -> StorageLocationResponse:
    resolved = _validate_location_path(payload.path)
    duplicate = db.scalar(
        select(StorageLocation).where(
            StorageLocation.kind == payload.kind,
            StorageLocation.path == str(resolved),
            StorageLocation.archived_at.is_(None),
        )
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "This folder is already registered", "code": "STORAGE_DUPLICATE"},
        )

    if payload.is_default:
        _clear_other_defaults(db, payload.kind)
    location = StorageLocation(
        name=payload.name,
        kind=payload.kind,
        path=str(resolved),
        is_default=payload.is_default,
        is_accessible=True,
        last_checked_at=datetime.now(timezone.utc),
    )
    db.add(location)
    db.flush()
    log_operation(
        db,
        action="storage.create",
        entity_type="storage_location",
        entity_id=location.id,
        summary=f"Registered {payload.kind} storage: {payload.name}",
    )
    db.commit()
    db.refresh(location)
    return StorageLocationResponse.model_validate(location)


def update_storage_location(
    db: Session,
    location_id: str,
    payload: StorageLocationUpdate,
) -> StorageLocationResponse:
    location = db.get(StorageLocation, location_id)
    if not location or location.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Storage location not found", "code": "STORAGE_NOT_FOUND"},
        )

    changes = payload.model_dump(exclude_unset=True)
    if "path" in changes and changes["path"]:
        changes["path"] = str(_validate_location_path(changes["path"]))
    if changes.get("is_default"):
        _clear_other_defaults(db, location.kind, exclude_id=location.id)
    for field, value in changes.items():
        setattr(location, field, value)
    location.is_accessible = Path(location.path).is_dir()
    location.last_checked_at = datetime.now(timezone.utc)

    log_operation(
        db,
        action="storage.update",
        entity_type="storage_location",
        entity_id=location.id,
        summary=f"Updated storage: {location.name}",
    )
    db.commit()
    db.refresh(location)
    return StorageLocationResponse.model_validate(location)


def archive_storage_location(db: Session, location_id: str) -> None:
    location = db.get(StorageLocation, location_id)
    if not location or location.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Storage location not found", "code": "STORAGE_NOT_FOUND"},
        )
    location.archived_at = datetime.now(timezone.utc)
    location.is_default = False
    log_operation(
        db,
        action="storage.archive",
        entity_type="storage_location",
        entity_id=location.id,
        summary=f"Removed storage registration: {location.name}",
    )
    db.commit()


def validate_storage_location(
    db: Session,
    location_id: str,
) -> StorageLocationResponse:
    location = db.get(StorageLocation, location_id)
    if not location or location.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Storage location not found", "code": "STORAGE_NOT_FOUND"},
        )
    resolved = _validate_location_path(location.path)
    location.path = str(resolved)
    location.is_accessible = True
    location.last_checked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(location)
    return StorageLocationResponse.model_validate(location)


def validate_raw_path(raw_path: str) -> dict[str, object]:
    resolved = _validate_location_path(raw_path)
    return {
        "path": str(resolved),
        "valid": True,
        "writable": is_writable_directory(resolved),
        "message": "Directory is available",
    }

