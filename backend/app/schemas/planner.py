from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.task import TaskPriority, TaskResponse, TaskStatus


WorkType = Literal[
    "research",
    "experiment",
    "data_processing",
    "programming",
    "paper_reading",
    "writing",
    "meeting",
    "learning",
    "other",
]
GoalStatus = Literal["todo", "in_progress", "completed", "cancelled"]
ReportType = Literal["daily", "weekly"]
ReportStatus = Literal["draft", "reviewed", "confirmed", "archived"]
AttachmentCategory = Literal[
    "research_materials",
    "raw_data",
    "processed_data",
    "code_scripts",
    "experiment_records",
    "literature",
    "figures_images",
    "intermediate_results",
    "final_reports",
    "final_deliverables",
    "other",
]
AttachmentStage = Literal["initial", "in_progress", "final"]
AttachmentResourceType = Literal[
    "project",
    "task",
    "weekly_goal",
    "work_log",
    "report",
    "note",
]


def _normalize_tags(values: list[str]) -> list[str]:
    result: list[str] = []
    for value in values:
        clean = value.strip()
        if clean and clean not in result:
            result.append(clean[:40])
    return result


class AttachmentSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    original_filename: str
    display_name: str
    extension: str
    mime_type: str
    size_bytes: int
    sha256: str
    category: AttachmentCategory
    stage: AttachmentStage
    description: str
    notes: str
    project_id: str | None = None
    project_name: str | None = None
    current_version: int
    status: str
    created_at: datetime
    updated_at: datetime
    download_url: str


class AttachmentVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    attachment_id: str
    version_number: int
    original_filename: str
    mime_type: str
    size_bytes: int
    sha256: str
    version_note: str
    is_current: bool
    uploaded_at: datetime
    download_url: str


class AttachmentLinkResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    attachment_id: str
    resource_type: AttachmentResourceType
    resource_id: str
    title: str
    created_at: datetime


class AttachmentResponse(AttachmentSummary):
    versions: list[AttachmentVersionResponse] = Field(default_factory=list)
    links: list[AttachmentLinkResponse] = Field(default_factory=list)


class AttachmentListResponse(BaseModel):
    items: list[AttachmentResponse]
    total: int
    limit: int
    offset: int
    total_size_bytes: int


class AttachmentUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=512)
    category: AttachmentCategory | None = None
    stage: AttachmentStage | None = None
    description: str | None = Field(default=None, max_length=5000)
    notes: str | None = Field(default=None, max_length=10000)
    project_id: str | None = None


class AttachmentLinkCreate(BaseModel):
    resource_type: AttachmentResourceType
    resource_id: str = Field(min_length=1, max_length=36)


class AttachmentStatistics(BaseModel):
    total_count: int
    total_size_bytes: int
    by_category: dict[str, int]
    by_stage: dict[str, int]
    by_extension: dict[str, int]
    by_project: list[dict[str, str | int]]
    storage_root_kind: str
    storage_available: bool


class WeeklyGoalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    project_id: str | None = None
    week_start: date
    due_date: date | None = None
    priority: TaskPriority = "medium"
    status: GoalStatus = "todo"
    completion_note: str = Field(default="", max_length=5000)
    task_ids: list[str] = Field(default_factory=list, max_length=100)

    @field_validator("title", "description", "completion_note")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("task_ids")
    @classmethod
    def unique_task_ids(cls, values: list[str]) -> list[str]:
        return list(dict.fromkeys(values))

    @model_validator(mode="after")
    def validate_dates(self):
        if self.due_date and self.due_date < self.week_start:
            raise ValueError("Goal due date cannot precede the week start")
        return self


class WeeklyGoalUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    project_id: str | None = None
    week_start: date | None = None
    due_date: date | None = None
    priority: TaskPriority | None = None
    status: GoalStatus | None = None
    completion_note: str | None = Field(default=None, max_length=5000)
    task_ids: list[str] | None = Field(default=None, max_length=100)

    @field_validator("task_ids")
    @classmethod
    def unique_task_ids(cls, values: list[str] | None) -> list[str] | None:
        return list(dict.fromkeys(values)) if values is not None else None


class WeeklyGoalResponse(BaseModel):
    id: str
    title: str
    description: str
    project_id: str | None = None
    project_name: str | None = None
    week_start: date
    due_date: date | None = None
    priority: TaskPriority
    status: GoalStatus
    completion_note: str
    completed_at: datetime | None = None
    task_ids: list[str]
    task_count: int
    completed_task_count: int
    progress_percent: int
    attachments: list[AttachmentSummary] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class WorkLogCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    log_date: date
    content: str = Field(default="", max_length=50000)
    work_type: WorkType = "research"
    project_id: str | None = None
    duration_minutes: int | None = Field(default=None, ge=0, le=10080)
    achievements: str = Field(default="", max_length=20000)
    problems: str = Field(default="", max_length=20000)
    solutions: str = Field(default="", max_length=20000)
    unfinished_items: str = Field(default="", max_length=20000)
    next_plan: str = Field(default="", max_length=20000)
    task_ids: list[str] = Field(default_factory=list, max_length=100)
    note_ids: list[str] = Field(default_factory=list, max_length=100)
    tags: list[str] = Field(default_factory=list, max_length=20)

    @field_validator(
        "title",
        "content",
        "achievements",
        "problems",
        "solutions",
        "unfinished_items",
        "next_plan",
    )
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("task_ids", "note_ids")
    @classmethod
    def unique_ids(cls, values: list[str]) -> list[str]:
        return list(dict.fromkeys(values))

    @field_validator("tags")
    @classmethod
    def normalize_log_tags(cls, values: list[str]) -> list[str]:
        return _normalize_tags(values)


class WorkLogUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    log_date: date | None = None
    content: str | None = Field(default=None, max_length=50000)
    work_type: WorkType | None = None
    project_id: str | None = None
    duration_minutes: int | None = Field(default=None, ge=0, le=10080)
    achievements: str | None = Field(default=None, max_length=20000)
    problems: str | None = Field(default=None, max_length=20000)
    solutions: str | None = Field(default=None, max_length=20000)
    unfinished_items: str | None = Field(default=None, max_length=20000)
    next_plan: str | None = Field(default=None, max_length=20000)
    task_ids: list[str] | None = Field(default=None, max_length=100)
    note_ids: list[str] | None = Field(default=None, max_length=100)
    tags: list[str] | None = Field(default=None, max_length=20)

    @field_validator("task_ids", "note_ids")
    @classmethod
    def unique_ids(cls, values: list[str] | None) -> list[str] | None:
        return list(dict.fromkeys(values)) if values is not None else None

    @field_validator("tags")
    @classmethod
    def normalize_log_tags(cls, values: list[str] | None) -> list[str] | None:
        return _normalize_tags(values) if values is not None else None


class WorkLogResponse(BaseModel):
    id: str
    title: str
    log_date: date
    content: str
    work_type: WorkType
    project_id: str | None = None
    project_name: str | None = None
    duration_minutes: int | None = None
    achievements: str
    problems: str
    solutions: str
    unfinished_items: str
    next_plan: str
    task_ids: list[str]
    note_ids: list[str]
    tags: list[str]
    tasks: list[dict[str, str]] = Field(default_factory=list)
    attachments: list[AttachmentSummary] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class WorkLogCounts(BaseModel):
    active: int
    archived: int


class WorkLogListResponse(BaseModel):
    items: list[WorkLogResponse]
    total: int
    limit: int
    offset: int


class DailyPlannerResponse(BaseModel):
    date: date
    tasks: list[TaskResponse]
    logs: list[WorkLogResponse]
    summary: dict[str, int | float | None]


class WeeklyPlannerResponse(BaseModel):
    week_start: date
    week_end: date
    goals: list[WeeklyGoalResponse]
    tasks: list[TaskResponse]
    logs: list[WorkLogResponse]


class PlannerOverviewResponse(BaseModel):
    date: date
    week_start: date
    today_summary: dict[str, int | float | None]
    week_summary: dict[str, int | float]
    focus_tasks: list[TaskResponse]
    upcoming_tasks: list[TaskResponse]
    recent_logs: list[WorkLogResponse]
    recent_reports: list["WorkReportResponse"]
    recent_attachments: list[AttachmentSummary]


class ReportGenerateDaily(BaseModel):
    date: date
    language: Literal["zh-CN", "en-US"] = "zh-CN"


class ReportGenerateWeekly(BaseModel):
    week_start: date | None = None
    language: Literal["zh-CN", "en-US"] = "zh-CN"


class WorkReportUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    body_markdown: str | None = Field(default=None, max_length=200000)
    notes: str | None = Field(default=None, max_length=20000)


class WorkReportVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    report_id: str
    version_number: int
    title: str
    body_markdown: str
    status: ReportStatus
    notes: str
    created_at: datetime


class WorkReportResponse(BaseModel):
    id: str
    report_type: ReportType
    period_start: date
    period_end: date
    title: str
    body_markdown: str
    status: ReportStatus
    generated_at: datetime
    confirmed_at: datetime | None = None
    notes: str
    is_stale: bool
    version_count: int
    source_task_ids: list[str]
    source_log_ids: list[str]
    attachments: list[AttachmentSummary]
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class WorkReportListResponse(BaseModel):
    items: list[WorkReportResponse]
    total: int
    limit: int
    offset: int


class AnalyticsOverview(BaseModel):
    task_total: int
    task_completed: int
    task_incomplete: int
    task_overdue: int
    task_completion_rate: float
    priority_distribution: dict[str, int]
    work_log_count: int
    recorded_minutes: int


class ResearchHeatmapPoint(BaseModel):
    date: date
    tasks_completed: int
    work_logs: int
    notes: int


class AnalyticsTrendPoint(BaseModel):
    period: str
    tasks_completed: int
    logs_created: int
    recorded_minutes: int


class AnalyticsProjectItem(BaseModel):
    project_id: str | None = None
    project_name: str
    task_count: int
    completed_task_count: int
    work_log_count: int
    recorded_minutes: int
    attachment_count: int


class AnalyticsAttachmentItem(BaseModel):
    total_count: int
    total_size_bytes: int
    by_category: dict[str, int]
    by_stage: dict[str, int]
    by_extension: dict[str, int]


WorkReportResponse.model_rebuild()
PlannerOverviewResponse.model_rebuild()
