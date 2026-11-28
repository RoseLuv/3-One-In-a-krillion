"""Inline SVG QR codes.

Used by the participant views (event and room links) and by the printable signage
that organisers put next to doors. Codes are generated on the fly: the payload is
short, so nothing is cached on disk and nothing needs to be cleaned up.
"""

import io
import re
from typing import Final

import segno

#: A join URL needs a few dozen characters; 512 leaves room for tracking-free
#: deep links without letting one request burn CPU on a multi-kilobyte payload.
MAX_DATA_CHARS: Final = 512
MIN_SCALE: Final = 1
MAX_SCALE: Final = 20
DEFAULT_SCALE: Final = 6
DEFAULT_DARK: Final = "#2a0b33"
DEFAULT_LIGHT: Final = "#ffffff"

_HEX = re.compile(r"#[0-9a-fA-F]{6}")
_VIEWBOX = re.compile(r'viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"')
_TRANSPARENT = {"none", "transparent"}


class QrError(ValueError):
    """A payload or style value a caller may fix."""


def _colour(value: str | None, *, field: str, fallback: str | None) -> str | None:
    if value is None:
        return fallback
    text = value.strip()
    if not text:
        return fallback
    if field == "light" and text.lower() in _TRANSPARENT:
        return None
    # Only plain hex reaches the SVG, so a caller cannot inject markup or a
    # url(...) reference into a document we serve from our own origin.
    if not _HEX.fullmatch(text):
        raise QrError(f"{field} must be a #rrggbb colour")
    return text.lower()


def qr_svg(
    data: str,
    *,
    scale: int = DEFAULT_SCALE,
    dark: str | None = DEFAULT_DARK,
    light: str | None = DEFAULT_LIGHT,
) -> str:
    """Render ``data`` as a self-contained ``<svg>`` string.

    The document carries its namespace, so it works both in an ``<img src>``
    and as a downloaded ``.svg`` file, and it sizes itself from ``viewBox``
    instead of fixed pixels, so the page can scale it freely.
    """
    payload = data.strip()
    if not payload:
        raise QrError("data must not be empty")
    if len(payload) > MAX_DATA_CHARS:
        raise QrError(f"data must be at most {MAX_DATA_CHARS} characters")
    if not MIN_SCALE <= scale <= MAX_SCALE:
        raise QrError(f"scale must be between {MIN_SCALE} and {MAX_SCALE}")

    qr = segno.make(payload, error="m")
    out = io.BytesIO()
    qr.save(
        out,
        kind="svg",
        scale=scale,
        border=2,
        dark=_colour(dark, field="dark", fallback=DEFAULT_DARK),
        light=_colour(light, field="light", fallback=DEFAULT_LIGHT),
        svgns=True,
        omitsize=True,
        xmldecl=False,
        nl=False,
    )
    return _with_intrinsic_size(out.getvalue().decode("utf-8"))


def _with_intrinsic_size(svg: str) -> str:
    """Add ``width``/``height`` alongside the ``viewBox``.

    CSS still wins inside the page, but a file downloaded for signage opens at a
    sensible size instead of the 150px default for an unsized SVG.
    """
    match = _VIEWBOX.search(svg)
    if match is None:
        return svg
    width, height = match.group(1), match.group(2)
    return svg.replace("<svg ", f'<svg width="{width}" height="{height}" ', 1)
