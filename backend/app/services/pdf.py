"""PDF and image handling with PyMuPDF."""

import asyncio
from dataclasses import dataclass

import pymupdf

TARGET_DPI = 200
MAX_SIDE_PX = 6000
MAX_SOURCE_PIXELS = 80_000_000  # refuse to decode larger images

# PyMuPDF is not thread-safe, so only one job may use it at a time.
_lock = asyncio.Lock()


class DocumentError(ValueError):
    pass


@dataclass
class RenderedPlan:
    png: bytes
    width: int
    height: int
    page_count: int


def detect_kind(data: bytes) -> tuple[str, str] | None:
    """Identify a file by its magic bytes. Returns (extension, media type)."""
    if data.startswith(b"%PDF"):
        return "pdf", "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png", "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg", "image/jpeg"
    return None


def _open_pdf(data: bytes) -> pymupdf.Document:
    try:
        document = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise DocumentError("The PDF could not be opened. It may be damaged.") from exc
    if document.needs_pass:
        document.close()
        raise DocumentError("The PDF is password protected.")
    if document.page_count < 1:
        document.close()
        raise DocumentError("The PDF has no pages.")
    return document


def _check_pdf(data: bytes) -> int:
    with _open_pdf(data) as document:
        return document.page_count


def _render_pdf_page(data: bytes, page_number: int) -> RenderedPlan:
    with _open_pdf(data) as document:
        if not 1 <= page_number <= document.page_count:
            raise DocumentError(
                f"Page {page_number} does not exist; the PDF has {document.page_count} page(s)."
            )
        page = document[page_number - 1]
        zoom = TARGET_DPI / 72
        longest = max(page.rect.width, page.rect.height) * zoom
        if longest > MAX_SIDE_PX:
            zoom *= MAX_SIDE_PX / longest
        pixmap = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        return RenderedPlan(
            pixmap.tobytes("png"), pixmap.width, pixmap.height, document.page_count
        )


def _render_image(data: bytes) -> RenderedPlan:
    try:
        profile = pymupdf.image_profile(data)
        if not profile or profile["width"] * profile["height"] > MAX_SOURCE_PIXELS:
            raise DocumentError("The image is unreadable or too large.")
        pixmap = pymupdf.Pixmap(data)
        if pixmap.colorspace is not None and pixmap.colorspace.n > 3:  # CMYK
            pixmap = pymupdf.Pixmap(pymupdf.csRGB, pixmap)
        longest = max(pixmap.width, pixmap.height)
        if longest > MAX_SIDE_PX:
            scale = MAX_SIDE_PX / longest
            pixmap = pymupdf.Pixmap(
                pixmap, round(pixmap.width * scale), round(pixmap.height * scale)
            )
        return RenderedPlan(pixmap.tobytes("png"), pixmap.width, pixmap.height, 1)
    except DocumentError:
        raise
    except Exception as exc:
        raise DocumentError("The image could not be read.") from exc


def _extract_text(data: bytes) -> str:
    with _open_pdf(data) as document:
        return "\n\n".join(page.get_text() for page in document)


async def check_pdf(data: bytes) -> int:
    """Validate a PDF and return its page count."""
    async with _lock:
        return await asyncio.to_thread(_check_pdf, data)


async def render_floor_plan(data: bytes, extension: str, page_number: int) -> RenderedPlan:
    async with _lock:
        if extension == "pdf":
            return await asyncio.to_thread(_render_pdf_page, data, page_number)
        return await asyncio.to_thread(_render_image, data)


async def extract_pdf_text(data: bytes) -> str:
    """Fallback for AI adapters whose model cannot read PDFs directly."""
    async with _lock:
        return await asyncio.to_thread(_extract_text, data)


def _pixmap_png(pixmap: "pymupdf.Pixmap", max_side: int) -> bytes:
    if pixmap.colorspace is not None and pixmap.colorspace.n > 3:  # CMYK
        pixmap = pymupdf.Pixmap(pymupdf.csRGB, pixmap)
    if pixmap.alpha:
        pixmap = pymupdf.Pixmap(pixmap, 0)
    longest = max(pixmap.width, pixmap.height)
    if longest > max_side:
        scale = max_side / longest
        pixmap = pymupdf.Pixmap(pixmap, round(pixmap.width * scale), round(pixmap.height * scale))
    return pixmap.tobytes("png")


def _pdf_pages_png(data: bytes, max_pages: int, max_side: int) -> list[bytes]:
    with _open_pdf(data) as document:
        pages = []
        for page in list(document)[:max_pages]:
            zoom = TARGET_DPI / 72
            pages.append(_pixmap_png(page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom)), max_side))
        return pages


async def image_for_model(data: bytes, max_side: int) -> bytes:
    """Shrink an image so a vision model accepts it. Coordinates stay valid because
    the models work in normalized (0-1) image space."""
    async with _lock:
        return await asyncio.to_thread(lambda: _pixmap_png(pymupdf.Pixmap(data), max_side))


async def pdf_pages_for_model(data: bytes, max_pages: int, max_side: int) -> list[bytes]:
    """Render the first pages of a scanned PDF (one with no text layer) as PNGs."""
    async with _lock:
        return await asyncio.to_thread(_pdf_pages_png, data, max_pages, max_side)
