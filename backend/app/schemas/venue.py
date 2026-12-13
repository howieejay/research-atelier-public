from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


VerificationStatus = Literal[
    "pending", "verified", "source_error", "expired", "inactive"
]
DeadlineState = Literal[
    "expired", "today", "within_3_days", "within_7_days",
    "within_30_days", "later", "unconfirmed",
]
WatchEntityType = Literal["conference", "journal", "special_issue"]


def _normalize_list(values: list[str]) -> list[str]:
    normalized: list[str] = []
    for value in values:
        clean = value.strip()
        if clean and clean not in normalized:
            normalized.append(clean[:100])
    return normalized


class ConferenceBase(BaseModel):
    full_name: str = Field(min_length=1, max_length=400)
    short_name: str = Field(min_length=1, max_length=120)
    acronym: str | None = Field(default=None, max_length=40)
    description: str = Field(default="", max_length=10000)
    research_fields: list[str] = Field(default_factory=list, max_length=30)
    primary_field: str | None = Field(default=None, max_length=120)
    organizer: str | None = Field(default=None, max_length=240)
    publisher: str | None = Field(default=None, max_length=240)
    ccf_rank: str | None = Field(default=None, max_length=8)
    core_rank: str | None = Field(default=None, max_length=8)
    evaluation_other: dict = Field(default_factory=dict)
    conference_start_date: date | None = None
    conference_end_date: date | None = None
    location: str | None = Field(default=None, max_length=240)
    country: str | None = Field(default=None, max_length=120)
    official_website: str | None = None
    abstract_deadline: date | None = None
    paper_deadline: date | None = None
    supplementary_deadline: date | None = None
    deadline_type: str = Field(default="paper", max_length=32)
    submission_url: str | None = None
    notification_date: date | None = None
    camera_ready_date: date | None = None
    source_name: str = Field(default="Manual entry", max_length=120)
    source_url: str | None = None
    fetched_at: datetime | None = None
    verified_at: datetime | None = None
    verification_status: VerificationStatus = "pending"

    @field_validator(
        "full_name", "short_name", "acronym", "description", "primary_field",
        "organizer", "publisher", "ccf_rank", "core_rank", "location", "country",
        "deadline_type", "source_name",
    )
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("research_fields", "evaluation_other", mode="before")
    @classmethod
    def empty_collection(cls, value):
        return value or ([] if value is not None and isinstance(value, list) else {})

    @field_validator("research_fields")
    @classmethod
    def normalize_fields(cls, values: list[str]) -> list[str]:
        return _normalize_list(values)

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.conference_start_date
            and self.conference_end_date
            and self.conference_end_date < self.conference_start_date
        ):
            raise ValueError("Conference end date cannot be before the start date")
        return self


class ConferenceCreate(ConferenceBase):
    pass


class ConferenceUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=400)
    short_name: str | None = Field(default=None, min_length=1, max_length=120)
    acronym: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=10000)
    research_fields: list[str] | None = Field(default=None, max_length=30)
    primary_field: str | None = Field(default=None, max_length=120)
    organizer: str | None = Field(default=None, max_length=240)
    publisher: str | None = Field(default=None, max_length=240)
    ccf_rank: str | None = Field(default=None, max_length=8)
    core_rank: str | None = Field(default=None, max_length=8)
    evaluation_other: dict | None = None
    conference_start_date: date | None = None
    conference_end_date: date | None = None
    location: str | None = Field(default=None, max_length=240)
    country: str | None = Field(default=None, max_length=120)
    official_website: str | None = None
    abstract_deadline: date | None = None
    paper_deadline: date | None = None
    supplementary_deadline: date | None = None
    deadline_type: str | None = Field(default=None, max_length=32)
    submission_url: str | None = None
    notification_date: date | None = None
    camera_ready_date: date | None = None
    source_name: str | None = Field(default=None, max_length=120)
    source_url: str | None = None
    verified_at: datetime | None = None
    verification_status: VerificationStatus | None = None

    @field_validator("research_fields")
    @classmethod
    def normalize_fields(cls, values: list[str] | None) -> list[str] | None:
        return _normalize_list(values) if values is not None else None


class ConferenceResponse(ConferenceBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    external_id: str | None = None
    external_source: str | None = None
    is_managed: bool = False
    last_synced_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None
    is_watched: bool = False
    edition_count: int = 0
    edition_years: list[int] = Field(default_factory=list)
    current_edition_year: int | None = None
    conference_date_text: str | None = None
    next_deadline_at: datetime | None = None
    next_deadline_kind: str | None = None
    next_deadline_timezone: str | None = None
    days_remaining: int | None = None
    deadline_state: DeadlineState = "unconfirmed"


class JournalBase(BaseModel):
    journal_name: str = Field(min_length=1, max_length=400)
    abbreviation: str | None = Field(default=None, max_length=120)
    issn: str | None = Field(default=None, max_length=16)
    eissn: str | None = Field(default=None, max_length=16)
    publisher: str | None = Field(default=None, max_length=240)
    research_fields: list[str] = Field(default_factory=list, max_length=30)
    primary_field: str | None = Field(default=None, max_length=120)
    official_website: str | None = None
    submission_url: str | None = None
    description: str = Field(default="", max_length=10000)
    indexing: list[str] = Field(default_factory=list, max_length=20)
    jcr_quartile: str | None = Field(default=None, max_length=8)
    cas_quartile: str | None = Field(default=None, max_length=16)
    evaluation_year: int | None = Field(default=None, ge=1900, le=2200)
    evaluation_other: dict = Field(default_factory=dict)
    submission_policy: str = Field(default="continuous", max_length=32)
    source_name: str = Field(default="Manual entry", max_length=120)
    source_url: str | None = None
    fetched_at: datetime | None = None
    verified_at: datetime | None = None
    verification_status: VerificationStatus = "pending"

    @field_validator("research_fields", "indexing")
    @classmethod
    def normalize_fields(cls, values: list[str]) -> list[str]:
        return _normalize_list(values)


class JournalCreate(JournalBase):
    pass


class JournalUpdate(BaseModel):
    journal_name: str | None = Field(default=None, min_length=1, max_length=400)
    abbreviation: str | None = Field(default=None, max_length=120)
    issn: str | None = Field(default=None, max_length=16)
    eissn: str | None = Field(default=None, max_length=16)
    publisher: str | None = Field(default=None, max_length=240)
    research_fields: list[str] | None = Field(default=None, max_length=30)
    primary_field: str | None = Field(default=None, max_length=120)
    official_website: str | None = None
    submission_url: str | None = None
    description: str | None = Field(default=None, max_length=10000)
    indexing: list[str] | None = Field(default=None, max_length=20)
    jcr_quartile: str | None = Field(default=None, max_length=8)
    cas_quartile: str | None = Field(default=None, max_length=16)
    evaluation_year: int | None = Field(default=None, ge=1900, le=2200)
    evaluation_other: dict | None = None
    submission_policy: str | None = Field(default=None, max_length=32)
    source_name: str | None = Field(default=None, max_length=120)
    source_url: str | None = None
    verified_at: datetime | None = None
    verification_status: VerificationStatus | None = None

    @field_validator("research_fields", "indexing")
    @classmethod
    def normalize_fields(cls, values: list[str] | None) -> list[str] | None:
        return _normalize_list(values) if values is not None else None


class JournalResponse(JournalBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    external_id: str | None = None
    external_source: str | None = None
    is_managed: bool = False
    last_synced_at: datetime | None = None
    works_count: int | None = None
    h_index: int | None = None
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None
    is_watched: bool = False
    special_issue_count: int = 0
    evaluations: list["JournalEvaluationResponse"] = Field(default_factory=list)


class JournalRankingSystemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    system_key: str
    display_name: str
    category: str
    description: str
    supports_year: bool
    supports_subject: bool
    source_name: str | None
    source_url: str | None
    is_builtin: bool
    sort_order: int


class JournalRankingSystemCreate(BaseModel):
    system_key: str = Field(min_length=1, max_length=80)
    display_name: str = Field(min_length=1, max_length=160)
    category: str = Field(default="custom", max_length=32)
    description: str = Field(default="", max_length=5000)
    supports_year: bool = True
    supports_subject: bool = False
    source_name: str | None = Field(default=None, max_length=160)
    source_url: str | None = None
    sort_order: int = Field(default=500, ge=0, le=10000)

    @field_validator("system_key")
    @classmethod
    def normalize_key(cls, value: str) -> str:
        normalized = value.strip().lower().replace(" ", "_")
        if not normalized.replace("-", "").replace("_", "").isalnum():
            raise ValueError("System key may contain letters, numbers, hyphens, and underscores")
        return normalized


class JournalEvaluationBase(BaseModel):
    ranking_system: str = Field(min_length=1, max_length=80)
    ranking_category: str = Field(min_length=1, max_length=80)
    ranking_year: int | None = Field(default=None, ge=1900, le=2200)
    subject_category: str | None = Field(default=None, max_length=240)
    source_name: str = Field(default="Manual entry", max_length=160)
    source_url: str | None = None
    verified_at: datetime | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    verification_status: VerificationStatus = "pending"
    notes: str = Field(default="", max_length=5000)

    @field_validator(
        "ranking_system",
        "ranking_category",
        "subject_category",
        "source_name",
        "notes",
    )
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class JournalEvaluationCreate(JournalEvaluationBase):
    pass


class JournalEvaluationUpdate(BaseModel):
    ranking_system: str | None = Field(default=None, min_length=1, max_length=80)
    ranking_category: str | None = Field(default=None, min_length=1, max_length=80)
    ranking_year: int | None = Field(default=None, ge=1900, le=2200)
    subject_category: str | None = Field(default=None, max_length=240)
    source_name: str | None = Field(default=None, max_length=160)
    source_url: str | None = None
    verified_at: datetime | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    verification_status: VerificationStatus | None = None
    notes: str | None = Field(default=None, max_length=5000)


class JournalEvaluationResponse(JournalEvaluationBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    journal_id: str
    external_id: str | None = None
    is_managed: bool = False
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None


class JournalEvaluationListResponse(BaseModel):
    items: list[JournalEvaluationResponse]


class JournalFacetsResponse(BaseModel):
    publishers: list[str]
    research_fields: list[str]
    ranking_systems: list[str]
    ranking_categories: list[str]
    ranking_categories_by_system: dict[str, list[str]]
    ranking_years: list[int]


class ConferenceFacetsResponse(BaseModel):
    research_fields: list[str]
    ccf_ranks: list[str]
    years: list[int]


class SpecialIssueBase(BaseModel):
    journal_id: str
    special_issue_name: str = Field(min_length=1, max_length=400)
    description: str = Field(default="", max_length=10000)
    research_fields: list[str] = Field(default_factory=list, max_length=30)
    keywords: list[str] = Field(default_factory=list, max_length=30)
    guest_editors: list[str] = Field(default_factory=list, max_length=30)
    publisher: str | None = Field(default=None, max_length=240)
    submission_start_date: date | None = None
    submission_deadline: date | None = None
    notification_date: date | None = None
    publication_date: date | None = None
    submission_url: str | None = None
    official_source_url: str | None = None
    submission_status: str = Field(default="unconfirmed", max_length=32)
    source_name: str = Field(default="Manual entry", max_length=120)
    source_url: str | None = None
    discovered_at: datetime | None = None
    last_checked_at: datetime | None = None
    last_verified_at: datetime | None = None
    verification_status: VerificationStatus = "pending"

    @field_validator("research_fields", "keywords", "guest_editors")
    @classmethod
    def normalize_fields(cls, values: list[str]) -> list[str]:
        return _normalize_list(values)

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.submission_start_date
            and self.submission_deadline
            and self.submission_deadline < self.submission_start_date
        ):
            raise ValueError("Deadline cannot be before the submission start date")
        return self


class SpecialIssueCreate(SpecialIssueBase):
    pass


class SpecialIssueUpdate(BaseModel):
    journal_id: str | None = None
    special_issue_name: str | None = Field(default=None, min_length=1, max_length=400)
    description: str | None = Field(default=None, max_length=10000)
    research_fields: list[str] | None = Field(default=None, max_length=30)
    keywords: list[str] | None = Field(default=None, max_length=30)
    guest_editors: list[str] | None = Field(default=None, max_length=30)
    publisher: str | None = Field(default=None, max_length=240)
    submission_start_date: date | None = None
    submission_deadline: date | None = None
    notification_date: date | None = None
    publication_date: date | None = None
    submission_url: str | None = None
    official_source_url: str | None = None
    submission_status: str | None = Field(default=None, max_length=32)
    source_name: str | None = Field(default=None, max_length=120)
    source_url: str | None = None
    last_checked_at: datetime | None = None
    last_verified_at: datetime | None = None
    verification_status: VerificationStatus | None = None

    @field_validator("research_fields", "keywords", "guest_editors")
    @classmethod
    def normalize_fields(cls, values: list[str] | None) -> list[str] | None:
        return _normalize_list(values) if values is not None else None


class SpecialIssueResponse(SpecialIssueBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    external_id: str | None = None
    external_source: str | None = None
    is_managed: bool = False
    last_synced_at: datetime | None = None
    journal_name: str = ""
    journal_abbreviation: str | None = None
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None
    is_watched: bool = False
    days_remaining: int | None = None
    deadline_state: DeadlineState = "unconfirmed"


class VenueOverview(BaseModel):
    watched_conferences: int
    watched_journals: int
    upcoming_30_days: int
    expired_deadlines: int
    conference_count: int
    journal_count: int
    last_updated_at: datetime | None = None


class DeadlineItem(BaseModel):
    id: str
    entity_type: Literal["conference", "special_issue"]
    entity_id: str
    title: str
    subtitle: str
    event_type: str
    due_date: date
    due_at: datetime | None = None
    timezone_name: str | None = None
    source_url: str | None = None
    verification_status: str
    days_remaining: int
    deadline_state: DeadlineState


class VenueDeadlineResponse(BaseModel):
    items: list[DeadlineItem]


class WatchCreate(BaseModel):
    entity_type: WatchEntityType
    entity_id: str
    note: str = Field(default="", max_length=5000)
    reminder_days: int = Field(default=7, ge=0, le=365)
    reminder_enabled: bool = True
    project_id: str | None = None


class WatchUpdate(BaseModel):
    note: str | None = Field(default=None, max_length=5000)
    reminder_days: int | None = Field(default=None, ge=0, le=365)
    reminder_enabled: bool | None = None
    project_id: str | None = None


class WatchResponse(BaseModel):
    id: str
    entity_type: WatchEntityType
    entity_id: str
    title: str
    subtitle: str
    note: str
    reminder_days: int
    reminder_enabled: bool
    project_id: str | None = None
    project_name: str | None = None
    deadline: date | None = None
    verification_status: str
    source_url: str | None = None
    created_at: datetime
    updated_at: datetime


class WatchListResponse(BaseModel):
    items: list[WatchResponse]


class ProjectVenueItem(BaseModel):
    entity_type: WatchEntityType
    entity_id: str
    title: str
    subtitle: str
    deadline: date | None = None
    deadline_state: DeadlineState = "unconfirmed"
    source_url: str | None = None


class ProjectVenuesResponse(BaseModel):
    items: list[ProjectVenueItem]


class VenueSourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source_key: str
    name: str
    source_type: str
    adapter_key: str
    base_url: str | None
    enabled: bool
    configured: bool
    update_frequency: str
    interval_seconds: int
    last_attempt_at: datetime | None
    next_run_at: datetime | None
    last_success_at: datetime | None
    last_error: str | None
    last_status: str
    consecutive_failures: int
    last_item_count: int


class VenueSourceUpdate(BaseModel):
    enabled: bool | None = None
    update_frequency: str | None = Field(
        default=None, pattern="^(manual|six_hours|daily|weekly|monthly)$"
    )


class VenueUpdateLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source_id: str | None
    source_name: str
    trigger: str
    started_at: datetime
    finished_at: datetime | None
    created_count: int
    updated_count: int
    skipped_count: int
    discovered_count: int
    changed_count: int
    failed_count: int
    status: str
    error_message: str | None


class SourceSyncResult(BaseModel):
    source_key: str
    source_name: str
    status: Literal["completed", "failed", "skipped", "not_configured"]
    created: int = 0
    updated: int = 0
    skipped: int = 0
    failed: int = 0
    message: str | None = None


class RefreshResponse(BaseModel):
    status: Literal["not_configured", "completed", "partial", "failed"]
    message: str
    sources_checked: int
    discovered_count: int
    changed_count: int
    created_count: int = 0
    updated_count: int = 0
    skipped_count: int = 0
    failed_count: int = 0
    results: list[SourceSyncResult] = Field(default_factory=list)


class VenueSyncStatus(BaseModel):
    sources: list[VenueSourceResponse]
    running_source_keys: list[str]
    conference_count: int
    conference_edition_count: int
    journal_count: int
    special_issue_count: int
    last_success_at: datetime | None = None
    next_run_at: datetime | None = None


class CsvImportResponse(BaseModel):
    kind: Literal[
        "conferences",
        "journals",
        "special_issues",
        "journal_evaluations",
    ]
    created: int
    updated: int
    skipped: int


class ConferenceListResponse(BaseModel):
    items: list[ConferenceResponse]
    total: int
    limit: int
    offset: int


class JournalListResponse(BaseModel):
    items: list[JournalResponse]
    total: int
    limit: int
    offset: int


class SpecialIssueListResponse(BaseModel):
    items: list[SpecialIssueResponse]
    total: int
    limit: int
    offset: int
