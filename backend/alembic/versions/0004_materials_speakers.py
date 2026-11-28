"""Event materials (links to presentations and photos) and speaker profiles.

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "materials",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("session_id", sa.Integer()),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("url", sa.String(2000), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["event_id"], ["events.id"], name="fk_materials_event_id_events", ondelete="CASCADE"
        ),
        # Deleting a session keeps its files; they become event-wide.
        sa.ForeignKeyConstraint(
            ["session_id"],
            ["sessions.id"],
            name="fk_materials_session_id_sessions",
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "kind IN ('presentation','photos','recording','document','link')",
            name=op.f("ck_materials_kind"),
        ),
    )
    op.create_index("ix_materials_event_id", "materials", ["event_id"])
    op.create_index("ix_materials_session_id", "materials", ["session_id"])

    op.create_table(
        "speakers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        # The normalized name that links a profile to the names listed on sessions.
        sa.Column("name_key", sa.String(600), nullable=False),
        sa.Column("headline", sa.String(200), nullable=False, server_default=""),
        sa.Column("bio", sa.Text(), nullable=False, server_default=""),
        sa.Column("photo_url", sa.String(2000), nullable=False, server_default=""),
        sa.Column("link_url", sa.String(2000), nullable=False, server_default=""),
        sa.ForeignKeyConstraint(
            ["event_id"], ["events.id"], name="fk_speakers_event_id_events", ondelete="CASCADE"
        ),
        sa.UniqueConstraint("event_id", "name_key", name="uq_speakers_event_id_name_key"),
    )
    op.create_index("ix_speakers_event_id", "speakers", ["event_id"])


def downgrade() -> None:
    op.drop_table("speakers")
    op.drop_table("materials")
