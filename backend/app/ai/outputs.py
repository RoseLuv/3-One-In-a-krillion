"""Output schema for each AI task. Their JSON Schemas are sent with every request."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from app.schemas.layout import ItemKind, SeatingStyle


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


# extract_event_details


class ExtractedEvent(StrictModel):
    name: str
    description: str | None = None
    timezone: str | None = None
    starts_on: str | None = None
    ends_on: str | None = None
    venue_name: str | None = None
    venue_address: str | None = None


class MentionedRoom(StrictModel):
    label: str
    location_text: str | None = None


class ExtractedSession(StrictModel):
    title: str
    description: str | None = None
    speakers: list[str] = Field(default_factory=list)
    track: str | None = None
    room_label: str | None = None
    starts_at_local: str  # YYYY-MM-DDTHH:MM
    ends_at_local: str | None = None


class ExtractEventOutput(StrictModel):
    event: ExtractedEvent
    rooms_mentioned: list[MentionedRoom] = Field(default_factory=list)
    sessions: list[ExtractedSession] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


# build_venue_model

# A list instead of a tuple: some structured-output features reject tuple schemas.
Point = Annotated[list[float], Field(min_length=2, max_length=2)]


class BuiltRoom(StrictModel):
    code: str
    polygon: list[Point]
    label_anchor: Point
    ceiling_height_m: float | None = None


class Wall(StrictModel):
    points: list[Point]
    thickness: float


class Door(StrictModel):
    position: Point
    width: float
    room_codes: list[str] = Field(default_factory=list)


class SessionAssignment(StrictModel):
    session_id: int
    room_code: str | None = None
    confidence: float


class BuildVenueOutput(StrictModel):
    coordinate_space: Literal["normalized_image"]
    meters_per_unit: float | None = None
    rooms: list[BuiltRoom]
    walls: list[Wall] = Field(default_factory=list)
    doors: list[Door] = Field(default_factory=list)
    session_assignments: list[SessionAssignment] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _drop_malformed_decoration(cls, data: Any) -> Any:
        """Walls and doors are optional, so a bad one must not fail the whole build."""
        if not isinstance(data, dict):
            return data
        data = dict(data)
        notes: list[str] = []
        for key, model in (("walls", Wall), ("doors", Door)):
            items = data.get(key)
            if not isinstance(items, list):
                if items is not None:
                    notes.append(f"Ignored malformed '{key}'.")
                data[key] = []
                continue
            kept = []
            for item in items:
                try:
                    model.model_validate(item)
                except ValidationError:
                    continue
                kept.append(item)
            if len(kept) < len(items):
                notes.append(f"Dropped {len(items) - len(kept)} malformed entries from '{key}'.")
            data[key] = kept
        warnings = data.get("warnings") or []
        if notes and isinstance(warnings, list):
            data["warnings"] = [*warnings, *notes]
        return data


# suggest_room_layout


class SuggestedItem(StrictModel):
    kind: ItemKind
    x: float
    y: float
    w: float
    d: float
    rot: float = 0
    label: str | None = None
    style: SeatingStyle | None = None
    aisle_every: int | None = None


class SuggestLayoutOutput(StrictModel):
    summary: str
    items: list[SuggestedItem]
    warnings: list[str] = Field(default_factory=list)


# detect_rooms


class DetectedRoom(StrictModel):
    """Only where a room is. Its name and ID are the manager's to give."""

    box: Annotated[list[float], Field(min_length=4, max_length=4)]  # x0, y0, x1, y1 in 0..1000
    confidence: float = 0.5


class DetectRoomsOutput(StrictModel):
    rooms: list[DetectedRoom]
    warnings: list[str] = Field(default_factory=list)


OUTPUT_MODELS: dict[str, type[StrictModel]] = {
    "extract_event_details": ExtractEventOutput,
    "build_venue_model": BuildVenueOutput,
    "suggest_room_layout": SuggestLayoutOutput,
    "detect_rooms": DetectRoomsOutput,
}
