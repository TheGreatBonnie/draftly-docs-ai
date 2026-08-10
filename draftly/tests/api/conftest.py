from __future__ import annotations

import asyncio

import pytest

from memory.cockroachdb import close_pool, execute, get_pool


@pytest.fixture
def seed_org_x() -> None:
    """Ensure ``org_x`` exists before live-DB API tests (fresh-DB safe).

    pytest collects ``tests/api`` before ``tests/memory``/``tests/runtime``
    alphabetically, so API tests must not rely on those suites having seeded
    the org. Pool lifecycle is fully contained (created and closed inside the
    test's own loop via ``asyncio.run``), so it never touches the app's
    lifespan pool.
    """
    async def _seed() -> None:
        await get_pool()
        await execute(
            """
            INSERT INTO organizations (clerk_org_id, clerk_org_name)
            VALUES ($1, $1)
            ON CONFLICT (clerk_org_id) DO NOTHING
            """,
            "org_x",
        )
        await close_pool()

    asyncio.run(_seed())
