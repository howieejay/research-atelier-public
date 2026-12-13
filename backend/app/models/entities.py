from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Date,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, RecordMixin, UTCDateTime, utc_now


project_literature = Table(
    "project_literature",
    Base.metadata,
    Column("project_id", ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True),
    Column(
        "literature_id",
        ForeignKey("literature.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)

project_datasets = Table(
    "project_datasets",
    Base.metadata,
    Column("project_id", ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True),
    Column("dataset_id", ForeignKey("datasets.id", ondelete="CASCADE"), primary_key=True),
)


class CalendarEvent(RecordMixin):
    __tablename__ = "calendar_events"

    title: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    starts_at: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    ends_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    all_day: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )


class Literature(RecordMixin):
    __tablename__ = "literature"

    title: Mapped[str] = mapped_column(String(400), index=True, nullable=False)
    authors: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    journal: Mapped[str | None] = mapped_column(String(240), nullable=True)
    year: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    doi: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    abstract: Mapped[str] = mapped_column(Text, default="", nullable=False)
    keywords: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    reading_status: Mapped[str] = mapped_column(
        String(24),
        default="unread",
        index=True,
        nullable=False,
    )
    pdf_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    personal_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)


class StorageLocation(RecordMixin):
    __tablename__ = "storage_locations"

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), index=True, nullable=False)
    path: Mapped[str] = mapped_column(Text, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_accessible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_checked_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )


class Dataset(RecordMixin):
    __tablename__ = "datasets"

    name: Mapped[str] = mapped_column(String(300), index=True, nullable=False)
    original_path: Mapped[str] = mapped_column(Text, nullable=False)
    format: Mapped[str] = mapped_column(String(24), index=True, nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    storage_location_id: Mapped[str | None] = mapped_column(
        ForeignKey("storage_locations.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    dimension_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    variables: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    integrity_status: Mapped[str] = mapped_column(
        String(24),
        default="unchecked",
        nullable=False,
    )
    checksum: Mapped[str | None] = mapped_column(String(128), nullable=True)


class Experiment(RecordMixin):
    __tablename__ = "experiments"

    name: Mapped[str] = mapped_column(String(240), index=True, nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        default="queued",
        index=True,
        nullable=False,
    )
    started_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )
    parameters: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    result_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)


class PythonEnvironment(RecordMixin):
    __tablename__ = "python_environments"

    name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(24), default="system", nullable=False)
    path: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    python_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    detected_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Script(RecordMixin):
    __tablename__ = "scripts"

    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    path: Mapped[str] = mapped_column(Text, nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    python_environment_id: Mapped[str | None] = mapped_column(
        ForeignKey("python_environments.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )


class Run(RecordMixin):
    __tablename__ = "runs"

    script_id: Mapped[str | None] = mapped_column(
        ForeignKey("scripts.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    python_environment_id: Mapped[str | None] = mapped_column(
        ForeignKey("python_environments.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    working_directory: Mapped[str] = mapped_column(Text, nullable=False)
    output_directory: Mapped[str | None] = mapped_column(Text, nullable=True)
    parameters: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    environment_variables_redacted: Mapped[dict] = mapped_column(
        JSON,
        default=dict,
        nullable=False,
    )
    process_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        default="queued",
        index=True,
        nullable=False,
    )
    started_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    log_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    output_files: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)


class Model(RecordMixin):
    __tablename__ = "models"

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    provider: Mapped[str] = mapped_column(String(64), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    endpoint: Mapped[str | None] = mapped_column(Text, nullable=True)
    model_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    credential_reference: Mapped[str | None] = mapped_column(String(240), nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_connected: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Note(RecordMixin):
    __tablename__ = "notes"

    note_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    research_field: Mapped[str | None] = mapped_column(String(120), nullable=True)

    title: Mapped[str] = mapped_column(String(240), index=True, nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)


class KnowledgeItem(RecordMixin):
    __tablename__ = "knowledge_items"

    title: Mapped[str] = mapped_column(String(240), index=True, nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    folder: Mapped[str | None] = mapped_column(String(160), index=True, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)


class AIConversation(RecordMixin):
    __tablename__ = "ai_conversations"

    title: Mapped[str] = mapped_column(String(240), default="New conversation")
    model_id: Mapped[str | None] = mapped_column(
        ForeignKey("models.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )


class AIMessage(RecordMixin):
    __tablename__ = "ai_messages"

    conversation_id: Mapped[str] = mapped_column(
        ForeignKey("ai_conversations.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)


class SystemSetting(RecordMixin):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    value_json: Mapped[str] = mapped_column(Text, nullable=False)


class OperationLog(RecordMixin):
    __tablename__ = "operation_logs"

    actor: Mapped[str] = mapped_column(String(80), default="local-user", nullable=False)
    action: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    entity_type: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(36), index=True, nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)

