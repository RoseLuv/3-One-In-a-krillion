import pytest
from pydantic import ValidationError

from app.schemas.admin import RoomIn, RoomPatch, TaggedRoomIn


def room(color: str | None) -> RoomIn:
    return RoomIn(code="HALL-A", name="Grand Hall A", color=color)


def test_room_color_accepts_hex_and_normalizes_to_lowercase():
    assert room("#FF8FCB").color == "#ff8fcb"
    assert room(" #6D28D9 ").color == "#6d28d9"
    assert room("").color is None  # empty means "no colour"
    assert room(None).color is None


def test_room_color_rejects_anything_but_six_digit_hex():
    for bad in ("red", "ff8fcb", "#ff8", "#ff8fcb1", "ff8fcb;", "#ff8fc", "#12345g"):
        with pytest.raises(ValidationError):
            room(bad)


def test_room_patch_accepts_and_clears_color():
    patch = RoomPatch.model_validate({"color": "#AB47BC"})
    assert patch.color == "#ab47bc"
    assert patch.model_dump(exclude_unset=True) == {"color": "#ab47bc"}
    cleared = RoomPatch.model_validate({"color": ""})
    assert cleared.color is None


def test_tagged_room_keeps_color_next_to_the_outline():
    tagged = TaggedRoomIn(
        code="HALL-A", name="Grand Hall A", outline=[[0, 0], [1, 0], [1, 1]], color="#00838F"
    )
    assert tagged.color == "#00838f"
