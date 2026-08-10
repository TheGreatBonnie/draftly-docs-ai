from __future__ import annotations

import json
from collections.abc import Awaitable, Callable

from domain.events import DocumentationEvent
from memory.cockroachdb import fetch_one

EventHandler = Callable[[DocumentationEvent], Awaitable[None]]


class EventRouter:
    """Registers per-type handlers; lower priority int runs first."""

    def __init__(self) -> None:
        self._handlers: dict[str, list[tuple[int, EventHandler]]] = {}

    def register_handler(
        self, event_type: str, handler: EventHandler, priority: int = 5
    ) -> None:
        self._handlers.setdefault(event_type, []).append((priority, handler))
        self._handlers[event_type].sort(key=lambda item: item[0])

    def handlers_for(self, event_type: str) -> list[EventHandler]:
        return [handler for _, handler in self._handlers.get(event_type, [])]

    async def route(self, event: DocumentationEvent, *, store: bool = True) -> None:
        if store:
            await store_event(event)
        for handler in self.handlers_for(event.event_type.value):
            await handler(event)


router = EventRouter()


async def store_event(event: DocumentationEvent) -> bool:
    """Persist the event; returns False when a duplicate (dedup_key already stored).

    Uses ``INSERT ... ON CONFLICT DO NOTHING`` so concurrent handlers can never
    double-insert under the ``UNIQUE (org_id, dedup_key)`` constraint.
    """
    row = await fetch_one(
        """
        INSERT INTO documentation_events
            (org_id, event_type, source, repository, actor, payload,
             related_entities, priority, status, dedup_key)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (org_id, dedup_key) DO NOTHING
        RETURNING id
        """,
        event.org_id,
        event.event_type.value,
        event.source,
        event.repository,
        event.actor,
        json.dumps(event.payload),
        json.dumps(event.related_entities),
        event.priority,
        event.status.value,
        event.dedup_key,
    )
    return row is not None
