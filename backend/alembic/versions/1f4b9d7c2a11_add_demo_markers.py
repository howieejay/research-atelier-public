"""add demo markers

Revision ID: 1f4b9d7c2a11
Revises: e6a1ec421b76
Create Date: 2026-11-10 16:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "1f4b9d7c2a11"
down_revision: Union[str, Sequence[str], None] = "e6a1ec421b76"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "projects",
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "tasks",
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("tasks", "is_demo")
    op.drop_column("projects", "is_demo")
