"""A room's interior: stage, seating, tables and other objects, in metres.

Coordinates are metres inside the room's frame: the bounding box of the room's
polygon, with the origin at its top-left corner, x to the right and y down (the
same directions as the floor-plan image). ``x``/``y`` is an object's centre,
``w``/``d`` its width and depth before rotation, and ``rot`` a clockwise rotation
in degrees as seen from above. Seats are not stored one by one: a ``seating``
block is expanded into seats by ``app/services/layout.py`` (and the same rules in
``frontend/src/features/interior/layout.ts``).
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ItemKind = Literal[
    "stage",
    "screen",
    "lectern",
    "table_round",
    "table_rect",
    "bar",
    "booth",
    "sofa",
    "plant",
    "seating",
]
SeatingStyle = Literal["theater", "classroom", "banquet"]

ITEM_KINDS: tuple[str, ...] = ItemKind.__args__  # type: ignore[attr-defined]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class LayoutItem(_Strict):
    id: str = Field(min_length=1, max_length=40)
    kind: ItemKind
    x: float
    y: float
    w: float = Field(gt=0, le=500)
    d: float = Field(gt=0, le=500)
    rot: float = 0
    label: str | None = Field(None, max_length=80)
    # Seating blocks only.
    style: SeatingStyle | None = None
    aisle_every: int | None = Field(None, ge=0, le=100)  # seats between aisles, 0 = none
    removed: list[int] = Field(default_factory=list, max_length=5000)  # seats taken out by hand


class RoomLayout(_Strict):
    width_m: float = Field(gt=0.5, le=1000)  # real width of the room's frame
    items: list[LayoutItem] = Field(default_factory=list, max_length=300)
    source: Literal["manual", "ai"] = "manual"


class LayoutSuggestIn(BaseModel):
    prompt: str = Field(min_length=3, max_length=2000)
    width_m: float = Field(gt=0.5, le=1000)


class LayoutSuggestOut(BaseModel):
    layout: RoomLayout
    seats: int
    summary: str
    warnings: list[str]
    job_id: int
