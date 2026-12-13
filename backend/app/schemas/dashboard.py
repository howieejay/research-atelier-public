from datetime import date

from pydantic import BaseModel

from app.schemas.common import SearchResult
from app.schemas.project import ProjectResponse
from app.schemas.task import TaskResponse


class DashboardSummary(BaseModel):
    active_projects: int
    pending_tasks: int
    literature_count: int
    experiment_count: int
    completed_tasks: int
    due_today_count: int
    recent_literature_count: int
    running_experiment_count: int


class ActivityPoint(BaseModel):
    date: date
    project_created: int
    task_completed: int
    literature_added: int
    experiment_started: int


class RecentExperiment(BaseModel):
    id: str
    name: str
    project_name: str | None = None
    status: str
    started_at: str | None = None
    updated_at: str


class RecentLiterature(BaseModel):
    id: str
    title: str
    authors: list[str]
    journal: str | None = None
    year: int | None = None
    reading_status: str
    updated_at: str


class RecentDataset(BaseModel):
    id: str
    name: str
    format: str
    updated_at: str


class DashboardResponse(BaseModel):
    summary: DashboardSummary
    recent_projects: list[ProjectResponse]
    today_tasks: list[TaskResponse]
    upcoming_deadlines: list[TaskResponse]
    recent_experiments: list[RecentExperiment]
    recent_literature: list[RecentLiterature]
    recent_datasets: list[RecentDataset]
    activity: list[ActivityPoint]
    has_activity: bool


class SearchResponse(BaseModel):
    items: list[SearchResult]

