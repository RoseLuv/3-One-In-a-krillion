from fastapi import APIRouter
from sqlalchemy import select

from app.ai.envelope import Task
from app.deps import Db, OwnedEvent, OwnedJob
from app.models import AIJob
from app.schemas.admin import AIJobOut, job_out

router = APIRouter(tags=["admin: AI jobs"])


@router.get("/ai-jobs/{job_id}", response_model=AIJobOut)
async def get_job(job: OwnedJob) -> AIJobOut:
    return job_out(job)


@router.get("/events/{event_id}/ai-jobs/latest", response_model=AIJobOut | None)
async def latest_job(event: OwnedEvent, task: Task, db: Db) -> AIJobOut | None:
    """Lets the wizard resume after a reload."""
    job = await db.scalar(
        select(AIJob)
        .where(AIJob.event_id == event.id, AIJob.task == task)
        .order_by(AIJob.id.desc())
        .limit(1)
    )
    return job_out(job) if job else None
