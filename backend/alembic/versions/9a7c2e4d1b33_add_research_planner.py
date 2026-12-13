"""add research planner and attachments

Revision ID: 9a7c2e4d1b33
Revises: 35d3bdbd6201
Create Date: 2026-11-12
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.db.base import UTCDateTime


revision: str = "9a7c2e4d1b33"
down_revision: str | None = "35d3bdbd6201"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(sa.Column("start_time", sa.String(5), nullable=True))
        batch_op.add_column(sa.Column("end_time", sa.String(5), nullable=True))
        batch_op.add_column(sa.Column("planned_minutes", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("actual_minutes", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("original_due_date", sa.Date(), nullable=True))
        batch_op.add_column(
            sa.Column("reschedule_count", sa.Integer(), nullable=False, server_default="0")
        )
        batch_op.add_column(sa.Column("reschedule_reason", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("venue_source_type", sa.String(32), nullable=True))
        batch_op.add_column(sa.Column("venue_source_id", sa.String(36), nullable=True))
        batch_op.add_column(sa.Column("venue_source_url", sa.Text(), nullable=True))
        batch_op.create_index("ix_tasks_venue_source_id", ["venue_source_id"], unique=False)

    op.create_table(
        "weekly_goals",
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("project_id", sa.String(36), nullable=True),
        sa.Column("week_start", sa.Date(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("priority", sa.String(16), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("completion_note", sa.Text(), nullable=False),
        sa.Column("completed_at", UTCDateTime(), nullable=True),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_weekly_goals_title", "weekly_goals", ["title"])
    op.create_index("ix_weekly_goals_project_id", "weekly_goals", ["project_id"])
    op.create_index("ix_weekly_goals_week_start", "weekly_goals", ["week_start"])
    op.create_index("ix_weekly_goals_due_date", "weekly_goals", ["due_date"])
    op.create_index("ix_weekly_goals_priority", "weekly_goals", ["priority"])
    op.create_index("ix_weekly_goals_status", "weekly_goals", ["status"])

    op.create_table(
        "weekly_goal_tasks",
        sa.Column("goal_id", sa.String(36), nullable=False),
        sa.Column("task_id", sa.String(36), nullable=False),
        sa.ForeignKeyConstraint(["goal_id"], ["weekly_goals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("goal_id", "task_id"),
    )

    op.create_table(
        "work_logs",
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("log_date", sa.Date(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("work_type", sa.String(32), nullable=False),
        sa.Column("project_id", sa.String(36), nullable=True),
        sa.Column("duration_minutes", sa.Integer(), nullable=True),
        sa.Column("achievements", sa.Text(), nullable=False),
        sa.Column("problems", sa.Text(), nullable=False),
        sa.Column("solutions", sa.Text(), nullable=False),
        sa.Column("unfinished_items", sa.Text(), nullable=False),
        sa.Column("next_plan", sa.Text(), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_work_logs_title", "work_logs", ["title"])
    op.create_index("ix_work_logs_log_date", "work_logs", ["log_date"])
    op.create_index("ix_work_logs_work_type", "work_logs", ["work_type"])
    op.create_index("ix_work_logs_project_id", "work_logs", ["project_id"])

    op.create_table(
        "work_log_task_links",
        sa.Column("work_log_id", sa.String(36), nullable=False),
        sa.Column("task_id", sa.String(36), nullable=False),
        sa.ForeignKeyConstraint(["work_log_id"], ["work_logs.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("work_log_id", "task_id"),
    )

    op.create_table(
        "work_log_note_links",
        sa.Column("work_log_id", sa.String(36), nullable=False),
        sa.Column("note_id", sa.String(36), nullable=False),
        sa.ForeignKeyConstraint(["work_log_id"], ["work_logs.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["note_id"], ["notes.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("work_log_id", "note_id"),
    )

    op.create_table(
        "work_task_history",
        sa.Column("task_id", sa.String(36), nullable=False),
        sa.Column("action", sa.String(40), nullable=False),
        sa.Column("from_date", sa.Date(), nullable=True),
        sa.Column("to_date", sa.Date(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_work_task_history_task_id", "work_task_history", ["task_id"])
    op.create_index("ix_work_task_history_action", "work_task_history", ["action"])

    op.create_table(
        "work_reports",
        sa.Column("report_type", sa.String(16), nullable=False),
        sa.Column("period_start", sa.Date(), nullable=False),
        sa.Column("period_end", sa.Date(), nullable=False),
        sa.Column("title", sa.String(240), nullable=False),
        sa.Column("body_markdown", sa.Text(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("generated_at", UTCDateTime(), nullable=False),
        sa.Column("confirmed_at", UTCDateTime(), nullable=True),
        sa.Column("source_signature", sa.String(64), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_work_reports_report_type", "work_reports", ["report_type"])
    op.create_index("ix_work_reports_period_start", "work_reports", ["period_start"])
    op.create_index("ix_work_reports_period_end", "work_reports", ["period_end"])
    op.create_index("ix_work_reports_title", "work_reports", ["title"])
    op.create_index("ix_work_reports_status", "work_reports", ["status"])

    op.create_table(
        "work_report_versions",
        sa.Column("report_id", sa.String(36), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(240), nullable=False),
        sa.Column("body_markdown", sa.Text(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["report_id"], ["work_reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("report_id", "version_number", name="uq_report_version"),
    )
    op.create_index("ix_work_report_versions_report_id", "work_report_versions", ["report_id"])

    op.create_table(
        "work_report_task_links",
        sa.Column("report_id", sa.String(36), nullable=False),
        sa.Column("task_id", sa.String(36), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["work_reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("report_id", "task_id"),
    )

    op.create_table(
        "work_report_log_links",
        sa.Column("report_id", sa.String(36), nullable=False),
        sa.Column("work_log_id", sa.String(36), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["work_reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["work_log_id"], ["work_logs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("report_id", "work_log_id"),
    )

    op.create_table(
        "attachments",
        sa.Column("original_filename", sa.String(512), nullable=False),
        sa.Column("display_name", sa.String(512), nullable=False),
        sa.Column("extension", sa.String(24), nullable=False),
        sa.Column("mime_type", sa.String(160), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("stage", sa.String(24), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("project_id", sa.String(36), nullable=True),
        sa.Column("storage_location_id", sa.String(36), nullable=True),
        sa.Column("relative_path", sa.Text(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("current_version", sa.Integer(), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["storage_location_id"], ["storage_locations.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_attachments_display_name", "attachments", ["display_name"])
    op.create_index("ix_attachments_extension", "attachments", ["extension"])
    op.create_index("ix_attachments_sha256", "attachments", ["sha256"])
    op.create_index("ix_attachments_category", "attachments", ["category"])
    op.create_index("ix_attachments_stage", "attachments", ["stage"])
    op.create_index("ix_attachments_project_id", "attachments", ["project_id"])
    op.create_index("ix_attachments_storage_location_id", "attachments", ["storage_location_id"])
    op.create_index("ix_attachments_status", "attachments", ["status"])

    op.create_table(
        "attachment_versions",
        sa.Column("attachment_id", sa.String(36), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("original_filename", sa.String(512), nullable=False),
        sa.Column("stored_filename", sa.String(180), nullable=False),
        sa.Column("relative_path", sa.Text(), nullable=False),
        sa.Column("mime_type", sa.String(160), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("version_note", sa.Text(), nullable=False),
        sa.Column("is_current", sa.Boolean(), nullable=False),
        sa.Column("uploaded_at", UTCDateTime(), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["attachment_id"], ["attachments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("attachment_id", "version_number", name="uq_attachment_version"),
    )
    op.create_index("ix_attachment_versions_attachment_id", "attachment_versions", ["attachment_id"])

    op.create_table(
        "attachment_links",
        sa.Column("attachment_id", sa.String(36), nullable=False),
        sa.Column("resource_type", sa.String(32), nullable=False),
        sa.Column("resource_id", sa.String(36), nullable=False),
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.Column("archived_at", UTCDateTime(), nullable=True),
        sa.ForeignKeyConstraint(["attachment_id"], ["attachments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "attachment_id",
            "resource_type",
            "resource_id",
            name="uq_attachment_link",
        ),
    )
    op.create_index("ix_attachment_links_attachment_id", "attachment_links", ["attachment_id"])
    op.create_index("ix_attachment_links_resource_type", "attachment_links", ["resource_type"])
    op.create_index("ix_attachment_links_resource_id", "attachment_links", ["resource_id"])


def downgrade() -> None:
    op.drop_table("attachment_links")
    op.drop_table("attachment_versions")
    op.drop_table("attachments")
    op.drop_table("work_report_log_links")
    op.drop_table("work_report_task_links")
    op.drop_table("work_report_versions")
    op.drop_table("work_reports")
    op.drop_table("work_task_history")
    op.drop_table("work_log_note_links")
    op.drop_table("work_log_task_links")
    op.drop_table("work_logs")
    op.drop_table("weekly_goal_tasks")
    op.drop_table("weekly_goals")
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_index("ix_tasks_venue_source_id")
        batch_op.drop_column("venue_source_url")
        batch_op.drop_column("venue_source_id")
        batch_op.drop_column("venue_source_type")
        batch_op.drop_column("reschedule_reason")
        batch_op.drop_column("reschedule_count")
        batch_op.drop_column("original_due_date")
        batch_op.drop_column("actual_minutes")
        batch_op.drop_column("planned_minutes")
        batch_op.drop_column("end_time")
        batch_op.drop_column("start_time")
