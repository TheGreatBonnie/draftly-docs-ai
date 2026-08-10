from __future__ import annotations

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth import get_verified_token
from domain.events import DocumentationEvent
from memory.cockroachdb import fetch_all
from runtime.events import store_event

router = APIRouter()


@router.get("")
async def list_events(
    org_id: str = "",
    limit: int = Query(50, ge=1, le=500),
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
    return {"events": [dict(row) for row in rows]}


@router.post("/ingest")
async def ingest_event(
    event: DocumentationEvent, token: dict = Depends(get_verified_token)
) -> dict:
    try:
        await store_event(event)
    except asyncpg.ForeignKeyViolationError:
        raise HTTPException(
            status_code=400,
            detail=f"unknown organization: {event.org_id}",
        ) from None
    return {"dedup_key": event.dedup_key}
