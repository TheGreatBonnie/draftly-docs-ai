from memory.cockroachdb import close_pool, fetch_val, get_pool


async def test_pool_roundtrip() -> None:
    try:
        await get_pool()
        v = await fetch_val("SELECT 1 AS one")
        assert v == 1
    finally:
        await close_pool()
