from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import PROJECT_ROOT, settings as app_settings
from app.db.session import get_db
from app.schemas.settings import PathInfoResponse, SettingUpdate
from app.services.settings import get_settings, set_setting


router = APIRouter()


@router.get("", response_model=dict[str, Any])
def settings_index(db: Session = Depends(get_db)) -> dict[str, Any]:
    return get_settings(db)


@router.get("/path-info", response_model=PathInfoResponse)
def settings_path_info() -> PathInfoResponse:
    database_path = app_settings.database_url.removeprefix("sqlite:///")
    return PathInfoResponse(
        database_path=database_path,
        backup_directory=str(app_settings.backup_directory),
        default_projects_root=str(PROJECT_ROOT / "data" / "workspace" / "projects"),
    )


@router.put("/{key:path}", response_model=dict[str, Any])
def settings_update(
    key: str,
    payload: SettingUpdate,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    value = set_setting(db, key, payload.value)
    return {"key": key, "value": value}

