"""Room changes and their effects on floor plans, sessions and calendars."""

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Favorite, FloorPlan, Room, Session
from app.services.scheduling import touch


async def lock_plan(db: AsyncSession, plan_id: int) -> FloorPlan | None:
    return await db.scalar(select(FloorPlan).where(FloorPlan.id == plan_id).with_for_update())


def ensure_not_building(plan: FloorPlan) -> None:
    if plan.status == "building":
        raise HTTPException(409, "This floor's model is being built. Wait for it to finish.")


def invalidate_plan(plan: FloorPlan, has_tags: bool) -> None:
    """Built geometry no longer matches the tags, so take the map offline until a rebuild.

    Showing a stale map could send people to the wrong place.
    """
    plan.geometry = None
    plan.meters_per_px = None
    plan.status = "tagging" if has_tags else "uploaded"


async def plan_has_tags(db: AsyncSession, plan_id: int) -> bool:
    await db.flush()
    found = await db.scalar(
        select(Room.id).where(Room.floor_plan_id == plan_id, Room.outline.is_not(None)).limit(1)
    )
    return found is not None


async def touch_room_sessions(db: AsyncSession, room_id: int) -> None:
    for session in await db.scalars(select(Session).where(Session.room_id == room_id)):
        touch(session)


async def room_is_referenced(db: AsyncSession, room_id: int) -> bool:
    session = await db.scalar(select(Session.id).where(Session.room_id == room_id).limit(1))
    favorite = await db.scalar(select(Favorite.id).where(Favorite.room_id == room_id).limit(1))
    return session is not None or favorite is not None


async def delete_room(db: AsyncSession, room: Room) -> None:
    for session in await db.scalars(select(Session).where(Session.room_id == room.id)):
        session.room_id = None
        session.link_confidence = None
        session.link_confirmed = False
        touch(session)
    await db.flush()
    await db.delete(room)
