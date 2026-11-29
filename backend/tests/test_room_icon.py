import pytest
from pydantic import ValidationError

from app.schemas.admin import ROOM_ICONS, RoomIn, RoomPatch, TaggedRoomIn


def test_room_icon_accepts_known_keys_and_normalizes():
    assert RoomIn(code="A", name="Canteen", icon=" Food ").icon == "food"
    assert RoomIn(code="A", name="Hall", icon="").icon is None
    assert RoomIn(code="A", name="Hall").icon is None


def test_room_icon_rejects_unknown_keys():
    with pytest.raises(ValidationError):
        RoomIn(code="A", name="Hall", icon="pizza")


def test_room_patch_sets_and_clears_icon():
    assert RoomPatch.model_validate({"icon": "wc"}).icon == "wc"
    assert RoomPatch.model_validate({"icon": ""}).model_dump(exclude_unset=True) == {"icon": None}
    assert RoomPatch.model_validate({}).model_dump(exclude_unset=True) == {}


def test_tagged_room_keeps_icon():
    tag = TaggedRoomIn(code="WC-1", name="Toilets", icon="wc", outline=[[0, 0], [1, 0], [1, 1]])
    assert tag.icon == "wc"


def test_frontend_and_backend_know_the_same_icons():
    from pathlib import Path

    source = Path(__file__).parents[2] / "frontend/src/components/roomIcons.tsx"
    if not source.exists():  # the backend container has no frontend checkout
        pytest.skip("frontend sources not available")
    text = source.read_text()
    for key in ROOM_ICONS:
        assert f'"{key}"' in text
