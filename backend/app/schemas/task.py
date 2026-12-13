from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


TaskStatus = Literal["todo", "in_progress", "completed", "cancelled"]
TaskPriority = Literal["low", "medium", "high", "urgent"]


class TaskBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    project_id: str | None = None
    status: TaskStatus = "todo"
    priority: TaskPriority = "medium"
    start_date: date | None = None
    due_date: date | None = None
    start_time: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    end_time: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    planned_minutes: int | None = Field(default=None, ge=0, le=10080)
    actual_minutes: int | None = Field(default=None, ge=0)
    venue_source_type: str | None = Field(default=None, max_length=32)
    venue_source_id: str | None = Field(default=None, max_length=36)
    venue_source_url: str | None = Field(default=None, max_length=2000)
    tags: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("title", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, tags: list[str]) -> list[str]:
        normalized: list[str] = []
        for tag in tags:
            clean_tag = tag.strip()
            if clean_tag and clean_tag not in normalized:
                normalized.append(clean_tag[:40])
        return normalized

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.due_date and self.due_date < self.start_date:
            raise ValueError("Due date cannot be before the start date")
        if self.start_time and self.end_time and self.end_time < self.start_time:
            raise ValueError("End time cannot be before the start time")
        return self


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    project_id: str | None = None
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    start_date: date | None = None
    due_date: date | None = None
    start_time: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    end_time: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    planned_minutes: int | None = Field(default=None, ge=0, le=10080)
    actual_minutes: int | None = Field(default=None, ge=0)
    venue_source_type: str | None = Field(default=None, max_length=32)
    venue_source_id: str | None = Field(default=None, max_length=36)
    venue_source_url: str | None = Field(default=None, max_length=2000)
    tags: list[str] | None = Field(default=None, max_length=20)

    @field_validator("title", "description")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, tags: list[str] | None) -> list[str] | None:
        if tags is None:
            return None
        normalized: list[str] = []
        for tag in tags:
            clean_tag = tag.strip()
            if clean_tag and clean_tag not in normalized:
                normalized.append(clean_tag[:40])
        return normalized

    @model_validator(mode="after")
    def validate_times(self):
        if self.start_time and self.end_time and self.end_time < self.start_time:
            raise ValueError("End time cannot be before the start time")
        return self


class TaskResponse(TaskBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    completed_at: datetime | None = None
    original_due_date: date | None = None
    reschedule_count: int = 0
    reschedule_reason: str | None = None
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None
    deleted_at: datetime | None = None
    project_name: str | None = None
    project_color: str | None = None


class TaskOrderUpdate(BaseModel):
    target_id: str | None = Field(default=None, min_length=1, max_length=36)
    placement: Literal["before", "after"] = "after"
    status: TaskStatus | None = None


class TaskListResponse(BaseModel):
    items: list[TaskResponse]
    total: int
    limit: int
    offset: int


class PurgeTrashResponse(BaseModel):
    deleted_count: int


class TaskRescheduleRequest(BaseModel):
    new_date: date
    reason: str = Field(default="", max_length=2000)


class TaskHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    task_id: str
    action: str
    from_date: date | None = None
    to_date: date | None = None
    reason: str = ""
    created_at: datetime


class VenueDeadlineTaskRequest(BaseModel):
    source_type: Literal["conference", "special_issue"]
    source_id: str = Field(min_length=1, max_length=36)
    deadline_kind: str = Field(min_length=1, max_length=48)
    deadline_date: date | None = None
    source_url: str | None = Field(default=None, max_length=2000)
    project_id: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)

