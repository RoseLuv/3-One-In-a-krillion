import uuid
from datetime import datetime

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Event, Favorite, Room, Session
from app.services.ics import CalendarItem


async def favorited_items(
    db: AsyncSession,
    participant_id: uuid.UUID,
    *,
    starts_from: datetime | None = None,
    starts_until: datetime | None = None,
) -> list[CalendarItem]:
    """Every favorited session. Room favorites are resolved here, at query time."""
    session_ids = select(Favorite.session_id).where(
        Favorite.participant_id == participant_id, Favorite.session_id.is_not(None)
    )
    room_ids = select(Favorite.room_id).where(
        Favorite.participant_id == participant_id, Favorite.room_id.is_not(None)
    )
    query = (
        select(Session, Event, Room)
        .join(Event, Event.id == Session.event_id)
        .outerjoin(Room, Room.id == Session.room_id)
        .where(
            Event.is_published.is_(True),
            or_(Session.id.in_(session_ids), Session.room_id.in_(room_ids)),
        )
        .order_by(Session.starts_at, Session.id)
    )
    if starts_from is not None:
        query = query.where(Session.starts_at >= starts_from)
    if starts_until is not None:
        query = query.where(Session.starts_at <= starts_until)
    rows = (await db.execute(query)).all()
    return [CalendarItem(session, event, room) for session, event, room in rows]
