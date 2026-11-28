"""Checks beyond the schema. Bad parts are rejected or trimmed, never repaired by guessing."""

from datetime import date
from typing import Any

from app.services import geometry
from app.services.scheduling import LocalTimeError, is_valid_timezone, parse_local

from app.schemas.layout import LayoutItem, RoomLayout
from app.services.layout import RoomFrame, check_layout

from .outputs import (
    BuildVenueOutput,
    DetectedRoom,
    DetectRoomsOutput,
    SuggestLayoutOutput,
    BuiltRoom,
    ExtractEventOutput,
    ExtractedSession,
    SessionAssignment,
)


class OutputRejected(ValueError):
    pass


def _iso_date(value: str | None, label: str, warnings: list[str]) -> str | None:
    if value is None:
        return None
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        warnings.append(f"Ignored unreadable {label} '{value}'.")
        return None


def validate_extraction(output: ExtractEventOutput) -> ExtractEventOutput:
    warnings = list(output.warnings)
    event = output.event.model_copy()

    if event.timezone is not None and not is_valid_timezone(event.timezone):
        warnings.append(f"Ignored unknown time zone '{event.timezone}'.")
        event.timezone = None
    event.starts_on = _iso_date(event.starts_on, "start date", warnings)
    event.ends_on = _iso_date(event.ends_on, "end date", warnings)

    sessions: list[ExtractedSession] = []
    for session in output.sessions:
        title = session.title.strip()
        if not title:
            warnings.append("Dropped a session with no title.")
            continue
        try:
            start = parse_local(session.starts_at_local)
        except LocalTimeError as exc:
            warnings.append(f"Dropped session '{title}': {exc}.")
            continue
        session = session.model_copy(update={"title": title})
        if session.ends_at_local is not None:
            try:
                if parse_local(session.ends_at_local) <= start:
                    warnings.append(
                        f"Session '{title}' ends before it starts; end time removed."
                    )
                    session.ends_at_local = None
            except LocalTimeError as exc:
                warnings.append(f"Session '{title}': end time removed ({exc}).")
                session.ends_at_local = None
        if session.ends_at_local is None:
            warnings.append(f"Session '{title}' has no end time. Please review.")
        sessions.append(session)

    return output.model_copy(update={"event": event, "sessions": sessions, "warnings": warnings})


def _check_room(room: BuiltRoom, outline: list[list[float]]) -> tuple[BuiltRoom | None, str]:
    polygon = geometry.clean_ring(room.polygon)
    problem = geometry.polygon_problem(polygon)
    if problem:
        return None, f"its polygon {problem}"
    if not geometry.point_in_polygon(geometry.centroid(polygon), outline):
        return None, "its centre is outside the tagged outline (probably a different room)"
    anchor = list(room.label_anchor)
    if not geometry.in_unit_square([anchor]) or not geometry.point_in_polygon(anchor, polygon):
        anchor = geometry.interior_point(polygon)
    height = room.ceiling_height_m
    if height is not None and not 0 < height <= 100:
        height = None
    return (
        BuiltRoom(
            code=room.code, polygon=polygon, label_anchor=anchor, ceiling_height_m=height
        ),
        "",
    )


def _outline_fallback(code: str, outline: list[list[float]]) -> BuiltRoom:
    return BuiltRoom(
        code=code,
        polygon=outline,
        label_anchor=geometry.interior_point(outline),
        ceiling_height_m=None,
    )


def validate_build(output: BuildVenueOutput, inputs: dict[str, Any]) -> BuildVenueOutput:
    """Enforce that the AI never creates, renames or drops a manager-set room ID."""
    outlines: dict[str, list[list[float]]] = {r["code"]: r["outline"] for r in inputs["rooms"]}
    session_ids = {s["id"] for s in inputs["sessions"]}
    if not outlines:
        raise OutputRejected("The request contained no tagged rooms.")
    warnings = list(output.warnings)

    accepted: dict[str, BuiltRoom] = {}
    for room in output.rooms:
        if room.code not in outlines:
            warnings.append(f"Rejected unknown room code '{room.code}'.")
            continue
        if room.code in accepted:
            warnings.append(f"Ignored a duplicate entry for room '{room.code}'.")
            continue
        checked, reason = _check_room(room, outlines[room.code])
        if checked is None:
            warnings.append(f"Rejected the shape for room '{room.code}': {reason}.")
            continue
        accepted[room.code] = checked

    rooms: list[BuiltRoom] = []
    for code, outline in outlines.items():
        if code in accepted:
            rooms.append(accepted[code])
        else:
            warnings.append(f"Used the tagged outline for room '{code}'.")
            rooms.append(_outline_fallback(code, outline))

    walls = [
        w
        for w in output.walls
        if len(w.points) >= 2 and geometry.in_unit_square(w.points) and 0 < w.thickness <= 0.1
    ]
    doors = [
        d
        for d in output.doors
        if geometry.in_unit_square([d.position])
        and 0 < d.width <= 0.5
        and all(code in outlines for code in d.room_codes)
    ]
    if len(walls) < len(output.walls):
        warnings.append(f"Dropped {len(output.walls) - len(walls)} invalid wall(s).")
    if len(doors) < len(output.doors):
        warnings.append(f"Dropped {len(output.doors) - len(doors)} invalid door(s).")

    assignments: list[SessionAssignment] = []
    seen: set[int] = set()
    for item in output.session_assignments:
        if item.session_id not in session_ids:
            warnings.append(f"Ignored an assignment for unknown session {item.session_id}.")
        elif item.room_code is not None and item.room_code not in outlines:
            warnings.append(
                f"Ignored an assignment to unknown room code '{item.room_code}'."
            )
        elif not 0 <= item.confidence <= 1:
            warnings.append(f"Ignored an assignment with invalid confidence {item.confidence}.")
        elif item.session_id not in seen:
            seen.add(item.session_id)
            assignments.append(item)

    scale = output.meters_per_unit
    if scale is not None and scale <= 0:
        warnings.append("Ignored a non-positive scale.")
        scale = None

    return BuildVenueOutput(
        coordinate_space="normalized_image",
        meters_per_unit=scale,
        rooms=rooms,
        walls=walls,
        doors=doors,
        session_assignments=assignments,
        warnings=warnings,
    )


def frame_from_inputs(inputs: dict[str, Any]) -> RoomFrame:
    frame = inputs["frame"]
    return RoomFrame(
        width_m=frame["width_m"], depth_m=frame["depth_m"], polygon_m=frame["polygon_m"]
    )


def suggestion_to_layout(output: SuggestLayoutOutput, width_m: float) -> RoomLayout:
    return RoomLayout(
        width_m=width_m,
        source="ai",
        items=[
            LayoutItem(id=f"ai-{i + 1}", **item.model_dump()) for i, item in enumerate(output.items)
        ],
    )


def validate_layout(output: SuggestLayoutOutput, inputs: dict[str, Any]) -> SuggestLayoutOutput:
    """Drop objects that do not fit the room. Nothing is moved or resized to make it fit."""
    frame = frame_from_inputs(inputs)
    warnings = list(output.warnings)
    keep = []
    for item in output.items:
        try:
            single = suggestion_to_layout(
                SuggestLayoutOutput(summary="", items=[item]), frame.width_m
            )
        except ValueError:  # e.g. a zero or negative size
            warnings.append(f"Dropped a {item.kind} with an invalid size.")
            continue
        _, problems = check_layout(single, frame)
        if problems:
            warnings.extend(f"Dropped: {p}" for p in problems)
            continue
        keep.append(item)
    if not keep:
        raise OutputRejected("The suggestion contained nothing that fits the room.")
    return output.model_copy(update={"items": keep, "warnings": warnings})


def _overlap(a: list[float], b: list[float]) -> float:
    """Share of the smaller box covered by the other."""
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0.0
    smaller = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
    return w * h / smaller


def validate_detected_rooms(output: DetectRoomsOutput, inputs: dict[str, Any]) -> DetectRoomsOutput:
    """Keep sensible, separate boxes. Boxes are only clamped to the image, never moved
    or resized. No names or IDs: the manager gives those."""
    warnings = list(output.warnings)
    kept: list[DetectedRoom] = []
    dropped_small = dropped_large = dropped_duplicate = 0
    for room in sorted(output.rooms, key=lambda r: -r.confidence):
        x0, y0, x1, y1 = (max(0.0, min(1000.0, float(v))) for v in room.box)
        x0, x1 = sorted((x0, x1))
        y0, y1 = sorted((y0, y1))
        box = [x0, y0, x1, y1]
        if x1 - x0 < 5 or y1 - y0 < 5:
            dropped_small += 1
        elif (x1 - x0) * (y1 - y0) > 0.6 * 1000 * 1000:
            dropped_large += 1
        elif any(_overlap(box, other.box) > 0.8 for other in kept):
            dropped_duplicate += 1
        else:
            confidence = room.confidence if 0 <= room.confidence <= 1 else 0.5
            kept.append(DetectedRoom(box=box, confidence=confidence))
    for count, what in (
        (dropped_small, "too small"),
        (dropped_large, "covering most of the plan"),
        (dropped_duplicate, "overlapping another room"),
    ):
        if count:
            warnings.append(f"Dropped {count} outline(s) {what}.")
    if not kept:
        raise OutputRejected("No rooms were found on this plan.")
    # Top-to-bottom, left-to-right, so the list reads like the plan.
    kept.sort(key=lambda r: (round(r.box[1] / 50), r.box[0]))
    return output.model_copy(update={"rooms": kept, "warnings": warnings})
