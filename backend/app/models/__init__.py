"""SQLAlchemy models.

There are deliberately no ORM relationships: lazy loading does not work with the
async session, so every join is written explicitly where it is needed.
"""

import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


def _created_at() -> Mapped[datetime]:
    return mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now(), nullable=False
    )


class Manager(Base):
    __tablename__ = "managers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    # Bumped on logout, which invalidates every token issued before it.
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = _created_at()


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("managers.id", ondelete="CASCADE"), index=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    timezone: Mapped[str] = mapped_column(Text)  # IANA name
    starts_on: Mapped[date | None] = mapped_column(Date)
    ends_on: Mapped[date | None] = mapped_column(Date)
    venue_name: Mapped[str] = mapped_column(String(200), default="", server_default="")
    venue_address: Mapped[str] = mapped_column(String(500), default="", server_default="")
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    details_pdf_key: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _created_at()


class FloorPlan(Base):
    __tablename__ = "floor_plans"
    __table_args__ = (
        UniqueConstraint("event_id", "level"),
        CheckConstraint(
            "status IN ('uploaded','tagging','building','ready','failed')", name="status"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    level: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    label: Mapped[str] = mapped_column(String(100), default="", server_default="")
    source_key: Mapped[str] = mapped_column(Text)
    image_key: Mapped[str] = mapped_column(Text)
    image_w: Mapped[int] = mapped_column(Integer)
    image_h: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="uploaded", server_default="uploaded")
    # Validated build output only. NULL unless status is 'ready'.
    geometry: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    meters_per_px: Mapped[Decimal | None] = mapped_column(Numeric)
    # The manager's own drawing, shown instead of the upload; see app/schemas/drawing.py.
    drawing: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    created_at: Mapped[datetime] = _created_at()


class Room(Base):
    __tablename__ = "rooms"
    # Deferred so that one bulk save may swap two codes.
    __table_args__ = (
        UniqueConstraint("event_id", "code", deferrable=True, initially="DEFERRED"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(Text)  # set by the manager; the join key
    name: Mapped[str] = mapped_column(String(200))
    location_text: Mapped[str] = mapped_column(String(500), default="", server_default="")
    floor_plan_id: Mapped[int | None] = mapped_column(
        ForeignKey("floor_plans.id", ondelete="SET NULL"), index=True
    )
    # Manager-drawn polygon, normalized to 0..1 of the plan image.
    outline: Mapped[list[list[float]] | None] = mapped_column(JSONB(none_as_null=True))
    capacity: Mapped[int | None] = mapped_column(Integer)
    # Interior (stage, seating, tables) in metres; see app/schemas/layout.py.
    layout: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    # Appearance only: "#rrggbb" chosen by the manager, or NULL for the default colour.
    color: Mapped[str | None] = mapped_column(String(7))
    # What the room is for, one of app.schemas.admin.ROOM_ICONS, or NULL for none.
    icon: Mapped[str | None] = mapped_column(String(20))


class Session(Base):
    """A scheduled talk or slot (not a database session)."""

    __tablename__ = "sessions"
    __table_args__ = (
        CheckConstraint("ends_at IS NULL OR ends_at > starts_at", name="time_order"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    room_id: Mapped[int | None] = mapped_column(
        ForeignKey("rooms.id", ondelete="SET NULL"), index=True
    )
    room_label_raw: Mapped[str] = mapped_column(String(300), default="", server_default="")
    title: Mapped[str] = mapped_column(String(500))
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    speakers: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    track: Mapped[str] = mapped_column(String(100), default="", server_default="")
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    # NULL when the end time is unknown. It is never guessed.
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    link_confidence: Mapped[Decimal | None] = mapped_column(Numeric)
    link_confirmed: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    # iCalendar SEQUENCE and LAST-MODIFIED.
    sequence: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    updated_at: Mapped[datetime] = _created_at()


class Material(Base):
    """A link to a presentation, photo album, recording or other file of an event."""

    __tablename__ = "materials"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('presentation','photos','recording','document','link')", name="kind"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    # NULL for material that belongs to the whole event.
    session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    url: Mapped[str] = mapped_column(String(2000))
    created_at: Mapped[datetime] = _created_at()


class Speaker(Base):
    """An optional profile for a name listed in `Session.speakers`."""

    __tablename__ = "speakers"
    __table_args__ = (UniqueConstraint("event_id", "name_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    name_key: Mapped[str] = mapped_column(String(600))  # see schemas/materials.py
    headline: Mapped[str] = mapped_column(String(200), default="", server_default="")
    bio: Mapped[str] = mapped_column(Text, default="", server_default="")
    photo_url: Mapped[str] = mapped_column(String(2000), default="", server_default="")
    link_url: Mapped[str] = mapped_column(String(2000), default="", server_default="")


class AIJob(Base):
    __tablename__ = "ai_jobs"
    __table_args__ = (
        CheckConstraint("status IN ('queued','running','succeeded','failed')", name="status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    floor_plan_id: Mapped[int | None] = mapped_column(
        ForeignKey("floor_plans.id", ondelete="SET NULL"), index=True
    )
    task: Mapped[str] = mapped_column(String(50))
    prompt_version: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(20), default="queued", server_default="queued")
    request: Mapped[dict[str, Any]] = mapped_column(JSONB)  # envelope; no file bytes
    output: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))
    error_code: Mapped[str | None] = mapped_column(String(50))
    error_detail: Mapped[str | None] = mapped_column(Text)
    provider: Mapped[str | None] = mapped_column(String(100))
    model: Mapped[str | None] = mapped_column(String(100))
    usage: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    created_by: Mapped[int] = mapped_column(ForeignKey("managers.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = _created_at()
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Participant(Base):
    __tablename__ = "participants"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    notify_minutes_before: Mapped[int] = mapped_column(Integer, default=10, server_default="10")
    created_at: Mapped[datetime] = _created_at()
    last_seen_at: Mapped[datetime] = _created_at()


class Favorite(Base):
    __tablename__ = "favorites"
    __table_args__ = (
        CheckConstraint("(session_id IS NULL) <> (room_id IS NULL)", name="one_target"),
        UniqueConstraint("participant_id", "session_id"),
        UniqueConstraint("participant_id", "room_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    participant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("participants.id", ondelete="CASCADE"), index=True
    )
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    session_id: Mapped[int | None] = mapped_column(ForeignKey("sessions.id", ondelete="CASCADE"))
    room_id: Mapped[int | None] = mapped_column(ForeignKey("rooms.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = _created_at()
