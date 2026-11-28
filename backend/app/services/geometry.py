"""Polygon checks for normalized (0..1) plan coordinates.

These functions only inspect geometry that came from a manager or the AI.
Nothing here generates venue shapes.
"""

from collections.abc import Sequence

Point = Sequence[float]
Polygon = list[list[float]]

MAX_VERTICES = 500
_EPS = 1e-12


def clean_ring(points: Sequence[Point]) -> Polygon:
    """Drop consecutive duplicates, including an explicit closing point."""
    ring: Polygon = []
    for x, y in points:
        if not ring or ring[-1] != [x, y]:
            ring.append([x, y])
    if len(ring) > 1 and ring[0] == ring[-1]:
        ring.pop()
    return ring


def in_unit_square(points: Sequence[Point]) -> bool:
    # Written so that NaN fails the check.
    return all(0.0 <= x <= 1.0 and 0.0 <= y <= 1.0 for x, y in points)


def signed_area(polygon: Sequence[Point]) -> float:
    total = 0.0
    for i, (x1, y1) in enumerate(polygon):
        x2, y2 = polygon[(i + 1) % len(polygon)]
        total += x1 * y2 - x2 * y1
    return total / 2.0


def centroid(polygon: Sequence[Point]) -> list[float]:
    area = signed_area(polygon)
    if abs(area) < _EPS:
        n = len(polygon)
        return [sum(p[0] for p in polygon) / n, sum(p[1] for p in polygon) / n]
    cx = cy = 0.0
    for i, (x1, y1) in enumerate(polygon):
        x2, y2 = polygon[(i + 1) % len(polygon)]
        cross = x1 * y2 - x2 * y1
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    return [cx / (6 * area), cy / (6 * area)]


def point_in_polygon(point: Point, polygon: Sequence[Point]) -> bool:
    x, y = point
    inside = False
    for i, (x1, y1) in enumerate(polygon):
        x2, y2 = polygon[(i + 1) % len(polygon)]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _cross(o: Point, a: Point, b: Point) -> float:
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def _on_segment(a: Point, b: Point, p: Point) -> bool:
    return (
        min(a[0], b[0]) - _EPS <= p[0] <= max(a[0], b[0]) + _EPS
        and min(a[1], b[1]) - _EPS <= p[1] <= max(a[1], b[1]) + _EPS
    )


def segments_intersect(p1: Point, p2: Point, p3: Point, p4: Point) -> bool:
    d1 = _cross(p3, p4, p1)
    d2 = _cross(p3, p4, p2)
    d3 = _cross(p1, p2, p3)
    d4 = _cross(p1, p2, p4)
    if ((d1 > _EPS and d2 < -_EPS) or (d1 < -_EPS and d2 > _EPS)) and (
        (d3 > _EPS and d4 < -_EPS) or (d3 < -_EPS and d4 > _EPS)
    ):
        return True
    return (
        (abs(d1) <= _EPS and _on_segment(p3, p4, p1))
        or (abs(d2) <= _EPS and _on_segment(p3, p4, p2))
        or (abs(d3) <= _EPS and _on_segment(p1, p2, p3))
        or (abs(d4) <= _EPS and _on_segment(p1, p2, p4))
    )


def is_simple(polygon: Sequence[Point]) -> bool:
    """True when no edges cross, touch, or fold back on each other."""
    n = len(polygon)
    for i in range(n):
        a, b, c = polygon[i - 1], polygon[i], polygon[(i + 1) % n]
        folds_back = (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) > 0
        if abs(_cross(b, a, c)) <= _EPS and folds_back:
            return False
    for i in range(n):
        for j in range(i + 1, n):
            if j == i + 1 or (i == 0 and j == n - 1):
                continue  # neighbouring edges share a vertex
            if segments_intersect(
                polygon[i], polygon[(i + 1) % n], polygon[j], polygon[(j + 1) % n]
            ):
                return False
    return True


def polygon_problem(polygon: Sequence[Point]) -> str | None:
    """Return why a cleaned polygon is unusable, or None if it is fine."""
    if len(polygon) < 3:
        return "has fewer than 3 points"
    if len(polygon) > MAX_VERTICES:
        return f"has more than {MAX_VERTICES} points"
    if not in_unit_square(polygon):
        return "has points outside the plan image"
    if abs(signed_area(polygon)) < 1e-8:
        return "has no area"
    if not is_simple(polygon):
        return "intersects itself"
    return None


def interior_point(polygon: Sequence[Point]) -> list[float]:
    """A label position inside the polygon (the centroid of an L-shape may fall outside)."""
    c = centroid(polygon)
    if point_in_polygon(c, polygon):
        return c
    y = c[1]
    xs = sorted(
        x1 + (y - y1) * (x2 - x1) / (y2 - y1)
        for (x1, y1), (x2, y2) in zip(polygon, [*polygon[1:], polygon[0]], strict=True)
        if (y1 > y) != (y2 > y)
    )
    spans = list(zip(xs[0::2], xs[1::2], strict=False))
    if not spans:
        return [polygon[0][0], polygon[0][1]]
    left, right = max(spans, key=lambda span: span[1] - span[0])
    return [(left + right) / 2, y]
