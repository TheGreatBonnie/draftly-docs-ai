from __future__ import annotations

from pathlib import Path

import asyncpg  # type: ignore[import-untyped]
import structlog

from memory.cockroachdb import get_pool

logger = structlog.get_logger()

SCHEMA_DIR = Path(__file__).resolve().parent


async def apply_schema(pool: asyncpg.Pool | None = None) -> None:
    """Apply the idempotent full schema to a cluster.

    The leading ``SET CLUSTER SETTING`` line must run as its own statement:
    CockroachDB rejects it inside a multi-statement transaction. It is also
    best-effort — a restricted cluster must not block the rest of the schema.
    """
    pool = pool or await get_pool()
    schema = (SCHEMA_DIR / "schema.sql").read_text()
    lines = schema.splitlines()
    cluster_settings = [line for line in lines if line.strip().startswith("SET CLUSTER SETTING")]
    remaining = "\n".join(line for line in lines if line not in cluster_settings)
    for statement in cluster_settings:
        try:
            await pool.execute(statement)
        except Exception:
            logger.warning("cluster_setting_skipped", statement=statement, exc_info=True)
    await pool.execute(remaining, timeout=300)
