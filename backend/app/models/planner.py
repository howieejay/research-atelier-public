from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Date,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, RecordMixin, UTCDateTime, utc_now


weekly_goal_tasks = Table(
    "weekly_goal_tasks",
    Base.metadata,
    Column(
        "goal_id",
        ForeignKey("weekly_goals.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "task_id",
        ForeignKey("tasks.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


work_log_task_links = Table(
    "work_log_task_links",
    Base.metadata,
    Column(
        "work_log_id",
        ForeignKey("work_logs.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "task_id",
        ForeignKey("tasks.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


work_log_note_links = Table(
    "work_log_note_links",
    Base.metadata,
    Column(
        "work_log_id",
        ForeignKey("work_logs.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "note_id",
        ForeignKey("notes.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


work_report_task_links = Table(
    "work_report_task_links",
    Base.metadata,
    Column(
        "report_id",
        ForeignKey("work_reports.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "task_id",
        ForeignKey("tasks.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


work_report_log_links = Table(
    "work_report_log_links",
    Base.metadata,
    Column(
        "report_id",
        ForeignKey("work_reports.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "work_log_id",
        ForeignKey("work_logs.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class WeeklyGoal(RecordMixin):
    __tablename__ = "weekly_goals"

    deleted_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), index=True, nullable=True)
    title: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    week_start: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date, index=True, nullable=True)
    priority: Mapped[str] = mapped_column(
        String(16),
        default="medium",
        index=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        default="todo",
        index=True,
        nullable=False,
    )
    completion_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )


class WorkLog(RecordMixin):
    __tablename__ = "work_logs"

    deleted_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), index=True, nullable=True)
    title: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    log_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    work_type: Mapped[str] = mapped_column(
        String(32),
        default="research",
        index=True,
        nullable=False,
    )
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    achievements: Mapped[str] = mapped_column(Text, default="", nullable=False)
    problems: Mapped[str] = mapped_column(Text, default="", nullable=False)
    solutions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    unfinished_items: Mapped[str] = mapped_column(Text, default="", nullable=False)
    next_plan: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)


class WorkTaskHistory(RecordMixin):
    __tablename__ = "work_task_history"

    task_id: Mapped[str] = mapped_column(
        ForeignKey("tasks.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    action: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    from_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    to_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    reason: Mapped[str] = mapped_column(Text, default="", nullable=False)


class WorkReport(RecordMixin):
    __tablename__ = "work_reports"

    report_type: Mapped[str] = mapped_column(
        String(16),
        index=True,
        nullable=False,
    )
    period_start: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    period_end: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), index=True, nullable=False)
    body_markdown: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(
        String(24),
        default="draft",
        index=True,
        nullable=False,
    )
    generated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        default=utc_now,
        nullable=False,
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )
    source_signature: Mapped[str] = mapped_column(String(64), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)


class WorkReportVersion(RecordMixin):
    __tablename__ = "work_report_versions"
    __table_args__ = (
        UniqueConstraint("report_id", "version_number", name="uq_report_version"),
    )

    report_id: Mapped[str] = mapped_column(
        ForeignKey("work_reports.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    body_markdown: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)


class Attachment(RecordMixin):
    __tablename__ = "attachments"

    original_filename: Mapped[str] = mapped_column(String(512), nullable=False)
    display_name: Mapped[str] = mapped_column(String(512), index=True, nullable=False)
    extension: Mapped[str] = mapped_column(String(24), index=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(
        String(160),
        default="application/octet-stream",
        nullable=False,
    )
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    category: Mapped[str] = mapped_column(
        String(40),
        default="research_materials",
        index=True,
        nullable=False,
    )
    stage: Mapped[str] = mapped_column(
        String(24),
        default="in_progress",
        index=True,
        nullable=False,
    )
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    storage_location_id: Mapped[str | None] = mapped_column(
        ForeignKey("storage_locations.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    relative_path: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24),
        default="active",
        index=True,
        nullable=False,
    )
    current_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)


class AttachmentVersion(RecordMixin):
    __tablename__ = "attachment_versions"
    __table_args__ = (
        UniqueConstraint(
            "attachment_id",
            "version_number",
            name="uq_attachment_version",
        ),
    )

    attachment_id: Mapped[str] = mapped_column(
        ForeignKey("attachments.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(512), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(180), nullable=False)
    relative_path: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(160), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    version_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        default=utc_now,
        nullable=False,
    )


class AttachmentLink(RecordMixin):
    __tablename__ = "attachment_links"
    __table_args__ = (
        UniqueConstraint(
            "attachment_id",
            "resource_type",
            "resource_id",
            name="uq_attachment_link",
        ),
    )

    attachment_id: Mapped[str] = mapped_column(
        ForeignKey("attachments.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    resource_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    resource_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
