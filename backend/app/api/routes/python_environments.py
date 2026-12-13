from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.settings import (
    DetectPythonRequest,
    DetectPythonResponse,
    PythonEnvironmentCreate,
    PythonEnvironmentResponse,
    PythonEnvironmentUpdate,
)
from app.services.python_environments import (
    archive_python_environment,
    create_python_environment,
    detect_python,
    list_python_environments,
    update_python_environment,
)


router = APIRouter()


@router.get("", response_model=list[PythonEnvironmentResponse])
def python_environments_index(
    db: Session = Depends(get_db),
) -> list[PythonEnvironmentResponse]:
    return list_python_environments(db)


@router.post(
    "",
    response_model=PythonEnvironmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def python_environments_create(
    payload: PythonEnvironmentCreate,
    db: Session = Depends(get_db),
) -> PythonEnvironmentResponse:
    return create_python_environment(db, payload)


@router.patch("/{environment_id}", response_model=PythonEnvironmentResponse)
def python_environments_update(
    environment_id: str,
    payload: PythonEnvironmentUpdate,
    db: Session = Depends(get_db),
) -> PythonEnvironmentResponse:
    return update_python_environment(db, environment_id, payload)


@router.delete("/{environment_id}", status_code=status.HTTP_204_NO_CONTENT)
def python_environments_archive(
    environment_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_python_environment(db, environment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/detect", response_model=DetectPythonResponse)
def python_environments_detect(payload: DetectPythonRequest) -> DetectPythonResponse:
    return detect_python(payload.path)

