"""Room icons (what a room is for: food, toilets, lecture hall…).

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("icon", sa.String(20)))


def downgrade() -> None:
    op.drop_column("rooms", "icon")
