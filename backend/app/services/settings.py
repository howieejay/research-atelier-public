import json
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SystemSetting
from app.services.audit import log_operation
from app.utils.paths import PathValidationError, validate_directory, validate_file_path


DEFAULT_SETTINGS: dict[str, Any] = {
    "general.auto_archive_completed": True,
    "general.display_name": "Researcher",
    "general.default_project_root": "",
    "appearance.theme": "light",
    "appearance.language": "zh-CN",
    "ide.vscode_path": "",
    "ide.pycharm_path": "",
    "ide.default_ide": "vscode",
}

ALLOWED_SETTING_KEYS = set(DEFAULT_SETTINGS)


def _validate_setting(key: str, value: Any) -> Any:
    if key not in ALLOWED_SETTING_KEYS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Unknown setting key", "code": "SETTING_KEY_UNKNOWN"},
        )

    if key == "general.auto_archive_completed" and not isinstance(value, bool):
        raise ValueError("Auto archive requires a boolean")

    if key in {"general.display_name"}:
        if not isinstance(value, str) or not value.strip() or len(value.strip()) > 80:
            raise ValueError("Display name must be 1-80 characters")
        return value.strip()

    if key == "general.default_project_root":
        if value in (None, ""):
            return ""
        return str(validate_directory(str(value)))

    if key == "appearance.theme":
        if value not in {"light", "dark", "system"}:
            raise ValueError("Theme must be light, dark, or system")
        return value

    if key == "appearance.language":
        if value not in {"zh-CN", "en-US"}:
            raise ValueError("Language must be zh-CN or en-US")
        return value

    if key in {"ide.vscode_path", "ide.pycharm_path"}:
        if value in (None, ""):
            return ""
        return str(validate_file_path(str(value), {".exe"}))

    if key == "ide.default_ide":
        if value not in {"vscode", "pycharm"}:
            raise ValueError("Default IDE must be vscode or pycharm")
        return value

    return value


def get_settings(db: Session) -> dict[str, Any]:
    values = dict(DEFAULT_SETTINGS)
    for row in db.scalars(select(SystemSetting)).all():
        if row.key in ALLOWED_SETTING_KEYS:
            try:
                values[row.key] = json.loads(row.value_json)
            except json.JSONDecodeError:
                continue
    return values


def set_setting(db: Session, key: str, value: Any) -> Any:
    try:
        normalized = _validate_setting(key, value)
    except (ValueError, PathValidationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "SETTING_INVALID"},
        ) from exc

    row = db.scalar(select(SystemSetting).where(SystemSetting.key == key))
    serialized = json.dumps(normalized, ensure_ascii=False)
    if row:
        row.value_json = serialized
    else:
        row = SystemSetting(key=key, value_json=serialized)
        db.add(row)
        db.flush()

    log_operation(
        db,
        action="setting.update",
        entity_type="system_setting",
        entity_id=row.id,
        summary=f"Updated setting: {key}",
    )
    db.commit()
    return normalized

