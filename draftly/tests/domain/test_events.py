import pytest
from pydantic import ValidationError

from domain.events import DocumentationEvent, EventStatus, EventType


def test_event_roundtrip() -> None:
    e = DocumentationEvent(
        event_type=EventType.GITHUB_PR_OPENED,
        source="github",
        org_id="org_x",
        payload={"entity_id": "42"},
    )
    data = e.model_dump()
    assert DocumentationEvent.model_validate(data) == e


def test_dedup_key_from_entity() -> None:
    e = DocumentationEvent(
        event_type=EventType.SLACK_SUPPORT_QUESTION,
        source="slack",
        org_id="org_x",
        payload={"entity_id": "C123:1.5"},
    )
    assert e.dedup_key == "slack.support_question:slack:C123:1.5"


def test_defaults() -> None:
    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x")
    assert e.status == EventStatus.PENDING
    assert e.priority == 5
    assert e.payload == {}


def test_invalid_priority_rejected() -> None:
    with pytest.raises(ValidationError):
        DocumentationEvent(
            event_type=EventType.MANUAL, source="cli", org_id="org_x", priority=10
        )
