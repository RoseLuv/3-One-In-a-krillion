import pytest

from app.ai.outputs import SuggestedItem, SuggestLayoutOutput
from app.ai.validate import OutputRejected, validate_layout
from app.schemas.layout import LayoutItem, RoomLayout
from app.services.layout import RoomFrame, check_layout, room_frame, seat_count, seat_positions

# Abstract test shapes for the seat rules; they are never stored or displayed.
SQUARE = RoomFrame(width_m=20, depth_m=20, polygon_m=[[0, 0], [20, 0], [20, 20], [0, 20]])
TRIANGLE = RoomFrame(width_m=20, depth_m=20, polygon_m=[[0, 0], [20, 0], [0, 20]])


def block(**kw) -> LayoutItem:
    return LayoutItem(**{"id": "b", "kind": "seating", "x": 10, "y": 10, "w": 5.5, "d": 1.9, **kw})


def test_theater_block_fills_rows_of_seats():
    # 5.5 m / 0.55 m = 10 seats per row, 1.9 m / 0.95 m = 2 rows
    assert len(seat_positions(block(style="theater"), SQUARE)) == 20


def test_aisles_and_removed_seats_reduce_the_count():
    assert len(seat_positions(block(style="theater", aisle_every=5), SQUARE)) < 20
    assert len(seat_positions(block(style="theater", removed=[0, 1, 2]), SQUARE)) == 17


def test_banquet_has_eight_seats_per_table():
    item = block(style="banquet", w=6, d=3)  # two 3 x 3 m tables
    assert len(seat_positions(item, SQUARE)) == 16


def test_seats_outside_the_room_do_not_count():
    item = block(style="theater", x=10, y=10, w=20, d=20)
    inside_square = len(seat_positions(item, SQUARE))
    inside_triangle = len(seat_positions(item, TRIANGLE))
    assert 0 < inside_triangle < inside_square


def test_room_frame_scales_the_polygon_to_the_given_width():
    frame = room_frame([[0.1, 0.1], [0.3, 0.1], [0.3, 0.2], [0.1, 0.2]], 1000, 1000, 20)
    assert frame.width_m == 20
    assert frame.depth_m == pytest.approx(10)
    assert frame.polygon_m[2] == pytest.approx([20, 10])


def test_check_layout_drops_objects_outside_the_room():
    layout = RoomLayout(
        width_m=20,
        items=[
            LayoutItem(id="a", kind="stage", x=5, y=2, w=6, d=3),
            LayoutItem(id="b", kind="bar", x=18, y=18, w=3, d=1),  # outside the triangle
        ],
    )
    cleaned, problems = check_layout(layout, TRIANGLE)
    assert [i.id for i in cleaned.items] == ["a"]
    assert len(problems) == 1
    assert seat_count(cleaned, TRIANGLE) == 0


def test_ai_suggestion_keeps_what_fits_and_rejects_nothing_fitting():
    inputs = {"frame": {"width_m": 20, "depth_m": 20, "polygon_m": TRIANGLE.polygon_m}}
    fits = SuggestedItem(kind="stage", x=5, y=2, w=6, d=3)
    outside = SuggestedItem(kind="sofa", x=19, y=19, w=2, d=1)

    result = validate_layout(SuggestLayoutOutput(summary="", items=[fits, outside]), inputs)
    assert [i.kind for i in result.items] == ["stage"]
    assert any("outside" in w for w in result.warnings)

    with pytest.raises(OutputRejected):
        validate_layout(SuggestLayoutOutput(summary="", items=[outside]), inputs)
