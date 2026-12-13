from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import RecordMixin, UTCDateTime


LOCAL_OWNER = "local-user"


class Conference(RecordMixin):
    __tablename__ = "conferences"

    owner_key: Mapped[str] = mapped_column(
        String(80), default=LOCAL_OWNER, index=True, nullable=False
    )
    external_id: Mapped[str | None] = mapped_column(
        String(120), unique=True, index=True, nullable=True
    )
    external_source: Mapped[str | None] = mapped_column(
        String(64), index=True, nullable=True
    )
    is_managed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    user_edited_fields: Mapped[list[str]] = mapped_column(
        JSON, default=list, nullable=False
    )
    last_synced_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    full_name: Mapped[str] = mapped_column(String(400), index=True, nullable=False)
    short_name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    acronym: Mapped[str | None] = mapped_column(String(40), index=True, nullable=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    research_fields: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    primary_field: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    organizer: Mapped[str | None] = mapped_column(String(240), nullable=True)
    publisher: Mapped[str | None] = mapped_column(String(240), nullable=True)
    ccf_rank: Mapped[str | None] = mapped_column(String(8), index=True, nullable=True)
    core_rank: Mapped[str | None] = mapped_column(String(8), nullable=True)
    evaluation_other: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    conference_start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    conference_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    location: Mapped[str | None] = mapped_column(String(240), nullable=True)
    country: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    official_website: Mapped[str | None] = mapped_column(Text, nullable=True)
    abstract_deadline: Mapped[date | None] = mapped_column(Date, index=True, nullable=True)
    paper_deadline: Mapped[date | None] = mapped_column(Date, index=True, nullable=True)
    supplementary_deadline: Mapped[date | None] = mapped_column(Date, index=True, nullable=True)
    deadline_type: Mapped[str] = mapped_column(
        String(32), default="paper", nullable=False
    )
    submission_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    notification_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    camera_ready_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    source_name: Mapped[str] = mapped_column(
        String(120), default="Manual entry", nullable=False
    )
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    fetched_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32), default="pending", index=True, nullable=False
    )


class ConferenceEdition(RecordMixin):
    __tablename__ = "conference_editions"

    conference_id: Mapped[str] = mapped_column(
        ForeignKey("conferences.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    external_id: Mapped[str] = mapped_column(
        String(120), unique=True, index=True, nullable=False
    )
    year: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    official_website: Mapped[str | None] = mapped_column(Text, nullable=True)
    conference_date_text: Mapped[str | None] = mapped_column(String(240), nullable=True)
    place: Mapped[str | None] = mapped_column(String(240), nullable=True)
    timezone_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    abstract_deadline_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), index=True, nullable=True
    )
    paper_deadline_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), index=True, nullable=True
    )
    rebuttal_deadline_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True
    )
    decision_deadline_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True
    )
    timeline: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    fetched_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32), default="pending", nullable=False
    )


class Journal(RecordMixin):
    __tablename__ = "journals"

    owner_key: Mapped[str] = mapped_column(
        String(80), default=LOCAL_OWNER, index=True, nullable=False
    )
    external_id: Mapped[str | None] = mapped_column(
        String(160), unique=True, index=True, nullable=True
    )
    external_source: Mapped[str | None] = mapped_column(
        String(64), index=True, nullable=True
    )
    is_managed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    user_edited_fields: Mapped[list[str]] = mapped_column(
        JSON, default=list, nullable=False
    )
    last_synced_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    journal_name: Mapped[str] = mapped_column(String(400), index=True, nullable=False)
    abbreviation: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    issn: Mapped[str | None] = mapped_column(String(16), index=True, nullable=True)
    eissn: Mapped[str | None] = mapped_column(String(16), nullable=True)
    publisher: Mapped[str | None] = mapped_column(String(240), index=True, nullable=True)
    research_fields: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    primary_field: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    official_website: Mapped[str | None] = mapped_column(Text, nullable=True)
    submission_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    indexing: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    jcr_quartile: Mapped[str | None] = mapped_column(String(8), nullable=True)
    cas_quartile: Mapped[str | None] = mapped_column(String(16), nullable=True)
    evaluation_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    evaluation_other: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    works_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    h_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    submission_policy: Mapped[str] = mapped_column(
        String(32), default="continuous", nullable=False
    )
    source_name: Mapped[str] = mapped_column(
        String(120), default="Manual entry", nullable=False
    )
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    fetched_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32), default="pending", index=True, nullable=False
    )


class JournalRankingSystem(RecordMixin):
    __tablename__ = "journal_ranking_systems"

    system_key: Mapped[str] = mapped_column(
        String(80), unique=True, index=True, nullable=False
    )
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    supports_year: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    supports_subject: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_builtin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=100, nullable=False)


class JournalEvaluation(RecordMixin):
    __tablename__ = "journal_evaluations"

    journal_id: Mapped[str] = mapped_column(
        ForeignKey("journals.id", ondelete="CASCADE"), index=True, nullable=False
    )
    external_id: Mapped[str | None] = mapped_column(
        String(200), unique=True, index=True, nullable=True
    )
    ranking_system: Mapped[str] = mapped_column(
        String(80), index=True, nullable=False
    )
    ranking_category: Mapped[str] = mapped_column(
        String(80), index=True, nullable=False
    )
    ranking_year: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    subject_category: Mapped[str | None] = mapped_column(
        String(240), index=True, nullable=True
    )
    source_name: Mapped[str] = mapped_column(
        String(160), default="Manual entry", nullable=False
    )
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32), default="pending", index=True, nullable=False
    )
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_managed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    user_edited_fields: Mapped[list[str]] = mapped_column(
        JSON, default=list, nullable=False
    )


class SpecialIssue(RecordMixin):
    __tablename__ = "special_issues"
    __table_args__ = (
        UniqueConstraint(
            "journal_id",
            "special_issue_name",
            "official_source_url",
            name="uq_special_issue_identity",
        ),
    )

    journal_id: Mapped[str] = mapped_column(
        ForeignKey("journals.id", ondelete="CASCADE"), index=True, nullable=False
    )
    external_id: Mapped[str | None] = mapped_column(
        String(160), unique=True, index=True, nullable=True
    )
    external_source: Mapped[str | None] = mapped_column(
        String(64), index=True, nullable=True
    )
    is_managed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    user_edited_fields: Mapped[list[str]] = mapped_column(
        JSON, default=list, nullable=False
    )
    last_synced_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    special_issue_name: Mapped[str] = mapped_column(String(400), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    research_fields: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    keywords: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    guest_editors: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    publisher: Mapped[str | None] = mapped_column(String(240), nullable=True)
    submission_start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    submission_deadline: Mapped[date | None] = mapped_column(Date, index=True, nullable=True)
    notification_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    publication_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    submission_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    official_source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    submission_status: Mapped[str] = mapped_column(
        String(32), default="unconfirmed", index=True, nullable=False
    )
    source_name: Mapped[str] = mapped_column(
        String(120), default="Manual entry", nullable=False
    )
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    discovered_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    last_checked_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    last_verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32), default="pending", index=True, nullable=False
    )


class VenueDeadline(RecordMixin):
    __tablename__ = "venue_deadlines"

    entity_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    entity_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    due_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    deadline_time: Mapped[str | None] = mapped_column(String(16), nullable=True)
    timezone_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32), default="pending", nullable=False
    )


class VenueSource(RecordMixin):
    __tablename__ = "venue_sources"

    source_key: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    adapter_key: Mapped[str] = mapped_column(String(80), nullable=False)
    base_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    configured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    update_frequency: Mapped[str] = mapped_column(
        String(32), default="manual", nullable=False
    )
    interval_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_attempt_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    next_run_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), index=True, nullable=True
    )
    last_success_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_status: Mapped[str] = mapped_column(
        String(32), default="idle", index=True, nullable=False
    )
    consecutive_failures: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    last_item_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class VenueWatch(RecordMixin):
    __tablename__ = "venue_watchlist"
    __table_args__ = (
        UniqueConstraint(
            "owner_key", "entity_type", "entity_id", name="uq_venue_watch_identity"
        ),
    )

    owner_key: Mapped[str] = mapped_column(
        String(80), default=LOCAL_OWNER, index=True, nullable=False
    )
    entity_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    entity_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    reminder_days: Mapped[int] = mapped_column(Integer, default=7, nullable=False)
    reminder_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True
    )


class VenueProjectLink(RecordMixin):
    __tablename__ = "venue_project_links"
    __table_args__ = (
        UniqueConstraint(
            "project_id", "entity_type", "entity_id", name="uq_venue_project_link"
        ),
    )

    project_id: Mapped[str] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    entity_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    entity_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)


class SpecialIssueUpdateHistory(RecordMixin):
    __tablename__ = "special_issue_update_history"

    special_issue_id: Mapped[str] = mapped_column(
        ForeignKey("special_issues.id", ondelete="CASCADE"), index=True, nullable=False
    )
    field_name: Mapped[str] = mapped_column(String(80), nullable=False)
    old_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    checked_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)


class VenueUpdateLog(RecordMixin):
    __tablename__ = "venue_update_logs"

    source_id: Mapped[str | None] = mapped_column(
        ForeignKey("venue_sources.id", ondelete="SET NULL"), index=True, nullable=True
    )
    source_name: Mapped[str] = mapped_column(String(160), nullable=False)
    trigger: Mapped[str] = mapped_column(String(32), default="manual", nullable=False)
    started_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    created_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skipped_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    discovered_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    changed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)


class VenueUpdateSetting(RecordMixin):
    __tablename__ = "venue_update_settings"

    key: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    value_json: Mapped[str] = mapped_column(Text, nullable=False)
