import uuid

import pytest

from memory.cockroachdb import execute, fetch_one
from memory.procedural import create_workflow, get_workflow
from memory.reviewers import create_reviewer, get_reviewers_by_org

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_reviewer_roundtrip() -> None:
    reviewer = await create_reviewer(
        org_id="org_x",
        name="Grace",
        email=f"grace+{uuid.uuid4().hex[:8]}@acme.co",
    )
    reviewer_id = reviewer["id"]
    assert reviewer_id is not None
    reviewers = await get_reviewers_by_org("org_x")
    assert any(r["id"] == reviewer_id for r in reviewers)


async def test_workflow_roundtrip() -> None:
    await execute(
        """
        INSERT INTO support_threads (org_id, source, channel_id, thread_id)
        VALUES ($1, 'slack', 'channel-workflow-test', 'thread-workflow-test')
        ON CONFLICT (org_id, channel_id, thread_id) DO NOTHING
        """,
        "org_x",
    )
    thread_row = await fetch_one(
        """
        SELECT id::text AS id FROM support_threads
        WHERE org_id = $1 AND channel_id = $2 AND thread_id = $3
        """,
        "org_x",
        "channel-workflow-test",
        "thread-workflow-test",
    )
    assert thread_row is not None
    run_id = await create_workflow(
        org_id="org_x",
        thread_id=thread_row["id"],
        graph_state={},
        current_node="start",
    )
    assert run_id is not None
    run = await get_workflow(run_id)
    assert run is not None
    assert run["id"] == run_id
