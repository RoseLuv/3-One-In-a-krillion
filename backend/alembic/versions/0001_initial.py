"""Initial schema.

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _timestamp(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def _text_column(name: str, length: int) -> sa.Column:
    return sa.Column(name, sa.String(length), nullable=False, server_default="")


def _fk(column: str, target: str, ondelete: str, nullable: bool = False, type_=None) -> sa.Column:
    return sa.Column(
        column,
        type_ or sa.Integer(),
        sa.ForeignKey(f"{target}.id", ondelete=ondelete),
        nullable=nullable,
    )


def upgrade() -> None:
    op.create_table(
        "managers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"),
        _timestamp("created_at"),
        sa.UniqueConstraint("email", name="uq_managers_email"),
    )

    op.create_table(
        "events",
        sa.Column("id", sa.Integer(), primary_key=True),
        _fk("owner_id", "managers", "CASCADE"),
        sa.Column("slug", sa.String(120), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("timezone", sa.Text(), nullable=False),
        sa.Column("starts_on", sa.Date()),
        sa.Column("ends_on", sa.Date()),
        _text_column("venue_name", 200),
        _text_column("venue_address", 500),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("details_pdf_key", sa.Text()),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.UniqueConstraint("slug", name="uq_events_slug"),
    )
    op.create_index("ix_events_owner_id", "events", ["owner_id"])

    op.create_table(
        "floor_plans",
        sa.Column("id", sa.Integer(), primary_key=True),
        _fk("event_id", "events", "CASCADE"),
        sa.Column("level", sa.Integer(), nullable=False, server_default="0"),
        _text_column("label", 100),
        sa.Column("source_key", sa.Text(), nullable=False),
        sa.Column("image_key", sa.Text(), nullable=False),
        sa.Column("image_w", sa.Integer(), nullable=False),
        sa.Column("image_h", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="uploaded"),
        sa.Column("geometry", postgresql.JSONB()),
        sa.Column("meters_per_px", sa.Numeric()),
        _timestamp("created_at"),
        sa.UniqueConstraint("event_id", "level", name="uq_floor_plans_event_id_level"),
        sa.CheckConstraint(
            "status IN ('uploaded','tagging','building','ready','failed')",
            name=op.f("ck_floor_plans_status"),
        ),
    )
    op.create_index("ix_floor_plans_event_id", "floor_plans", ["event_id"])

    op.create_table(
        "rooms",
        sa.Column("id", sa.Integer(), primary_key=True),
        _fk("event_id", "events", "CASCADE"),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        _text_column("location_text", 500),
        _fk("floor_plan_id", "floor_plans", "SET NULL", nullable=True),
        sa.Column("outline", postgresql.JSONB()),
        sa.Column("capacity", sa.Integer()),
        sa.UniqueConstraint(
            "event_id",
            "code",
            name="uq_rooms_event_id_code",
            deferrable=True,
            initially="DEFERRED",
        ),
    )
    op.create_index("ix_rooms_event_id", "rooms", ["event_id"])
    op.create_index("ix_rooms_floor_plan_id", "rooms", ["floor_plan_id"])

    op.create_table(
        "sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        _fk("event_id", "events", "CASCADE"),
        _fk("room_id", "rooms", "SET NULL", nullable=True),
        _text_column("room_label_raw", 300),
        sa.Column("title", sa.String(500), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("speakers", postgresql.JSONB(), nullable=False, server_default="[]"),
        _text_column("track", 100),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True)),
        sa.Column("link_confidence", sa.Numeric()),
        sa.Column("link_confirmed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("sequence", sa.Integer(), nullable=False, server_default="0"),
        _timestamp("updated_at"),
        sa.CheckConstraint(
            "ends_at IS NULL OR ends_at > starts_at", name=op.f("ck_sessions_time_order")
        ),
    )
    op.create_index("ix_sessions_event_id", "sessions", ["event_id"])
    op.create_index("ix_sessions_room_id", "sessions", ["room_id"])
    op.create_index("ix_sessions_starts_at", "sessions", ["starts_at"])

    op.create_table(
        "ai_jobs",
        sa.Column("id", sa.Integer(), primary_key=True),
        _fk("event_id", "events", "CASCADE"),
        _fk("floor_plan_id", "floor_plans", "SET NULL", nullable=True),
        sa.Column("task", sa.String(50), nullable=False),
        sa.Column("prompt_version", sa.String(50), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="queued"),
        sa.Column("request", postgresql.JSONB(), nullable=False),
        sa.Column("output", postgresql.JSONB()),
        sa.Column("error_code", sa.String(50)),
        sa.Column("error_detail", sa.Text()),
        sa.Column("provider", sa.String(100)),
        sa.Column("model", sa.String(100)),
        sa.Column("usage", postgresql.JSONB()),
        _fk("created_by", "managers", "CASCADE"),
        _timestamp("created_at"),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "status IN ('queued','running','succeeded','failed')", name=op.f("ck_ai_jobs_status")
        ),
    )
    op.create_index("ix_ai_jobs_event_id", "ai_jobs", ["event_id"])
    op.create_index("ix_ai_jobs_floor_plan_id", "ai_jobs", ["floor_plan_id"])

    op.create_table(
        "participants",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("notify_minutes_before", sa.Integer(), nullable=False, server_default="10"),
        _timestamp("created_at"),
        _timestamp("last_seen_at"),
        sa.UniqueConstraint("token_hash", name="uq_participants_token_hash"),
    )

    op.create_table(
        "favorites",
        sa.Column("id", sa.Integer(), primary_key=True),
        _fk("participant_id", "participants", "CASCADE", type_=sa.Uuid()),
        _fk("event_id", "events", "CASCADE"),
        _fk("session_id", "sessions", "CASCADE", nullable=True),
        _fk("room_id", "rooms", "CASCADE", nullable=True),
        _timestamp("created_at"),
        sa.CheckConstraint(
            "(session_id IS NULL) <> (room_id IS NULL)", name=op.f("ck_favorites_one_target")
        ),
        sa.UniqueConstraint(
            "participant_id", "session_id", name="uq_favorites_participant_id_session_id"
        ),
        sa.UniqueConstraint(
            "participant_id", "room_id", name="uq_favorites_participant_id_room_id"
        ),
    )
    op.create_index("ix_favorites_participant_id", "favorites", ["participant_id"])
    op.create_index("ix_favorites_event_id", "favorites", ["event_id"])


def downgrade() -> None:
    for table in (
        "favorites",
        "participants",
        "ai_jobs",
        "sessions",
        "rooms",
        "floor_plans",
        "events",
        "managers",
    ):
        op.drop_table(table)
