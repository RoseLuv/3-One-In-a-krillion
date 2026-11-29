import asyncio
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.envelope import Attachment
from app.ai.jobs import create_job, run_job
from app.ai.outputs import DetectRoomsOutput
from app.config import get_settings
from app.deps import CurrentManager, Db, OwnedEvent, OwnedPlan
from app.models import AIJob, FloorPlan, Room, Session
from app.schemas.admin import (
    BLANK_PLAN_FOLDER,
    AdminFloorPlanOut,
    AdminRoomOut,
    AIJobOut,
    TaggedRoomIn,
    TagsIn,
    UploadedFloorPlanOut,
    admin_room,
    floor_plan_fields,
    is_blank_plan,
    job_out,
)
from app.schemas.drawing import Drawing
from app.services import geometry
from app.services import rooms as room_service
from app.services.linking import auto_link_sessions
from app.services.pdf import DocumentError, detect_kind, render_blank_plan, render_floor_plan
from app.services.plan_vectorize import vectorize
from app.services.storage import get_storage, new_key
from app.services.uploads import read_upload

router = APIRouter(tags=["admin: floor plans"])


async def _latest_job(db: AsyncSession, plan_id: int) -> AIJob | None:
    return await db.scalar(
        select(AIJob).where(AIJob.floor_plan_id == plan_id).order_by(AIJob.id.desc()).limit(1)
    )


@router.get("/events/{event_id}/floor-plans", response_model=list[AdminFloorPlanOut])
async def list_floor_plans(event: OwnedEvent, db: Db) -> list[AdminFloorPlanOut]:
    plans = (
        await db.scalars(
            select(FloorPlan).where(FloorPlan.event_id == event.id).order_by(FloorPlan.level)
        )
    ).all()
    return [
        AdminFloorPlanOut(**floor_plan_fields(p, await _latest_job(db, p.id))) for p in plans
    ]


async def _ensure_level_free(db: AsyncSession, event_id: int, level: int) -> None:
    taken = await db.scalar(
        select(FloorPlan.id).where(FloorPlan.event_id == event_id, FloorPlan.level == level)
    )
    if taken is not None:
        raise HTTPException(409, f"Level {level} already has a plan. Delete it first.")


@router.post(
    "/events/{event_id}/floor-plans", response_model=UploadedFloorPlanOut, status_code=201
)
async def upload_floor_plan(
    file: UploadFile,
    event: OwnedEvent,
    db: Db,
    level: Annotated[int, Form(ge=-20, le=200)] = 0,
    label: Annotated[str, Form(max_length=100)] = "",
    page: Annotated[int, Form(ge=1)] = 1,
) -> UploadedFloorPlanOut:
    await _ensure_level_free(db, event.id, level)

    data = await read_upload(file, get_settings().max_upload_bytes)
    kind = detect_kind(data)
    if kind is None:
        raise HTTPException(422, "Upload a PDF, PNG or JPG file.")
    extension, media_type = kind
    try:
        rendered = await render_floor_plan(data, extension, page)
    except DocumentError as exc:
        raise HTTPException(422, str(exc)) from exc

    storage = get_storage()
    source_key = new_key(event.id, "plans/source", extension)
    image_key = new_key(event.id, "plans/rendered", "png")
    await storage.save(source_key, data, media_type)
    await storage.save(image_key, rendered.png, "image/png")

    plan = FloorPlan(
        event_id=event.id,
        level=level,
        label=label.strip(),
        source_key=source_key,
        image_key=image_key,
        image_w=rendered.width,
        image_h=rendered.height,
        status="uploaded",
        geometry=None,
        meters_per_px=None,
    )
    db.add(plan)
    await db.commit()
    return UploadedFloorPlanOut(
        **floor_plan_fields(plan, None), page_count=rendered.page_count
    )


BLANK_WIDTH_PX = 2000
BLANK_HEIGHT_PX = 1400


class BlankFloorIn(BaseModel):
    level: int = Field(default=0, ge=-20, le=200)
    label: str = Field(default="", max_length=100)


@router.post(
    "/events/{event_id}/floor-plans/blank", response_model=AdminFloorPlanOut, status_code=201
)
async def create_blank_floor(body: BlankFloorIn, event: OwnedEvent, db: Db) -> AdminFloorPlanOut:
    """A floor to draw by hand, with an empty canvas in place of an uploaded plan."""
    await _ensure_level_free(db, event.id, body.level)
    rendered = await render_blank_plan(BLANK_WIDTH_PX, BLANK_HEIGHT_PX)
    # There is no upload, so one file serves as both the source and the rendered image.
    key = new_key(event.id, BLANK_PLAN_FOLDER, "png")
    await get_storage().save(key, rendered.png, "image/png")

    plan = FloorPlan(
        event_id=event.id,
        level=body.level,
        label=body.label.strip(),
        source_key=key,
        image_key=key,
        image_w=rendered.width,
        image_h=rendered.height,
        status="uploaded",
        geometry=None,
        meters_per_px=None,
    )
    db.add(plan)
    await db.commit()
    return AdminFloorPlanOut(**floor_plan_fields(plan, None))


@router.get("/floor-plans/{plan_id}/image")
async def floor_plan_image(plan: OwnedPlan) -> Response:
    return Response(
        await get_storage().load(plan.image_key),
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.put("/floor-plans/{plan_id}/drawing", response_model=AdminFloorPlanOut)
async def save_drawing(body: Drawing, plan: OwnedPlan, db: Db) -> AdminFloorPlanOut:
    """Appearance only: room shapes come from the tags, so no rebuild is needed."""
    plan.drawing = body.model_dump(mode="json")
    await db.commit()
    return AdminFloorPlanOut(**floor_plan_fields(plan, await _latest_job(db, plan.id)))


@router.delete("/floor-plans/{plan_id}", status_code=204)
async def delete_floor_plan(plan: OwnedPlan, db: Db) -> Response:
    """Rooms survive, but their outlines belong to this image and are cleared."""
    locked = await room_service.lock_plan(db, plan.id)
    assert locked is not None
    room_service.ensure_not_building(locked)
    for room in await db.scalars(select(Room).where(Room.floor_plan_id == locked.id)):
        room.floor_plan_id = None
        room.outline = None
    keys = {locked.source_key, locked.image_key}  # the same file for a blank floor
    await db.flush()
    await db.delete(locked)
    await db.commit()
    for key in keys:
        await get_storage().delete(key)
    return Response(status_code=204)


def _cleaned_outlines(tags: list[TaggedRoomIn]) -> list[list[list[float]]]:
    outlines = []
    for tag in tags:
        outline = geometry.clean_ring(tag.outline)
        problem = geometry.polygon_problem(outline)
        if problem:
            raise HTTPException(422, f"The outline for room '{tag.code}' {problem}.")
        outlines.append(outline)
    return outlines


@router.put("/floor-plans/{plan_id}/rooms", response_model=list[AdminRoomOut])
async def save_tags(body: TagsIn, plan: OwnedPlan, db: Db) -> list[AdminRoomOut]:
    """Bulk save: the body is the complete set of rooms tagged on this plan."""
    locked = await room_service.lock_plan(db, plan.id)
    assert locked is not None
    room_service.ensure_not_building(locked)

    outlines = _cleaned_outlines(body.rooms)
    codes = [tag.code.lower() for tag in body.rooms]
    if len(codes) != len(set(codes)):
        raise HTTPException(409, "Room IDs must be unique")

    rooms = (await db.scalars(select(Room).where(Room.event_id == locked.event_id))).all()
    by_id = {room.id: room for room in rooms}
    by_code = {room.code.lower(): room for room in rooms}
    # What built geometry depends on: which codes exist and their shapes.
    before = {r.code: r.outline for r in rooms if r.floor_plan_id == locked.id}

    targets: list[Room | None] = []
    used_ids: set[int] = set()
    claimed_by_id = {tag.id for tag in body.rooms if tag.id is not None}
    for tag in body.rooms:
        if tag.id is not None:
            target = by_id.get(tag.id)
            if target is None:
                raise HTTPException(422, f"Room '{tag.code}' no longer exists. Reload the page.")
        else:
            # Tagging a hand-added room reuses it, keeping its sessions and favorites.
            target = by_code.get(tag.code.lower())
            if target is not None and target.id in claimed_by_id:
                target = None  # that room is being renamed in this same save
        if target is not None:
            if target.floor_plan_id not in (None, locked.id):
                raise HTTPException(409, f"Room '{target.code}' is tagged on another floor")
            if target.id in used_ids:
                raise HTTPException(409, f"Room ID '{tag.code}' is listed twice")
            used_ids.add(target.id)
        targets.append(target)

    # Codes held by rooms that are not part of this save must stay unique.
    for tag, target in zip(body.rooms, targets, strict=True):
        holder = by_code.get(tag.code.lower())
        if holder is not None and holder is not target and holder.id not in used_ids:
            raise HTTPException(409, f"Room ID '{tag.code}' is already used in this event")

    # Rooms removed from this plan: delete if nothing refers to them, else keep as a list room.
    for room in rooms:
        if room.floor_plan_id == locked.id and room.id not in used_ids:
            if await room_service.room_is_referenced(db, room.id):
                room.floor_plan_id = None
                room.outline = None
            else:
                await room_service.delete_room(db, room)

    for tag, target, outline in zip(body.rooms, targets, outlines, strict=True):
        values = {
            "code": tag.code,
            "name": tag.name,
            "location_text": tag.location_text,
            "capacity": tag.capacity,
            "color": tag.color,
            "icon": tag.icon,
            "floor_plan_id": locked.id,
            "outline": outline,
        }
        if target is None:
            db.add(Room(event_id=locked.event_id, **values))
            continue
        calendar_changed = any(
            getattr(target, f) != values[f] for f in ("code", "name", "location_text")
        )
        for field, value in values.items():
            setattr(target, field, value)
        if calendar_changed:
            await room_service.touch_room_sessions(db, target.id)

    after = {tag.code: outline for tag, outline in zip(body.rooms, outlines, strict=True)}
    if before != after:
        room_service.invalidate_plan(locked, bool(after))

    await auto_link_sessions(db, locked.event_id)
    await db.commit()
    saved = await db.scalars(
        select(Room).where(Room.floor_plan_id == locked.id).order_by(Room.code)
    )
    return [admin_room(r) for r in saved]


@router.post("/floor-plans/{plan_id}/build", response_model=AIJobOut, status_code=202)
async def build_model(
    plan: OwnedPlan, db: Db, manager: CurrentManager, background: BackgroundTasks
) -> AIJobOut:
    locked = await room_service.lock_plan(db, plan.id)
    assert locked is not None
    room_service.ensure_not_building(locked)

    tagged = (
        await db.scalars(
            select(Room)
            .where(Room.floor_plan_id == locked.id, Room.outline.is_not(None))
            .order_by(Room.code)
        )
    ).all()
    if not tagged:
        raise HTTPException(409, "Tag at least one room before building the model")

    sessions = await db.scalars(
        select(Session)
        .where(Session.event_id == locked.event_id, Session.link_confirmed.is_(False))
        .order_by(Session.id)
    )
    inputs = {
        "floor_plan": {
            "level": locked.level,
            "image_w": locked.image_w,
            "image_h": locked.image_h,
        },
        "rooms": [{"code": r.code, "name": r.name, "outline": r.outline} for r in tagged],
        "sessions": [
            {"id": s.id, "title": s.title, "room_label_raw": s.room_label_raw} for s in sessions
        ],
    }

    locked.status = "building"
    locked.geometry = None
    locked.meters_per_px = None
    job = await create_job(
        db,
        task="build_venue_model",
        event_id=locked.event_id,
        floor_plan_id=locked.id,
        manager_id=manager.id,
        inputs=inputs,
        attachments=[
            Attachment(kind="image", media_type="image/png", storage_key=locked.image_key)
        ],
    )
    await db.commit()
    background.add_task(run_job, job.id)
    return job_out(job)


# Let the AI do it: draw the floor and find its rooms


class AnalyzeIn(BaseModel):
    draw: bool = True  # trace walls and columns into the floor drawing (replaces it)
    rooms: bool = True  # propose rooms for the manager to review


class ProposedRoom(BaseModel):
    """Where a room is. The manager names it and gives it an ID."""

    outline: list[list[float]]
    confidence: float


class AnalyzeOut(BaseModel):
    drawing: dict[str, Any] | None
    rooms: list[ProposedRoom]
    warnings: list[str]
    job_id: int | None


@router.post("/floor-plans/{plan_id}/analyze", response_model=AnalyzeOut)
async def analyze_plan(
    body: AnalyzeIn, plan: OwnedPlan, db: Db, manager: CurrentManager
) -> AnalyzeOut:
    """Draw the floor from the uploaded plan and propose its rooms.

    The drawing is traced from the plan's own lines and saved, so it can be edited in the
    Floor drawing step. Rooms are only proposed: nothing is tagged until the manager saves.
    """
    room_service.ensure_not_building(plan)
    if is_blank_plan(plan):
        # Tracing an empty image would replace the hand-made drawing with nothing.
        raise HTTPException(409, "This floor started blank, so there is no plan to read.")
    warnings: list[str] = []
    drawing = None
    if body.draw:
        png = await get_storage().load(plan.image_key)
        traced = await asyncio.to_thread(vectorize, png)
        drawing = Drawing.model_validate(traced).model_dump(mode="json")
        plan.drawing = drawing
        await db.commit()
        if not traced["walls"]:
            warnings.append("No walls could be traced from this plan. Draw them by hand.")

    proposed: list[ProposedRoom] = []
    job_id = None
    if body.rooms:
        job = await create_job(
            db,
            task="detect_rooms",
            event_id=plan.event_id,
            manager_id=manager.id,
            inputs={
                "floor_plan": {"level": plan.level, "image_w": plan.image_w, "image_h": plan.image_h},
            },
            attachments=[Attachment(kind="image", media_type="image/png", storage_key=plan.image_key)],
        )
        await db.commit()
        job_id = job.id
        await run_job(job.id)  # the manager waits: this is the step they asked for
        await db.refresh(job)
        if job.status != "succeeded":
            raise HTTPException(502, f"The AI could not find rooms on this plan: {job.error_detail}")
        output = DetectRoomsOutput.model_validate(job.output)
        warnings += output.warnings
        for room in output.rooms:
            x0, y0, x1, y1 = (v / 1000 for v in room.box)
            proposed.append(
                ProposedRoom(
                    outline=[[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
                    confidence=room.confidence,
                )
            )
    return AnalyzeOut(drawing=drawing, rooms=proposed, warnings=warnings, job_id=job_id)
