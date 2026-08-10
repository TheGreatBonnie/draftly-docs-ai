import pytest

from domain.events import DocumentationEvent, EventType
from memory.cockroachdb import fetch_all
from runtime.events import EventRouter, store_event
from runtime.events import router as global_router

pytestmark = pytest.mark.usefixtures("isolated_db")


async def test_handler_priority_and_dedup() -> None:
    order: list[str] = []

    async def low(e: DocumentationEvent) -> None:
        order.append("low")

    async def high(e: DocumentationEvent) -> None:
        order.append("high")

    r = EventRouter()
    r.register_handler("manual.*", low, priority=10)
    r.register_handler("manual.*", high, priority=1)

    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x",
                           payload={"entity_id": "task-1"})
    await r.route(e, store=False)
    assert order == ["high", "low"]


async def test_store_event_dedups() -> None:
    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x",
                           payload={"entity_id": "task-9"})
    assert await store_event(e) is True
    assert await store_event(e) is False

    rows = await fetch_all(
        "SELECT dedup_key FROM documentation_events WHERE org_id = $1 AND event_type = $2",
        "org_x", "manual.*",
    )
    keys = [r["dedup_key"] for r in rows]
    assert keys.count("manual.*:cli:task-9") == 1


async def test_global_router_route_persists() -> None:
    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x",
                           payload={"entity_id": "task-10"})
    await global_router.route(e)
    rows = await fetch_all(
        "SELECT 1 AS one FROM documentation_events WHERE org_id = $1 AND dedup_key = $2",
        "org_x", "manual.*:cli:task-10",
    )
    assert len(rows) == 1
