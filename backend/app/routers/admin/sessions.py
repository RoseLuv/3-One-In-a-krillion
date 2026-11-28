from datetime import datetime

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import Db, OwnedEvent, OwnedSession
from app.models import Event, Room, Session, utcnow
from app.schemas.admin import AdminSessionOut, SessionIn, SessionPatch, admin_session
from app.services.linking import auto_link_sessions
from app.services.scheduling import LocalTimeError, apply_session_changes, local_to_utc

router = APIRouter(tags=["admin: sessions"])


def _to_utc(value: str, tz_name: str) -> datetime:
    try:
        return local_to_utc(value, tz_name)
    except LocalTimeError as exc:
        raise HTTPException(422, str(exc)) from exc


def _check_order(starts_at: datetime, ends_at: datetime | None) -> None:
    if ends_at is not None and ends_at <= starts_at:
        raise HTTPException(422, "The end time must be after the start time")


async def _room_in_event(db: AsyncSession, room_id: int | None, event_id: int) -> Room | None:
    if room_id is None:
        return None
    room = await db.get(Room, room_id)
    if room is None or room.event_id != event_id:
        raise HTTPException(422, "That room does not belong to this event")
    return room


@router.get("/events/{event_id}/sessions", response_model=list[AdminSessionOut])
async def list_sessions(event: OwnedEvent, db: Db) -> list[AdminSessionOut]:
    rows = await db.execute(
        select(Session, Room)
        .outerjoin(Room, Room.id == Session.room_id)
        .where(Session.event_id == event.id)
        .order_by(Session.starts_at, Session.title, Session.id)
    )
    return [admin_session(s, r, event.timezone) for s, r in rows.all()]


@router.post("/events/{event_id}/sessions", response_model=AdminSessionOut, status_code=201)
async def create_session(body: SessionIn, event: OwnedEvent, db: Db) -> AdminSessionOut:
    starts_at = _to_utc(body.starts_at_local, event.timezone)
    ends_at = _to_utc(body.ends_at_local, event.timezone) if body.ends_at_local else None
    _check_order(starts_at, ends_at)
    await _room_in_event(db, body.room_id, event.id)
    session = Session(
        event_id=event.id,
        starts_at=starts_at,
        ends_at=ends_at,
        link_confirmed=body.room_id is not None,  # chosen by the manager
        link_confidence=None,
        sequence=0,
        updated_at=utcnow(),
        **body.model_dump(exclude={"starts_at_local", "ends_at_local"}),
    )
    db.add(session)
    await auto_link_sessions(db, event.id)
    await db.commit()
    room = await db.get(Room, session.room_id) if session.room_id else None
    return admin_session(session, room, event.timezone)


@router.patch("/sessions/{session_id}", response_model=AdminSessionOut)
async def patch_session(body: SessionPatch, session: OwnedSession, db: Db) -> AdminSessionOut:
    event = await db.get_one(Event, session.event_id)
    changes = body.model_dump(exclude_unset=True)

    if "starts_at_local" in changes:
        changes["starts_at"] = _to_utc(changes.pop("starts_at_local"), event.timezone)
    if "ends_at_local" in changes:
        end_local = changes.pop("ends_at_local")
        changes["ends_at"] = _to_utc(end_local, event.timezone) if end_local else None
    _check_order(
        changes.get("starts_at", session.starts_at), changes.get("ends_at", session.ends_at)
    )

    if "room_id" in changes:
        await _room_in_event(db, changes["room_id"], event.id)
        # A manager choosing a room (or "no room") settles the link.
        changes.setdefault("link_confirmed", True)
        if changes["room_id"] != session.room_id:
            changes["link_confidence"] = None

    apply_session_changes(session, changes)
    await db.commit()
    room = await db.get(Room, session.room_id) if session.room_id else None
    return admin_session(session, room, event.timezone)


@router.delete("/sessions/{session_id}", status_code=204)
async def delete_session(session: OwnedSession, db: Db) -> Response:
    await db.delete(session)
    await db.commit()
    return Response(status_code=204)
