from __future__ import annotations

from domain.events import DocumentationEvent, EventType


def normalize_github_webhook(org_id: str, payload: dict) -> DocumentationEvent:
    """Convert a GitHub webhook payload into a DocumentationEvent."""
    action = payload.get("action", "")
    repository = payload.get("repository", {}).get("full_name", "")

    if payload.get("pull_request"):
        pr = payload["pull_request"]
        actor = pr.get("user", {}).get("login")
        if action == "closed" and pr.get("merged"):
            event_type = EventType.GITHUB_PR_MERGED
        else:
            event_type = EventType.GITHUB_PR_OPENED
        entity = str(pr.get("number"))
        return DocumentationEvent(
            event_type=event_type, source="github", org_id=org_id,
            repository=repository, actor=actor,
            payload={"entity_id": entity, "title": pr.get("title", "")},
        )

    if payload.get("release"):
        actor = payload.get("sender", {}).get("login")
        entity = payload["release"].get("tag_name", "")
        return DocumentationEvent(
            event_type=EventType.GITHUB_RELEASE_CREATED, source="github",
            org_id=org_id, repository=repository, actor=actor,
            payload={"entity_id": entity},
        )

    if payload.get("issue"):
        actor = payload.get("sender", {}).get("login")
        entity = str(payload["issue"].get("number"))
        return DocumentationEvent(
            event_type=EventType.GITHUB_ISSUE_CREATED, source="github",
            org_id=org_id, repository=repository, actor=actor,
            payload={"entity_id": entity},
        )

    raise ValueError("unsupported github webhook payload")


def normalize_slack_message(
    org_id: str, channel_id: str, thread_ts: str, text: str, user: str | None = None
) -> DocumentationEvent:
    return DocumentationEvent(
        event_type=EventType.SLACK_SUPPORT_QUESTION, source="slack", org_id=org_id,
        actor=user,
        payload={
            "entity_id": f"{channel_id}:{thread_ts}",
            "channel_id": channel_id,
            "thread_ts": thread_ts,
            "text": text,
        },
    )
