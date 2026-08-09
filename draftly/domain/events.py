from __future__ import annotations

from enum import StrEnum
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, Field


class EventType(StrEnum):
    GITHUB_PR_OPENED = "github.pr.opened"
    GITHUB_PR_MERGED = "github.pr.merged"
    GITHUB_RELEASE_CREATED = "github.release.created"
    GITHUB_ISSUE_CREATED = "github.issue.created"
    SLACK_SUPPORT_QUESTION = "slack.support_question"
    DISCORD_SUPPORT_QUESTION = "discord.support_question"
    SCHEDULED = "scheduled.*"
    MANUAL = "manual.*"


class EventStatus(StrEnum):
    PENDING = "pending"
    PROCESSING = "processing"
    DONE = "done"
    FAILED = "failed"


class DocumentationEvent(BaseModel):
    """Normalized inbound event. All integrations produce one of these."""

    event_type: EventType
    source: str
    org_id: str
    actor: str | None = None
    repository: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    related_entities: list[str] = Field(default_factory=list)
    priority: int = Field(default=5, ge=0, le=9)
    status: EventStatus = EventStatus.PENDING
    _dedup_salt: str | None = None

    @property
    def dedup_key(self) -> str:
        """Stable dedup identity for the event.

        Events keyed by a payload entity (``entity_id`` or ``id``) dedup on that
        entity. Entity-less events (e.g. ``MANUAL``/``SCHEDULED``) fall back to a
        per-instance salt so they are never silently collapsed by ``store_event``.
        """
        entity = self.payload.get("entity_id") or self.payload.get("id")
        if entity is None:
            if self._dedup_salt is None:
                self._dedup_salt = uuid4().hex
            entity = self._dedup_salt
        return f"{self.event_type.value}:{self.source}:{entity}"
