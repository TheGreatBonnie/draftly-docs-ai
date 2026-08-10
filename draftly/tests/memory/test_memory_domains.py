from memory.cockroachdb import close_pool, execute, fetch_one, get_pool
from memory.organizational import search_memory, store_memory
from memory.users import create_clerk_user


async def _ensure_org(org_id: str) -> None:
    """agent_memory.org_id references organizations(clerk_org_id)."""
    await execute(
        """
        INSERT INTO organizations (clerk_org_id, clerk_org_name)
        VALUES ($1, $1)
        ON CONFLICT (clerk_org_id) DO NOTHING
        """,
        org_id,
    )


async def test_organizational_memory_roundtrip() -> None:
    await get_pool()
    try:
        await _ensure_org("org_x")
        memory_id = await store_memory(
            org_id="org_x",
            memory_type="organizational",
            key="api.pagination.default",
            value={"limit": 25},
            source="test",
        )
        assert memory_id is not None

        results = await search_memory(
            org_id="org_x", memory_type="organizational", key_pattern="pagination"
        )
        assert isinstance(results, list)
        assert any(r["id"] == memory_id for r in results)
    finally:
        await close_pool()


async def test_clerk_user_roundtrip() -> None:
    await get_pool()
    try:
        user_id = await create_clerk_user("clerk_user_123", email="a@b.co", name="Ada")
        fetched = await fetch_one(
            "SELECT id::text AS id, email FROM clerk_users WHERE clerk_user_id = $1",
            "clerk_user_123",
        )
        assert fetched is not None
        assert fetched["id"] == user_id
        assert fetched["email"] == "a@b.co"
    finally:
        await close_pool()
