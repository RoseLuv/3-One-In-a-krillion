"""Anonymous participants. A random token identifies them; only its hash is stored."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.deps import CurrentParticipant, Db
from app.models import Event, Favorite, Participant, Room, Session, utcnow
from app.schemas.participants import (
    FavoriteOut,
    FavoriteTarget,
    ParticipantCreated,
    ParticipantOut,
    ParticipantPatch,
    UpcomingOut,
    UpcomingSession,
)
from app.schemas.public import session_fields
from app.security import hash_participant_token, new_participant_token
from app.services.favorites import favorited_items
from app.services.ics import location_for

router = APIRouter(prefix="/api/participants", tags=["participants"])

MAX_FAVORITES = 1000
# Sessions that just started are still reported, so a "0 minutes before" alert can fire.
STARTED_GRACE = timedelta(minutes=5)


def _participant_out(participant: Participant) -> ParticipantOut:
    return ParticipantOut(
        participant_id=participant.id,
        notify_minutes_before=participant.notify_minutes_before,
    )


def _favorite_out(favorite: Favorite) -> FavoriteOut:
    return FavoriteOut.model_validate(favorite, from_attributes=True)


@router.post("", response_model=ParticipantCreated, status_code=201)
async def create_participant(db: Db) -> ParticipantCreated:
    token = new_participant_token()
    participant = Participant(token_hash=hash_participant_token(token))
    db.add(participant)
    await db.commit()
    return ParticipantCreated(participant_id=participant.id, token=token)


@router.get("/me", response_model=ParticipantOut)
async def get_me(participant: CurrentParticipant) -> ParticipantOut:
    return _participant_out(participant)


@router.patch("/me", response_model=ParticipantOut)
async def patch_me(
    body: ParticipantPatch, participant: CurrentParticipant, db: Db
) -> ParticipantOut:
    participant.notify_minutes_before = body.notify_minutes_before
    await db.commit()
    return _participant_out(participant)


@router.get("/me/favorites", response_model=list[FavoriteOut])
async def list_favorites(participant: CurrentParticipant, db: Db) -> list[FavoriteOut]:
    favorites = await db.scalars(
        select(Favorite)
        .join(Event, Event.id == Favorite.event_id)
        .where(Favorite.participant_id == participant.id, Event.is_published.is_(True))
        .order_by(Favorite.id)
    )
    return [_favorite_out(f) for f in favorites]


@router.post("/me/favorites", response_model=FavoriteOut)
async def add_favorite(
    body: FavoriteTarget, participant: CurrentParticipant, db: Db
) -> FavoriteOut:
    """Idempotent: favoriting twice returns the existing favorite."""
    participant_id = participant.id
    if body.session_id is not None:
        model, target_id, column = Session, body.session_id, Favorite.session_id
    else:
        model, target_id, column = Room, body.room_id, Favorite.room_id

    event_id = await db.scalar(
        select(model.event_id)
        .join(Event, Event.id == model.event_id)
        .where(model.id == target_id, Event.is_published.is_(True))
    )
    if event_id is None:
        raise HTTPException(404, "Not found")

    existing_query = select(Favorite).where(
        Favorite.participant_id == participant_id, column == target_id
    )
    existing = await db.scalar(existing_query)
    if existing:
        return _favorite_out(existing)

    count = await db.scalar(
        select(func.count()).select_from(Favorite).where(Favorite.participant_id == participant_id)
    )
    if count and count >= MAX_FAVORITES:
        raise HTTPException(409, "Favorite limit reached")

    favorite = Favorite(
        participant_id=participant_id,
        event_id=event_id,
        session_id=body.session_id,
        room_id=body.room_id,
    )
    db.add(favorite)
    try:
        await db.commit()
    except IntegrityError:  # a concurrent request added it first
        await db.rollback()
        existing = await db.scalar(existing_query)
        if existing is None:
            raise
        return _favorite_out(existing)
    return _favorite_out(favorite)


@router.delete("/me/favorites", status_code=204)
async def remove_favorite(
    participant: CurrentParticipant,
    db: Db,
    session_id: int | None = None,
    room_id: int | None = None,
) -> Response:
    if (session_id is None) == (room_id is None):
        raise HTTPException(422, "Provide exactly one of session_id or room_id")
    target = (
        Favorite.session_id == session_id
        if session_id is not None
        else Favorite.room_id == room_id
    )
    await db.execute(delete(Favorite).where(Favorite.participant_id == participant.id, target))
    await db.commit()
    return Response(status_code=204)


@router.get("/me/upcoming", response_model=UpcomingOut)
async def upcoming(
    participant: CurrentParticipant,
    db: Db,
    within: Annotated[int, Query(ge=1, le=180)] = 30,
) -> UpcomingOut:
    now = utcnow()
    items = await favorited_items(
        db,
        participant.id,
        starts_from=now - STARTED_GRACE,
        starts_until=now + timedelta(minutes=within),
    )
    return UpcomingOut(
        server_now=now,
        notify_minutes_before=participant.notify_minutes_before,
        sessions=[
            UpcomingSession(
                **session_fields(item.session, item.room),
                event_slug=item.event.slug,
                event_name=item.event.name,
                timezone=item.event.timezone,
                location_text=location_for(item),
            )
            for item in items
        ],
    )
