from datetime import date, datetime
import re
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

from app.models import AIJob, Event, FloorPlan, Room, Session
from app.services.scheduling import is_valid_timezone, utc_to_local

from .public import RoomOut, SessionOut, session_fields


def _timezone(value: str) -> str:
    if not is_valid_timezone(value):
        raise ValueError("Unknown IANA time zone")
    return value


def _speakers(values: list[str]) -> list[str]:
    return [v.strip() for v in values if v.strip()]


TimezoneName = Annotated[str, AfterValidator(_timezone)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
Text200 = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Text500 = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Speakers = Annotated[list[str], AfterValidator(_speakers)]
# Room IDs appear in URLs, so the characters are restricted.
RoomCode = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$"),
]
# "#rrggbb", lower-cased; empty string means "no colour".
def _clean_color(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip().lower()
    if not value:
        return None
    if not re.fullmatch(r"#[0-9a-f]{6}", value):
        raise ValueError("Use a hex colour like #ff8fcb")
    return value


HexColor = Annotated[str | None, BeforeValidator(_clean_color)]

# What a room is for. The frontend draws an icon for each (frontend/src/components/roomIcons.tsx).
ROOM_ICONS = (
    "lecture",
    "workshop",
    "meeting",
    "food",
    "coffee",
    "wc",
    "games",
    "lounge",
    "info",
    "wardrobe",
    "expo",
    "first_aid",
)


def _clean_icon(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip().lower()
    if not value:
        return None
    if value not in ROOM_ICONS:
        raise ValueError(f"Unknown room icon. Use one of: {', '.join(ROOM_ICONS)}")
    return value


RoomIcon = Annotated[str | None, BeforeValidator(_clean_icon)]


def _reject_nulls(model: BaseModel, nullable: set[str]) -> None:
    """In a PATCH an omitted field is unchanged; an explicit null is only allowed where valid."""
    for field in model.model_fields_set - nullable:
        if getattr(model, field) is None:
            raise ValueError(f"{field} cannot be null")


# Auth


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    email: str


# Events


class EventCreate(BaseModel):
    name: Name
    timezone: TimezoneName
    description: str = Field("", max_length=10_000)
    starts_on: date | None = None
    ends_on: date | None = None
    venue_name: Text200 = ""
    venue_address: Text500 = ""

    @model_validator(mode="after")
    def _date_order(self) -> "EventCreate":
        if self.starts_on and self.ends_on and self.ends_on < self.starts_on:
            raise ValueError("The end date is before the start date")
        return self


class EventPatch(BaseModel):
    name: Name | None = None
    timezone: TimezoneName | None = None
    description: str | None = Field(None, max_length=10_000)
    starts_on: date | None = None
    ends_on: date | None = None
    venue_name: Text200 | None = None
    venue_address: Text500 | None = None

    @model_validator(mode="after")
    def _nulls(self) -> "EventPatch":
        _reject_nulls(self, {"starts_on", "ends_on"})
        return self


class PublishIn(BaseModel):
    is_published: bool = True


class AdminEventOut(BaseModel):
    id: int
    slug: str
    name: str
    description: str
    timezone: str
    starts_on: date | None
    ends_on: date | None
    venue_name: str
    venue_address: str
    is_published: bool
    has_details_pdf: bool


def admin_event(event: Event) -> AdminEventOut:
    data = {f: getattr(event, f) for f in AdminEventOut.model_fields if f != "has_details_pdf"}
    return AdminEventOut(**data, has_details_pdf=event.details_pdf_key is not None)


# Rooms


class RoomIn(BaseModel):
    code: RoomCode
    name: Name
    location_text: Text500 = ""
    capacity: int | None = Field(None, ge=0, le=1_000_000)
    color: HexColor | None = None
    icon: RoomIcon | None = None


class RoomPatch(BaseModel):
    code: RoomCode | None = None
    name: Name | None = None
    location_text: Text500 | None = None
    capacity: int | None = Field(None, ge=0, le=1_000_000)
    color: HexColor | None = None
    icon: RoomIcon | None = None

    @model_validator(mode="after")
    def _nulls(self) -> "RoomPatch":
        _reject_nulls(self, {"capacity", "color", "icon"})
        return self


class TaggedRoomIn(RoomIn):
    id: int | None = None
    outline: list[Annotated[list[float], Field(min_length=2, max_length=2)]]


class TagsIn(BaseModel):
    """The complete set of rooms tagged on one floor plan."""

    rooms: list[TaggedRoomIn] = Field(max_length=500)


class AdminRoomOut(RoomOut):
    floor_plan_id: int | None
    outline: list[list[float]] | None


def admin_room(room: Room) -> AdminRoomOut:
    return AdminRoomOut.model_validate(room, from_attributes=True)


# Sessions


class SessionIn(BaseModel):
    title: Title
    description: str = Field("", max_length=10_000)
    speakers: Speakers = Field(default_factory=list)
    track: Short = ""
    room_id: int | None = None
    room_label_raw: Label = ""
    starts_at_local: str  # YYYY-MM-DDTHH:MM in the event's time zone
    ends_at_local: str | None = None


class SessionPatch(BaseModel):
    title: Title | None = None
    description: str | None = Field(None, max_length=10_000)
    speakers: Speakers | None = None
    track: Short | None = None
    room_id: int | None = None
    room_label_raw: Label | None = None
    starts_at_local: str | None = None
    ends_at_local: str | None = None
    link_confirmed: bool | None = None

    @model_validator(mode="after")
    def _nulls(self) -> "SessionPatch":
        _reject_nulls(self, {"room_id", "ends_at_local"})
        return self


class AdminSessionOut(SessionOut):
    starts_at_local: str
    ends_at_local: str | None
    link_confidence: float | None
    link_confirmed: bool


def admin_session(session: Session, room: Room | None, tz_name: str) -> AdminSessionOut:
    confidence = session.link_confidence
    return AdminSessionOut(
        **session_fields(session, room),
        starts_at_local=utc_to_local(session.starts_at, tz_name),
        ends_at_local=utc_to_local(session.ends_at, tz_name) if session.ends_at else None,
        link_confidence=float(confidence) if confidence is not None else None,
        link_confirmed=session.link_confirmed,
    )


# Extraction


class ApplyEventFields(BaseModel):
    name: Name
    timezone: TimezoneName
    description: str = Field("", max_length=10_000)
    starts_on: date | None = None
    ends_on: date | None = None
    venue_name: Text200 = ""
    venue_address: Text500 = ""

    @model_validator(mode="after")
    def _date_order(self) -> "ApplyEventFields":
        if self.starts_on and self.ends_on and self.ends_on < self.starts_on:
            raise ValueError("The end date is before the start date")
        return self


class ApplySession(BaseModel):
    title: Title
    description: str = Field("", max_length=10_000)
    speakers: Speakers = Field(default_factory=list)
    track: Short = ""
    room_label: Label = ""
    starts_at_local: str
    ends_at_local: str | None = None


class ApplyExtractionIn(BaseModel):
    job_id: int
    event: ApplyEventFields
    sessions: list[ApplySession] = Field(max_length=2000)
    # "merge" keeps sessions not in this list; "replace" deletes them.
    mode: Literal["merge", "replace"] = "merge"


class ApplyExtractionOut(BaseModel):
    created: int
    updated: int
    deleted: int
    linked: int


# Floor plans and jobs


class AIJobOut(BaseModel):
    id: int
    event_id: int
    floor_plan_id: int | None
    task: str
    prompt_version: str
    status: str
    output: Any | None
    error_code: str | None
    error_detail: str | None
    provider: str | None
    model: str | None
    created_at: datetime
    finished_at: datetime | None


def job_out(job: AIJob) -> AIJobOut:
    return AIJobOut.model_validate(job, from_attributes=True)


class AdminFloorPlanOut(BaseModel):
    id: int
    level: int
    label: str
    status: str
    image_w: int
    image_h: int
    is_blank: bool  # started as an empty canvas, so there is no uploaded plan
    geometry: dict[str, Any] | None
    drawing: dict[str, Any] | None
    latest_job: AIJobOut | None


class UploadedFloorPlanOut(AdminFloorPlanOut):
    page_count: int


# Blank canvases are stored in their own folder, which is how they are recognised.
BLANK_PLAN_FOLDER = "plans/blank"


def is_blank_plan(plan: FloorPlan) -> bool:
    return f"/{BLANK_PLAN_FOLDER}/" in plan.image_key


def floor_plan_fields(plan: FloorPlan, latest_job: AIJob | None) -> dict[str, Any]:
    return {
        "id": plan.id,
        "level": plan.level,
        "label": plan.label,
        "status": plan.status,
        "image_w": plan.image_w,
        "image_h": plan.image_h,
        "is_blank": is_blank_plan(plan),
        "geometry": plan.geometry,
        "drawing": plan.drawing,
        "latest_job": job_out(latest_job) if latest_job else None,
    }
