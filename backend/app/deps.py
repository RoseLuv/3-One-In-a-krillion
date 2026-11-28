"""Authentication and ownership dependencies."""

from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import (
    AIJob,
    Event,
    FloorPlan,
    Manager,
    Material,
    Participant,
    Room,
    Session,
    Speaker,
    utcnow,
)
from app.security import decode_token, hash_participant_token

Db = Annotated[AsyncSession, Depends(get_db)]
_bearer = HTTPBearer(auto_error=False)


async def get_current_manager(
    db: Db,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Manager:
    unauthorized = HTTPException(401, "Not authenticated", {"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    claims = decode_token(credentials.credentials, "access")
    if claims is None:
        raise unauthorized
    manager = await db.get(Manager, claims[0])
    if manager is None or manager.token_version != claims[1]:
        raise unauthorized
    return manager


CurrentManager = Annotated[Manager, Depends(get_current_manager)]


# Ownership. Another manager's resource is reported as 404, like a missing one.


async def get_owned_event(event_id: int, db: Db, manager: CurrentManager) -> Event:
    event = await db.get(Event, event_id)
    if event is None or event.owner_id != manager.id:
        raise HTTPException(404, "Event not found")
    return event


async def _owned_child(db: AsyncSession, model, object_id: int, manager: Manager, label: str):
    found = await db.scalar(
        select(model)
        .join(Event, Event.id == model.event_id)
        .where(model.id == object_id, Event.owner_id == manager.id)
    )
    if found is None:
        raise HTTPException(404, f"{label} not found")
    return found


async def get_owned_room(room_id: int, db: Db, manager: CurrentManager) -> Room:
    return await _owned_child(db, Room, room_id, manager, "Room")


async def get_owned_session(session_id: int, db: Db, manager: CurrentManager) -> Session:
    return await _owned_child(db, Session, session_id, manager, "Session")


async def get_owned_plan(plan_id: int, db: Db, manager: CurrentManager) -> FloorPlan:
    return await _owned_child(db, FloorPlan, plan_id, manager, "Floor plan")


async def get_owned_job(job_id: int, db: Db, manager: CurrentManager) -> AIJob:
    return await _owned_child(db, AIJob, job_id, manager, "Job")


async def get_owned_material(material_id: int, db: Db, manager: CurrentManager) -> Material:
    return await _owned_child(db, Material, material_id, manager, "Material")


async def get_owned_speaker(speaker_id: int, db: Db, manager: CurrentManager) -> Speaker:
    return await _owned_child(db, Speaker, speaker_id, manager, "Speaker")


OwnedEvent = Annotated[Event, Depends(get_owned_event)]
OwnedMaterial = Annotated[Material, Depends(get_owned_material)]
OwnedSpeaker = Annotated[Speaker, Depends(get_owned_speaker)]
OwnedRoom = Annotated[Room, Depends(get_owned_room)]
OwnedSession = Annotated[Session, Depends(get_owned_session)]
OwnedPlan = Annotated[FloorPlan, Depends(get_owned_plan)]
OwnedJob = Annotated[AIJob, Depends(get_owned_job)]


# Participants


async def find_participant(db: AsyncSession, token: str) -> Participant | None:
    return await db.scalar(
        select(Participant).where(Participant.token_hash == hash_participant_token(token))
    )


async def get_participant(
    db: Db, x_participant_token: Annotated[str | None, Header()] = None
) -> Participant:
    if x_participant_token:
        participant = await find_participant(db, x_participant_token)
        if participant is not None:
            # Avoid a write on every poll.
            if utcnow() - participant.last_seen_at > timedelta(minutes=10):
                participant.last_seen_at = utcnow()
                await db.commit()
            return participant
    raise HTTPException(401, "Unknown participant token")


CurrentParticipant = Annotated[Participant, Depends(get_participant)]
