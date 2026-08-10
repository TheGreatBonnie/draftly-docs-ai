import pytest

from memory.episodes import store_episode
from memory.reflections import store_reflection

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_episode_and_reflection_roundtrip() -> None:
    episode_id = await store_episode(
        org_id="org_x",
        workflow_id="wf-test",
        source="slack",
        input_summary="User asked about pagination",
        outcome="resolved",
    )
    assert episode_id is not None

    reflection_id = await store_reflection(
        org_id="org_x",
        lesson="Paginate all list endpoints at 25 by default",
        episode_id=episode_id,
        confidence=0.9,
    )
    assert reflection_id is not None
