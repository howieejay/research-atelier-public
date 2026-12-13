from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class APIMessage(BaseModel):
    message: str
    code: str | None = None


class TimestampedResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database: Literal["ok", "error"]
    storage: Literal["ok", "error"]
    version: str
    app_name: str


class SearchResult(BaseModel):
    id: str
    type: Literal[
        "project",
        "task",
        "work_log",
        "attachment",
        "literature",
        "dataset",
        "experiment",
        "note",
    ]
    title: str
    subtitle: str
    href: str

