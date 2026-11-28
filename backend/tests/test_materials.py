import pytest
from pydantic import ValidationError

from app.main import app
from app.schemas.materials import MaterialIn, SpeakerIn, speaker_key


def material(url: str) -> MaterialIn:
    return MaterialIn(kind="presentation", title="Slides", url=url)


def test_material_links_must_be_plain_web_addresses():
    assert material(" https://example.com/slides.pdf ").url == "https://example.com/slides.pdf"
    for url in (
        "javascript:alert(1)",
        "data:text/html,hello",
        "file:///etc/passwd",
        "//example.com/slides",
        "example.com/slides",
        "https://",
        "https://trusted.example@other.example/",
        "https://example.com/a b",
        "https://example.com:port/",
    ):
        with pytest.raises(ValidationError):
            material(url)


def test_speaker_links_are_optional_and_a_photo_needs_https():
    assert SpeakerIn(name="Ada").photo_url == ""
    with pytest.raises(ValidationError):
        SpeakerIn(name="Ada", photo_url="http://example.com/ada.jpg")
    with pytest.raises(ValidationError):
        SpeakerIn(name="Ada", link_url="javascript:alert(1)")


def test_speaker_names_match_regardless_of_case_and_spacing():
    assert speaker_key("  Ada   LOVELACE ") == speaker_key("ada lovelace")


def test_materials_and_speakers_can_only_be_changed_in_the_organiser_area():
    paths = app.openapi()["paths"]
    found = [p for p in paths if "materials" in p or "speakers" in p]
    assert found
    for path in found:
        if not path.startswith("/api/admin/"):
            assert set(paths[path]) == {"get"}
