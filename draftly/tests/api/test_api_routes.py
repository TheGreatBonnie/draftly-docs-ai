from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.auth import get_verified_token
from app.main import app
from domain.events import DocumentationEvent, EventType

MOCK_TOKEN = {
    "user_id": "u1",
    "org_id": "org_x",
    "org_role": "admin",
    "raw": {},
}


@pytest.fixture(autouse=True)
def patch_auth() -> Generator[None, None, None]:
    app.dependency_overrides[get_verified_token] = lambda: MOCK_TOKEN
    yield
    app.dependency_overrides.pop(get_verified_token, None)


def test_events_ingest_and_list() -> None:
    with TestClient(app) as client:
        event = DocumentationEvent(
            event_type=EventType.MANUAL,
            source="cli",
            org_id="org_x",
            payload={"entity_id": "task-5"},
        )
        resp = client.post("/api/events/ingest", json=event.model_dump())
        assert resp.status_code == 200

        listing = client.get("/api/events")
        assert listing.status_code == 200
        keys = [e["dedup_key"] for e in listing.json()["events"]]
        assert "manual.*:cli:task-5" in keys


def test_drift_and_evaluation_stubs() -> None:
    with TestClient(app) as client:
        assert client.get("/api/drift").json() == {"records": []}
        assert client.get("/api/evaluations").json() == {"runs": []}
