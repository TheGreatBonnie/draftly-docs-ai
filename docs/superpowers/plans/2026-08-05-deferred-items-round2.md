# Deferred Items Round 2 — Implementation Plan (TDD)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

## ⚠️ Execution status & pivots (2026-08-05)

- **Status: DONE — 13/13 tasks complete.** Spec: `docs/superpowers/specs/2026-08-05-deferred-items-round2-design.md` (committed `47eafda`).
- **Final state:** agent `master` merged `feat/deferred-round2` (`--no-ff`, merge commit `1fb8613`), pushed; frontend `main` fast-forwarded `cdab219 → 073ebd0`, pushed. Root repo: plan committed, submodule pointers updated, `master` pushed.
- **Baseline:** round-1 merged to `agent` `master` @ `9851f1f` (405 tests passing), frontend `main` @ `cdab219`. 28 pre-existing ruff errors live in untouched test files (`tests/memory/test_organizational.py`, `test_reflections.py`, `test_consolidation.py`, `tests/api/test_memory_routes.py` — baseline from round 1, do NOT "fix" them); 1 pre-existing mypy error at `src/integrations/slack_mcp.py:47`.
- **Conventions (from round 1):**
  - TDD: write failing test → run to confirm FAIL → implement → run to confirm PASS → commit per task. Work on a fresh branch `feat/deferred-round2` off `agent` `master`.
  - Migrations: file in `infrastructure/cockroachdb/migrations/NNN_*.sql` (idempotent), apply live via `psql "$COCKROACHDB_URL" -f <file>` (`.env` in `agent/`), sync `schema.sql`, record in `MIGRATIONS.md`.
  - Ruff gate = clean on plan-touched files only. Do NOT run the full-repo `ruff check src tests` expecting zero errors; instead run `uv run ruff check <touched files>`.
  - Frontend: follow `frontend/AGENTS.md` — verify against `node_modules/next/dist/docs` before writing Next.js code. This plan's frontend change is a pure client-component JSX block (no Next.js-specific APIs), but confirm the "use client" page pattern is unchanged by reading the relevant guide first.
- **Pivots (known, baked into tasks):**
  1. `store_reflection` / `link_episode_reflection` / `increment_reflection_frequency` have no `conn` param today and reflect.py is NOT transactional — Task 8 adds `conn` params (default `None`, behavior unchanged) so consolidation can be atomic without touching reflect.py.
  2. Round-1 plan note "store_reflection + link_episode_reflection in one transaction()" was aspirational; this plan actually implements it.
- **Pivots (hit during execution):**
  1. **Live cluster was missing migration 016 entirely** (drift: MIGRATIONS.md logged it applied Aug 2, but `embeddings` had no promoted columns and no domain tables). Task 7's live apply of 019 failed (`column "e.org_id" does not exist`); per human approval, applied 016 first (backfilled 390 embeddings rows, created domain tables), then 019 (0 orphans, `org_id NOT NULL`). Cluster now matches code + MIGRATIONS.md.
  2. **Task 10 plan text had test bugs**: the batching test's `transaction` patch needed `return_value=AsyncMock()` (bare `AsyncMock()` call returns a coroutine); the provider/model test needed `return_value=(ConsolidationOutput(), "")` on the LLM mock (unpacking a default mock raises); the assertion `"4." in calls[2]` was unsatisfiable — `_build_prompt` numbers per-batch, so it's `"0. Lesson 4" in calls[2]` (consistent with bounds-checked `batch[idx]` linking); and `if not isinstance(parsed, ConsolidationOutput)` replaces `if parsed is None` for mypy (behavior-identical).
  3. **Task 12 gate caught a real-DB test**: `test_consolidate_uses_llm_model_and_requesty_provider` (plan's text) did not mock `transaction`, so the empty `ConsolidationOutput()` path opened a REAL transaction — passed standalone, failed in the full suite (`ConnectionDoesNotExistError`). Fixed by adding the `transaction` mock (commit `d45104c`); full suite then 444 passed.
  4. **`feat/deferred-round2` contained 8 pre-existing commits** not in this plan (metrics endpoints `20532c2`, ADLC monitor `a88bfef`, escalated support_thread status `1c56aac` incl. migration 020, trace persistence `825d482`, plus `129f929`, `4c18811`, `916759b`, `616aee5`). Per human approval, merged the entire branch (not just the 13 tasks) — agent merge commit `1fb8613`. Same for frontend `feat/adlc-monitor-metrics` (contained monitor UI work) — fast-forwarded into `main` per human approval.
  5. **Task 10 review follow-ups (non-blocking, not implemented):** deduped episodes are never retired from the candidate set (`NOT EXISTS` filters by episode; dedupe path creates no `memory_links` row, so deduped episodes re-fetch on every cycle — frequency inflation + token cost); no test pins mid-batch rollback (rollback inherited from asyncpg).

**Goal:** Close the four deferred code items from the round-1 plan per spec: (1) memory key versioning with an archive table + read API, (2) backfill/cleanup/enforce `embeddings.org_id` NOT NULL, (3) replace the consolidation stub with a real batched LLM pass with atomic, deduped writes, (4) render the Task-19 quality metrics on the memory page. Each change TDD.

**Architecture:** Backend changes land in the **agent submodule** (`/Applications/Projects/hackathon/draftly-ai/agent`): a new `agent_memory_versions` table + a single data-modifying CTE in `store_memory` (works with and without `conn`); a new org-scoped `GET /api/memory/versions` route in `src/api/routes/memory.py`; migration 019 cleaning embeddings; `src/memory/consolidation.py` rewritten to batch episodes → `call_llm_structured` → one atomic `transaction()`. Frontend change is one new JSX panel in `frontend/app/(app)/memory/page.tsx` (no new API or dependency).

**Tech Stack:** Python 3.11, asyncpg, FastAPI, Pydantic v2, CockroachDB Cloud, pytest + pytest-asyncio, ruff, mypy. Frontend: React 19, Tailwind v4, Material Symbols.

**Verification commands (run in `agent/`):**
- `uv run pytest`
- `uv run ruff check src/memory/consolidation.py src/memory/reflections.py src/memory/organizational.py src/api/routes/memory.py tests/memory/test_consolidation.py tests/memory/test_reflections.py tests/memory/test_organizational.py tests/api/test_memory_routes.py tests/infrastructure/`
- `uv run mypy src` (gate: only the pre-existing `src/integrations/slack_mcp.py:47` error)

---

## Task 1: Baseline check

**Files:** none (no code changes).

- [x] **Step 1: Confirm green baseline on `master`**

Run (in `agent/`): `git status --short && uv run pytest -q`
Expected: clean tree, `405 passed`. Record the count.

- [x] **Step 2: Create the feature branch**

Run: `git checkout -b feat/deferred-round2`
Expected: branch created.

- [x] **Step 3: Commit (no-op marker, if desired)**

Branch creation needs no commit. Proceed to Task 2.

---

## Task 2: Migration 018 — `agent_memory_versions` table

**Files:**
- Create: `agent/infrastructure/cockroachdb/migrations/018_add_memory_versions.sql`
- Create: `agent/tests/infrastructure/test_migration_018.py`

- [x] **Step 1: Write the failing test**

Create `agent/tests/infrastructure/test_migration_018.py`:

```python
from pathlib import Path

MIGRATION = (
    Path(__file__).resolve().parent.parent.parent
    / "infrastructure/cockroachdb/migrations/018_add_memory_versions.sql"
)


def test_migration_018_defines_versions_table_idempotently():
    assert MIGRATION.exists()
    sql = MIGRATION.read_text()
    assert "CREATE TABLE IF NOT EXISTS agent_memory_versions" in sql
    assert "REFERENCES agent_memory(id) ON DELETE CASCADE" in sql
    assert "CREATE INDEX IF NOT EXISTS" in sql


def test_schema_sql_stays_in_sync_with_versions_table():
    schema = (
        Path(__file__).resolve().parent.parent.parent
        / "infrastructure/cockroachdb/schema.sql"
    ).read_text()
    assert "CREATE TABLE IF NOT EXISTS agent_memory_versions" in schema
```

- [x] **Step 2: Run to confirm it fails**

Run: `uv run pytest tests/infrastructure/test_migration_018.py -v`
Expected: FAIL — file does not exist.

- [x] **Step 3: Write the migration**

Create `agent/infrastructure/cockroachdb/migrations/018_add_memory_versions.sql`:

```sql
-- 018: Archive agent_memory pre-images so upserts keep full history.
-- Idempotent (CockroachDB DDL). Written atomically with the store_memory upsert.

CREATE TABLE IF NOT EXISTS agent_memory_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    memory_id UUID NOT NULL REFERENCES agent_memory(id) ON DELETE CASCADE,
    version INT NOT NULL,
    value JSONB,
    source STRING,
    confidence FLOAT,
    superseded_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_memory_versions_memory
    ON agent_memory_versions (memory_id, version);
```

- [x] **Step 4: Run to confirm it passes**

Run: `uv run pytest tests/infrastructure/test_migration_018.py -v`
Expected: PASS (schema-sync assertion fails until Task 5 — see below).

> Note: `test_schema_sql_stays_in_sync_with_versions_table` will FAIL until Task 5 adds the table to `schema.sql`. If you prefer green-only commits, defer running the schema assertion until Task 5 and instead run only the first test here: `uv run pytest tests/infrastructure/test_migration_018.py::test_migration_018_defines_versions_table_idempotently -v`.

- [x] **Step 5: Commit**

```bash
git add infrastructure/cockroachdb/migrations/018_add_memory_versions.sql tests/infrastructure/test_migration_018.py
git commit -m "feat(memory): migration 018 archives agent_memory pre-images"
```

---

## Task 3: `store_memory` archive-on-conflict CTE

**Files:**
- Modify: `agent/src/memory/organizational.py:33-50`
- Test: `agent/tests/memory/test_organizational.py` (add)

- [x] **Step 1: Write the failing test**

Append to `agent/tests/memory/test_organizational.py`:

```python
@pytest.mark.asyncio
async def test_store_memory_archives_pre_image_on_conflict():
    from src.memory.organizational import store_memory

    with patch(
        "src.memory.organizational.fetch_one", new_callable=AsyncMock
    ) as mock_fetch:
        mock_fetch.return_value = {"id": "mem-1"}
        await store_memory("org-1", "organizational", "key-1", {"v": 2})

    sql = mock_fetch.await_args.args[0]
    assert "agent_memory_versions" in sql
    assert "INSERT INTO agent_memory_versions" in sql
    assert "MAX(version)" in sql
    assert "ON CONFLICT (org_id, key)" in sql
    assert "SELECT id FROM upserted" in sql
```

- [x] **Step 2: Run to confirm it fails**

Run: `uv run pytest tests/memory/test_organizational.py::test_store_memory_archives_pre_image_on_conflict -v`
Expected: FAIL — `"agent_memory_versions"` not in current SQL.

- [x] **Step 3: Implement the CTE**

Replace the `query` in `agent/src/memory/organizational.py` (`store_memory`, lines 33-41) with:

```python
    query = """
        WITH archived AS (
            INSERT INTO agent_memory_versions (memory_id, version, value, source, confidence)
            SELECT am.id,
                   COALESCE(
                       (SELECT MAX(version) FROM agent_memory_versions v
                        WHERE v.memory_id = am.id), 0
                   ) + 1,
                   am.value, am.source, am.confidence
            FROM agent_memory am
            WHERE am.org_id = $1 AND am.key = $3
            RETURNING memory_id
        ), upserted AS (
            INSERT INTO agent_memory
                (org_id, memory_type, key, value, source, confidence, last_accessed)
            VALUES ($1, $2, $3, $4::jsonb, $5, $6, now())
            ON CONFLICT (org_id, key)
            DO UPDATE SET value = excluded.value, source = excluded.source,
                          confidence = excluded.confidence, last_accessed = now()
            RETURNING id::text AS id
        )
        SELECT id FROM upserted
    """
```

Arguments, `fetch_one` / `fetch_one_conn` branching, and the `row["id"]` contract are unchanged. New inserts insert nothing into `archived` (the `SELECT` finds no row), satisfying requirement V2.

- [x] **Step 4: Run the full organizational test file to confirm all pass**

Run: `uv run pytest tests/memory/test_organizational.py -v`
Expected: PASS (4 existing tests + 1 new). The existing conn-path and last_accessed tests confirm V4/V3 invariants.

- [x] **Step 5: Commit**

```bash
git add src/memory/organizational.py tests/memory/test_organizational.py
git commit -m "feat(memory): archive pre-image atomically in store_memory upsert"
```

---

## Task 4: `GET /api/memory/versions` read API

**Files:**
- Modify: `agent/src/api/routes/memory.py` (append route)
- Test: `agent/tests/api/test_memory_routes.py` (append)

- [x] **Step 1: Write the failing test**

Append to `agent/tests/api/test_memory_routes.py`:

```python
@pytest.mark.asyncio
async def test_memory_versions_returns_ordered_history():
    from src.api.routes.memory import memory_versions

    rows = [
        {"version": 1, "value": {"v": 1}, "source": "slack",
         "confidence": 1.0, "superseded_at": "2026-08-05T00:00:00Z"},
        {"version": 2, "value": {"v": 2}, "source": "email",
         "confidence": 0.9, "superseded_at": "2026-08-05T01:00:00Z"},
    ]
    with patch(
        "src.api.routes.memory.fetch_all", new_callable=AsyncMock, return_value=rows
    ) as mock_all:
        result = await memory_versions(key="key-1", token={"org_id": "org-1"})

    assert result == rows
    sql = " ".join(mock_all.await_args.args[0].split())
    assert "agent_memory_versions v" in sql
    assert "ON m.id = v.memory_id" in sql
    assert "m.org_id = $1 AND m.key = $2" in sql
    assert "ORDER BY v.version ASC" in sql


@pytest.mark.asyncio
async def test_memory_versions_returns_empty_without_key_or_org():
    from src.api.routes.memory import memory_versions

    with patch("src.api.routes.memory.fetch_all", new_callable=AsyncMock) as mock_all:
        assert await memory_versions(key="", token={"org_id": "org-1"}) == []
        assert await memory_versions(key="key-1", token={}) == []

    mock_all.assert_not_awaited()
```

- [x] **Step 2: Run to confirm it fails**

Run: `uv run pytest tests/api/test_memory_routes.py -v`
Expected: FAIL — `memory_versions` not defined.

- [x] **Step 3: Implement the route**

Append to `agent/src/api/routes/memory.py`:

```python
@router.get("/versions")
async def memory_versions(
    key: str = "",
    token: dict = Depends(get_verified_token),
) -> list[dict]:
    org_id = token.get("org_id")
    if not org_id or not key:
        return []
    return await fetch_all(
        """
        SELECT v.version, v.value, v.source, v.confidence,
               v.superseded_at::text as superseded_at
        FROM agent_memory_versions v
        JOIN agent_memory m ON m.id = v.memory_id
        WHERE m.org_id = $1 AND m.key = $2
        ORDER BY v.version ASC
        """,
        org_id,
        key,
    )
```

- [x] **Step 4: Run to confirm it passes**

Run: `uv run pytest tests/api/test_memory_routes.py -v`
Expected: PASS (3 existing + 2 new).

- [x] **Step 5: Commit**

```bash
git add src/api/routes/memory.py tests/api/test_memory_routes.py
git commit -m "feat(api): GET /api/memory/versions returns org-scoped memory history"
```

---

## Task 5: Sync `schema.sql`, record MIGRATIONS.md, apply 018 live

**Files:**
- Modify: `agent/infrastructure/cockroachdb/schema.sql`
- Modify: `agent/infrastructure/cockroachdb/MIGRATIONS.md`

- [x] **Step 1: Add `agent_memory_versions` to `schema.sql`**

In `agent/infrastructure/cockroachdb/schema.sql`, after the `agent_memory` table block (ends around line 133 with its `UNIQUE (org_id, key)` constraint), add:

```sql
-- Archive of agent_memory pre-images on upsert (migration 018).
CREATE TABLE IF NOT EXISTS agent_memory_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    memory_id UUID NOT NULL REFERENCES agent_memory(id) ON DELETE CASCADE,
    version INT NOT NULL,
    value JSONB,
    source STRING,
    confidence FLOAT,
    superseded_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_memory_versions_memory
    ON agent_memory_versions (memory_id, version);
```

- [x] **Step 2: Confirm the full migration-018 test now passes**

Run: `uv run pytest tests/infrastructure/test_migration_018.py -v`
Expected: PASS — both assertions now green.

- [x] **Step 3: Record in MIGRATIONS.md**

Append to `agent/infrastructure/cockroachdb/MIGRATIONS.md` under the Migration Log:

```markdown
### Aug 5 — Migration 018 (memory version archive)
```bash
psql "$COCKROACHDB_URL" -f infrastructure/cockroachdb/migrations/018_add_memory_versions.sql
```
Adds `agent_memory_versions`, an archive of `agent_memory` pre-images written atomically by the `store_memory` upsert CTE. `agent_memory` remains the single current row (`UNIQUE (org_id, key)` intact); history is read via `GET /api/memory/versions`. Re-running is safe: all DDL is `IF NOT EXISTS`.
```

- [x] **Step 4: Apply the migration to CockroachDB Cloud**

Run: `psql "$COCKROACHDB_URL" -f infrastructure/cockroachdb/migrations/018_add_memory_versions.sql`
Expected: `CREATE TABLE`, `CREATE INDEX` succeeded messages. (`.env` in `agent/` supplies `COCKROACHDB_URL`; same Cloud cluster as round 1.)

- [x] **Step 5: Commit**

```bash
git add infrastructure/cockroachdb/schema.sql infrastructure/cockroachdb/MIGRATIONS.md
git commit -m "chore(memory): sync schema.sql and MIGRATIONS.md for migration 018"
```

---

## Task 6: Migration 019 — embeddings `org_id` cleanup + NOT NULL

**Files:**
- Create: `agent/infrastructure/cockroachdb/migrations/019_embeddings_org_id_cleanup.sql`
- Create: `agent/tests/infrastructure/test_migration_019.py`

- [x] **Step 1: Write the failing test**

Create `agent/tests/infrastructure/test_migration_019.py`:

```python
from pathlib import Path

MIGRATION = (
    Path(__file__).resolve().parent.parent.parent
    / "infrastructure/cockroachdb/migrations/019_embeddings_org_id_cleanup.sql"
)


def test_migration_019_cleans_and_restricts_org_id():
    assert MIGRATION.exists()
    sql = MIGRATION.read_text()
    assert "UPDATE embeddings" in sql
    assert "SELECT d.org_id FROM documentation d" in sql
    assert "SELECT s.org_id FROM support_threads s" in sql
    assert "DELETE FROM embeddings WHERE org_id IS NULL" in sql
    assert "SET NOT NULL" in sql


def test_schema_sql_marks_embeddings_org_id_not_null():
    schema = (
        Path(__file__).resolve().parent.parent.parent
        / "infrastructure/cockroachdb/schema.sql"
    ).read_text()
    assert "org_id STRING NOT NULL" in schema
```

- [x] **Step 2: Run to confirm it fails**

Run: `uv run pytest tests/infrastructure/test_migration_019.py -v`
Expected: FAIL — file does not exist.

- [x] **Step 3: Write the migration**

Create `agent/infrastructure/cockroachdb/migrations/019_embeddings_org_id_cleanup.sql`:

```sql
-- 019: Backfill remaining NULL embeddings.org_id from source tables, drop true
-- orphans, then enforce NOT NULL. Idempotent: after the first run there are no
-- NULL rows, so steps 1-2 are no-ops and step 3 is already satisfied.

-- 1. Backfill from source tables by content_id
UPDATE embeddings e
SET org_id = COALESCE(
    (SELECT d.org_id FROM documentation d WHERE d.id::text = e.content_id),
    (SELECT s.org_id FROM support_threads s WHERE s.id::text = e.content_id),
    e.org_id
)
WHERE e.org_id IS NULL
  AND e.content_type IN ('documentation', 'support_threads');

-- 2. Delete true orphans (no recoverable org; unreachable by any search path)
DELETE FROM embeddings WHERE org_id IS NULL;

-- 3. Enforce the invariant going forward
ALTER TABLE embeddings ALTER COLUMN org_id SET NOT NULL;
```

- [x] **Step 4: Run to confirm it passes**

Run: `uv run pytest tests/infrastructure/test_migration_019.py::test_migration_019_cleans_and_restricts_org_id -v`
Expected: PASS (`test_schema_sql_marks_embeddings_org_id_not_null` still fails until Task 7).

- [x] **Step 5: Commit**

```bash
git add infrastructure/cockroachdb/migrations/019_embeddings_org_id_cleanup.sql tests/infrastructure/test_migration_019.py
git commit -m "feat(memory): migration 019 backfills, deletes, and enforces embeddings.org_id"
```

---

## Task 7: Sync `schema.sql`, record MIGRATIONS.md, apply 019 live

**Files:**
- Modify: `agent/infrastructure/cockroachdb/schema.sql`
- Modify: `agent/infrastructure/cockroachdb/MIGRATIONS.md`

- [x] **Step 1: Mark `embeddings.org_id` NOT NULL in `schema.sql`**

In `agent/infrastructure/cockroachdb/schema.sql` line 75, change:

```sql
ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS org_id STRING;
```

to:

```sql
ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS org_id STRING NOT NULL;
```

- [x] **Step 2: Confirm the full migration-019 test now passes**

Run: `uv run pytest tests/infrastructure/test_migration_019.py -v`
Expected: PASS — both assertions green. Also re-run `uv run pytest tests/infrastructure/test_migration_016.py -v` — the round-1 assertion `"ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS org_id" in schema` is a prefix of the new line, so it must still pass.

- [x] **Step 3: Record in MIGRATIONS.md**

Append to `agent/infrastructure/cockroachdb/MIGRATIONS.md`:

```markdown
### Aug 5 — Migration 019 (embeddings org_id cleanup)
```bash
psql "$COCKROACHDB_URL" -f infrastructure/cockroachdb/migrations/019_embeddings_org_id_cleanup.sql
```
Backfills `embeddings.org_id` for `documentation`/`support_threads` rows from the source tables (join on `content_id`), deletes rows still NULL (unreachable dead weight), then sets `org_id NOT NULL`. Every write path already supplies `org_id`, so the constraint is safe. Re-running is safe.
```

- [x] **Step 4: Apply the migration to CockroachDB Cloud**

Run: `psql "$COCKROACHDB_URL" -f infrastructure/cockroachdb/migrations/019_embeddings_org_id_cleanup.sql`
Expected: UPDATE/DELETE/ALTER succeeded messages.

- [x] **Step 5: Commit**

```bash
git add infrastructure/cockroachdb/schema.sql infrastructure/cockroachdb/MIGRATIONS.md
git commit -m "chore(memory): sync schema.sql and MIGRATIONS.md for migration 019"
```

---

## Task 8: Conn-aware reflection helpers

**Files:**
- Modify: `agent/src/memory/reflections.py`
- Test: `agent/tests/memory/test_reflections.py` (add)

Adds `conn: Any = None` to `store_reflection`, `increment_reflection_frequency`, `link_episode_reflection`, plus a new `find_active_reflection`. With `conn=None` (the only current caller, reflect.py) behavior is byte-identical.

- [x] **Step 1: Write the failing tests**

Append to `agent/tests/memory/test_reflections.py`:

```python
@pytest.mark.asyncio
async def test_store_reflection_uses_conn_when_provided():
    from src.memory.reflections import store_reflection

    mock_conn = AsyncMock()
    mock_conn.fetchrow.return_value = {"id": "ref-1"}
    result = await store_reflection(
        "org-1", "ep-1", "lesson", 0.8, ["tag"], conn=mock_conn
    )
    assert result == "ref-1"
    mock_conn.fetchrow.assert_awaited_once()


@pytest.mark.asyncio
async def test_link_episode_reflection_uses_conn_when_provided():
    from src.memory.reflections import link_episode_reflection

    mock_conn = AsyncMock()
    await link_episode_reflection("org-1", "ep-1", "ref-1", conn=mock_conn)
    mock_conn.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_increment_reflection_frequency_uses_conn_when_provided():
    from src.memory.reflections import increment_reflection_frequency

    mock_conn = AsyncMock()
    await increment_reflection_frequency("ref-1", conn=mock_conn)
    mock_conn.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_find_active_reflection_returns_id():
    from src.memory.reflections import find_active_reflection

    with patch("src.memory.reflections.fetch_one", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = {"id": "ref-1"}
        result = await find_active_reflection("org-1", "Always use transactions.")
    assert result == "ref-1"
    sql = " ".join(mock_fetch.await_args.args[0].split())
    assert "status = 'active'" in sql
    assert "lower(lesson) = lower($2)" in sql
    assert mock_fetch.await_args.args[1] == "org-1"


@pytest.mark.asyncio
async def test_find_active_reflection_returns_none_when_missing():
    from src.memory.reflections import find_active_reflection

    with patch("src.memory.reflections.fetch_one", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = None
        assert await find_active_reflection("org-1", "lesson") is None
```

- [x] **Step 2: Run to confirm they fail**

Run: `uv run pytest tests/memory/test_reflections.py -v`
Expected: FAIL — no `conn` kwarg accepted; `find_active_reflection` not defined.

- [x] **Step 3: Implement**

Rewrite `agent/src/memory/reflections.py` as:

```python
from __future__ import annotations

from typing import Any, cast

import structlog

from src.database import execute, execute_conn, fetch_one, fetch_one_conn

logger = structlog.get_logger()


async def store_reflection(
    org_id: str,
    episode_id: str | None,
    lesson: str,
    confidence: float,
    tags: list[str] | None = None,
    conn: Any = None,
) -> str:
    query = """
        INSERT INTO reflections (org_id, episode_id, lesson, confidence, tags)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id::text
        """
    args = (org_id, episode_id, lesson, confidence, tags or [])
    if conn is not None:
        row = await fetch_one_conn(conn, query, *args)
    else:
        row = await fetch_one(query, *args)
    if row is None:
        raise RuntimeError("reflection row missing after insert")
    logger.info("reflection_stored", id=row["id"], episode_id=episode_id)
    return cast(str, row["id"])


async def find_active_reflection(
    org_id: str, lesson: str, conn: Any = None
) -> str | None:
    query = """
        SELECT id::text FROM reflections
        WHERE org_id = $1 AND status = 'active' AND lower(lesson) = lower($2)
        """
    if conn is not None:
        row = await fetch_one_conn(conn, query, org_id, lesson)
    else:
        row = await fetch_one(query, org_id, lesson)
    return cast(str | None, row["id"] if row else None)


async def increment_reflection_frequency(reflection_id: str, conn: Any = None) -> None:
    query = "UPDATE reflections SET frequency = frequency + 1 WHERE id = $1"
    if conn is not None:
        await execute_conn(conn, query, reflection_id)
    else:
        await execute(query, reflection_id)


async def link_episode_reflection(
    org_id: str, episode_id: str, reflection_id: str, conn: Any = None
) -> None:
    query = """
        INSERT INTO memory_links (org_id, from_type, from_id, to_type, to_id, relation)
        VALUES ($1, 'episode', $2, 'reflection', $3, 'yields_reflection')
        """
    if conn is not None:
        await execute_conn(conn, query, org_id, episode_id, reflection_id)
    else:
        await execute(query, org_id, episode_id, reflection_id)
```

> Note: `store_reflection`'s `episode_id` type widens to `str | None` to allow consolidation's `episode_id=None` rows (episodes table FK is `ON DELETE SET NULL`). Existing tests pass `str` — no breakage.

- [x] **Step 4: Run to confirm they pass**

Run: `uv run pytest tests/memory/test_reflections.py -v`
Expected: PASS (6 existing + 5 new).

- [x] **Step 5: Commit**

```bash
git add src/memory/reflections.py tests/memory/test_reflections.py
git commit -m "feat(memory): conn-aware reflection helpers for atomic consolidation"
```

---

## Task 9: `consolidation_batch_size` config

**Files:**
- Modify: `agent/src/config.py:113-115`

- [x] **Step 1: Add the setting**

In `agent/src/config.py`, under the `# Memory consolidation` block:

```python
    # Memory consolidation
    consolidation_enabled: bool = False
    consolidation_interval_hours: int = 6
    consolidation_batch_size: int = 20
```

- [x] **Step 2: Verify config loads**

Run: `uv run python -c "from src.config import settings; print(settings.consolidation_batch_size)"`
Expected: `20`.

- [x] **Step 3: Commit**

```bash
git add src/config.py
git commit -m "feat(memory): add consolidation_batch_size setting (default 20)"
```

---

## Task 10: Consolidation LLM pass

**Files:**
- Modify: `agent/src/memory/consolidation.py` (full rewrite)
- Test: `agent/tests/memory/test_consolidation.py` (full rewrite)

Replaces the stub. Uses `call_llm_structured` (never raises; `(parsed, error)`), batches episodes, dedupes exact lessons, writes each batch inside one `transaction()`.

- [x] **Step 1: Write the failing tests**

Replace `agent/tests/memory/test_consolidation.py` entirely:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_consolidate_stores_reflections_and_links_in_transaction():
    from src.memory.consolidation import (
        ConsolidationOutput,
        ConsolidatedReflection,
        consolidate,
    )

    episodes = [
        {"id": "ep-1", "input_summary": "Always use transactions."},
        {"id": "ep-2", "input_summary": "Verify rollback on partial failure."},
    ]
    output = ConsolidationOutput(reflections=[
        ConsolidatedReflection(
            lesson="Always use transactions.", confidence=0.9,
            tags=["db"], episode_indices=[0],
        ),
        ConsolidatedReflection(
            lesson="Verify rollback on partial failure.", confidence=0.8,
            tags=[], episode_indices=[1],
        ),
    ])

    mock_tx = AsyncMock()
    mock_conn = mock_tx.__aenter__.return_value
    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock,
        return_value=episodes,
    ), patch(
        "src.memory.consolidation.call_llm_structured", new_callable=AsyncMock,
        return_value=(output, ""),
    ), patch(
        "src.memory.consolidation.transaction", return_value=mock_tx,
    ), patch(
        "src.memory.consolidation.find_active_reflection", new_callable=AsyncMock,
        return_value=None,
    ) as mock_find, patch(
        "src.memory.consolidation.store_reflection", new_callable=AsyncMock,
        return_value="ref-1",
    ) as mock_store, patch(
        "src.memory.consolidation.link_episode_reflection", new_callable=AsyncMock,
    ) as mock_link:
        created = await consolidate("org-1")

    assert created == 2
    assert mock_store.await_count == 2
    assert mock_link.await_count == 2
    assert mock_find.await_count == 2
    for call in mock_store.await_args_list:
        assert call.kwargs["conn"] is mock_conn


@pytest.mark.asyncio
async def test_consolidate_dedupes_exact_lesson():
    from src.memory.consolidation import (
        ConsolidationOutput,
        ConsolidatedReflection,
        consolidate,
    )

    episodes = [{"id": "ep-1", "input_summary": "Always use transactions."}]
    output = ConsolidationOutput(reflections=[
        ConsolidatedReflection(
            lesson="Always use transactions.", confidence=0.9,
            tags=["db"], episode_indices=[0],
        ),
    ])

    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock,
        return_value=episodes,
    ), patch(
        "src.memory.consolidation.call_llm_structured", new_callable=AsyncMock,
        return_value=(output, ""),
    ), patch(
        "src.memory.consolidation.transaction", return_value=AsyncMock(),
    ), patch(
        "src.memory.consolidation.find_active_reflection", new_callable=AsyncMock,
        return_value="ref-existing",
    ) as mock_find, patch(
        "src.memory.consolidation.store_reflection", new_callable=AsyncMock,
    ) as mock_store, patch(
        "src.memory.consolidation.increment_reflection_frequency", new_callable=AsyncMock,
    ) as mock_inc:
        created = await consolidate("org-1")

    assert created == 0
    mock_store.assert_not_awaited()
    mock_inc.assert_awaited_once()


@pytest.mark.asyncio
async def test_consolidate_writes_nothing_on_parse_failure():
    from src.memory.consolidation import consolidate

    episodes = [{"id": "ep-1", "input_summary": "Always use transactions."}]
    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock,
        return_value=episodes,
    ), patch(
        "src.memory.consolidation.call_llm_structured", new_callable=AsyncMock,
        return_value=(None, "parse error"),
    ) as mock_llm, patch(
        "src.memory.consolidation.transaction", new_callable=AsyncMock,
    ) as mock_tx, patch(
        "src.memory.consolidation.store_reflection", new_callable=AsyncMock,
    ) as mock_store:
        created = await consolidate("org-1")

    assert created == 0
    mock_store.assert_not_awaited()
    mock_tx.assert_not_awaited()


@pytest.mark.asyncio
async def test_consolidate_slices_into_batches_of_batch_size():
    from src.memory.consolidation import ConsolidationOutput, consolidate

    episodes = [{"id": f"ep-{i}", "input_summary": f"Lesson {i}"} for i in range(5)]
    calls = []

    async def fake_llm(prompt, schema, system_prompt, model, provider, temperature):
        calls.append(prompt)
        return (ConsolidationOutput(), "")

    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock,
        return_value=episodes,
    ), patch(
        "src.memory.consolidation.call_llm_structured", new_callable=AsyncMock,
        side_effect=fake_llm,
    ), patch(
        "src.memory.consolidation.settings", consolidation_batch_size=2,
    ), patch(
        "src.memory.consolidation.transaction", new_callable=AsyncMock,
    ):
        await consolidate("org-1")

    assert len(calls) == 3  # ceil(5 / 2)
    assert "0." in calls[0] and "Lesson 0" in calls[0]
    assert "4." in calls[2] and "Lesson 4" in calls[2]


@pytest.mark.asyncio
async def test_consolidate_uses_llm_model_and_requesty_provider():
    from src.memory.consolidation import consolidate

    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock,
        return_value=[{"id": "ep-1", "input_summary": "Lesson 1"}],
    ), patch(
        "src.memory.consolidation.call_llm_structured", new_callable=AsyncMock,
    ) as mock_llm, patch(
        "src.memory.consolidation.settings", consolidation_batch_size=20, llm_model="model-x",
    ):
        await consolidate("org-1")

    kwargs = mock_llm.await_args.kwargs
    assert kwargs["model"] == "model-x"
    assert kwargs["provider"] == "requesty"
    assert kwargs["temperature"] == 0.0


@pytest.mark.asyncio
async def test_consolidate_skips_episodes_with_existing_reflections():
    from src.memory import consolidation

    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock, return_value=[],
    ) as mock_fetch, patch(
        "src.memory.consolidation.call_llm_structured", new_callable=AsyncMock,
    ) as mock_llm:
        created = await consolidation.consolidate("org-1")

    assert created == 0
    mock_llm.assert_not_awaited()
    sql = mock_fetch.await_args.args[0]
    assert "NOT EXISTS" in sql
    assert "episode_id = episodes.id" in sql
```

- [x] **Step 2: Run to confirm they fail**

Run: `uv run pytest tests/memory/test_consolidation.py -v`
Expected: FAIL — new modules/attributes not defined.

- [x] **Step 3: Implement the rewrite**

Replace `agent/src/memory/consolidation.py` entirely:

```python
from __future__ import annotations

import structlog
from pydantic import BaseModel, Field

from src.config import settings
from src.database import fetch_all, transaction
from src.integrations.llm import call_llm_structured
from src.memory.reflections import (
    find_active_reflection,
    increment_reflection_frequency,
    link_episode_reflection,
    store_reflection,
)

logger = structlog.get_logger()

_SYSTEM_PROMPT = (
    "You distill durable, cross-episode lessons from documentation-agent "
    "episodes. Output JSON matching the schema: "
    "{reflections: [{lesson, confidence, tags, episode_indices}]}. "
    "episode_indices are 0-based positions into the provided numbered list. "
    "Skip run-specific or trivially duplicated lessons."
)


class ConsolidatedReflection(BaseModel):
    lesson: str
    confidence: float = Field(ge=0.0, le=1.0)
    tags: list[str] = []
    episode_indices: list[int] = []


class ConsolidationOutput(BaseModel):
    reflections: list[ConsolidatedReflection] = []


def _batch_episodes(episodes: list[dict], size: int) -> list[list[dict]]:
    return [episodes[i : i + size] for i in range(0, len(episodes), size)]


def _build_prompt(batch: list[dict]) -> str:
    lines = [
        f"{i}. {ep.get('input_summary') or '(no summary)'}"
        for i, ep in enumerate(batch)
    ]
    return (
        "Here are the most recent documentation-agent episodes:\n"
        + "\n".join(lines)
        + "\n\nDistill the durable lessons. For each lesson, list the episode "
        "indices it synthesizes (0-based)."
    )


async def consolidate(org_id: str) -> int:
    episodes = await fetch_all(
        """
        SELECT id::text as id, input_summary
        FROM episodes
        WHERE org_id = $1
          AND created_at > now() - interval '7 days'
          AND NOT EXISTS (
              SELECT 1 FROM reflections r
              WHERE r.org_id = episodes.org_id AND r.episode_id = episodes.id
          )
        ORDER BY created_at ASC
        """,
        org_id,
    )

    stored = 0
    for batch in _batch_episodes(episodes, settings.consolidation_batch_size):
        parsed, error = await call_llm_structured(
            _build_prompt(batch),
            ConsolidationOutput,
            system_prompt=_SYSTEM_PROMPT,
            model=settings.llm_model,
            provider="requesty",
            temperature=0.0,
        )
        if parsed is None:
            logger.warning("consolidation_llm_failed", org_id=org_id, error=error)
            continue

        async with transaction() as conn:
            for reflection in parsed.reflections:
                lesson = reflection.lesson.strip()
                if not lesson:
                    continue
                existing = await find_active_reflection(org_id, lesson, conn=conn)
                if existing is not None:
                    await increment_reflection_frequency(existing, conn=conn)
                    continue
                reflection_id = await store_reflection(
                    org_id, None, lesson, reflection.confidence, reflection.tags,
                    conn=conn,
                )
                stored += 1
                for idx in reflection.episode_indices:
                    if 0 <= idx < len(batch):
                        await link_episode_reflection(
                            org_id, batch[idx]["id"], reflection_id, conn=conn
                        )

    logger.info("consolidation_complete", org_id=org_id, stored=stored)
    return stored
```

- [x] **Step 4: Run the full consolidation test file**

Run: `uv run pytest tests/memory/test_consolidation.py -v`
Expected: PASS (6 new consolidation tests + `test_consolidation_loop_respects_enabled_flag` in the same file).

- [x] **Step 5: Commit**

```bash
git add src/memory/consolidation.py tests/memory/test_consolidation.py
git commit -m "feat(memory): LLM-powered consolidation with atomic deduped writes"
```

---

## Task 11: Memory Health panel (frontend)

**Files:**
- Modify: `frontend/app/(app)/memory/page.tsx`

Per `frontend/AGENTS.md`, verify the page conventions against `node_modules/next/dist/docs` (this change is a pure client-component JSX block using React state already on the page — no new Next.js APIs). `MemoryStats` in `frontend/api/types.ts` already carries all optional quality keys (Task 19); no type change needed.

- [x] **Step 1: Read the relevant Next.js docs (AGENTS.md gate)**

Run: `ls node_modules/next/dist/docs/ | rg -i "page|app|client"` (in `frontend/`) and read the pages/client-components guide. Confirm `"use client"` + App Router pages unchanged.
Expected: no breaking changes; page uses only React + Tailwind.

- [x] **Step 2: Typecheck the unmodified app to confirm baseline**

Run (in `frontend/`): `npx tsc --noEmit`
Expected: clean.

- [x] **Step 3: Implement the panel**

In `frontend/app/(app)/memory/page.tsx`, between the counts grid (`{stats && (...)}` block ending at line 86) and the Semantic Search panel, insert a new `{stats && (...)}` block:

```tsx
      {stats && (
        <div className="glass-panel mb-8 rounded-2xl p-6">
          <h2 className="mb-4 text-lg font-bold text-on-surface">Memory Health</h2>
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            <div>
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">schedule</span>
                  Stale memory
                </span>
                <span>{stats.stale_memory_count ?? 0}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full bg-secondary"
                  style={{ width: `${Math.min(100, (stats.stale_memory_rate ?? 0) * 100)}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-2xl font-bold text-on-surface">
                {stats.duplicate_embedding_groups ?? 0}
              </div>
              <div className="text-xs text-on-surface-variant">duplicate embeddings</div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-2xl font-bold text-on-surface">
                {stats.reflections?.count ?? 0}
              </div>
              <div className="text-xs text-on-surface-variant">
                reflections · avg{" "}
                {Math.round((stats.reflections?.avg_confidence ?? 0) * 100)}%
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-2xl font-bold text-on-surface">
                {Math.round((stats.resolution_proxy_avg_confidence ?? 0) * 100)}%
              </div>
              <div className="text-xs text-on-surface-variant">resolution proxy</div>
            </div>
          </div>

          <div className="mt-5 border-t border-outline-variant/60 pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Memory links
            </h3>
            {stats.memory_link_counts &&
            Object.entries(stats.memory_link_counts).length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {Object.entries(stats.memory_link_counts).map(([relation, count]) => (
                  <div
                    key={relation}
                    className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-1.5 text-on-surface">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        account_tree
                      </span>
                      {relation}
                    </span>
                    <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-on-surface-variant">No memory links yet.</p>
            )}
          </div>
        </div>
      )}
```

- [x] **Step 4: Typecheck**

Run (in `frontend/`): `npx tsc --noEmit`
Expected: clean.

- [x] **Step 5: Production build**

Run (in `frontend/`): `npm run build`
Expected: build succeeds.

- [x] **Step 6: Commit**

```bash
git add "app/(app)/memory/page.tsx"
git commit -m "feat(memory): add Memory Health panel with link breakdown"
```

---

## Task 12: Full-suite gates + merge

**Files:** none.

- [x] **Step 1: Run the full backend suite**

Run (in `agent/`): `uv run pytest -q`
Expected: all pass (405 + 15 new ≈ 420).

- [x] **Step 2: Ruff on touched files**

Run:
```
uv run ruff check src/memory/consolidation.py src/memory/reflections.py src/memory/organizational.py src/api/routes/memory.py tests/memory/test_consolidation.py tests/memory/test_reflections.py tests/memory/test_organizational.py tests/api/test_memory_routes.py tests/infrastructure/test_migration_018.py tests/infrastructure/test_migration_019.py
```
Expected: no errors on these files. Do NOT touch the 28 pre-existing ruff errors in `test_organizational.py`/`test_reflections.py`/`test_consolidation.py`/`test_memory_routes.py` (baseline from round 1, out of scope).

- [x] **Step 3: Mypy**

Run: `uv run mypy src`
Expected: only the pre-existing `src/integrations/slack_mcp.py:47` error (round-1 baseline; out of scope).

- [x] **Step 4: Code-quality review pass**

Run: `git log --oneline -13` and re-read each diff (`git show --stat HEAD~N`). Verify: no partial writes in consolidation, dedupe path increments frequency, CTE uses `$3` for key in the archived subquery, route is org-scoped, frontend uses `??` defaults everywhere. Fix anything found, re-run affected tests, and amend only via a new commit.

- [x] **Step 5: Merge + push (agent)**

```bash
git checkout master
git merge feat/deferred-round2 --no-ff -m "feat(memory): deferred round 2 — versioning, embeddings cleanup, LLM consolidation, stats UI"
git push origin master
git branch -d feat/deferred-round2
```

- [x] **Step 6: Merge + push (frontend)**

Run (in `frontend/`): push `main` with the page change: `git add -A && git commit -m "feat(memory): Memory Health panel" && git push origin main`
Expected: pushed.

- [x] **Step 7: Mark plan DONE + record pivots in the header**

Update the `⚠️ Execution status & pivots` header: status → DONE with task counts and any pivots hit. Commit the plan file in the root repo (`docs/superpowers/plans/2026-08-05-deferred-items-round2.md`), update the submodule pointers, and push root `master`.

---

## Task 13: Live-cluster end-to-end smoke (ops)

**Files:** none (verification only).

- [x] **Step 1: Confirm migrations applied**

Run (in `agent/`): `psql "$COCKROACHDB_URL" -c "\d agent_memory_versions"` and `psql "$COCKROACHDB_URL" -c "SELECT count(*) FROM embeddings WHERE org_id IS NULL;"`
Expected: table exists; `0` NULL rows.

- [x] **Step 2: Trigger one consolidation run**

Substitute a real org from the live cluster (e.g. `SELECT DISTINCT org_id FROM episodes LIMIT 1;`), then run (in `agent/`):

Run: `uv run python -c "import asyncio; from src.memory.consolidation import consolidate; print(asyncio.run(consolidate('<ORG_ID>')))"`
Expected: `0` (or a small int) — no crash; log shows `consolidation_complete`. If `consolidation_enabled` is off in `.env`, the loop won't run automatically; this manual call verifies the new code path end-to-end.

- [x] **Step 3: Spot-check the versions API**

Substitute a real org and memory key (e.g. `SELECT org_id, key FROM agent_memory LIMIT 1;`), then run (in `agent/`):

Run: `uv run python -c "import asyncio; from src.api.routes.memory import memory_versions; print(asyncio.run(memory_versions(key='<KEY>', token={'org_id':'<ORG_ID>'})))"`
Expected: `[]` or a version list — no crash.
