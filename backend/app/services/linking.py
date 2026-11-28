"""Linking sessions to rooms. Rooms are only ever matched here, never created."""

import re
import unicodedata
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Room, Session
from app.services.scheduling import touch


def normalize_label(label: str) -> str:
    decomposed = unicodedata.normalize("NFKD", label)
    without_accents = "".join(c for c in decomposed if not unicodedata.combining(c))
    return re.sub(r"[\W_]+", "", without_accents.casefold())


def match_room(label: str, rooms: Sequence[Room]) -> Room | None:
    """Exact match on normalized code, then name. Ambiguous matches return None."""
    wanted = normalize_label(label)
    if not wanted:
        return None
    for attribute in ("code", "name"):
        matches = [r for r in rooms if normalize_label(getattr(r, attribute)) == wanted]
        if matches:
            return matches[0] if len(matches) == 1 else None
    return None


async def auto_link_sessions(db: AsyncSession, event_id: int) -> int:
    """Link unlinked, unconfirmed sessions whose written room label matches a room."""
    await db.flush()
    rooms = (await db.scalars(select(Room).where(Room.event_id == event_id))).all()
    sessions = (
        await db.scalars(
            select(Session).where(
                Session.event_id == event_id,
                Session.room_id.is_(None),
                Session.link_confirmed.is_(False),
            )
        )
    ).all()
    linked = 0
    for session in sessions:
        room = match_room(session.room_label_raw, rooms)
        if room is not None:
            session.room_id = room.id
            session.link_confidence = 1
            touch(session)
            linked += 1
    return linked


def should_apply_assignment(
    *,
    confirmed: bool,
    current_room_id: int | None,
    current_confidence: float | None,
    new_confidence: float,
    plan_room_ids: set[int],
) -> bool:
    """Whether an AI room assignment may replace a session's current link.

    A build only knows the rooms on one floor, so it must not override a stronger
    link to a room elsewhere. A manager's confirmed choice always wins.
    """
    if confirmed:
        return False
    if current_room_id is None or current_room_id in plan_room_ids:
        return True
    return new_confidence > (current_confidence or 0.0)
