"""Details PDF upload, and applying the reviewed draft."""

from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, HTTPException, UploadFile
from sqlalchemy import delete, select

from app.ai.envelope import Attachment
from app.ai.jobs import create_job, run_job
from app.config import get_settings
from app.deps import CurrentManager, Db, OwnedEvent
from app.models import AIJob, Session, utcnow
from app.schemas.admin import (
    AIJobOut,
    ApplyExtractionIn,
    ApplyExtractionOut,
    job_out,
)
from app.services.linking import auto_link_sessions
from app.services.pdf import DocumentError, check_pdf, detect_kind
from app.services.scheduling import LocalTimeError, apply_session_changes, local_to_utc
from app.services.storage import get_storage, new_key
from app.services.uploads import read_upload

from .events import apply_event_changes

router = APIRouter(tags=["admin: extraction"])


@router.post("/events/{event_id}/details-pdf", response_model=AIJobOut, status_code=202)
async def upload_details_pdf(
    file: UploadFile,
    event: OwnedEvent,
    db: Db,
    manager: CurrentManager,
    background: BackgroundTasks,
) -> AIJobOut:
    data = await read_upload(file, get_settings().max_upload_bytes)
    kind = detect_kind(data)
    if kind is None or kind[0] != "pdf":
        raise HTTPException(422, "The file is not a PDF.")
    try:
        await check_pdf(data)
    except DocumentError as exc:
        raise HTTPException(422, str(exc)) from exc

    key = new_key(event.id, "details", "pdf")
    await get_storage().save(key, data, "application/pdf")
    event.details_pdf_key = key
    event.updated_at = utcnow()
    job = await create_job(
        db,
        task="extract_event_details",
        event_id=event.id,
        manager_id=manager.id,
        inputs={"event_timezone_hint": event.timezone},
        attachments=[Attachment(kind="pdf", media_type="application/pdf", storage_key=key)],
    )
    await db.commit()
    background.add_task(run_job, job.id)
    return job_out(job)


def _session_times(
    start_local: str, end_local: str | None, tz_name: str
) -> tuple[datetime, datetime | None]:
    starts_at = local_to_utc(start_local, tz_name)
    ends_at = local_to_utc(end_local, tz_name) if end_local else None
    if ends_at is not None and ends_at <= starts_at:
        raise LocalTimeError("the end time is not after the start time")
    return starts_at, ends_at


@router.post("/events/{event_id}/apply-extraction", response_model=ApplyExtractionOut)
async def apply_extraction(
    body: ApplyExtractionIn, event: OwnedEvent, db: Db
) -> ApplyExtractionOut:
    """Save the manager-reviewed draft. Extraction alone never changes event data."""
    job = await db.scalar(
        select(AIJob).where(
            AIJob.id == body.job_id,
            AIJob.event_id == event.id,
            AIJob.task == "extract_event_details",
            AIJob.status == "succeeded",
        )
    )
    if job is None:
        raise HTTPException(404, "No finished extraction with that ID")

    await apply_event_changes(db, event, body.event.model_dump())

    # Sessions with the same title and start are updated in place, which keeps
    # participants' favorites and calendar UIDs.
    existing: dict[tuple[str, datetime], list[Session]] = {}
    for session in await db.scalars(select(Session).where(Session.event_id == event.id)):
        existing.setdefault((session.title.casefold(), session.starts_at), []).append(session)

    created = updated = 0
    for index, item in enumerate(body.sessions, start=1):
        try:
            starts_at, ends_at = _session_times(
                item.starts_at_local, item.ends_at_local, event.timezone
            )
        except LocalTimeError as exc:
            raise HTTPException(422, f"Session {index} ('{item.title}'): {exc}") from exc
        fields = {
            "title": item.title,
            "description": item.description,
            "speakers": item.speakers,
            "track": item.track,
            "starts_at": starts_at,
            "ends_at": ends_at,
        }
        matches = existing.get((item.title.casefold(), starts_at))
        if matches:
            session = matches.pop(0)
            # Keep an existing room label when the new document omits it.
            if item.room_label:
                fields["room_label_raw"] = item.room_label
            apply_session_changes(session, fields)
            updated += 1
        else:
            db.add(
                Session(
                    event_id=event.id,
                    room_label_raw=item.room_label,
                    link_confirmed=False,
                    sequence=0,
                    updated_at=utcnow(),
                    **fields,
                )
            )
            created += 1

    deleted = 0
    if body.mode == "replace":
        stale = [s.id for group in existing.values() for s in group]
        if stale:
            await db.execute(delete(Session).where(Session.id.in_(stale)))
            deleted = len(stale)

    linked = await auto_link_sessions(db, event.id)
    await db.commit()
    return ApplyExtractionOut(created=created, updated=updated, deleted=deleted, linked=linked)
