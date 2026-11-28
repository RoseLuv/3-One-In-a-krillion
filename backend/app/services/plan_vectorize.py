"""Turn an uploaded floor-plan image into a floor drawing (walls and columns).

This is image processing, not AI: it traces the dark strokes of the uploaded plan,
so every wall it returns is a line that is really on the plan. It can miss walls or
keep stray lines (furniture, dimension lines); the manager reviews the result in the
Floor drawing step. Output coordinates are 0..1 of the image, like the drawing editor.
"""

import math

import cv2
import numpy as np

MAX_SIDE = 2400  # work at this resolution at most
MAX_WALLS = 1500


def _load(png: bytes) -> np.ndarray:
    image = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_GRAYSCALE)
    if image is None:
        raise ValueError("The plan image could not be read.")
    scale = MAX_SIDE / max(image.shape)
    if scale < 1:
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    return image


def _ink(gray: np.ndarray) -> np.ndarray:
    """Dark strokes only. Coloured zones and light hatching are not ink."""
    # Evens out shadows on photographed plans.
    background = cv2.medianBlur(cv2.dilate(gray, np.ones((7, 7), np.uint8)), 31)
    flat = cv2.divide(gray, background, scale=255)
    _, ink = cv2.threshold(flat, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    # Text and small symbols are small, separate blobs: drop them.
    count, labels, stats, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    side = max(gray.shape)
    keep = np.zeros(count, bool)
    for i in range(1, count):
        x, y, w, h, area = stats[i]
        keep[i] = max(w, h) >= side * 0.02 or area >= (side * 0.006) ** 2 * 4
    return np.where(keep[labels], 255, 0).astype(np.uint8)


def _wall_thickness(ink: np.ndarray, side: int) -> int:
    """Kernel that keeps the thicker strokes: the upper part of this plan's stroke widths."""
    dist = cv2.distanceTransform(ink, cv2.DIST_L2, 3)
    ridge = (dist > 0) & (dist >= cv2.dilate(dist, np.ones((3, 3), np.uint8)))
    widths = 2 * dist[ridge]
    if widths.size == 0:
        return 3
    return int(np.clip(round(np.percentile(widths, 70)), 2, max(3, side * 0.01)))


def _segments(mask: np.ndarray, min_len: float) -> list[tuple[float, float, float, float]]:
    lines = cv2.HoughLinesP(
        mask, 1, np.pi / 360, threshold=40, minLineLength=int(min_len), maxLineGap=int(min_len / 3)
    )
    if lines is None:
        return []
    return [tuple(map(float, line)) for line in np.asarray(lines).reshape(-1, 4)]


def _snap_and_merge(segments, tol: float, long_diagonal: float):
    """Straighten near-horizontal/vertical lines and join overlapping ones on the same line.
    Hough finds several parallel lines inside one thick stroke; they collapse into one here."""
    horizontal: dict[int, list[tuple[float, float]]] = {}
    vertical: dict[int, list[tuple[float, float]]] = {}
    other = []
    for x1, y1, x2, y2 in segments:
        angle = abs(math.degrees(math.atan2(y2 - y1, x2 - x1))) % 180
        if angle < 4 or angle > 176:
            key = round((y1 + y2) / 2 / tol)
            horizontal.setdefault(key, []).append(tuple(sorted((x1, x2))))
        elif 86 < angle < 94:
            key = round((x1 + x2) / 2 / tol)
            vertical.setdefault(key, []).append(tuple(sorted((y1, y2))))
        elif math.hypot(x2 - x1, y2 - y1) > long_diagonal:
            other.append((x1, y1, x2, y2))  # a real slanted wall; short ones are hatching

    def merge(spans):
        spans.sort()
        out = [list(spans[0])]
        for a, b in spans[1:]:
            if a <= out[-1][1] + tol * 2:
                out[-1][1] = max(out[-1][1], b)
            else:
                out.append([a, b])
        return out

    result = []
    for key, spans in horizontal.items():
        y = key * tol
        result += [(a, y, b, y) for a, b in merge(spans)]
    for key, spans in vertical.items():
        x = key * tol
        result += [(x, a, x, b) for a, b in merge(spans)]
    return result + other


def _columns(ink: np.ndarray, side: int) -> list[tuple[float, float]]:
    """Small, solid, square blobs are columns."""
    solid = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    count, _, stats, centroids = cv2.connectedComponentsWithStats(solid)
    found = []
    for i in range(1, count):
        x, y, w, h, area = stats[i]
        if side * 0.004 <= max(w, h) <= side * 0.015 and 0.7 <= w / h <= 1.4 and area >= 0.85 * w * h:
            found.append(tuple(centroids[i]))
    return found[:500]


def vectorize(png: bytes) -> dict:
    gray = _load(png)
    h, w = gray.shape
    side = max(h, w)
    ink = _ink(gray)

    # Thick strokes are walls; the rest of the ink becomes thin "detail" lines.
    # Stroke widths are measured on this plan, since every plan draws walls differently.
    thickness = _wall_thickness(ink, side)
    thick = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((thickness, thickness), np.uint8))
    thin = cv2.subtract(ink, cv2.dilate(thick, np.ones((3, 3), np.uint8)))

    tol = side * 0.006
    walls = []
    for kind, mask, min_len in (
        ("inner", thick, side * 0.025),
        ("detail", thin, side * 0.05),
    ):
        for x1, y1, x2, y2 in _snap_and_merge(_segments(mask, min_len), tol, side * 0.08):
            if math.hypot(x2 - x1, y2 - y1) < min_len:
                continue
            walls.append({"kind": kind, "points": [[x1 / w, y1 / h], [x2 / w, y2 / h]]})

    # The longest walls along the outside of the drawing are outer walls.
    if walls:
        xs = [p[0] for wall in walls if wall["kind"] == "inner" for p in wall["points"]] or [0, 1]
        ys = [p[1] for wall in walls if wall["kind"] == "inner" for p in wall["points"]] or [0, 1]
        left, right, top, bottom = min(xs), max(xs), min(ys), max(ys)
        edge = 0.03
        for wall in walls:
            (ax, ay), (bx, by) = wall["points"]
            if wall["kind"] == "inner" and (
                max(ax, bx) < left + edge
                or min(ax, bx) > right - edge
                or max(ay, by) < top + edge
                or min(ay, by) > bottom - edge
            ):
                wall["kind"] = "outer"

    walls.sort(key=lambda wall: {"outer": 0, "inner": 1, "detail": 2}[wall["kind"]])
    clamp = lambda v: min(1.0, max(0.0, round(v, 5)))  # noqa: E731
    for wall in walls:
        wall["points"] = [[clamp(x), clamp(y)] for x, y in wall["points"]]
    columns = [[clamp(x / w), clamp(y / h)] for x, y in _columns(ink, side)]
    return {"walls": walls[:MAX_WALLS], "columns": columns, "labels": []}
