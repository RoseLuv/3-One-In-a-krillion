"""Synthetic floor plans for the demo event: a ground floor and a first floor.

The rectangles below are the single source of truth: the PNGs are drawn from
them, and the plan drawings, room outlines and built geometry are derived from
the same numbers. This stands in for the upload + tag + AI build pipeline so
the demo event has working maps without an AI provider.
"""

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import cv2
import numpy as np

from app.schemas.drawing import Drawing
from app.services import geometry

W, H = 2000, 1440
# The full image width spans 40 metres; every other measurement follows.
METERS_PER_UNIT = Decimal("40.0")

# Tagged rooms: code -> (x0, y0, x1, y1) in image pixels.
ROOM_RECTS = {
    "HALL-A": (60, 60, 900, 700),
    "HALL-B": (60, 780, 900, 1340),
}
CEILING_HEIGHTS = {"HALL-A": 8.0, "HALL-B": 6.0}

# First-floor rooms: the workshop room and the speakers' lounge above the foyer.
FIRST_ROOM_RECTS = {
    "WS-1": (60, 60, 900, 620),
    "LOUNGE": (60, 700, 900, 1000),
}
FIRST_CEILING_HEIGHTS = {"WS-1": 3.5, "LOUNGE": 3.0}

STAIRS_RECT = (1180, 1080, 1940, 1340)  # drawn, but intentionally not a tagged room
CORRIDOR_RECT = (900, 60, 1180, 1340)
OUTER_RECT = (30, 30, 1970, 1410)
COLUMNS = [(935, 200), (935, 600), (935, 1000), (1145, 200), (1145, 600), (1145, 1000)]

WALL_PX = 6
OUTER_PX = 10

# Door gaps: (x, y, axis, width_px, room codes). "h" cuts a horizontal wall
# (the entrance), "v" cuts a vertical wall.
DOORS = [
    (1040, 1410, "h", 100, []),
    (900, 380, "v", 80, ["HALL-A"]),
    (900, 1060, "v", 80, ["HALL-B"]),
]

# First-floor walls: the outer ring and the wall between WS-1 and the lounge,
# split at their door gaps. The foyer sits where the ground corridor is.
FIRST_DRAWN_WALLS = [
    ("outer", [(30, 30), (1970, 30), (1970, 1410), (30, 1410), (30, 30)]),
    ("inner", [(60, 620), (900, 620)]),
    ("inner", [(60, 700), (900, 700)]),
    ("inner", [(900, 60), (900, 300)]),
    ("inner", [(900, 380), (900, 810)]),
    ("inner", [(900, 890), (900, 1340)]),
]

FIRST_COLUMNS: list[tuple[int, int]] = [(900, 660)]

# Open foyer beside the lift and stairs, where the ground corridor is.
FOYER_RECT = (900, 60, 1970, 1340)

# First-floor door gaps: into WS-1, into the lounge, and the main entrance
# below the foyer, which opens onto the stairs and lift.
FIRST_DOORS = [
    (900, 340, "v", 80, ["WS-1"]),
    (900, 850, "v", 80, ["LOUNGE"]),
    (1040, 1410, "h", 100, []),
]

# The manager's drawing shown on maps: the outer ring, room walls split at the
# door gaps, and a few columns along the corridor.
DRAWN_WALLS = [
    ("outer", [(30, 30), (1970, 30), (1970, 1410), (30, 1410), (30, 30)]),
    ("inner", [(900, 60), (900, 340)]),
    ("inner", [(900, 420), (900, 1020)]),
    ("inner", [(900, 1100), (900, 1340)]),
    ("inner", [(60, 700), (900, 700)]),
    ("inner", [(60, 780), (900, 780)]),
]

_BG = (255, 255, 255)
_FLOOR = (247, 243, 247)
_CORRIDOR = (240, 234, 240)
_STAIRS = (242, 240, 242)
_WALL = (74, 62, 70)
_MUTED = (155, 140, 150)


@dataclass
class MockPlan:
    png: bytes
    width: int
    height: int
    drawing: dict[str, Any]
    geometry: dict[str, Any]
    outlines: dict[str, list[list[float]]]
    meters_per_px: Decimal


def _norm(points: list[tuple[int, int]]) -> list[list[float]]:
    return [[round(x / W, 6), round(y / H, 6)] for x, y in points]


def _norm_rect(rect: tuple[int, int, int, int]) -> list[list[float]]:
    x0, y0, x1, y1 = rect
    return _norm([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def _center(rect: tuple[int, int, int, int]) -> tuple[int, int]:
    x0, y0, x1, y1 = rect
    return (x0 + x1) // 2, (y0 + y1) // 2


def _plan_drawing(
    walls: list[tuple[str, list[tuple[int, int]]]],
    labels: list[dict[str, Any]],
) -> dict[str, Any]:
    drawing = Drawing(
        walls=[
            {"kind": kind, "points": _norm(points)}  # type: ignore[misc]
            for kind, points in walls
        ],
        columns=_norm(COLUMNS if walls is DRAWN_WALLS else FIRST_COLUMNS),
        labels=labels,
    )
    return drawing.model_dump(mode="json")


def _built_geometry(
    room_rects: dict[str, tuple[int, int, int, int]],
    ceilings: dict[str, float],
    walls: list[tuple[str, list[tuple[int, int]]]],
    doors: list[tuple[int, int, str, int, list[str]]],
) -> dict[str, Any]:
    rooms = [
        {
            "code": code,
            "polygon": _norm_rect(rect),
            "label_anchor": list(_norm([_center(rect)])[0]),
            "ceiling_height_m": ceilings[code],
        }
        for code, rect in room_rects.items()
    ]
    wall_items = [
        {
            "points": _norm(points),
            "thickness": round((OUTER_PX if kind == "outer" else WALL_PX) / W, 6),
        }
        for kind, points in walls
    ]
    door_items = [
        {"position": list(_norm([(x, y)])[0]), "width": round(width / W, 6), "room_codes": codes}
        for x, y, _axis, width, codes in doors
    ]
    return {
        "coordinate_space": "normalized_image",
        "meters_per_unit": float(METERS_PER_UNIT),
        "rooms": rooms,
        "walls": wall_items,
        "doors": door_items,
        "warnings": [],
    }


def _put_label(
    img: "np.ndarray[Any]",
    text: str,
    center: tuple[int, int],
    scale: float = 1.1,
    color: tuple[int, int, int] = _WALL,
) -> None:
    (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_DUPLEX, scale, 2)
    cv2.putText(
        img,
        text,
        (center[0] - tw // 2, center[1] + th // 2),
        cv2.FONT_HERSHEY_DUPLEX,
        scale,
        color,
        2,
        cv2.LINE_AA,
    )


def _draw_hall_a_interior(img: "np.ndarray[Any]") -> None:
    x0, y0, x1, y1 = ROOM_RECTS["HALL-A"]
    cv2.rectangle(img, (x0 + 60, y0 + 40), (x1 - 60, y0 + 120), _MUTED, 3)
    _put_label(img, "STAGE", ((x0 + x1) // 2, y0 + 80), 0.7, _MUTED)
    for row in range(8):
        for col in range(12):
            cx = x0 + 80 + col * ((x1 - x0 - 160) // 11)
            cy = y0 + 230 + row * ((y1 - y0 - 290) // 7)
            cv2.circle(img, (cx, cy), 7, _MUTED, 1, cv2.LINE_AA)


def _draw_workshop_tables(img: "np.ndarray[Any]") -> None:
    x0, y0, x1, _y1 = FIRST_ROOM_RECTS["WS-1"]
    for i in range(2):
        for j in range(3):
            tx = x0 + 140 + j * 240
            ty = y0 + 120 + i * 240
            cv2.rectangle(img, (tx, ty), (tx + 120, ty + 70), _MUTED, 2)


def _draw_stair_treads(img: "np.ndarray[Any]") -> None:
    x0, y0, _x1, y1 = STAIRS_RECT
    for y in range(y0 + 40, y1 - 30, 26):
        cv2.line(img, (x0 + 50, y), (x0 + 330, y), _MUTED, 2)


def _render_ground_png() -> bytes:
    img: "np.ndarray[Any]" = np.full((H, W, 3), _BG, np.uint8)

    def rect(r: tuple[int, int, int, int], color: tuple[int, int, int], thickness: int) -> None:
        x0, y0, x1, y1 = r
        cv2.rectangle(img, (x0, y0), (x1, y1), color, thickness)

    rect(CORRIDOR_RECT, _CORRIDOR, -1)
    rect(STAIRS_RECT, _STAIRS, -1)
    for r in ROOM_RECTS.values():
        rect(r, _FLOOR, -1)

    _draw_hall_a_interior(img)
    _draw_stair_treads(img)

    for r in ROOM_RECTS.values():
        rect(r, _WALL, WALL_PX)
    rect(STAIRS_RECT, _WALL, WALL_PX)
    rect(OUTER_RECT, _WALL, OUTER_PX)

    for x, y, axis, width, _codes in DOORS:
        half = width // 2
        t = (OUTER_PX if y == OUTER_RECT[3] else WALL_PX) + 4
        if axis == "h":
            cv2.line(img, (x - half, y), (x + half, y), _BG, t)
        else:
            cv2.line(img, (x, y - half), (x, y + half), _BG, t)

    for x, y in COLUMNS:
        cv2.rectangle(img, (x - 8, y - 8), (x + 8, y + 8), _WALL, -1)

    _put_label(img, "GRAND HALL A", _center(ROOM_RECTS["HALL-A"]))
    _put_label(img, "HALL B", _center(ROOM_RECTS["HALL-B"]))
    _put_label(img, "STAIRS", (1690, 1210), 0.9)
    _put_label(img, "MAIN ENTRANCE", (1040, 1310), 0.7)

    x, y = 60, 1385
    cv2.line(img, (x, y), (x + 250, y), _WALL, 3)
    for tick in (x, x + 125, x + 250):
        cv2.line(img, (tick, y - 8), (tick, y + 8), _WALL, 3)
    _put_label(img, "5 m", (x + 125, y - 24), 0.7)

    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise RuntimeError("The mock floor plan could not be encoded as PNG.")
    return buf.tobytes()


def _render_first_png() -> bytes:
    img: "np.ndarray[Any]" = np.full((H, W, 3), _BG, np.uint8)

    def rect(r: tuple[int, int, int, int], color: tuple[int, int, int], thickness: int) -> None:
        x0, y0, x1, y1 = r
        cv2.rectangle(img, (x0, y0), (x1, y1), color, thickness)

    rect(FOYER_RECT, _CORRIDOR, -1)
    for r in FIRST_ROOM_RECTS.values():
        rect(r, _FLOOR, -1)

    _draw_workshop_tables(img)

    for r in FIRST_ROOM_RECTS.values():
        rect(r, _WALL, WALL_PX)
    rect(OUTER_RECT, _WALL, OUTER_PX)

    for x, y, axis, width, _codes in FIRST_DOORS:
        half = width // 2
        t = WALL_PX + 4
        if axis == "h":
            cv2.line(img, (x - half, y), (x + half, y), _BG, t)
        else:
            cv2.line(img, (x, y - half), (x, y + half), _BG, t)

    for x, y in FIRST_COLUMNS:
        cv2.rectangle(img, (x - 8, y - 8), (x + 8, y + 8), _WALL, -1)

    _put_label(img, "WORKSHOP 1", _center(FIRST_ROOM_RECTS["WS-1"]))
    _put_label(img, "SPEAKERS' LOUNGE", (610, 850), 0.7)
    _put_label(img, "LIFT + STAIRS", (1590, 730), 0.9)
    _put_label(img, "MAIN ENTRANCE", (1040, 1310), 0.7)

    x, y = 60, 1385
    cv2.line(img, (x, y), (x + 250, y), _WALL, 3)
    for tick in (x, x + 125, x + 250):
        cv2.line(img, (tick, y - 8), (tick, y + 8), _WALL, 3)
    _put_label(img, "5 m", (x + 125, y - 24), 0.7)

    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise RuntimeError("The mock first-floor plan could not be encoded as PNG.")
    return buf.tobytes()


def _validate_outlines(outlines: dict[str, list[list[float]]], floor: str) -> None:
    for code, outline in outlines.items():
        problem = geometry.polygon_problem(outline)
        if problem:
            raise RuntimeError(f"The mock outline for room '{code}' on the {floor} {problem}.")


def build_mock_plan() -> MockPlan:
    """The ground floor: two halls, the corridor, stairs and the main entrance."""
    outlines = {code: _norm_rect(rect) for code, rect in ROOM_RECTS.items()}
    _validate_outlines(outlines, "ground floor")
    meters_per_px = (METERS_PER_UNIT / Decimal(W)).quantize(Decimal("0.000001"))
    return MockPlan(
        png=_render_ground_png(),
        width=W,
        height=H,
        drawing=_plan_drawing(
            DRAWN_WALLS,
            [
                {"at": _norm([(1040, 1290)])[0], "text": "MAIN ENTRANCE"},
                {"at": _norm([(1690, 1210)])[0], "text": "STAIRS"},
            ],
        ),
        geometry=_built_geometry(ROOM_RECTS, CEILING_HEIGHTS, DRAWN_WALLS, DOORS),
        outlines=outlines,
        meters_per_px=meters_per_px,
    )


def build_mock_first_floor() -> MockPlan:
    """The first floor: the workshop room and the lounge above the foyer."""
    outlines = {code: _norm_rect(rect) for code, rect in FIRST_ROOM_RECTS.items()}
    _validate_outlines(outlines, "first floor")
    meters_per_px = (METERS_PER_UNIT / Decimal(W)).quantize(Decimal("0.000001"))
    return MockPlan(
        png=_render_first_png(),
        width=W,
        height=H,
        drawing=_plan_drawing(
            FIRST_DRAWN_WALLS,
            [
                {"at": _norm([(1040, 1290)])[0], "text": "MAIN ENTRANCE"},
                {"at": _norm([(1590, 730)])[0], "text": "LIFT + STAIRS"},
            ],
        ),
        geometry=_built_geometry(FIRST_ROOM_RECTS, FIRST_CEILING_HEIGHTS, FIRST_DRAWN_WALLS, FIRST_DOORS),
        outlines=outlines,
        meters_per_px=meters_per_px,
    )
