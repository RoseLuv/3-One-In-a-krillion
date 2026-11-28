"""Materials and speaker profiles. Changes reach a published event at once."""

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.deps import Db, OwnedEvent, OwnedMaterial, OwnedSpeaker
from app.models import Material, Session, Speaker
from app.schemas.materials import (
    MaterialIn,
    MaterialOut,
    SpeakerIn,
    SpeakerOut,
    material_out,
    speaker_key,
    speaker_out,
)

router = APIRouter(tags=["admin: materials"])


@router.get("/events/{event_id}/materials", response_model=list[MaterialOut])
async def list_materials(event: OwnedEvent, db: Db) -> list[MaterialOut]:
    materials = await db.scalars(
        select(Material).where(Material.event_id == event.id).order_by(Material.id)
    )
    return [material_out(m) for m in materials]


@router.post("/events/{event_id}/materials", response_model=MaterialOut, status_code=201)
async def create_material(body: MaterialIn, event: OwnedEvent, db: Db) -> MaterialOut:
    if body.session_id is not None:
        session = await db.get(Session, body.session_id)
        if session is None or session.event_id != event.id:
            raise HTTPException(422, "That session does not belong to this event")
    material = Material(event_id=event.id, **body.model_dump())
    db.add(material)
    await db.commit()
    return material_out(material)


@router.delete("/materials/{material_id}", status_code=204)
async def delete_material(material: OwnedMaterial, db: Db) -> Response:
    await db.delete(material)
    await db.commit()
    return Response(status_code=204)


@router.get("/events/{event_id}/speakers", response_model=list[SpeakerOut])
async def list_speakers(event: OwnedEvent, db: Db) -> list[SpeakerOut]:
    speakers = await db.scalars(
        select(Speaker).where(Speaker.event_id == event.id).order_by(Speaker.name)
    )
    return [speaker_out(s) for s in speakers]


@router.put("/events/{event_id}/speakers", response_model=SpeakerOut)
async def save_speaker(body: SpeakerIn, event: OwnedEvent, db: Db) -> SpeakerOut:
    """Create the profile for a name, or replace the one that name already has."""
    key = speaker_key(body.name)
    speaker = await db.scalar(
        select(Speaker).where(Speaker.event_id == event.id, Speaker.name_key == key)
    )
    if speaker is None:
        speaker = Speaker(event_id=event.id, name_key=key)
        db.add(speaker)
    for field, value in body.model_dump().items():
        setattr(speaker, field, value)
    try:
        await db.commit()
    except IntegrityError as exc:
        raise HTTPException(409, "This profile was saved at the same time. Try again.") from exc
    return speaker_out(speaker)


@router.delete("/speakers/{speaker_id}", status_code=204)
async def delete_speaker(speaker: OwnedSpeaker, db: Db) -> Response:
    await db.delete(speaker)
    await db.commit()
    return Response(status_code=204)
