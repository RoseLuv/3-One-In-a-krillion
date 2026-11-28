import uuid
from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from .public import SessionOut


class ParticipantCreated(BaseModel):
    participant_id: uuid.UUID
    token: str


class ParticipantOut(BaseModel):
    participant_id: uuid.UUID
    notify_minutes_before: int


class ParticipantPatch(BaseModel):
    notify_minutes_before: int = Field(ge=0, le=120)


class FavoriteTarget(BaseModel):
    session_id: int | None = None
    room_id: int | None = None

    @model_validator(mode="after")
    def _exactly_one(self) -> "FavoriteTarget":
        if (self.session_id is None) == (self.room_id is None):
            raise ValueError("Provide exactly one of session_id or room_id")
        return self


class FavoriteOut(BaseModel):
    id: int
    event_id: int
    session_id: int | None
    room_id: int | None


class UpcomingSession(SessionOut):
    event_slug: str
    event_name: str
    timezone: str
    location_text: str


class UpcomingOut(BaseModel):
    server_now: datetime  # the client's clock may be wrong
    notify_minutes_before: int
    sessions: list[UpcomingSession]
