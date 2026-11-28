"""Rooms added or edited by hand (this is all that room list mode needs)."""

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.jobs import create_job, run_job
from app.ai.outputs import SuggestLayoutOutput
from app.ai.validate import suggestion_to_layout
from app.deps import CurrentManager, Db, OwnedEvent, OwnedRoom
from app.models import FloorPlan, Room, Session
from app.schemas.admin import AdminRoomOut, RoomIn, RoomPatch, admin_room
from app.schemas.layout import LayoutSuggestIn, LayoutSuggestOut, RoomLayout
from app.services import rooms as room_service
from app.services.layout import RoomFrame, check_layout, room_frame, seat_count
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


# Interiors


async def _room_frame(db: AsyncSession, room: Room, width_m: float) -> tuple[RoomFrame, FloorPlan]:
    """The room's shape in metres: the built map polygon if there is one, else the outline."""
    plan = await db.get(FloorPlan, room.floor_plan_id) if room.floor_plan_id else None
    if plan is None or not room.outline:
        raise HTTPException(409, "Tag this room on a floor plan before planning its interior")
    built = next(
        (r for r in (plan.geometry or {}).get("rooms", []) if r.get("code") == room.code), None
    )
    polygon = built["polygon"] if built else room.outline
    return room_frame(polygon, plan.image_w, plan.image_h, width_m), plan


@router.put("/rooms/{room_id}/layout", response_model=AdminRoomOut)
async def put_layout(body: RoomLayout, room: OwnedRoom, db: Db) -> AdminRoomOut:
    frame, _ = await _room_frame(db, room, body.width_m)
    layout, problems = check_layout(body, frame)
    if problems:
        raise HTTPException(422, " ".join(problems))
    room.layout = layout.model_dump(mode="json")
    seats = seat_count(layout, frame)
    if seats:
        room.capacity = seats  # the seating plan is the best capacity we know
    await db.commit()
    return admin_room(room)


@router.delete("/rooms/{room_id}/layout", response_model=AdminRoomOut)
async def delete_layout(room: OwnedRoom, db: Db) -> AdminRoomOut:
    room.layout = None
    await db.commit()
    return admin_room(room)


@router.post("/rooms/{room_id}/layout/suggest", response_model=LayoutSuggestOut)
async def suggest_layout(
    body: LayoutSuggestIn, room: OwnedRoom, db: Db, manager: CurrentManager
) -> LayoutSuggestOut:
    """Ask the AI for an interior. Returns a draft; nothing is saved to the room."""
    frame, plan = await _room_frame(db, room, body.width_m)
    doors = [
        [round(v, 2) for v in frame.to_metres(door["position"])]
        for door in (plan.geometry or {}).get("doors", [])
        if room.code in door.get("room_codes", [])
    ]
    titles = await db.scalars(
        select(Session.title).where(Session.room_id == room.id).order_by(Session.starts_at)
    )
    inputs = {
        "request": body.prompt,
        "room": {"code": room.code, "name": room.name, "capacity": room.capacity},
        "frame": {
            "width_m": round(frame.width_m, 2),
            "depth_m": round(frame.depth_m, 2),
            "polygon_m": [[round(x, 2), round(y, 2)] for x, y in frame.polygon_m],
        },
        "doors_m": doors,
        "sessions": list(titles)[:30],
    }
    job = await create_job(
        db,
        task="suggest_room_layout",
        event_id=room.event_id,
        manager_id=manager.id,
        inputs=inputs,
        attachments=[],
    )
    await db.commit()
    await run_job(job.id)  # short text task, so the manager waits for it
    await db.refresh(job)
    if job.status != "succeeded":
        raise HTTPException(502, f"The AI could not plan this room: {job.error_detail}")

    output = SuggestLayoutOutput.model_validate(job.output)
    layout = suggestion_to_layout(output, body.width_m)
    return LayoutSuggestOut(
        layout=layout,
        seats=seat_count(layout, frame),
        summary=output.summary,
        warnings=output.warnings,
        job_id=job.id,
    )
