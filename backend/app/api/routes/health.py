from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.schemas.common import HealthResponse
from app.services.attachments import attachment_root
from app.utils.paths import is_writable_directory


router = APIRouter()


@router.get("/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    database_status = "error"
    storage_status = "error"
    try:
        db.execute(text("SELECT 1"))
        database_status = "ok"
    except Exception:
        database_status = "error"
    try:
        storage_root, _location = attachment_root(db)
        storage_status = "ok" if is_writable_directory(storage_root) else "error"
    except Exception:
        storage_status = "error"
    overall_status = (
        "ok"
        if database_status == "ok" and storage_status == "ok"
        else "degraded"
    )
    return HealthResponse(
        status=overall_status,
        database=database_status,
        storage=storage_status,
        version="0.1.0",
        app_name=settings.app_name,
    )

