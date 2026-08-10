import pytest

from memory.cockroachdb import fetch_one
from memory.consolidation import consolidate
from memory.organizations import get_or_create_org_by_clerk

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_organization_roundtrip() -> None:
    org_id = await get_or_create_org_by_clerk("clerk_org_xyz", "Acme")
    assert org_id == "clerk_org_xyz"
    row = await fetch_one(
        "SELECT clerk_org_id FROM organizations WHERE clerk_org_id = $1",
        "clerk_org_xyz",
    )
    assert row is not None


async def test_consolidation_no_episodes() -> None:
    count = await consolidate(org_id="org_x")
    assert count == 0
