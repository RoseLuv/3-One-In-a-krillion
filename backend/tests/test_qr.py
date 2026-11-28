"""The QR endpoint renders SVG for any short payload and rejects bad styling."""

from fastapi.testclient import TestClient

from app.main import app
from app.services.qr import MAX_DATA_CHARS, QrError, qr_svg

client = TestClient(app)  # not used as a context manager, so startup does not run


def test_renders_svg_with_immutable_cache_headers():
    response = client.get("/api/qr.svg", params={"data": "https://example.org/e/conf"})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("image/svg+xml")
    assert "immutable" in response.headers["cache-control"]
    body = response.text
    assert body.startswith("<svg")
    assert "<?xml" not in body
    # Without the namespace an <img src="…"> renders nothing at all, so this
    # attribute is load-bearing rather than decorative.
    assert 'xmlns="http://www.w3.org/2000/svg"' in body
    # The viewBox lets the page size the code; the explicit width/height only
    # matter when someone saves the file.
    assert 'viewBox="0 0 ' in body
    assert 'width="' in body and 'height="' in body


def test_scale_and_colours_reach_the_markup():
    response = client.get(
        "/api/qr.svg",
        params={"data": "X", "scale": 3, "dark": "#112233", "light": "transparent"},
    )

    assert response.status_code == 200
    # segno shortens #rrggbb to #rgb when the pairs allow it.
    assert 'stroke="#123"' in response.text
    assert "scale(3)" in response.text
    # Transparent background means no background path at all.
    assert "fill=" not in response.text


def test_transparent_light_stays_transparent():
    response = client.get("/api/qr.svg", params={"data": "X", "light": "none"})

    assert response.status_code == 200
    assert "fill=" not in response.text


def test_rejects_non_hex_colour():
    response = client.get("/api/qr.svg", params={"data": "X", "dark": "url(#x)"})

    assert response.status_code == 400


def test_rejects_oversize_payload():
    response = client.get("/api/qr.svg", params={"data": "a" * (MAX_DATA_CHARS + 1)})

    assert response.status_code == 422


def test_service_rejects_blank_payload_and_scale():
    for data, scale in (("   ", 6), ("X", 0), ("X", 99)):
        try:
            qr_svg(data, scale=scale)
        except QrError:
            continue
        raise AssertionError(f"expected QrError for data={data!r} scale={scale}")
