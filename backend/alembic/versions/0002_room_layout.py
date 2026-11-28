"""Room interiors (stage, seating, tables).

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("layout", postgresql.JSONB()))


def downgrade() -> None:
    op.drop_column("rooms", "layout")
