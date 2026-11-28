"""Rooms added or edited by hand (this is all that room list mode needs)."""

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import Db, OwnedEvent, OwnedRoom
from app.models import Room
from app.schemas.admin import AdminRoomOut, RoomIn, RoomPatch, admin_room
from app.services import rooms as room_service
from app.services.linking import auto_link_sessions

router = APIRouter(tags=["admin: rooms"])


async def _ensure_code_free(
    db: AsyncSession, event_id: int, code: str, ignore_id: int | None = None
) -> None:
    # Case-insensitive: "hall-a" and "HALL-A" would be confusing as two rooms.
    query = select(Room.id).where(
        Room.event_id == event_id, func.lower(Room.code) == code.lower()
    )
    if ignore_id is not None:
        query = query.where(Room.id != ignore_id)
    if await db.scalar(query.limit(1)) is not None:
        raise HTTPException(409, f"Room ID '{code}' is already used in this event")


@router.get("/events/{event_id}/rooms", response_model=list[AdminRoomOut])
async def list_rooms(event: OwnedEvent, db: Db) -> list[AdminRoomOut]:
    rooms = await db.scalars(select(Room).where(Room.event_id == event.id).order_by(Room.code))
    return [admin_room(r) for r in rooms]


@router.post("/events/{event_id}/rooms", response_model=AdminRoomOut, status_code=201)
async def create_room(body: RoomIn, event: OwnedEvent, db: Db) -> AdminRoomOut:
    await _ensure_code_free(db, event.id, body.code)
    room = Room(event_id=event.id, floor_plan_id=None, outline=None, **body.model_dump())
    db.add(room)
    await auto_link_sessions(db, event.id)
    await db.commit()
    return admin_room(room)


@router.patch("/rooms/{room_id}", response_model=AdminRoomOut)
async def patch_room(body: RoomPatch, room: OwnedRoom, db: Db) -> AdminRoomOut:
    changes = body.model_dump(exclude_unset=True)
    code_changed = "code" in changes and changes["code"] != room.code
    if code_changed:
        await _ensure_code_free(db, room.event_id, changes["code"], ignore_id=room.id)

    plan = None
    if room.floor_plan_id:
        plan = await room_service.lock_plan(db, room.floor_plan_id)
        if plan:
            room_service.ensure_not_building(plan)

    calendar_changed = any(
        field in changes and changes[field] != getattr(room, field)
        for field in ("code", "name", "location_text")
    )
    for field, value in changes.items():
        setattr(room, field, value)
    if calendar_changed:
        await room_service.touch_room_sessions(db, room.id)
    # Geometry refers to rooms by code, so a new code makes it stale.
    if code_changed and plan:
        room_service.invalidate_plan(plan, await room_service.plan_has_tags(db, plan.id))

    await auto_link_sessions(db, room.event_id)
    await db.commit()
    return admin_room(room)


@router.delete("/rooms/{room_id}", status_code=204)
async def delete_room(room: OwnedRoom, db: Db) -> Response:
    plan = None
    if room.floor_plan_id:
        plan = await room_service.lock_plan(db, room.floor_plan_id)
        if plan:
            room_service.ensure_not_building(plan)
    await room_service.delete_room(db, room)
    if plan:
        room_service.invalidate_plan(plan, await room_service.plan_has_tags(db, plan.id))
    await db.commit()
    return Response(status_code=204)
