from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


StorageKind = Literal[
    "projects",
    "literature",
    "datasets",
    "experiments",
    "notes",
    "backups",
    "attachments",
]


class SettingUpdate(BaseModel):
    value: Any


class StorageLocationBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: StorageKind
    path: str = Field(min_length=1, max_length=2000)
    is_default: bool = False

    @field_validator("name", "path")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class StorageLocationCreate(StorageLocationBase):
    pass


class StorageLocationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    path: str | None = Field(default=None, min_length=1, max_length=2000)
    is_default: bool | None = None

    @field_validator("name", "path")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class StorageLocationResponse(StorageLocationBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    is_accessible: bool
    last_checked_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class PathValidationRequest(BaseModel):
    path: str = Field(min_length=1, max_length=2000)


class PathValidationResponse(BaseModel):
    path: str
    valid: bool
    writable: bool
    message: str


class PathInfoResponse(BaseModel):
    database_path: str
    backup_directory: str
    default_projects_root: str


class PythonEnvironmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: Literal["system", "conda", "venv"] = "system"
    path: str = Field(min_length=1, max_length=2000)
    is_default: bool = False

    @field_validator("name", "path")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class PythonEnvironmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    kind: Literal["system", "conda", "venv"] | None = None
    path: str | None = Field(default=None, min_length=1, max_length=2000)
    is_default: bool | None = None


class PythonEnvironmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    kind: str
    path: str
    python_version: str | None = None
    detected_at: datetime | None = None
    is_default: bool
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class DetectPythonRequest(BaseModel):
    path: str = Field(min_length=1, max_length=2000)


class DetectPythonResponse(BaseModel):
    path: str
    version: str
    executable: str


class BackupResponse(BaseModel):
    id: str
    filename: str
    size_bytes: int
    created_at: datetime


class RestoreRequest(BaseModel):
    confirm: bool = False

    @model_validator(mode="after")
    def require_confirmation(self):
        if not self.confirm:
            raise ValueError("Restore requires explicit confirmation")
        return self


class OperationLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    actor: str
    action: str
    entity_type: str
    entity_id: str | None = None
    summary: str
    created_at: datetime

