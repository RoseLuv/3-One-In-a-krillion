"""Integration test against a real PostgreSQL database.

Skipped unless TEST_DATABASE_URL points at a migrated, disposable database:

    DATABASE_URL=$TEST_DATABASE_URL alembic upgrade head
    TEST_DATABASE_URL=postgresql+asyncpg://... pytest
"""

import os
import uuid

import pytest

if not os.environ.get("TEST_DATABASE_URL"):
    pytest.skip("TEST_DATABASE_URL is not set", allow_module_level=True)

os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]

from fastapi.testclient import TestClient  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Manager  # noqa: E402
from app.security import password_hasher  # noqa: E402

PASSWORD = "a-long-test-password"


def test_other_managers_get_404_and_unpublished_events_are_hidden():
    with TestClient(app) as client:

        async def add_manager(email: str) -> None:
            async with SessionLocal() as db:
                db.add(Manager(email=email, password_hash=password_hasher.hash(PASSWORD)))
                await db.commit()

        def login() -> dict[str, str]:
            email = f"{uuid.uuid4().hex}@example.com"
            client.portal.call(add_manager, email)
            response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
            return {"Authorization": f"Bearer {response.json()['access_token']}"}

        owner, stranger = login(), login()
        event = client.post(
            "/api/admin/events",
            json={"name": uuid.uuid4().hex, "timezone": "Europe/Bratislava"},
            headers=owner,
        ).json()
        url = f"/api/admin/events/{event['id']}"

        assert client.get(url, headers=owner).status_code == 200
        assert client.get(url, headers=stranger).status_code == 404
        assert client.get(f"{url}/sessions", headers=stranger).status_code == 404
        assert client.delete(url, headers=stranger).status_code == 404
        assert client.get(f"/api/events/{event['slug']}").status_code == 404

        client.delete(url, headers=owner)
