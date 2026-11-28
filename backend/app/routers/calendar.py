from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select

from app.config import get_settings
from app.deps import Db, find_participant
from app.models import Event, Room, Session
from app.services.favorites import favorited_items
from app.services.ics import CalendarItem, build_calendar

router = APIRouter(prefix="/api", tags=["calendar"])


def _ics_response(body: bytes, filename: str, disposition: str) -> Response:
    return Response(
        body,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": f'{disposition}; filename="{filename}"',
            "Cache-Control": "no-cache",
        },
    )


@router.get("/sessions/{session_id}.ics")
async def session_ics(session_id: int, db: Db) -> Response:
    row = (
        await db.execute(
            select(Session, Event, Room)
            .join(Event, Event.id == Session.event_id)
            .outerjoin(Room, Room.id == Session.room_id)
            .where(Session.id == session_id, Event.is_published.is_(True))
        )
    ).first()
    if row is None:
        raise HTTPException(404, "Session not found")
    item = CalendarItem(*row)
    body = build_calendar([item], get_settings(), name=item.event.name)
    return _ics_response(body, f"session-{session_id}.ics", "attachment")


@router.get("/calendar/{token}.ics")
async def personal_feed(token: str, db: Db) -> Response:
    """The token is in the path because calendar apps cannot send headers."""
    participant = await find_participant(db, token)
    if participant is None:
        raise HTTPException(404, "Calendar not found")
    items = await favorited_items(db, participant.id)
    body = build_calendar(
        items,
        get_settings(),
        name="My event favorites",
        alarm_minutes=participant.notify_minutes_before,
    )
    return _ics_response(body, "favorites.ics", "inline")
