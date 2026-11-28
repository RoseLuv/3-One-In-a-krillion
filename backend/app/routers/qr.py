"""QR codes as SVG.

The participant app asks for a code only when someone opens the share sheet, so
the endpoint stays cheap. Responses are immutable for a given query string, which
is why they can be cached for a year.
"""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response

from app.services.qr import (
    DEFAULT_DARK,
    DEFAULT_LIGHT,
    DEFAULT_SCALE,
    MAX_DATA_CHARS,
    MAX_SCALE,
    MIN_SCALE,
    QrError,
    qr_svg,
)

router = APIRouter(prefix="/api", tags=["qr"])

CACHE_CONTROL = "public, max-age=31536000, immutable"


@router.get(
    "/qr.svg",
    response_class=Response,
    responses={200: {"content": {"image/svg+xml": {}}}},
)
async def qr(
    data: Annotated[str, Query(max_length=MAX_DATA_CHARS)],
    scale: Annotated[int, Query(ge=MIN_SCALE, le=MAX_SCALE)] = DEFAULT_SCALE,
    dark: str | None = None,
    light: str | None = None,
) -> Response:
    """Render any short text (usually a deep link) as an inline SVG QR code."""
    try:
        svg = qr_svg(data, scale=scale, dark=dark or DEFAULT_DARK, light=light or DEFAULT_LIGHT)
    except QrError as exc:
        raise HTTPException(400, str(exc)) from exc
    return Response(
        svg,
        media_type="image/svg+xml",
        headers={"Cache-Control": CACHE_CONTROL, "X-Content-Type-Options": "nosniff"},
    )
