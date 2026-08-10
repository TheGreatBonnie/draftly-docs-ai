from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI

from app.routes import drift, evaluations, events, health, memory
from memory.cockroachdb import close_pool, get_pool

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    await get_pool()
    logger.info("draftly_started")
    yield
    await close_pool()


app = FastAPI(title="Draftly", lifespan=lifespan)

app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(events.router, prefix="/api/events", tags=["events"])
app.include_router(memory.router, prefix="/api/memory", tags=["memory"])
app.include_router(drift.router, prefix="/api/drift", tags=["drift"])
app.include_router(evaluations.router, prefix="/api/evaluations", tags=["evaluations"])
