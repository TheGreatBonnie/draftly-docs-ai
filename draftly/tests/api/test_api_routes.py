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


def test_events_ingest_and_list(seed_org_x: None) -> None:
    with TestClient(app) as client:
        event = DocumentationEvent(
            event_type=EventType.MANUAL,
            source="cli",
            org_id="org_x",
            payload={"entity_id": "task-5"},
        )
        resp = client.post("/api/events/ingest", json=event.model_dump())
        assert resp.status_code == 200
        assert resp.json() == {"dedup_key": "manual.*:cli:task-5"}

        listing = client.get("/api/events")
        assert listing.status_code == 200
        events = listing.json()["events"]
        matched = [e for e in events if e["dedup_key"] == "manual.*:cli:task-5"]
        assert matched
        assert matched[0]["event_type"] == "manual.*"
        assert matched[0]["source"] == "cli"

        unknown = DocumentationEvent(
            event_type=EventType.MANUAL,
            source="cli",
            org_id="org_does_not_exist",
            payload={"entity_id": "task-x"},
        )
        bad = client.post("/api/events/ingest", json=unknown.model_dump())
        assert bad.status_code == 400

        assert client.get("/api/events", params={"limit": -1}).status_code == 422


def test_drift_and_evaluation_stubs() -> None:
    client = TestClient(app)
    assert client.get("/api/drift").json() == {"records": []}
    assert client.get("/api/evaluations").json() == {"runs": []}
