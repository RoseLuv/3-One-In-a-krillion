"""Event materials and speaker profiles. Both only link to files hosted elsewhere."""

from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.models import Material, Speaker

MaterialKind = Literal["presentation", "photos", "recording", "document", "link"]


def check_web_url(value: str) -> str:
    """Participants tap these links, so only plain web addresses are accepted.

    This keeps out `javascript:` and `data:` addresses, and addresses with a
    user name, which can make one site look like another.
    """
    if any(c.isspace() or not c.isprintable() or c == "\\" for c in value):
        raise ValueError("The link contains spaces or characters that are not allowed")
    try:
        parts = urlsplit(value)
        host, user = parts.hostname, parts.username
        _ = parts.port  # raises on a port that is not a number
    except ValueError as exc:
        raise ValueError("The link is not a valid web address") from exc
    if parts.scheme not in ("http", "https") or not host or user is not None:
        raise ValueError("The link must be a web address starting with https:// or http://")
    return value


def _optional_web_url(value: str) -> str:
    return check_web_url(value) if value else value


def _optional_https_url(value: str) -> str:
    # An http image would be blocked on an https page.
    if value and urlsplit(check_web_url(value)).scheme != "https":
        raise ValueError("The photo link must start with https://")
    return value


def speaker_key(name: str) -> str:
    """Matches a profile to a session's speaker, ignoring case and extra spaces."""
    return " ".join(name.split()).casefold()


_url = StringConstraints(strip_whitespace=True, max_length=2000)
WebUrl = Annotated[str, _url, AfterValidator(check_web_url)]
OptionalWebUrl = Annotated[str, _url, AfterValidator(_optional_web_url)]
OptionalHttpsUrl = Annotated[str, _url, AfterValidator(_optional_https_url)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Headline = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class MaterialIn(BaseModel):
    kind: MaterialKind
    title: Line
    url: WebUrl
    session_id: int | None = None


class MaterialOut(BaseModel):
    id: int
    session_id: int | None
    kind: MaterialKind
    title: str
    url: str


def material_out(material: Material) -> MaterialOut:
    return MaterialOut.model_validate(material, from_attributes=True)


class SpeakerIn(BaseModel):
    name: Line
    headline: Headline = ""
    bio: str = Field("", max_length=5000)
    photo_url: OptionalHttpsUrl = ""
    link_url: OptionalWebUrl = ""


class SpeakerOut(BaseModel):
    id: int
    name: str
    headline: str
    bio: str
    photo_url: str
    link_url: str


def speaker_out(speaker: Speaker) -> SpeakerOut:
    return SpeakerOut.model_validate(speaker, from_attributes=True)
