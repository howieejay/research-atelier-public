"""Save the project status before archiving."""

from alembic import op
import sqlalchemy as sa

revision = "e903b6a140ad"
down_revision = "c15a73b812f1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("projects", sa.Column("archive_previous_status", sa.String(24), nullable=True))


def downgrade() -> None:
    op.drop_column("projects", "archive_previous_status")
