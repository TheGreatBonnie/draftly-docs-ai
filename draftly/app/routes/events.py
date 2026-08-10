from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_verified_token
from domain.events import DocumentationEvent
from memory.cockroachdb import fetch_all
from runtime.events import store_event

router = APIRouter()


@router.get("")
async def list_events(
    org_id: str = "", limit: int = 50,
    token: dict = Depends(get_verified_token),
) -> dict:
    org = token.get("org_id") or org_id
    rows = await fetch_all(
        """
        SELECT id::text, dedup_key, event_type, source, repository, actor,
               priority, status, created_at
        FROM documentation_events
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        """,
        org,
        limit,
    )
    return {"events": rows}


@router.post("/ingest")
async def ingest_event(
    event: DocumentationEvent, token: dict = Depends(get_verified_token)
) -> dict:
    await store_event(event)
    return {"dedup_key": event.dedup_key}
