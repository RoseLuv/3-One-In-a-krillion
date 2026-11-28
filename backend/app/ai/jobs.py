"""Create, run and record AI jobs.

The contract (an ``ai_jobs`` row, run by ``run_job(job_id)``) does not depend on
how the job is scheduled, so FastAPI BackgroundTasks can be replaced by a queue.
"""

import asyncio
import logging
import math
from pathlib import Path
from typing import Any

from pydantic import ValidationError
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import get_settings
from app.db import SessionLocal
from app.models import AIJob, FloorPlan, Room, Session, utcnow
from app.services import rooms as room_service
from app.services.linking import should_apply_assignment
from app.services.scheduling import touch

from .envelope import AIRequest, AIResponse, Attachment, Task
from .outputs import (
    OUTPUT_MODELS,
    BuildVenueOutput,
    DetectRoomsOutput,
    ExtractEventOutput,
    SuggestLayoutOutput,
)
from .provider import AIProvider, get_provider
from .validate import (
    OutputRejected,
    validate_build,
    validate_detected_rooms,
    validate_extraction,
    validate_layout,
)

logger = logging.getLogger(__name__)

PROMPT_VERSIONS: dict[str, str] = {
    "extract_event_details": "extract_event_v1",
    "build_venue_model": "build_venue_v1",
    "suggest_room_layout": "suggest_layout_v1",
    "detect_rooms": "detect_rooms_v1",
}
_PROMPT_DIR = Path(__file__).parent / "prompts"


def build_request(
    task: Task,
    inputs: dict[str, Any],
    attachments: list[Attachment],
    metadata: dict[str, Any],
) -> AIRequest:
    version = PROMPT_VERSIONS[task]
    return AIRequest(
        task=task,
        prompt_version=version,
        instructions=(_PROMPT_DIR / f"{version}.md").read_text(encoding="utf-8"),
        inputs=inputs,
        attachments=attachments,
        output_schema=OUTPUT_MODELS[task].model_json_schema(),
        metadata=metadata,
    )


async def create_job(
    db: AsyncSession,
    *,
    task: Task,
    event_id: int,
    manager_id: int,
    inputs: dict[str, Any],
    attachments: list[Attachment],
    floor_plan_id: int | None = None,
) -> AIJob:
    """Add a queued job. The caller commits, then schedules ``run_job``."""
    job = AIJob(
        event_id=event_id,
        floor_plan_id=floor_plan_id,
        task=task,
        prompt_version=PROMPT_VERSIONS[task],
        status="queued",
        request={},
        created_by=manager_id,
    )
    db.add(job)
    await db.flush()
    request = build_request(task, inputs, attachments, {"job_id": job.id, "event_id": event_id})
    job.request = request.model_dump(mode="json")
    return job


def _json_safe(value: Any) -> Any:
    """JSONB rejects NaN and infinity, which a bad model reply could contain."""
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_json_safe(v) for v in value]
    return value


async def _call_provider(provider: AIProvider, request: AIRequest) -> AIResponse:
    try:
        return await asyncio.wait_for(provider.run(request), get_settings().ai_timeout_seconds)
    except TimeoutError:
        return AIResponse(
            status="error", error_code="timeout", error_detail="The AI provider timed out."
        )
    except Exception as exc:
        logger.exception("AI provider failed")
        return AIResponse(status="error", error_code="provider_error", error_detail=str(exc)[:2000])


async def _apply_build(db: AsyncSession, job: AIJob, output: BuildVenueOutput) -> None:
    plan = (
        await room_service.lock_plan(db, job.floor_plan_id) if job.floor_plan_id else None
    )
    if plan is None or plan.status != "building":
        raise OutputRejected("The floor plan changed while the model was being built.")

    plan.geometry = output.model_dump(mode="json", exclude={"session_assignments"})
    # meters_per_unit is the length of the full image width.
    plan.meters_per_px = (
        output.meters_per_unit / plan.image_w if output.meters_per_unit else None
    )
    plan.status = "ready"

    plan_rooms = (await db.scalars(select(Room).where(Room.floor_plan_id == plan.id))).all()
    room_ids = {room.code: room.id for room in plan_rooms}
    for item in output.session_assignments:
        if item.room_code is None or item.room_code not in room_ids:
            continue  # "no match on this floor" never removes an existing link
        session = await db.get(Session, item.session_id)
        if session is None or session.event_id != job.event_id:
            continue
        current = session.link_confidence
        if not should_apply_assignment(
            confirmed=session.link_confirmed,
            current_room_id=session.room_id,
            current_confidence=float(current) if current is not None else None,
            new_confidence=item.confidence,
            plan_room_ids=set(room_ids.values()),
        ):
            continue
        new_room_id = room_ids[item.room_code]
        if session.room_id != new_room_id:
            session.room_id = new_room_id
            touch(session)
        session.link_confidence = item.confidence


async def _mark_plan_failed(db: AsyncSession, job: AIJob) -> None:
    if job.task == "build_venue_model" and job.floor_plan_id:
        plan = await db.get(FloorPlan, job.floor_plan_id)
        if plan is not None and plan.status == "building":
            plan.status = "failed"


async def _fail(
    session_factory: async_sessionmaker[AsyncSession],
    job_id: int,
    code: str,
    detail: str,
    response: AIResponse | None = None,
) -> None:
    async with session_factory() as db:
        job = await db.get(AIJob, job_id)
        if job is None:
            return
        job.status = "failed"
        job.error_code = code
        job.error_detail = detail[:4000]
        job.finished_at = utcnow()
        if response is not None:
            job.provider = response.provider
            job.model = response.model
            job.usage = response.usage
            job.output = _json_safe(response.output)  # raw output, kept for debugging
        await _mark_plan_failed(db, job)
        await db.commit()


async def _execute(
    job_id: int,
    provider: AIProvider,
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as db:
        job = await db.get(AIJob, job_id)
        if job is None or job.status != "queued":
            return
        job.status = "running"
        request = AIRequest.model_validate(job.request)
        await db.commit()

    response = await _call_provider(provider, request)
    if response.provider is None:
        response.provider = provider.name

    if response.status != "ok":
        await _fail(
            session_factory,
            job_id,
            response.error_code or "provider_error",
            response.error_detail or "The AI provider returned an error.",
            response,
        )
        return

    try:
        parsed = OUTPUT_MODELS[request.task].model_validate(response.output)
        async with session_factory() as db:
            job = await db.get(AIJob, job_id)
            if job is None:
                return
            validated: (
                ExtractEventOutput | BuildVenueOutput | SuggestLayoutOutput | DetectRoomsOutput
            )
            if isinstance(parsed, ExtractEventOutput):
                validated = validate_extraction(parsed)
            elif isinstance(parsed, DetectRoomsOutput):
                # Only a proposal: the manager reviews the rooms before they are saved.
                validated = validate_detected_rooms(parsed, request.inputs)
            elif isinstance(parsed, SuggestLayoutOutput):
                # Only a suggestion: the manager reviews it in the editor before saving.
                validated = validate_layout(parsed, request.inputs)
            else:
                assert isinstance(parsed, BuildVenueOutput)
                validated = validate_build(parsed, request.inputs)
                await _apply_build(db, job, validated)
            job.status = "succeeded"
            job.output = validated.model_dump(mode="json")
            job.provider = response.provider
            job.model = response.model
            job.usage = response.usage
            job.finished_at = utcnow()
            await db.commit()
    except (ValidationError, OutputRejected) as exc:
        await _fail(session_factory, job_id, "invalid_output", str(exc), response)


async def run_job(
    job_id: int,
    provider: AIProvider | None = None,
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
) -> None:
    """Run a queued job. Every failure leaves the job 'failed' with an error code."""
    try:
        await _execute(job_id, provider or get_provider(get_settings()), session_factory)
    except Exception as exc:
        logger.exception("AI job %s crashed", job_id)
        await _fail(session_factory, job_id, "internal_error", str(exc))


async def recover_interrupted_jobs(
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
) -> None:
    """BackgroundTasks die with the process, so fail whatever was left unfinished.

    This assumes a single API process. Remove it when moving to a real queue.
    """
    async with session_factory() as db:
        await db.execute(
            update(AIJob)
            .where(AIJob.status.in_(["queued", "running"]))
            .values(
                status="failed",
                error_code="interrupted",
                error_detail="The server restarted while this job was running. Try again.",
                finished_at=utcnow(),
            )
        )
        await db.execute(
            update(FloorPlan).where(FloorPlan.status == "building").values(status="failed")
        )
        await db.commit()
