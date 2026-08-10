from __future__ import annotations

from collections.abc import AsyncIterator

import pytest_asyncio

from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture(autouse=True)
async def isolated_db() -> AsyncIterator[None]:
    """Give each test its own fresh pool and ensure the fixture org exists.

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
        WHERE org_id = $1 AND dedup_key = ANY($2::STRING[])
        """,
        "org_x",
        ["manual.*:cli:task-9", "manual.*:cli:task-10"],
    )
    yield
    await close_pool()
