from typing import Literal

from pydantic import BaseModel, Field, field_validator


DemoLanguage = Literal["zh-CN", "en-US"]
DemoTaskStatus = Literal["todo", "in_progress", "completed"]
DemoTaskPriority = Literal["low", "medium", "high"]


class DemoProjectInput(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=1000)
    category: str = Field(default="", max_length=80)

    @field_validator("name", "description", "category")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class DemoTaskInput(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=1000)
    status: DemoTaskStatus = "todo"
    priority: DemoTaskPriority = "medium"
    due_in_days: int = Field(default=0, ge=0, le=7)
    tags: list[str] = Field(default_factory=list, max_length=8)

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


class DemoDataCreate(BaseModel):
    language: DemoLanguage = "zh-CN"
    project: DemoProjectInput
    tasks: list[DemoTaskInput] = Field(min_length=1, max_length=8)


class DemoDataStatus(BaseModel):
    state: Literal["uninitialized", "skipped", "seeded", "cleared"]
    can_bootstrap: bool
    can_create: bool
    demo_project_count: int
    demo_task_count: int
    user_project_count: int
    user_task_count: int


class DemoDataResponse(BaseModel):
    state: Literal["seeded"]
    project_id: str
    task_ids: list[str]
