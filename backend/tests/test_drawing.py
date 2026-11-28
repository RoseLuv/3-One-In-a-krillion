import pytest
from pydantic import ValidationError

from app.main import app
from app.schemas.drawing import Drawing
from app.schemas.public import FloorPlanOut


def test_drawing_rejects_points_off_the_plan_and_one_point_walls():
    for walls in (
        [{"kind": "inner", "points": [[0, 0], [1.2, 0]]}],
        [{"kind": "inner", "points": [[0, 0], [float("nan"), 0]]}],
        [{"kind": "outer", "points": [[0.1, 0.1]]}],
    ):
        with pytest.raises(ValidationError):
            Drawing(walls=walls)


def test_the_uploaded_plan_has_no_public_address():
    assert "image_url" not in FloorPlanOut.model_fields
    paths = app.openapi()["paths"]
    image_paths = [p for p in paths if p.endswith("/image")]
    assert image_paths == ["/api/admin/floor-plans/{plan_id}/image"]
