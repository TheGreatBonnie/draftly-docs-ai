import json

import pytest

from memory.cockroachdb import fetch_one
from memory.organizational import search_memory, store_memory
from memory.users import add_user_to_org, create_clerk_user

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_organizational_memory_roundtrip() -> None:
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
    assert any(r["id"] == memory_id for r in results)
    assert any(json.loads(r["value"]) == {"limit": 25} for r in results)


async def test_clerk_user_roundtrip() -> None:
    user_id = await create_clerk_user("clerk_user_123", email="a@b.co", name="Ada")
    fetched = await fetch_one(
        "SELECT id::text AS id, email, name FROM clerk_users WHERE clerk_user_id = $1",
        "clerk_user_123",
    )
    assert fetched is not None
    assert fetched["id"] == user_id
    assert fetched["email"] == "a@b.co"
    assert fetched["name"] == "Ada"


async def test_add_user_to_org() -> None:
    user_id = await create_clerk_user("clerk_user_456", email="c@d.co", name="Bob")
    link_id = await add_user_to_org("clerk_user_456", "org_x", role="org:member")
    assert link_id is not None
    row = await fetch_one(
        "SELECT user_id::text AS user_id, org_id FROM user_organizations WHERE id = $1",
        link_id,
    )
    assert row is not None
    assert row["user_id"] == user_id
    assert row["org_id"] == "org_x"
