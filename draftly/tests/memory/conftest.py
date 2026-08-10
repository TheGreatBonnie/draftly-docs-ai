from __future__ import annotations

from collections.abc import AsyncIterator

import pytest_asyncio

from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture
async def memory_db() -> AsyncIterator[None]:
    """Fresh pool + org_x seed for live-DB memory tests.

    ``memory.cockroachdb`` caches a module-global pool; pytest-asyncio runs
    each test on a fresh function-scoped loop, so every DB test must close the
    pool it opened. ``agent_memory``/``user_organizations`` FK into
    ``organizations(clerk_org_id)``, so the org is seeded idempotently.
    """
    await get_pool()
    await execute(
        """
        INSERT INTO organizations (clerk_org_id, clerk_org_name)
        VALUES ($1, $1)
        ON CONFLICT (clerk_org_id) DO NOTHING
        """,
        "org_x",
    )
    yield
    await close_pool()
