"""Persist task order, auto-start overrides, and quick-note metadata."""

from alembic import op
import sqlalchemy as sa


revision = "a2c830dd7350"
down_revision = "9a7c2e4d1b33"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tasks", sa.Column("sort_position", sa.Integer(), nullable=True))
    op.add_column(
        "tasks",
        sa.Column("auto_start_paused", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column("notes", sa.Column("note_date", sa.Date(), nullable=True))
    op.add_column("notes", sa.Column("research_field", sa.String(120), nullable=True))


def downgrade():
    with op.batch_alter_table("notes") as batch:
        batch.drop_column("research_field")
        batch.drop_column("note_date")
    with op.batch_alter_table("tasks") as batch:
        batch.drop_column("auto_start_paused")
        batch.drop_column("sort_position")
