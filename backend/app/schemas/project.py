from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.project import DEFAULT_PROJECT_COLOR


ProjectStatus = Literal["planning", "active", "on_hold", "completed", "archived"]
ProjectWorkingStatus = Literal["planning", "active", "on_hold", "completed"]


class ProjectBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=5000)
    category: str | None = Field(default=None, max_length=80)
    status: ProjectStatus = "planning"
    start_date: date | None = None
    deadline: date | None = None
    color: str = DEFAULT_PROJECT_COLOR
    progress: int = Field(default=0, ge=0, le=100)

    @field_validator("name", "description", "category")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized

    @field_validator("color")
    @classmethod
    def validate_color(cls, value: str) -> str:
        normalized = value.upper()
        if (
            len(normalized) != 7
            or not normalized.startswith("#")
            or any(char not in "0123456789ABCDEF" for char in normalized[1:])
        ):
            raise ValueError("Color must use the #RRGGBB format")
        return normalized

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.deadline and self.deadline < self.start_date:
            raise ValueError("Deadline cannot be before the start date")
        return self


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=5000)
    category: str | None = Field(default=None, max_length=80)
    status: ProjectStatus | None = None
    start_date: date | None = None
    deadline: date | None = None
    color: str | None = None
    progress: int | None = Field(default=None, ge=0, le=100)

    @field_validator("name", "description", "category")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("color")
    @classmethod
    def validate_color(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.upper()
        if (
            len(normalized) != 7
            or not normalized.startswith("#")
            or any(char not in "0123456789ABCDEF" for char in normalized[1:])
        ):
            raise ValueError("Color must use the #RRGGBB format")
        return normalized


class ProjectResponse(ProjectBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None
    archive_previous_status: ProjectWorkingStatus | None = None
    task_count: int = 0
    completed_task_count: int = 0


class ProjectListResponse(BaseModel):
    items: list[ProjectResponse]
    total: int
    limit: int
    offset: int


class ProjectCounts(BaseModel):
    unarchived: int
    archived: int


class ProjectArchiveRestore(BaseModel):
    status: ProjectWorkingStatus | None = None

