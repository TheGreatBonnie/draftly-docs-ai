import pytest

from memory.vector_store import _normalize_url


def test_normalize_url() -> None:
    assert _normalize_url("postgresql://root@h:26257/d?sslmode=disable").startswith(
        "cockroachdb://"
    )
    assert _normalize_url("cockroachdb://x") == "cockroachdb://x"


@pytest.mark.skipif(
    not __import__("config").settings.requesty_api_key,
    reason="REQUESTY_API_KEY required for embedding calls",
)
async def test_hybrid_search_needs_schema() -> None:
    from memory.cockroachdb import close_pool, get_pool
    from memory.vector_store import hybrid_search

    await get_pool()
    try:
        results = await hybrid_search("org_x", "paginate results", k=5)
        assert isinstance(results, list)
    finally:
        await close_pool()
