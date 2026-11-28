"""Room interior geometry: the room's frame in metres, seat expansion and checks.

Keep ``expand_seating`` in step with ``frontend/src/features/interior/layout.ts``:
both sides must produce the same seats, so the capacity the manager sees is the
capacity that is saved.
"""

import math
from dataclasses import dataclass

from app.schemas.layout import LayoutItem, RoomLayout

from . import geometry

# Seat and table spacing per seating style, in metres.
THEATER_SEAT = 0.55
THEATER_ROW = 0.95
CLASSROOM_SEAT = 0.6
CLASSROOM_ROW = 1.5
BANQUET_PITCH = 3.0
BANQUET_SEATS = 8
AISLE = 1.2


@dataclass
class RoomFrame:
    width_m: float
    depth_m: float
    polygon_m: list[list[float]]
    # For mapping other normalized plan points into this frame.
    origin_px: tuple[float, float] = (0.0, 0.0)
    m_per_px: float = 1.0
    image_size: tuple[int, int] = (1, 1)

    def to_metres(self, point: list[float]) -> list[float]:
        x = point[0] * self.image_size[0] - self.origin_px[0]
        y = point[1] * self.image_size[1] - self.origin_px[1]
        return [x * self.m_per_px, y * self.m_per_px]


def room_frame(
    polygon: list[list[float]], image_w: int, image_h: int, width_m: float
) -> RoomFrame:
    """Map a room's normalized polygon into metres, given the frame's real width."""
    xs = [p[0] * image_w for p in polygon]
    ys = [p[1] * image_h for p in polygon]
    min_x, min_y = min(xs), min(ys)
    span_x = max(max(xs) - min_x, 1e-6)
    m_per_px = width_m / span_x
    return RoomFrame(
        width_m=width_m,
        depth_m=(max(ys) - min_y) * m_per_px,
        polygon_m=[[(x - min_x) * m_per_px, (y - min_y) * m_per_px] for x, y in zip(xs, ys)],
        origin_px=(min_x, min_y),
        m_per_px=m_per_px,
        image_size=(image_w, image_h),
    )


def _spread(width: float, pitch: float, aisle_every: int) -> list[float]:
    """Centres of seats along one row, centred in ``width``, with optional aisles."""
    xs: list[float] = []
    cursor = 0.0
    while True:
        if aisle_every and xs and len(xs) % aisle_every == 0:
            cursor += AISLE
        if cursor + pitch > width + 1e-9:
            break
        xs.append(cursor + pitch / 2)
        cursor += pitch
    if not xs:
        return []
    used = xs[-1] + pitch / 2
    offset = (width - used) / 2 - width / 2
    return [x + offset for x in xs]


def _rotate(x: float, y: float, degrees: float) -> tuple[float, float]:
    a = math.radians(degrees)  # clockwise on screen, because y points down
    return x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)


def local_seats(item: LayoutItem) -> list[tuple[float, float]]:
    """Seat centres in the block's own frame (centre origin, seats face -y)."""
    style = item.style or "theater"
    aisle_every = item.aisle_every or 0
    seats: list[tuple[float, float]] = []
    if style == "banquet":
        cols = max(int(item.w // BANQUET_PITCH), 0)
        rows = max(int(item.d // BANQUET_PITCH), 0)
        for r in range(rows):
            for c in range(cols):
                cx = (c + 0.5) * BANQUET_PITCH - cols * BANQUET_PITCH / 2
                cy = (r + 0.5) * BANQUET_PITCH - rows * BANQUET_PITCH / 2
                for k in range(BANQUET_SEATS):
                    a = 2 * math.pi * k / BANQUET_SEATS
                    seats.append((cx + 1.2 * math.sin(a), cy - 1.2 * math.cos(a)))
        return seats
    seat, row = (CLASSROOM_SEAT, CLASSROOM_ROW) if style == "classroom" else (THEATER_SEAT, THEATER_ROW)
    xs = _spread(item.w, seat, aisle_every)
    rows = int(item.d // row)
    for r in range(rows):
        # Classroom seats sit behind their table, so they move back half a row.
        y = -item.d / 2 + (r + 0.5) * row + (0.25 if style == "classroom" else 0)
        seats.extend((x, y) for x in xs)
    return seats


def seat_positions(item: LayoutItem, frame: RoomFrame) -> list[tuple[int, float, float]]:
    """Seats of a block in room metres, without removed seats or seats outside the room."""
    removed = set(item.removed)
    out = []
    for index, (lx, ly) in enumerate(local_seats(item)):
        if index in removed:
            continue
        rx, ry = _rotate(lx, ly, item.rot)
        point = [item.x + rx, item.y + ry]
        if geometry.point_in_polygon(point, frame.polygon_m):
            out.append((index, point[0], point[1]))
    return out


def seat_count(layout: RoomLayout, frame: RoomFrame) -> int:
    return sum(
        len(seat_positions(item, frame)) for item in layout.items if item.kind == "seating"
    )


def check_layout(layout: RoomLayout, frame: RoomFrame) -> tuple[RoomLayout, list[str]]:
    """Keep the items that fit the room. Returns the cleaned layout and what was dropped."""
    problems: list[str] = []
    kept: list[LayoutItem] = []
    seen: set[str] = set()
    longest = max(frame.width_m, frame.depth_m) * 1.05
    for item in layout.items:
        name = item.label or item.kind
        if item.id in seen:
            problems.append(f"Duplicate item id '{item.id}'.")
            continue
        if item.w > longest or item.d > longest:
            problems.append(f"'{name}' is larger than the room.")
            continue
        if not geometry.point_in_polygon([item.x, item.y], frame.polygon_m):
            problems.append(f"'{name}' is outside the room.")
            continue
        seen.add(item.id)
        update: dict = {"rot": item.rot % 360}
        if item.kind == "seating":
            update["style"] = item.style or "theater"
            update["removed"] = sorted({i for i in item.removed if i >= 0})
        else:
            update.update(style=None, aisle_every=None, removed=[])
        kept.append(item.model_copy(update=update))
    return layout.model_copy(update={"items": kept}), problems
