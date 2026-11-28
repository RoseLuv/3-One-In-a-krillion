import cv2
import numpy as np
import pytest

from app.ai.outputs import DetectedRoom, DetectRoomsOutput
from app.ai.validate import OutputRejected, validate_detected_rooms
from app.schemas.drawing import Drawing
from app.services.plan_vectorize import vectorize


def rooms(*items: DetectedRoom) -> DetectRoomsOutput:
    return DetectRoomsOutput(rooms=list(items))


def test_codes_are_made_valid_and_unique():
    out = validate_detected_rooms(
        rooms(
            DetectedRoom(name="Nápoje / káva", box=[100, 100, 300, 300]),
            DetectedRoom(name="Hall", code="HALL", box=[400, 100, 600, 300]),
            DetectedRoom(name="Hall", code="HALL", box=[400, 400, 600, 600]),
        ),
        {"existing_codes": ["hall"]},
    )
    assert [r.code for r in out.rooms] == ["NAPOJE-KAVA", "HALL-2", "HALL-3"]


def test_tiny_huge_and_unnamed_boxes_are_dropped():
    out = validate_detected_rooms(
        rooms(
            DetectedRoom(name="Ok", box=[100, 100, 200, 200]),
            DetectedRoom(name="Speck", box=[100, 100, 102, 102]),
            DetectedRoom(name="Everything", box=[0, 0, 1000, 1000]),
            DetectedRoom(name="  ", box=[300, 300, 400, 400]),
        ),
        {},
    )
    assert [r.name for r in out.rooms] == ["Ok"]
    assert len(out.warnings) == 3


def test_boxes_are_clamped_and_ordered_not_moved():
    out = validate_detected_rooms(rooms(DetectedRoom(name="A", box=[300, 400, -20, 1200])), {})
    assert out.rooms[0].box == [0, 400, 300, 1000]


def test_nothing_usable_is_rejected():
    with pytest.raises(OutputRejected):
        validate_detected_rooms(rooms(DetectedRoom(name="Speck", box=[1, 1, 2, 2])), {})


def test_vectorize_traces_thick_lines_into_a_valid_drawing():
    # An abstract test image (a thick square and a line), never stored or displayed.
    image = np.full((600, 800), 255, np.uint8)
    cv2.rectangle(image, (100, 100), (700, 500), 0, 8)
    cv2.line(image, (400, 100), (400, 500), 0, 6)
    ok, png = cv2.imencode(".png", image)
    assert ok

    drawing = vectorize(png.tobytes())

    Drawing.model_validate(drawing)  # fits the drawing editor's format
    assert len(drawing["walls"]) >= 4
    assert any(wall["kind"] == "outer" for wall in drawing["walls"])
