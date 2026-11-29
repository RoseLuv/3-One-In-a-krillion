from datetime import date, datetime
from typing import Any

from pydantic import BaseModel

from app.models import Event, Room, Session


class EventSummary(BaseModel):
    slug: str
    name: str
    description: str
    timezone: str
    starts_on: date | None
    ends_on: date | None
    venue_name: str
    venue_address: str


class EventDetail(EventSummary):
    id: int
    has_map: bool
    tracks: list[str]


class RoomOut(BaseModel):
    id: int
    code: str
    name: str
    location_text: str
    capacity: int | None
    layout: dict[str, Any] | None = None  # interior, see app/schemas/layout.py
    # Manager-chosen "#rrggbb" for the map, or NULL for the default colour.
    color: str | None = None
    # What the room is for (food, wc, lecture…), shown as an icon; NULL for none.
    icon: str | None = None


class SessionOut(BaseModel):
    id: int
    room_id: int | None
    room_code: str | None
    room_name: str | None
    room_label_raw: str
    title: str
    description: str
    speakers: list[str]
    track: str
    starts_at: datetime
    ends_at: datetime | None


class RoomDetail(RoomOut):
    sessions: list[SessionOut]


class FloorPlanOut(BaseModel):
    id: int
    level: int
    label: str
    drawing: dict[str, Any] | None  # shown instead of the uploaded plan, which is private
    image_w: int
    image_h: int
    meters_per_px: float | None
    geometry: dict[str, Any]  # rooms, walls, doors


def event_summary(event: Event) -> EventSummary:
    return EventSummary.model_validate(event, from_attributes=True)


def room_out(room: Room) -> RoomOut:
    return RoomOut.model_validate(room, from_attributes=True)


def session_fields(session: Session, room: Room | None) -> dict[str, Any]:
    return {
        "id": session.id,
        "room_id": session.room_id,
        "room_code": room.code if room else None,
        "room_name": room.name if room else None,
        "room_label_raw": session.room_label_raw,
        "title": session.title,
        "description": session.description,
        "speakers": session.speakers,
        "track": session.track,
        "starts_at": session.starts_at,
        "ends_at": session.ends_at,
    }


def session_out(session: Session, room: Room | None) -> SessionOut:
    return SessionOut(**session_fields(session, room))
