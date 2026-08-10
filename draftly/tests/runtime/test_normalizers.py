import pytest

from domain.events import EventType
from runtime.normalizers import (
    normalize_github_webhook,
    normalize_slack_message,
)


def test_github_pr_opened() -> None:
    payload = {
        "action": "opened",
        "pull_request": {"number": 42, "title": "Rename /users", "user": {"login": "ada"}},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_PR_OPENED
    assert e.repository == "acme/api"
    assert e.actor == "ada"
    assert e.dedup_key == "github.pr.opened:github:42"


def test_github_pr_merged() -> None:
    payload = {
        "action": "closed",
        "pull_request": {"number": 7, "merged": True, "user": {"login": "grace"}},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_PR_MERGED


def test_github_release_created() -> None:
    payload = {
        "action": "created",
        "release": {"tag_name": "v1.2.0"},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_RELEASE_CREATED


def test_github_issue_created() -> None:
    payload = {
        "action": "opened",
        "issue": {"number": 99},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_ISSUE_CREATED


def test_unsupported_payload_rejected() -> None:
    with pytest.raises(ValueError):
        normalize_github_webhook("org_x", {"action": "ping"})


def test_slack_message() -> None:
    e = normalize_slack_message("org_x", "C123", "1.5", "How do I paginate?", user="U1")
    assert e.event_type == EventType.SLACK_SUPPORT_QUESTION
    assert e.payload["channel_id"] == "C123"
    assert e.dedup_key == "slack.support_question:slack:C123:1.5"
