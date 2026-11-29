"""Seed the published TECH FORWARD event for a local copy of the app."""

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Event, Room, Session, utcnow
from app.schemas.admin import EventCreate, RoomIn, SessionIn
from app.services.scheduling import local_to_utc

EVENT_NAME = "TECH FORWARD"
EVENT_SLUG = "hackhathon"
EVENT_DATE = date(2027, 5, 12)
TIMEZONE = "Europe/Prague"
DESCRIPTION = (
    "Around 200 attendees, 30 international guests and parallel breakout sessions"
)

ROOMS = [
    RoomIn(code="Catering", name=" Canteen Platz"),
    RoomIn(code="G", name="gaming"),
    RoomIn(code="L", name="Drinks"),
    RoomIn(code="R", name="Registration"),
    RoomIn(code="Relax", name="Relax"),
    RoomIn(code="SS1", name="Congress Hall"),
    RoomIn(code="SS2", name="G.0.31"),
]

SESSIONS = [
    {
        "title": "Main program",
        "description": "It will be about Main topic of the event",
        "speakers": ["Alexandra Kostelnikova"],
        "room_code": "Relax",
        "room_label": "Aurel",
        "starts": "09:00",
        "ends": "11:00",
    },
    {
        "title": "Breakout room session 1",
        "description": "It will be about session 1",
        "speakers": ["Robert Ondejka"],
        "room_code": "SS1",
        "room_label": "Congress Hall",
        "starts": "11:00",
        "ends": "12:00",
    },
    {
        "title": "Breakout room session 2",
        "description": "It will be about session 2",
        "speakers": ["Alex Gazda"],
        "room_code": "SS2",
        "room_label": "G.0.31",
        "starts": "11:00",
        "ends": "12:00",
    },
    {
        "title": "Lunch break",
        "description": "",
        "speakers": [],
        "room_code": "Catering",
        "room_label": "BCT2 Canteen Platz",
        "starts": "12:00",
        "ends": "13:00",
    },
]


async def seed_tech_forward(db: AsyncSession, owner_id: int) -> dict[str, Any]:
    existing = await db.scalar(
        select(Event).where(
            Event.name == EVENT_NAME,
            Event.starts_on == EVENT_DATE,
        )
    )
    if existing is not None:
        return {
            "event": existing,
            "already_exists": True,
            "rooms": 0,
            "sessions": 0,
        }

    event_in = EventCreate(
        name=EVENT_NAME,
        timezone=TIMEZONE,
        description=DESCRIPTION,
        starts_on=EVENT_DATE,
        ends_on=EVENT_DATE,
        venue_name=EVENT_NAME,
    )
    slug = EVENT_SLUG
    suffix = 2
    while await db.scalar(select(Event.id).where(Event.slug == slug)):
        slug = f"{EVENT_SLUG}-{suffix}"
        suffix += 1
    event = Event(
        owner_id=owner_id,
        slug=slug,
        is_published=True,
        details_pdf_key=None,
        **event_in.model_dump(),
    )
    db.add(event)
    await db.flush()

    rooms = [
        Room(event_id=event.id, floor_plan_id=None, outline=None, **room.model_dump())
        for room in ROOMS
    ]
    db.add_all(rooms)
    await db.flush()
    room_by_code = {room.code: room for room in rooms}

    sessions = []
    for spec in SESSIONS:
        session_in = SessionIn(
            title=spec["title"],
            description=spec["description"],
            speakers=spec["speakers"],
            room_id=None,
            room_label_raw=spec["room_label"],
            starts_at_local=f"{EVENT_DATE.isoformat()}T{spec['starts']}",
            ends_at_local=f"{EVENT_DATE.isoformat()}T{spec['ends']}",
        )
        room = room_by_code[spec["room_code"]]
        sessions.append(
            Session(
                event_id=event.id,
                room_id=room.id,
                room_label_raw=session_in.room_label_raw,
                title=session_in.title,
                description=session_in.description,
                speakers=session_in.speakers,
                track=session_in.track,
                starts_at=local_to_utc(session_in.starts_at_local, TIMEZONE),
                ends_at=local_to_utc(session_in.ends_at_local, TIMEZONE)
                if session_in.ends_at_local
                else None,
                link_confirmed=True,
                link_confidence=None,
                sequence=0,
                updated_at=utcnow(),
            )
        )
    db.add_all(sessions)

    return {
        "event": event,
        "already_exists": False,
        "rooms": len(rooms),
        "sessions": len(sessions),
    }
