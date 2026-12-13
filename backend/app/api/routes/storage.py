from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.settings import (
    PathValidationRequest,
    PathValidationResponse,
    StorageLocationCreate,
    StorageLocationResponse,
    StorageLocationUpdate,
)
from app.services.storage import (
    archive_storage_location,
    create_storage_location,
    list_storage_locations,
    update_storage_location,
    validate_raw_path,
    validate_storage_location,
)
from app.utils.paths import PathValidationError, pick_directory_windows, validate_directory


router = APIRouter()


@router.get("", response_model=list[StorageLocationResponse])
def storage_index(db: Session = Depends(get_db)) -> list[StorageLocationResponse]:
    return list_storage_locations(db)


@router.post("", response_model=StorageLocationResponse, status_code=status.HTTP_201_CREATED)
def storage_create(
    payload: StorageLocationCreate,
    db: Session = Depends(get_db),
) -> StorageLocationResponse:
    return create_storage_location(db, payload)


@router.patch("/{location_id}", response_model=StorageLocationResponse)
def storage_update(
    location_id: str,
    payload: StorageLocationUpdate,
    db: Session = Depends(get_db),
) -> StorageLocationResponse:
    return update_storage_location(db, location_id, payload)


@router.delete("/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
def storage_archive(
    location_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_storage_location(db, location_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{location_id}/validate", response_model=StorageLocationResponse)
def storage_validate(
    location_id: str,
    db: Session = Depends(get_db),
) -> StorageLocationResponse:
    return validate_storage_location(db, location_id)


@router.post("/validate-path", response_model=PathValidationResponse)
def storage_validate_path(payload: PathValidationRequest) -> PathValidationResponse:
    return PathValidationResponse(**validate_raw_path(payload.path))


@router.post("/pick-directory", response_model=PathValidationResponse)
def storage_pick_directory() -> PathValidationResponse:
    try:
        selected = pick_directory_windows()
    except PathValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": str(exc), "code": "DIRECTORY_PICKER_CANCELLED"},
        ) from exc
    return PathValidationResponse(**validate_raw_path(str(selected)))

