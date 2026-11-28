import re
import unicodedata

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import CurrentManager, Db, OwnedEvent
from app.models import AIJob, Event, FloorPlan, Session, utcnow
from app.schemas.admin import (
    AdminEventOut,
    EventCreate,
    EventPatch,
    PublishIn,
    admin_event,
)
from app.services.scheduling import shift_to_timezone, touch
from app.services.storage import get_storage

router = APIRouter(tags=["admin: events"])


def slugify(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")
    return slug[:80].rstrip("-") or "event"


async def _unique_slug(db: AsyncSession, name: str) -> str:
    base = slugify(name)
    taken = set(
        await db.scalars(select(Event.slug).where(Event.slug.like(f"{base}%")))
    )
    candidate, n = base, 2
    while candidate in taken:
        candidate, n = f"{base}-{n}", n + 1
    return candidate


async def apply_event_changes(db: AsyncSession, event: Event, changes: dict) -> None:
    """Update an event and keep its sessions and calendar entries consistent."""
    old_timezone = event.timezone
    old_venue = event.venue_name
    for field, value in changes.items():
        setattr(event, field, value)
    if event.starts_on and event.ends_on and event.ends_on < event.starts_on:
        raise HTTPException(422, "The end date is before the start date")
    event.updated_at = utcnow()

    timezone_changed = event.timezone != old_timezone
    if not timezone_changed and event.venue_name == old_venue:
        return
    sessions = await db.scalars(select(Session).where(Session.event_id == event.id))
    for session in sessions:
        if timezone_changed:
            # A 10:00 talk stays at 10:00 in the corrected zone.
            session.starts_at = shift_to_timezone(session.starts_at, old_timezone, event.timezone)
            if session.ends_at:
                session.ends_at = shift_to_timezone(session.ends_at, old_timezone, event.timezone)
        touch(session)


@router.get("/events", response_model=list[AdminEventOut])
async def list_events(db: Db, manager: CurrentManager) -> list[AdminEventOut]:
    events = await db.scalars(
        select(Event).where(Event.owner_id == manager.id).order_by(Event.created_at.desc())
    )
    return [admin_event(e) for e in events]


@router.post("/events", response_model=AdminEventOut, status_code=201)
async def create_event(body: EventCreate, db: Db, manager: CurrentManager) -> AdminEventOut:
    event = Event(
        owner_id=manager.id,
        slug=await _unique_slug(db, body.name),
        is_published=False,
        details_pdf_key=None,
        **body.model_dump(),
    )
    db.add(event)
    try:
        await db.commit()
    except IntegrityError as exc:
        raise HTTPException(409, "Could not reserve a web address. Try again.") from exc
    return admin_event(event)


@router.get("/events/{event_id}", response_model=AdminEventOut)
async def get_event(event: OwnedEvent) -> AdminEventOut:
    return admin_event(event)


@router.patch("/events/{event_id}", response_model=AdminEventOut)
async def patch_event(body: EventPatch, event: OwnedEvent, db: Db) -> AdminEventOut:
    await apply_event_changes(db, event, body.model_dump(exclude_unset=True))
    await db.commit()
    return admin_event(event)


@router.post("/events/{event_id}/publish", response_model=AdminEventOut)
async def publish_event(body: PublishIn, event: OwnedEvent, db: Db) -> AdminEventOut:
    event.is_published = body.is_published
    event.updated_at = utcnow()
    await db.commit()
    return admin_event(event)


@router.delete("/events/{event_id}", status_code=204)
async def delete_event(event: OwnedEvent, db: Db) -> Response:
    keys = [event.details_pdf_key]
    for plan in await db.scalars(select(FloorPlan).where(FloorPlan.event_id == event.id)):
        keys += [plan.source_key, plan.image_key]
    # Earlier uploads of the details PDF are only referenced by their jobs.
    for job in await db.scalars(select(AIJob).where(AIJob.event_id == event.id)):
        keys += [a["storage_key"] for a in job.request.get("attachments", [])]
    await db.delete(event)
    await db.commit()
    storage = get_storage()
    for key in {k for k in keys if k}:
        await storage.delete(key)
    return Response(status_code=204)
