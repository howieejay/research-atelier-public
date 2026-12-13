"""Track recoverable deletion of projects, weekly goals, and work logs."""

from alembic import op
import sqlalchemy as sa


revision = "c15a73b812f1"
down_revision = "a2c830dd7350"
branch_labels = None
depends_on = None

TABLES = ("projects", "weekly_goals", "work_logs")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("deleted_at", sa.DateTime(), nullable=True))
        op.create_index(f"ix_{table}_deleted_at", table, ["deleted_at"])


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_index(f"ix_{table}_deleted_at", table_name=table)
        op.drop_column(table, "deleted_at")
