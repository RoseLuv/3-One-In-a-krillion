"""Every /api/admin route must reject anonymous requests. No database is needed."""

import re

from fastapi.testclient import TestClient

from app.main import app

METHODS = {"get", "post", "put", "patch", "delete"}


def admin_operations():
    for path, operations in app.openapi()["paths"].items():
        if path.startswith("/api/admin"):
            for method in METHODS & operations.keys():
                yield method, re.sub(r"\{[^}]+\}", "1", path)


def test_admin_routes_require_a_token():
    client = TestClient(app)  # not used as a context manager, so startup does not run
    operations = list(admin_operations())
    assert operations

    for method, path in operations:
        response = client.request(method.upper(), path)
        assert response.status_code == 401, f"{method.upper()} {path}"
