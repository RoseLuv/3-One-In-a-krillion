"""Anonymous reads. Unpublished events are indistinguishable from missing ones (404)."""

from datetime import date

from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import Db
from app.models import Event, FloorPlan, Material, Room, Session, Speaker
from app.schemas.materials import MaterialOut, SpeakerOut, material_out, speaker_out
from app.schemas.public import (
    EventDetail,
    EventSummary,
    FloorPlanOut,
    RoomDetail,
    RoomOut,
    SessionOut,
    event_summary,
    room_out,
    session_out,
)
from app.services.scheduling import day_bounds_utc

router = APIRouter(prefix="/api", tags=["public"])


async def published_event(db: AsyncSession, slug: str) -> Event:
    event = await db.scalar(
        select(Event).where(Event.slug == slug, Event.is_published.is_(True))
    )
    if event is None:
        raise HTTPException(404, "Event not found")
    return event


def _sessions_query(event_id: int):
    return (
        select(Session, Room)
        .outerjoin(Room, Room.id == Session.room_id)
        .where(Session.event_id == event_id)
        .order_by(Session.starts_at, Session.title, Session.id)
    )


@router.get("/events", response_model=list[EventSummary])
async def list_events(db: Db) -> list[EventSummary]:
    events = await db.scalars(
        select(Event)
        .where(Event.is_published.is_(True))
        .order_by(Event.starts_on.asc().nulls_last(), Event.name)
    )
    return [event_summary(e) for e in events]


@router.get("/events/{slug}", response_model=EventDetail)
async def get_event(slug: str, db: Db) -> EventDetail:
    event = await published_event(db, slug)
    ready = await db.scalar(
        select(FloorPlan.id)
        .where(FloorPlan.event_id == event.id, FloorPlan.status == "ready")
        .limit(1)
    )
    tracks = await db.scalars(
        select(Session.track)
        .where(Session.event_id == event.id, Session.track != "")
        .distinct()
        .order_by(Session.track)
    )
    return EventDetail(
        **event_summary(event).model_dump(),
        id=event.id,
        has_map=ready is not None,
        tracks=list(tracks),
    )


@router.get("/events/{slug}/rooms", response_model=list[RoomOut])
async def list_rooms(slug: str, db: Db) -> list[RoomOut]:
    event = await published_event(db, slug)
    rooms = await db.scalars(select(Room).where(Room.event_id == event.id).order_by(Room.code))
    return [room_out(r) for r in rooms]


@router.get("/events/{slug}/rooms/{code}", response_model=RoomDetail)
async def get_room(slug: str, code: str, db: Db) -> RoomDetail:
    event = await published_event(db, slug)
    room = await db.scalar(select(Room).where(Room.event_id == event.id, Room.code == code))
    if room is None:
        raise HTTPException(404, "Room not found")
    rows = await db.execute(_sessions_query(event.id).where(Session.room_id == room.id))
    return RoomDetail(
        **room_out(room).model_dump(), sessions=[session_out(s, r) for s, r in rows.all()]
    )


@router.get("/events/{slug}/sessions", response_model=list[SessionOut])
async def list_sessions(
    slug: str,
    db: Db,
    room: str | None = None,
    day: date | None = None,
    track: str | None = None,
) -> list[SessionOut]:
    event = await published_event(db, slug)
    query = _sessions_query(event.id)
    if room:
        query = query.where(Room.code == room)
    if day:
        # "Day" means a calendar day in the event's time zone.
        start, end = day_bounds_utc(day, event.timezone)
        query = query.where(Session.starts_at >= start, Session.starts_at < end)
    if track:
        query = query.where(Session.track == track)
    rows = await db.execute(query)
    return [session_out(s, r) for s, r in rows.all()]


@router.get("/events/{slug}/materials", response_model=list[MaterialOut])
async def list_materials(slug: str, db: Db) -> list[MaterialOut]:
    event = await published_event(db, slug)
    materials = await db.scalars(
        select(Material).where(Material.event_id == event.id).order_by(Material.id)
    )
    return [material_out(m) for m in materials]


@router.get("/events/{slug}/speakers", response_model=list[SpeakerOut])
async def list_speakers(slug: str, db: Db) -> list[SpeakerOut]:
    event = await published_event(db, slug)
    speakers = await db.scalars(
        select(Speaker).where(Speaker.event_id == event.id).order_by(Speaker.name)
    )
    return [speaker_out(s) for s in speakers]


@router.get("/events/{slug}/floor-plans", response_model=list[FloorPlanOut])
async def list_floor_plans(slug: str, db: Db) -> list[FloorPlanOut]:
    event = await published_event(db, slug)
    plans = await db.scalars(
        select(FloorPlan)
        .where(FloorPlan.event_id == event.id, FloorPlan.status == "ready")
        .order_by(FloorPlan.level)
    )
    return [
        FloorPlanOut(
            id=plan.id,
            level=plan.level,
            label=plan.label,
            drawing=plan.drawing,
            image_w=plan.image_w,
            image_h=plan.image_h,
            meters_per_px=float(plan.meters_per_px) if plan.meters_per_px else None,
            geometry={key: plan.geometry.get(key, []) for key in ("rooms", "walls", "doors")},
        )
        for plan in plans
        if plan.geometry
    ]
