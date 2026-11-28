"""Validator tests.

The polygons below are abstract coordinates used to exercise validation rules.
They are never stored, served or shown as a venue.
"""

import pytest
from pydantic import ValidationError

from app.ai.outputs import BuildVenueOutput, ExtractEventOutput
from app.ai.validate import validate_build, validate_extraction

OUTLINE_A = [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]]
OUTLINE_B = [[0.6, 0.6], [0.9, 0.6], [0.9, 0.9], [0.6, 0.9]]
INPUTS = {
    "floor_plan": {"level": 0, "image_w": 1000, "image_h": 800},
    "rooms": [
        {"code": "A", "name": "Room A", "outline": OUTLINE_A},
        {"code": "B", "name": "Room B", "outline": OUTLINE_B},
    ],
    "sessions": [{"id": 1, "title": "Talk", "room_label_raw": "A"}],
}


def room(code, polygon, anchor=(0.2, 0.2)):
    return {
        "code": code,
        "polygon": polygon,
        "label_anchor": list(anchor),
        "ceiling_height_m": None,
    }


def build(**overrides):
    data = {
        "coordinate_space": "normalized_image",
        "meters_per_unit": None,
        "rooms": [room("A", OUTLINE_A), room("B", OUTLINE_B, (0.7, 0.7))],
        **overrides,
    }
    return validate_build(BuildVenueOutput.model_validate(data), INPUTS)


def shapes(result):
    return {r.code: r.polygon for r in result.rooms}


def test_unknown_room_code_is_rejected():
    result = build(rooms=[room("A", OUTLINE_A), room("INVENTED", OUTLINE_B)])

    assert set(shapes(result)) == {"A", "B"}
    assert any("INVENTED" in w for w in result.warnings)


def test_missing_room_falls_back_to_manager_outline():
    result = build(rooms=[room("A", OUTLINE_A)])

    assert shapes(result)["B"] == OUTLINE_B
    assert any("'B'" in w for w in result.warnings)


@pytest.mark.parametrize(
    "polygon",
    [
        [[0.1, 0.1], [1.4, 0.1], [0.4, 0.4]],  # outside the image
        [[0.1, 0.1], [0.4, 0.4]],  # too few points
        [[0.1, 0.1], [0.4, 0.4], [0.4, 0.1], [0.1, 0.4]],  # self-intersecting
        OUTLINE_B,  # centre outside the tagged outline
    ],
)
def test_bad_polygon_is_rejected_in_favour_of_the_outline(polygon):
    result = build(rooms=[room("A", polygon), room("B", OUTLINE_B, (0.7, 0.7))])

    assert shapes(result)["A"] == OUTLINE_A


def test_unknown_assignments_are_dropped():
    result = build(
        session_assignments=[
            {"session_id": 1, "room_code": "A", "confidence": 0.9},
            {"session_id": 99, "room_code": "A", "confidence": 0.9},
            {"session_id": 1, "room_code": "NOPE", "confidence": 0.9},
        ]
    )

    assert [(a.session_id, a.room_code) for a in result.session_assignments] == [(1, "A")]


def test_bad_walls_and_doors_do_not_fail_the_build():
    result = build(
        walls=[{"points": "nonsense", "thickness": 0.01}],
        doors=[{"position": [2.0, 0.5], "width": 0.02, "room_codes": ["A"]}],
    )

    assert result.walls == []
    assert result.doors == []
    assert len(result.rooms) == 2


def test_wrong_coordinate_space_fails():
    with pytest.raises(ValidationError):
        build(coordinate_space="pixels")


def test_missing_end_time_is_flagged_not_guessed():
    output = ExtractEventOutput.model_validate(
        {
            "event": {"name": "Conf", "timezone": "Mars/Olympus"},
            "sessions": [{"title": "Keynote", "starts_at_local": "2027-03-01T09:00"}],
        }
    )

    result = validate_extraction(output)

    assert result.sessions[0].ends_at_local is None
    assert result.event.timezone is None
    assert any("no end time" in w for w in result.warnings)
