import json
import subprocess
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import PythonEnvironment
from app.schemas.settings import (
    DetectPythonResponse,
    PythonEnvironmentCreate,
    PythonEnvironmentResponse,
    PythonEnvironmentUpdate,
)
from app.services.audit import log_operation
from app.utils.paths import PathValidationError, validate_file_path


def _interpreter_path(raw_path: str):
    try:
        return validate_file_path(raw_path, {".exe"})
    except PathValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "PYTHON_PATH_INVALID"},
        ) from exc


def detect_python(raw_path: str) -> DetectPythonResponse:
    executable = _interpreter_path(raw_path)
    script = (
        "import json, sys; "
        "print(json.dumps({'version': sys.version.split()[0], 'executable': sys.executable}))"
    )
    try:
        result = subprocess.run(
            [str(executable), "-c", script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=15,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Interpreter could not be started", "code": "PYTHON_START_FAILED"},
        ) from exc
    if result.returncode != 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Interpreter check failed", "code": "PYTHON_CHECK_FAILED"},
        )
    try:
        data = json.loads(result.stdout.strip())
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Interpreter returned an invalid response", "code": "PYTHON_OUTPUT_INVALID"},
        ) from exc
    return DetectPythonResponse(
        path=str(executable),
        version=str(data["version"]),
        executable=str(data["executable"]),
    )


def _clear_defaults(db: Session, exclude_id: str | None = None) -> None:
    for row in db.scalars(
        select(PythonEnvironment).where(PythonEnvironment.archived_at.is_(None))
    ).all():
        if row.id != exclude_id:
            row.is_default = False


def list_python_environments(db: Session) -> list[PythonEnvironmentResponse]:
    rows = db.scalars(
        select(PythonEnvironment)
        .where(PythonEnvironment.archived_at.is_(None))
        .order_by(PythonEnvironment.is_default.desc(), PythonEnvironment.name.asc())
    ).all()
    return [PythonEnvironmentResponse.model_validate(row) for row in rows]


def create_python_environment(
    db: Session,
    payload: PythonEnvironmentCreate,
) -> PythonEnvironmentResponse:
    detection = detect_python(payload.path)
    duplicate = db.scalar(
        select(PythonEnvironment).where(
            PythonEnvironment.path == detection.executable,
            PythonEnvironment.archived_at.is_(None),
        )
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "Interpreter is already registered", "code": "PYTHON_DUPLICATE"},
        )
    if payload.is_default:
        _clear_defaults(db)
    environment = PythonEnvironment(
        name=payload.name,
        kind=payload.kind,
        path=detection.executable,
        python_version=detection.version,
        detected_at=datetime.now(timezone.utc),
        is_default=payload.is_default,
    )
    db.add(environment)
    db.flush()
    log_operation(
        db,
        action="python_environment.create",
        entity_type="python_environment",
        entity_id=environment.id,
        summary=f"Registered Python environment: {environment.name} ({detection.version})",
    )
    db.commit()
    db.refresh(environment)
    return PythonEnvironmentResponse.model_validate(environment)


def update_python_environment(
    db: Session,
    environment_id: str,
    payload: PythonEnvironmentUpdate,
) -> PythonEnvironmentResponse:
    environment = db.get(PythonEnvironment, environment_id)
    if not environment or environment.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Python environment not found", "code": "PYTHON_NOT_FOUND"},
        )
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("path"):
        detection = detect_python(changes["path"])
        changes["path"] = detection.executable
        changes["python_version"] = detection.version
        changes["detected_at"] = datetime.now(timezone.utc)
    if changes.get("is_default"):
        _clear_defaults(db, environment.id)
    for field, value in changes.items():
        setattr(environment, field, value)
    log_operation(
        db,
        action="python_environment.update",
        entity_type="python_environment",
        entity_id=environment.id,
        summary=f"Updated Python environment: {environment.name}",
    )
    db.commit()
    db.refresh(environment)
    return PythonEnvironmentResponse.model_validate(environment)


def archive_python_environment(db: Session, environment_id: str) -> None:
    environment = db.get(PythonEnvironment, environment_id)
    if not environment or environment.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Python environment not found", "code": "PYTHON_NOT_FOUND"},
        )
    environment.archived_at = datetime.now(timezone.utc)
    environment.is_default = False
    log_operation(
        db,
        action="python_environment.archive",
        entity_type="python_environment",
        entity_id=environment.id,
        summary=f"Removed Python environment: {environment.name}",
    )
    db.commit()

