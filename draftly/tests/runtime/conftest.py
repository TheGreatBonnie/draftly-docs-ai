from __future__ import annotations

from collections.abc import AsyncIterator

import pytest_asyncio

from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture
async def isolated_db() -> AsyncIterator[None]:
    """Give DB-backed tests a fresh pool and a clean org_x event slate.

    ``memory.cockroachdb`` caches a module-global pool; with pytest-asyncio's
    function-scoped event loops, a pool created in one test's loop breaks once
    that loop closes. Closing the pool here matches the per-test lifecycle used
    by the other DB-backed tests.
    """
    await get_pool()
    await execute(
        """
        INSERT INTO organizations (clerk_org_id, clerk_org_name)
        VALUES ('org_x', 'org_x')
        ON CONFLICT (clerk_org_id) DO NOTHING
        """
    )
    await execute(
        """
        DELETE FROM documentation_events
        WHERE org_id = $1 AND event_type = $2
        """,
        "org_x",
        "manual.*",
    )
    yield
    await execute(
        """
        DELETE FROM documentation_events
        WHERE org_id = $1 AND event_type = $2
        """,
        "org_x",
        "manual.*",
    )
    await close_pool()
