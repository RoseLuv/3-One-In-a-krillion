"""A manager's own drawing of a floor.

Maps show this drawing. The uploaded plan is a private reference that only the
event's manager can open. Coordinates are normalized to 0..1 of the plan image, so
the drawing lines up with the room outlines.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

MAX_TOTAL_POINTS = 20_000

Coord = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]
Point = tuple[Coord, Coord]


class DrawingWall(BaseModel):
    # "detail" is a thin line, for stairs and railings.
    kind: Literal["outer", "inner", "detail"] = "inner"
    points: list[Point] = Field(min_length=2, max_length=500)


class DrawingLabel(BaseModel):
    at: Point
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class Drawing(BaseModel):
    walls: list[DrawingWall] = Field(default_factory=list, max_length=2000)
    columns: list[Point] = Field(default_factory=list, max_length=2000)
    labels: list[DrawingLabel] = Field(default_factory=list, max_length=300)

    @model_validator(mode="after")
    def _size(self) -> "Drawing":
        if sum(len(wall.points) for wall in self.walls) > MAX_TOTAL_POINTS:
            raise ValueError(f"The drawing has more than {MAX_TOTAL_POINTS} wall points")
        return self
