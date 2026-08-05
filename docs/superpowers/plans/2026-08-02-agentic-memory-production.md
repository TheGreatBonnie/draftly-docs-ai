# Agentic Memory Production-Readiness — Implementation Plan (TDD)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## ⚠️ Execution status & pivots (2026-08-02)

- **Status: DONE — all 20 tasks executed TDD (2026-08-05).** Full suite 405 passed; ruff clean on all plan-touched files; mypy clean except the pre-existing `src/integrations/slack_mcp.py:47` error (out of scope, noted in Task 20 Step 2). Final live-cluster smoke skipped by user decision (migrations 016/017 were validated live during their own tasks). See pivots below.
- **Pivots encountered during execution (worth recording):**
  1. CockroachDB does not accept `make_interval` with `$N` placeholders — all retention-window SQL uses `($N::INT * INTERVAL '1 day')` instead (T7, T18).
  2. T10's `episode_metadata` arg was unused and its plan-step signature was inconsistent — implementation dropped it; tests rewritten accordingly.
  3. T11's `store_reflection` returned the row UUID; T12 amended to return `reflections.id::text`.
  4. T12 `test_schema_sync` (schema.sql vs migration 016) passed with a diverging `agent_trace_nodes` definition — amended schema.sql to match migration 016.
  5. T13's proposed LIMIT-clause deduction for testability was invalid; tests instead assert the row-level Python dedupe. A plan-only LIMIT `$5` was added so the first-pass vector rank query caps work (documented: return may be < k for duplicate-heavy queries).
  6. T14's `days=None` was added to `hybrid_search` for full recall (a 180-day window would defeat cross-run dedupe); `memory_retrieve_node` calls with `days=None`.
  7. T16: `include_raw=True` is unsupported by the NVIDIA provider (`ChatNVIDIA.with_structured_output` raises NotImplementedError) — `call_llm_structured` is provider-gated (include_raw only for requesty; nvidia uses the method form); `reflect` was wrapped with tracing; `token_usage` persisted through trace round-trips.
  8. T17: `_trace_to_payload` extracted as the single serialization path (extended per-node instead of inlining); `_sanitize_state` uses `Mapping[str, Any] | None` (TypedDict fails mypy); migration 017 adds the `agent_trace_nodes.trace_id` FK (ON DELETE CASCADE) so retention purge no longer orphans node rows — and it fixed a plan-internal bug where `_dict_to_trace` ignored persisted timing/succeeded fields.
  9. T18: the new 3-table purge necessarily updated the pre-existing `test_purge_expired_traces_deletes_by_retention_window` (single-call → 3 calls, `deleted == 6`).
  10. T19: code-quality review caught two dead/misleading metrics — `last_accessed` was never written (`update_memory_access` had zero callers) and `duplicate_embedding_groups` counted every multi-chunk doc (chunking stores all chunks under one `content_id`). Fixed in a follow-up: `store_memory` sets `last_accessed = now()` on insert/upsert, write-on-read wired into `memory_retrieve_node` + `search_organizational_memory`, and the dup subquery now groups by `(content_id, content)`.
- **Deferred (tracked, out of scope):** publish memory key versioning (upsert overwrites history), old embeddings with `NULL org_id` backfill, live-cluster end-to-end workflow run, full consolidation LLM pass, full frontend stats UI. T13's plan-only LIMIT (search may return < k for duplicate-heavy queries) has no live caller.
- **Scope decisions (confirmed with user):**
  1. Full 4-phase plan (P1–P4), not a subset.
  2. Reflection = a real 9th `reflect` graph node persisting per-run lessons into a new `reflections` table (NOT an extension of the hill-climber).
  3. Traces = per-node rows normalized into a new `agent_trace_nodes` table (NOT a single JSONB blob per run).
- **Design constraints locked in during analysis:**
  - Embedding inserts (via `langchain_cockroachdb` SQLAlchemy engine) cannot share an asyncpg transaction — so the P1 transaction wraps only the relational writes; embeddings are inserted after commit (rebuildable/search-index only). Do NOT attempt to open a cross-engine transaction.
  - `reflect` must run even when a run fails/rejects — lessons come from failures too. Wire it after `collect_trace` so it sees final outcome/confidence.
  - Trace node state snapshots must be sanitized/truncated (no raw doc content; cap key fields) to avoid bloat and PII leakage.
  - A migration runner does NOT exist. Migrations are applied manually via `psql` and recorded in `MIGRATIONS.md`; `schema.sql` must be kept in sync for fresh installs. Task P2.1 includes both.
- **Resolved since analysis:** `last_accessed` on the read path (T19 follow-up — now live), live-cluster smoke (migrations validated live per-task; final smoke skipped by user decision), embedding dedup metric (T19 follow-up).

---

**Goal:** Bring the CockroachDB agentic memory layer to production-readiness per `example/memory.md` + `example/cockroachdb-memory-best-practices.md` + `context/MEMORY.md`, fixing the 15 identified gaps across four phases: (P1) correctness & transactions, (P2) schema domains (migration 016) + `reflect` node, (P3) hybrid retrieval + consolidation, (P4) telemetry/TTL/quality metrics — each change TDD.

**Architecture:** LangGraph 8-node + `collect_trace` pipeline in `agent/src/agents/`, asyncpg pool in `agent/src/database.py`, memory modules in `agent/src/memory/`, trace analytics in `agent/src/analytics/`. All changes land in the **agent submodule** (`/Applications/Projects/hackathon/draftly-ai/agent`); frontend changes are minimal (types only in `frontend/api/types.ts`).

**Tech Stack:** Python 3.11, asyncpg, FastAPI, LangGraph, langchain-cockroachdb, CockroachDB Cloud, pytest + pytest-asyncio (asyncio_mode=auto), ruff, mypy.

**Verification commands (run in `agent/`):**
- `uv run pytest`
- `uv run ruff check src tests`
- `uv run mypy src`

---

## Task 1: Baseline test harness (P0)

**Files:**
- No code changes.

- [ ] **Step 1: Run the full suite to establish a green baseline**

Run: `uv run pytest`
Expected: all tests pass. Record the count (e.g. `248 passed`).

- [ ] **Step 2: Confirm ruff/mypy pass**

Run: `uv run ruff check src tests && uv run mypy src`
Expected: no errors. Record any pre-existing failures in the commit message.

- [ ] **Step 3: Confirm dead-code claim**

Run: `rg -l "procedural|agent_workflows" src tests`
Expected: only `src/memory/procedural.py` + its own tests. Do NOT delete in this plan; park it.

---

## Task 2: `transaction()` + connection-scoped helpers (P1.1)

**Files:**
- Modify: `agent/src/database.py`
- Test: `agent/tests/database/test_transaction.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/database/test_transaction.py`:

```python
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from src.database import transaction


@pytest.mark.asyncio
async def test_transaction_yields_conn_and_releases_on_error():
    mock_pool = MagicMock()
    mock_conn = MagicMock()
    mock_pool.acquire = AsyncMock(return_value=mock_conn)
    mock_pool.release = AsyncMock()

    mock_tx = MagicMock()
    mock_tx.__aenter__ = AsyncMock(return_value=None)
    mock_tx.__aexit__ = AsyncMock(return_value=False)
    mock_conn.transaction.return_value = mock_tx

    with patch("src.database.get_pool", new_callable=AsyncMock, return_value=mock_pool):
        with pytest.raises(RuntimeError):
            async with transaction() as conn:
                assert conn is mock_conn
                raise RuntimeError("boom")

    mock_pool.acquire.assert_awaited_once()
    mock_conn.transaction.assert_called_once_with(isolation="serializable")
    mock_pool.release.assert_awaited_once_with(mock_conn)


@pytest.mark.asyncio
async def test_execute_conn_runs_on_conn():
    from src.database import execute_conn

    mock_conn = AsyncMock()
    await execute_conn(mock_conn, "UPDATE t SET x = $1", 5)
    mock_conn.execute.assert_awaited_once_with("UPDATE t SET x = $1", 5)


@pytest.mark.asyncio
async def test_fetch_one_conn_runs_on_conn():
    from src.database import fetch_one_conn

    mock_conn = AsyncMock()
    mock_conn.fetchrow.return_value = {"id": "1"}
    row = await fetch_one_conn(mock_conn, "SELECT * FROM t")
    assert row == {"id": "1"}
    mock_conn.fetchrow.assert_awaited_once_with("SELECT * FROM t")
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/database/test_transaction.py -v`
Expected: FAIL — `ImportError: cannot import name 'transaction' from 'src.database'`.

- [ ] **Step 3: Write the minimal implementation**

Add to `agent/src/database.py`. NOTE: `ruff`'s default E4 ruleset includes E402 (`module-import-not-at-top-of-file`) — put the two new imports (`from contextlib import asynccontextmanager`, `from collections.abc import AsyncIterator`) in the existing top-of-file import block, NOT after `fetch_val`. Add the three functions after the `fetch_val` function:

```python
@asynccontextmanager
async def transaction(isolation: str = "serializable") -> AsyncIterator[asyncpg.Connection]:
    """Run work on a single pooled connection inside an explicit transaction.

    CockroachDB is SERIALIZABLE by default; passing the isolation explicitly
    keeps intent clear and testable.
    """
    pool = await get_pool()
    conn = await pool.acquire()
    try:
        async with conn.transaction(isolation=isolation):
            yield conn
    finally:
        await pool.release(conn)


async def execute_conn(conn: asyncpg.Connection, query: str, *args: Any) -> str:
    result = await conn.execute(query, *args)
    return cast(str, result)


async def fetch_one_conn(
    conn: asyncpg.Connection, query: str, *args: Any
) -> dict[str, Any] | None:
    row = await conn.fetchrow(query, *args)
    return cast(dict[str, Any] | None, row)
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/database/test_transaction.py -v`
Expected: PASS (3 passed).

- [ ] **Step 5: Commit**

```bash
git add src/database.py tests/database/test_transaction.py
git commit -m "feat(db): add connection-scoped transaction() and conn helpers"
```

---

## Task 3: `store_memory` upsert + conn support (P1.3)

**Files:**
- Modify: `agent/src/memory/organizational.py`
- Test: `agent/tests/memory/test_organizational.py`

- [ ] **Step 1: Write the failing test**

NOTE: `agent/tests/memory/` does not exist yet — create the directory plus an empty `__init__.py` (the `tests/analytics/`, `tests/api/`, `tests/integrations/` dirs all carry `__init__.py`, so follow that convention).

Create `agent/tests/memory/test_organizational.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_store_memory_upserts_on_key_collision():
    from src.memory.organizational import store_memory

    with patch("src.memory.organizational.fetch_one", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = {"id": "mem-1"}
        first = await store_memory("org-1", "organizational", "key-1", {"v": 1})
        second = await store_memory("org-1", "organizational", "key-1", {"v": 2})

    assert first == "mem-1"
    assert second == "mem-1"
    sql = mock_fetch.await_args.args[0]
    assert "ON CONFLICT (org_id, key)" in sql


@pytest.mark.asyncio
async def test_store_memory_uses_provided_conn():
    from src.memory.organizational import store_memory

    mock_conn = AsyncMock()
    mock_conn.fetchrow.return_value = {"id": "mem-1"}
    result = await store_memory(
        "org-1", "organizational", "key-1", {"v": 1}, conn=mock_conn
    )
    assert result == "mem-1"
    mock_conn.fetchrow.assert_awaited_once()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/memory/test_organizational.py -v`
Expected: FAIL — `store_memory()` got an unexpected keyword argument `conn` (and no upsert SQL).

- [ ] **Step 3: Write the minimal implementation**

Replace the body of `store_memory` in `agent/src/memory/organizational.py` and update imports:

```python
from src.database import execute, fetch_all, fetch_one, fetch_one_conn
```

```python
async def store_memory(
    org_id: str,
    memory_type: str,
    key: str,
    value: dict,
    source: str | None = None,
    confidence: float = 1.0,
    conn: Any = None,
) -> str:
    query = """
        INSERT INTO agent_memory (org_id, memory_type, key, value, source, confidence)
        VALUES ($1, $2, $3, $4::jsonb, $5, $6)
        ON CONFLICT (org_id, key)
        DO UPDATE SET value = excluded.value, source = excluded.source,
                      confidence = excluded.confidence
        RETURNING id::text
    """
    args = (org_id, memory_type, key, json.dumps(value), source, confidence)
    if conn is not None:
        row = await fetch_one_conn(conn, query, *args)
    else:
        row = await fetch_one(query, *args)
    if row is None:
        raise RuntimeError("memory row missing after insert")
    logger.info("memory_stored", id=row["id"], memory_type=memory_type, key=key)
    return cast(str, row["id"])
```

Note: `Any` is already imported in this module (`from typing import cast` — add `Any`).

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/memory/test_organizational.py -v`
Expected: PASS (2 passed).

- [ ] **Step 5: Run ruff + mypy on the touched files**

Run: `uv run ruff check src/memory/organizational.py tests/memory/test_organizational.py && uv run mypy src/memory/organizational.py`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/memory/organizational.py tests/memory/test_organizational.py
git commit -m "fix(memory): upsert agent_memory on (org_id, key) collision and accept conn"
```

---

## Task 4: `store_audit_log` conn support (P1.3 continued)

**Files:**
- Modify: `agent/src/memory/organizational.py`
- Test: `agent/tests/memory/test_organizational.py`

- [ ] **Step 1: Write the failing test**

Append to `agent/tests/memory/test_organizational.py`:

```python
@pytest.mark.asyncio
async def test_store_audit_log_uses_provided_conn():
    from src.memory.organizational import store_audit_log

    mock_conn = AsyncMock()
    await store_audit_log(
        "org-1", actor="agent", action="publish_documentation", conn=mock_conn
    )
    mock_conn.execute.assert_awaited_once()
    sql = mock_conn.execute.await_args.args[0]
    assert "INSERT INTO audit_logs" in sql
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/memory/test_organizational.py::test_store_audit_log_uses_provided_conn -v`
Expected: FAIL — unexpected keyword `conn`.

- [ ] **Step 3: Write the minimal implementation**

Update `store_audit_log` in `agent/src/memory/organizational.py`:

```python
async def store_audit_log(
    org_id: str,
    actor: str,
    action: str,
    resource_type: str | None = None,
    resource_id: str | None = None,
    details: dict | None = None,
    actor_id: str | None = None,
    conn: Any = None,
) -> None:
    query = """
        INSERT INTO audit_logs
            (org_id, actor, actor_id, action, resource_type, resource_id, details)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
    """
    args = (
        org_id,
        actor,
        actor_id,
        action,
        resource_type,
        resource_id,
        json.dumps(details or {}),
    )
    if conn is not None:
        await execute_conn(conn, query, *args)
    else:
        await execute(query, *args)
```

Update import: `from src.database import execute, execute_conn, fetch_all, fetch_one, fetch_one_conn`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/memory/test_organizational.py -v`
Expected: PASS (3 passed).

- [ ] **Step 5: Commit**

```bash
git add src/memory/organizational.py tests/memory/test_organizational.py
git commit -m "feat(memory): store_audit_log accepts a transaction connection"
```

---

## Task 5: Publish node writes relationally atomically (P1.2)

**Files:**
- Modify: `agent/src/agents/nodes/publish.py`
- Test: `agent/tests/agents/nodes/test_publish.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/agents/nodes/test_publish.py`:

```python
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


@pytest.mark.asyncio
async def test_publish_wraps_relational_writes_in_transaction():
    from src.agents.nodes.publish import publish_node

    mock_conn = MagicMock()
    order: list[str] = []

    class FakeTx:
        async def __aenter__(self):
            order.append("tx_start")
            return mock_conn

        async def __aexit__(self, exc_type, exc, tb):
            order.append("tx_end")

    def fake_transaction():
        return FakeTx()

    state = {
        "org_id": "org-1",
        "doc_id": "doc-1",
        "draft_title": "How to deploy",
        "draft_content": "content here",
        "doc_type": "howto",
        "confidence_score": 0.9,
        "source": "cli",
        "source_metadata": {},
        "human_feedback": "looks good",
        "human_decision": "approve",
        "support_thread_id": "thread-1",
    }

    with patch(
        "src.agents.nodes.publish.transaction", side_effect=fake_transaction
    ), patch(
        "src.agents.nodes.publish.execute_conn", new_callable=AsyncMock
    ) as mock_exec, patch(
        "src.agents.nodes.publish.store_memory", new_callable=AsyncMock
    ) as mock_mem, patch(
        "src.agents.nodes.publish.store_audit_log", new_callable=AsyncMock
    ) as mock_audit, patch(
        "src.agents.nodes.publish.store_document_chunks", new_callable=AsyncMock
    ) as mock_chunks:
        async def _chunks(**kwargs):
            order.append("chunks")

        mock_chunks.side_effect = _chunks
        await publish_node(state)

    assert order == ["tx_start", "tx_end", "chunks"]
    for call in mock_mem.call_args_list:
        assert call.kwargs["conn"] is mock_conn
    assert mock_audit.call_args.kwargs["conn"] is mock_conn
    for call in mock_exec.call_args_list:
        assert call.args[0] is mock_conn


@pytest.mark.asyncio
async def test_publish_skips_embedding_when_transaction_fails():
    from src.agents.nodes.publish import publish_node

    def fail_transaction():
        raise RuntimeError("db down")
    state = {
        "org_id": "org-1",
        "doc_id": "doc-1",
        "draft_title": "T",
        "draft_content": "c",
        "doc_type": "howto",
        "confidence_score": 0.5,
        "source": "cli",
        "source_metadata": {},
    }

    with patch("src.agents.nodes.publish.transaction", side_effect=fail_transaction), patch(
        "src.agents.nodes.publish.store_document_chunks", new_callable=AsyncMock
    ) as mock_chunks, patch(
        "src.agents.nodes.publish.store_memory", new_callable=AsyncMock
    ), patch("src.agents.nodes.publish.store_audit_log", new_callable=AsyncMock):
        with pytest.raises(RuntimeError):
            await publish_node(state)

    mock_chunks.assert_not_awaited()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/agents/nodes/test_publish.py -v`
Expected: FAIL — `publish.py` has no `transaction`/`execute_conn` imports.

- [ ] **Step 3: Write the minimal implementation**

Update imports in `agent/src/agents/nodes/publish.py`:

```python
from src.database import execute_conn, transaction
```

Replace the body of `publish_node` so steps 1, 3, 4, 5, 6 run inside one transaction; step 2 (embeddings) runs after commit:

```python
async def publish_node(state: DocumentationState) -> dict:
    org_id = state["org_id"]
    doc_id = state.get("doc_id", "")
    content = state.get("draft_content", "")
    title = state.get("draft_title", "")

    logger.info("publish_started", org_id=org_id, doc_id=doc_id)

    async with transaction() as conn:
        # 1. Update documentation status
        await execute_conn(
            conn,
            "UPDATE documentation SET status = 'approved', updated_at = now() WHERE id = $1",
            doc_id,
        )

        # 3. Store in organizational memory
        await store_memory(
            org_id=org_id,
            memory_type="organizational",
            key=title,
            value={
                "doc_id": doc_id,
                "content": content[:1000],
                "doc_type": state.get("doc_type"),
                "confidence": state.get("confidence_score"),
            },
            source="documentation_generation",
            confidence=state.get("confidence_score", 0.5),
            conn=conn,
        )

        # 4. Store reviewer feedback if present
        if state.get("human_feedback"):
            await store_memory(
                org_id=org_id,
                memory_type="reviewer",
                key=f"review_{doc_id}",
                value={
                    "feedback": state["human_feedback"],
                    "decision": state.get("human_decision"),
                    "doc_title": title,
                },
                source="human_review",
                confidence=1.0,
                conn=conn,
            )

        # 5. Mark support thread as resolved
        await execute_conn(
            conn,
            """
            UPDATE support_threads
            SET status = 'resolved', resolution = $1, resolved_at = now()
            WHERE id = $2
            """,
            content[:2000],
            state.get("support_thread_id"),
        )

        # 6. Audit log
        await store_audit_log(
            org_id=org_id,
            actor="agent",
            action="publish_documentation",
            resource_type="documentation",
            resource_id=doc_id,
            details={"title": title, "confidence": state.get("confidence_score")},
            conn=conn,
        )

    # 2. Store chunked embeddings AFTER commit (search index, rebuildable)
    await store_document_chunks(
        org_id=org_id,
        content_id=doc_id,
        title=title,
        content=content,
        metadata={"doc_type": state.get("doc_type"), "confidence": state.get("confidence_score")},
    )
```

Keep the reply logic (step 7) unchanged after the embedding insert.

IMPORTANT — the existing test `test_publish_node_stores_chunks` in `agent/tests/test_chunking.py` (lines 68–102) must be updated too. It currently patches `src.agents.nodes.publish.execute`, but the new `publish_node` no longer calls `execute` directly — it uses `transaction()` + `execute_conn()`. If not patched, the test will attempt a real DB connection. Rewrite its `with` block to:

```python
    def fake_transaction():
        class FakeTx:
            async def __aenter__(self):
                return MagicMock()

            async def __aexit__(self, exc_type, exc, tb):
                pass

        return FakeTx()

    with patch(
        "src.agents.nodes.publish.transaction", side_effect=fake_transaction
    ), patch(
        "src.agents.nodes.publish.execute_conn", new_callable=AsyncMock
    ), \
         chunks_patch as mock_chunks, \
         patch("src.agents.nodes.publish.store_memory", new_callable=AsyncMock), \
         patch("src.agents.nodes.publish.store_audit_log", new_callable=AsyncMock):
```

(`MagicMock` is already imported in that file.)

NOTE: the `transaction()` stub factories in both test files must be plain `def` (NOT `async def`), because the real `transaction()` is `@asynccontextmanager` — `async with transaction()` calls it directly (never awaits it), so `side_effect=fake_transaction` must return the context-manager object synchronously. An `async def` stub would return an un-awaited coroutine and fail with `'coroutine' object does not support the asynchronous context manager protocol`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/agents/nodes/test_publish.py tests/test_chunking.py::test_publish_node_stores_chunks -v`
Expected: PASS — new tests pass and the existing `test_publish_node_stores_chunks` still passes.

- [ ] **Step 5: Run ruff + mypy**

Run: `uv run ruff check src/agents/nodes/publish.py tests/agents/nodes/test_publish.py && uv run mypy src/agents/nodes/publish.py`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/agents/nodes/publish.py tests/agents/nodes/test_publish.py
git commit -m "fix(publish): wrap relational writes in one transaction; embeddings after commit"
```

---

## Task 6: `delete_embeddings_for_content` uses a metadata predicate (P1.4)

**Files:**
- Modify: `agent/src/memory/vector_store.py`
- Modify: `agent/tests/test_chunking.py` (replace the stale test)
- Test: `agent/tests/memory/test_vector_store.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/memory/test_vector_store.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_delete_embeddings_for_content_uses_predicate():
    from src.memory.vector_store import delete_embeddings_for_content

    with patch("src.database.execute", new_callable=AsyncMock) as mock_exec:
        await delete_embeddings_for_content("doc-uuid-123")

    sql = mock_exec.await_args.args[0]
    assert "metadata->>'content_id'" in sql
    assert mock_exec.await_args.args[1] == "doc-uuid-123"
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/memory/test_vector_store.py -v`
Expected: FAIL — no `execute` is called; the old code calls the vector store's similarity search.

- [ ] **Step 3: Replace the stale test in `agent/tests/test_chunking.py`**

Replace `test_delete_embeddings_for_content` (lines 6–25) with:

```python
@pytest.mark.asyncio
async def test_delete_embeddings_for_content():
    from src.memory.vector_store import delete_embeddings_for_content

    with patch("src.database.execute", new_callable=AsyncMock) as mock_exec:
        await delete_embeddings_for_content("doc-uuid-123")

    sql = mock_exec.await_args.args[0]
    assert "metadata->>'content_id'" in sql
    assert mock_exec.await_args.args[1] == "doc-uuid-123"
```

- [ ] **Step 4: Write the minimal implementation**

Replace `delete_embeddings_for_content` in `agent/src/memory/vector_store.py`:

```python
async def delete_embeddings_for_content(content_id: str) -> None:
    """Delete all embeddings for a given content_id (e.g., all chunks of a document)."""
    from src.database import execute

    await execute(
        "DELETE FROM public.embeddings WHERE metadata->>'content_id' = $1",
        content_id,
    )
    logger.info("embeddings_deleted_for_content", content_id=content_id)
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `uv run pytest tests/memory/test_vector_store.py tests/test_chunking.py -v`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/memory/vector_store.py tests/test_chunking.py tests/memory/test_vector_store.py
git commit -m "fix(vector): delete embeddings by content_id metadata predicate, not fuzzy search"
```

---

## Task 7: Enforce trace retention (P1.5)

**Files:**
- Modify: `agent/src/analytics/traces.py`
- Modify: `agent/src/api/app.py`
- Test: `agent/tests/analytics/test_traces.py`

- [ ] **Step 1: Write the failing test**

Append to `agent/tests/analytics/test_traces.py`:

```python
@pytest.mark.asyncio
async def test_purge_expired_traces_deletes_by_retention_window():
    from src.analytics import traces as traces_module

    with patch(
        "src.analytics.traces.fetch_all", new_callable=AsyncMock
    ) as mock_fetch:
        mock_fetch.return_value = [{"id": "t1"}, {"id": "t2"}]
        deleted = await traces_module._purge_expired_traces()

    assert deleted == 2
    sql = mock_fetch.await_args.args[0]
    assert "DELETE FROM agent_traces" in sql
    assert "$1::INT * INTERVAL '1 day'" in sql


@pytest.mark.asyncio
async def test_start_trace_retention_idempotent():
    from src.analytics import traces as traces_module

    await traces_module.stop_trace_retention()
    with patch("src.analytics.traces._trace_retention_loop", new_callable=AsyncMock):
        await traces_module.start_trace_retention()
        first = traces_module._trace_retention_task
        assert first is not None
        await traces_module.start_trace_retention()
        assert traces_module._trace_retention_task is first
        await traces_module.stop_trace_retention()
        assert traces_module._trace_retention_task is None
```

NOTE: this mirrors the established `test_start_retention_idempotent` pattern in `tests/analytics/test_events.py` (real `asyncio.create_task`, assert task identity across two calls, then stop). Do NOT patch `asyncio.create_task` with an `AsyncMock` for this test — `AsyncMock.done()` is truthy, so `not _trace_retention_task.done()` in `start_trace_retention` evaluates to False and the idempotency guard is skipped (the second call would create a second task and `create_task.await_count` would be 2, failing the assertion), and the mock lacks `.cancel()`. The only way the patched version "passes" would be awaiting the never-completing loop, which hangs the app.
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/analytics/test_traces.py -v`
Expected: FAIL — `_purge_expired_traces` and `start_trace_retention` do not exist.

- [ ] **Step 3: Write the minimal implementation**

Add to `agent/src/analytics/traces.py` (keep `execute`, `fetch_all` imports; add `asyncio` and `settings`):

```python
import asyncio

from src.config import settings
```

```python
async def _purge_expired_traces() -> int:
    """Delete agent_traces older than the retention window; returns count."""
    rows = await fetch_all(
        "DELETE FROM agent_traces "
        "WHERE created_at < now() - ($1::INT * INTERVAL '1 day') RETURNING id",
        settings.trace_retention_days,
    )
    return len(rows)


async def _trace_retention_loop(
    interval_hours: float = 24.0,
    stop_event: asyncio.Event | None = None,
) -> None:
    while True:
        await asyncio.sleep(interval_hours * 3600)
        try:
            deleted = await _purge_expired_traces()
            logger.info("trace_retention", deleted=deleted)
        except Exception:
            logger.error("trace_retention_failed")
        if stop_event is not None and stop_event.is_set():
            return


_trace_retention_task: asyncio.Task[None] | None = None


async def start_trace_retention() -> None:
    global _trace_retention_task
    if _trace_retention_task is not None and not _trace_retention_task.done():
        return
    _trace_retention_task = asyncio.create_task(_trace_retention_loop())


async def stop_trace_retention() -> None:
    global _trace_retention_task
    if _trace_retention_task is not None:
        _trace_retention_task.cancel()
        try:
            await _trace_retention_task
        except asyncio.CancelledError:
            pass
        _trace_retention_task = None
```

Wire into `agent/src/api/app.py` lifespan:

```python
from src.analytics.traces import (
    TraceCollector,
    start_trace_retention,
    stop_trace_retention,
)
```

Call `await start_trace_retention()` after `await start_retention()` (line ~50), and `await stop_trace_retention()` after `await stop_retention()` (line ~86). Remove the now-duplicated inline `from src.analytics.traces import TraceCollector` inside `lifespan`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/analytics/test_traces.py -v`
Expected: PASS (existing tests + 2 new).

- [ ] **Step 5: Run ruff + mypy**

Run: `uv run ruff check src/analytics/traces.py src/api/app.py tests/analytics/test_traces.py && uv run mypy src/analytics/traces.py`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/analytics/traces.py src/api/app.py tests/analytics/test_traces.py
git commit -m "feat(traces): enforce trace_retention_days via background purge loop"
```

---

## Task 8: Migration 016 — memory domain tables (P2.1)

**Files:**
- Create: `agent/infrastructure/cockroachdb/migrations/016_add_memory_domains.sql`
- Modify: `agent/infrastructure/cockroachdb/schema.sql`
- Modify: `agent/infrastructure/cockroachdb/MIGRATIONS.md`
- Test: `agent/tests/infrastructure/test_migration_016.py`

- [ ] **Step 1: Write the failing structural test**

Create `agent/tests/infrastructure/test_migration_016.py`:

```python
from pathlib import Path

MIGRATION = (
    Path(__file__).resolve().parent.parent.parent
    / "infrastructure/cockroachdb/migrations/016_add_memory_domains.sql"
)


def test_migration_016_defines_all_tables_idempotently():
    assert MIGRATION.exists()
    sql = MIGRATION.read_text()

    for table in (
        "episodes",
        "reflections",
        "memory_links",
        "user_preferences",
        "evaluation_results",
        "agent_trace_nodes",
    ):
        assert f"CREATE TABLE IF NOT EXISTS {table}" in sql

    assert "ADD COLUMN IF NOT EXISTS org_id" in sql
    assert "ADD COLUMN IF NOT EXISTS content_type" in sql
    assert "ADD COLUMN IF NOT EXISTS content_id" in sql
    assert "ADD COLUMN IF NOT EXISTS workflow_id" in sql
    assert "CREATE INDEX IF NOT EXISTS" in sql
    assert "DELETE FROM agent_memory" in sql
    assert (
        "ADD CONSTRAINT IF NOT EXISTS agent_memory_org_id_key UNIQUE (org_id, key)" in sql
    )


def test_schema_sql_stays_in_sync_with_new_tables():
    schema = (
        Path(__file__).resolve().parent.parent.parent
        / "infrastructure/cockroachdb/schema.sql"
    ).read_text()
    assert "CREATE TABLE IF NOT EXISTS episodes" in schema
    assert "CREATE TABLE IF NOT EXISTS reflections" in schema
    assert "CREATE TABLE IF NOT EXISTS memory_links" in schema
    assert "CREATE TABLE IF NOT EXISTS agent_trace_nodes" in schema
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/infrastructure/test_migration_016.py -v`
Expected: FAIL — migration file does not exist.

- [ ] **Step 3: Write the migration file**

Create `agent/infrastructure/cockroachdb/migrations/016_add_memory_domains.sql`:

```sql
-- 016: Promote embeddings metadata to real columns + add memory domain tables.
-- Idempotent (CockroachDB DDL). Backfills existing embeddings from metadata.

ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS org_id STRING;
ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS content_type STRING;
ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS content_id STRING;
ALTER TABLE embeddings ADD COLUMN IF NOT EXISTS workflow_id STRING;

UPDATE embeddings
SET org_id = COALESCE(metadata->>'org_id', org_id),
    content_type = COALESCE(metadata->>'content_type', content_type),
    content_id = COALESCE(metadata->>'content_id', content_id)
WHERE org_id IS NULL OR content_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_embeddings_org ON embeddings (org_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_org_type ON embeddings (org_id, content_type);
CREATE INDEX IF NOT EXISTS idx_embeddings_content_id ON embeddings (content_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_workflow ON embeddings (workflow_id);

CREATE TABLE IF NOT EXISTS episodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    workflow_id STRING,
    thread_id UUID REFERENCES support_threads(id) ON DELETE SET NULL,
    source STRING,
    input_summary STRING,
    evidence_ids JSONB DEFAULT '[]',
    doc_id UUID REFERENCES documentation(id) ON DELETE SET NULL,
    outcome STRING,
    quality_score FLOAT,
    duration_ms INT8,
    token_usage INT8,
    cost_cents INT,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_episodes_org_created ON episodes (org_id, created_at);
CREATE INDEX IF NOT EXISTS idx_episodes_workflow ON episodes (workflow_id);
CREATE INDEX IF NOT EXISTS idx_episodes_doc ON episodes (doc_id);

CREATE TABLE IF NOT EXISTS reflections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    episode_id UUID REFERENCES episodes(id) ON DELETE SET NULL,
    lesson STRING NOT NULL,
    confidence FLOAT,
    frequency INT DEFAULT 1,
    tags STRING[],
    status STRING DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'archived')),
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reflections_org_status ON reflections (org_id, status);
CREATE INDEX IF NOT EXISTS idx_reflections_episode ON reflections (episode_id);

CREATE TABLE IF NOT EXISTS memory_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    from_type STRING NOT NULL,
    from_id UUID NOT NULL,
    to_type STRING NOT NULL,
    to_id UUID NOT NULL,
    relation STRING NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_memory_links_from ON memory_links (from_type, from_id);
CREATE INDEX IF NOT EXISTS idx_memory_links_to ON memory_links (to_type, to_id);

CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    user_id STRING NOT NULL,
    preferences JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS evaluation_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    doc_id UUID REFERENCES documentation(id) ON DELETE CASCADE,
    episode_id UUID REFERENCES episodes(id) ON DELETE SET NULL,
    metric STRING NOT NULL,
    score FLOAT,
    details JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_evaluation_doc ON evaluation_results (doc_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_metric ON evaluation_results (metric, created_at);

CREATE TABLE IF NOT EXISTS agent_trace_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    trace_id UUID,
    workflow_id STRING,
    node_name STRING NOT NULL,
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    duration_ms FLOAT,
    token_usage INT8,
    input_state JSONB,
    output_state JSONB,
    error STRING,
    succeeded BOOL,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_trace_nodes_workflow ON agent_trace_nodes (workflow_id, node_name);
CREATE INDEX IF NOT EXISTS idx_agent_trace_nodes_org_created ON agent_trace_nodes (org_id, created_at);

-- agent_memory lost its inline UNIQUE (org_id, key) constraint when migration 007
-- dropped the org_id column (the constraint came back down with it) and never
-- recreated it. Without it, store_memory's ON CONFLICT (org_id, key) upsert fails
-- with "no unique or exclusion constraint matching the ON CONFLICT specification".
-- Dedup any duplicates that accumulated since 007 (keep the most recent row),
-- then restore uniqueness. Idempotent: no-op when the constraint already exists.
-- NOTE: this blocks the ALTER until the DELETE completes, so it does not run
-- concurrently with application writes to agent_memory.
DELETE FROM agent_memory
WHERE id NOT IN (
    SELECT DISTINCT ON (org_id, key) id
    FROM agent_memory
    ORDER BY org_id, key, created_at DESC, id DESC
);

ALTER TABLE agent_memory
    ADD CONSTRAINT IF NOT EXISTS agent_memory_org_id_key UNIQUE (org_id, key);
```

- [ ] **Step 4: Sync `agent/infrastructure/cockroachdb/schema.sql`**

Append the same `episodes`, `reflections`, `memory_links`, `user_preferences`, `evaluation_results`, `agent_trace_nodes` tables, the promoted `embeddings` columns, and the promoted-column indexes to `schema.sql` (matching migration 016, all `IF NOT EXISTS`). Also add the four `ADD COLUMN IF NOT EXISTS` lines for `embeddings` right after the `CREATE TABLE IF NOT EXISTS embeddings (...)` block.

- [ ] **Step 5: Update `agent/infrastructure/cockroachdb/MIGRATIONS.md`**

Add a `### Aug 2 — Migration 016 (memory domains)` entry:

```bash
psql "$COCKROACHDB_URL" -f infrastructure/cockroachdb/migrations/016_add_memory_domains.sql
```

Note the new tables and that re-running is safe (idempotent). Also note the migration dedups `agent_memory` (keeping the most recent row per `(org_id, key)`) and restores the `UNIQUE (org_id, key)` constraint that migration 007 dropped — this is required for the `store_memory` upsert added in Task 3.

- [ ] **Step 6: Run the structural tests to verify they pass**

Run: `uv run pytest tests/infrastructure/test_migration_016.py -v`
Expected: PASS (2 passed).

- [ ] **Step 7: (Manual, against a scratch DB) apply + re-apply + smoke**

Run against a throwaway cluster or a `cockroach demo` shell (NOT the live prod cluster without a backup):
- apply the migration twice (assert no errors the second time),
- `INSERT`/`SELECT` one row into each new table.

- [ ] **Step 8: Commit**

```bash
git add infrastructure/cockroachdb tests/infrastructure/test_migration_016.py
git commit -m "feat(db): migration 016 adds memory domain tables and promotes embedding columns"
```

---

## Task 9: Embeddings write path populates promoted columns (P2.2)

**Files:**
- Modify: `agent/src/memory/vector_store.py`
- Modify: `agent/src/memory/chunking.py`
- Test: `agent/tests/memory/test_vector_store.py`

- [ ] **Step 1: Write the failing test**

Append to `agent/tests/memory/test_vector_store.py`:

```python
@pytest.mark.asyncio
async def test_store_embedding_writes_promoted_columns():
    from src.memory import vector_store

    mock_store = AsyncMock()
    mock_store.embeddings.aembed_query = AsyncMock(return_value=[0.1, 0.2])

    mock_conn = AsyncMock()
    begin_ctx = AsyncMock()
    begin_ctx.__aenter__ = AsyncMock(return_value=mock_conn)
    begin_ctx.__aexit__ = AsyncMock(return_value=False)
    mock_engine = MagicMock()
    mock_engine.engine.begin.return_value = begin_ctx

    with patch.object(vector_store, "_engine", mock_engine), patch.object(
        vector_store, "get_vector_store", new_callable=AsyncMock, return_value=mock_store
    ):
        await vector_store.store_embedding(
            org_id="org-1",
            content_type="documentation",
            content_id="doc-1",
            content_text="hello",
        )

    params = mock_conn.execute.await_args.kwargs["parameters"]
    sql = mock_conn.execute.await_args.args[0].text
    assert params["org_id"] == "org-1"
    assert params["content_type"] == "documentation"
    assert params["content_id"] == "doc-1"
    assert "org_id" in sql and "content_id" in sql
```

Note: you must `from unittest.mock import MagicMock` at the top of the test file.

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/memory/test_vector_store.py::test_store_embedding_writes_promoted_columns -v`
Expected: FAIL — `KeyError: 'org_id'` in the params dict.

- [ ] **Step 3: Write the minimal implementation**

Update `store_embedding` in `agent/src/memory/vector_store.py`:

```python
    async with _engine.engine.begin() as conn:
        await conn.execute(
            text(
                "INSERT INTO public.embeddings "
                "(id, content, embedding, metadata, org_id, content_type, content_id) "
                "VALUES (:id, :content, :embedding, CAST(:metadata AS jsonb), "
                ":org_id, :content_type, :content_id)"
            ),
            {
                "id": doc_id,
                "content": content_text,
                "embedding": json.dumps(embedding),
                "metadata": json.dumps(full_metadata),
                "org_id": org_id,
                "content_type": content_type,
                "content_id": content_id,
            },
        )
```

Also update `delete_embeddings_for_content` to match the promoted column with a fallback during the transition window:

```python
    await execute(
        "DELETE FROM public.embeddings "
        "WHERE content_id = $1 OR metadata->>'content_id' = $1",
        content_id,
    )
```

- [ ] **Step 4: Update the P1.4 test assertion for the new predicate**

In `agent/tests/memory/test_vector_store.py` and `agent/tests/test_chunking.py`, change the assertion to:

```python
    assert "metadata->>'content_id'" in sql
    assert "content_id = $1" in sql
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `uv run pytest tests/memory/test_vector_store.py tests/test_chunking.py -v`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/memory/vector_store.py src/memory/chunking.py tests/memory/test_vector_store.py tests/test_chunking.py
git commit -m "feat(vector): write promoted embedding columns; delete via content_id column"
```

---

## Task 10: `store_episode` + collect_trace writes episodes (P2.3)

**Files:**
- Create: `agent/src/memory/episodes.py`
- Modify: `agent/src/agents/graph.py`
- Modify: `agent/src/agents/state.py`
- Test: `agent/tests/analytics/test_traces.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/memory/test_episodes.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_store_episode_returns_id():
    from src.memory.episodes import store_episode

    with patch("src.memory.episodes.fetch_one", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = {"id": "ep-1"}
        result = await store_episode(
            org_id="org-1",
            workflow_id="w-1",
            source="slack",
            input_summary="how to deploy",
            outcome="published",
            quality_score=0.9,
        )
    assert result == "ep-1"
    sql = mock_fetch.await_args.args[0]
    assert "INSERT INTO episodes" in sql
```

Append to `agent/tests/analytics/test_traces.py`:

```python
@pytest.mark.asyncio
async def test_collect_trace_node_writes_episode():
    from src.agents.graph import collect_trace_node

    captured: list = []

    class _FakeCollector:
        async def collect(self, trace):
            captured.append(trace)

    state = {
        "org_id": "org-1",
        "workflow_id": "w-1",
        "question": "q",
        "question_type": "simple",
        "source": "cli",
        "confidence_score": 0.6,
        "published_urls": [{"platform": "draftly"}],
        "rubric_evaluations": [],
        "_node_traces": [],
    }

    with patch("src.agents.graph._trace_collector", _FakeCollector()), patch(
        "src.agents.graph.store_episode", new_callable=AsyncMock, return_value="ep-1"
    ) as mock_ep:
        result = await collect_trace_node(state)

    assert result["episode_id"] == "ep-1"
    mock_ep.assert_awaited_once()
    assert mock_ep.await_args.kwargs["outcome"] == "published"
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/memory/test_episodes.py tests/analytics/test_traces.py::test_collect_trace_node_writes_episode -v`
Expected: FAIL — `src.memory.episodes` does not exist; `graph` has no `store_episode`.

- [ ] **Step 3: Write the minimal implementation**

Create `agent/src/memory/episodes.py`:

```python
from __future__ import annotations

import json
from typing import cast

import structlog

from src.database import fetch_one

logger = structlog.get_logger()


async def store_episode(
    org_id: str,
    workflow_id: str,
    source: str,
    input_summary: str,
    outcome: str,
    quality_score: float | None = None,
    duration_ms: int | None = None,
    token_usage: int | None = None,
    thread_id: str | None = None,
    doc_id: str | None = None,
    evidence_ids: list[str] | None = None,
) -> str:
    row = await fetch_one(
        """
        INSERT INTO episodes (
            org_id, workflow_id, thread_id, source, input_summary, evidence_ids,
            doc_id, outcome, quality_score, duration_ms, token_usage
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)
        RETURNING id::text
        """,
        org_id,
        workflow_id,
        thread_id,
        source,
        input_summary,
        json.dumps(evidence_ids or []),
        doc_id,
        outcome,
        quality_score,
        duration_ms,
        token_usage,
    )
    if row is None:
        raise RuntimeError("episode row missing after insert")
    logger.info("episode_stored", id=row["id"], workflow_id=workflow_id)
    return cast(str, row["id"])
```

Update `collect_trace_node` in `agent/src/agents/graph.py`:

```python
from src.memory.episodes import store_episode
```

```python
async def collect_trace_node(state: DocumentationState) -> dict:
    """Collect final trace after pipeline completion and persist an episode."""
    global _trace_collector

    result: dict = {"_trace_collected": True}

    node_traces: list[NodeTrace] = state.get("_node_traces", []) or []
    outcome = "published" if state.get("published_urls") else "rejected"
    try:
        episode_id = await store_episode(
            org_id=state["org_id"],
            workflow_id=state.get("workflow_id", ""),
            source=state.get("source", "cli"),
            input_summary=state["question"],
            outcome=outcome,
            quality_score=state.get("confidence_score", 0),
            duration_ms=int(sum(t.duration_ms for t in node_traces)),
        )
        result["episode_id"] = episode_id
    except Exception as e:
        logger.error("episode_store_failed", error=str(e))

    if _trace_collector is None:
        return result

    try:
        trace = AgentTrace(
            trace_id=str(uuid4()),
            org_id=state["org_id"],
            workflow_id=state.get("workflow_id", ""),
            question=state["question"],
            question_type=state.get("question_type", "unknown"),
            source=state.get("source", "cli"),
            nodes_executed=[t.node_name for t in node_traces],
            node_traces=node_traces,
            total_duration_ms=sum(t.duration_ms for t in node_traces),
            final_confidence=state.get("confidence_score", 0),
            rubric_results=state.get("rubric_evaluations", []) or [],
            published=bool(state.get("published_urls")),
            publish_urls=state.get("published_urls", []),
        )
        await _trace_collector.collect(trace)
    except Exception as e:
        logger.error("trace_collection_failed", error=str(e))

    return result
```

Add to `agent/src/agents/state.py`:

```python
    # Episode + reflection memory
    episode_id: str
    reflection_id: str
    _reflected: bool
```

IMPORTANT — the existing test `test_collect_trace_node_populates_rubric_results` in `agent/tests/analytics/test_traces.py` (lines 98–127) also calls `collect_trace_node`. After this change it would invoke the real `store_episode` (real DB → hang/fail). Update its `patch` line to:

```python
    with patch("src.agents.graph._trace_collector", _FakeCollector()), patch(
        "src.agents.graph.store_episode", new_callable=AsyncMock, return_value="ep-1"
    ):
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `uv run pytest tests/memory/test_episodes.py tests/analytics/test_traces.py -v`
Expected: PASS (existing `test_collect_trace_node_populates_rubric_results` still passes; new tests pass).

- [ ] **Step 5: Run ruff + mypy**

Run: `uv run ruff check src/memory/episodes.py src/agents/graph.py src/agents/state.py && uv run mypy src/memory/episodes.py src/agents/graph.py`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/memory/episodes.py src/agents/graph.py src/agents/state.py tests/memory/test_episodes.py tests/analytics/test_traces.py
git commit -m "feat(memory): persist one episode per completed run via collect_trace"
```

---

## Task 11: `store_reflection` + memory link helpers (P2.4, storage)

**Files:**
- Create: `agent/src/memory/reflections.py`
- Test: `agent/tests/memory/test_reflections.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/memory/test_reflections.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_store_reflection_returns_id():
    from src.memory.reflections import store_reflection

    with patch("src.memory.reflections.fetch_one", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = {"id": "ref-1"}
        result = await store_reflection(
            org_id="org-1",
            episode_id="ep-1",
            lesson="Prefer explicit transactions",
            confidence=0.8,
            tags=["transactions"],
        )
    assert result == "ref-1"
    sql = mock_fetch.await_args.args[0]
    assert "INSERT INTO reflections" in sql


@pytest.mark.asyncio
async def test_link_episode_reflection_inserts_memory_link():
    from src.memory.reflections import link_episode_reflection

    with patch("src.memory.reflections.execute", new_callable=AsyncMock) as mock_exec:
        await link_episode_reflection("org-1", "ep-1", "ref-1")

    sql = mock_exec.await_args.args[0]
    assert "INSERT INTO memory_links" in sql
    assert mock_exec.await_args.args[1] == "org-1"
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/memory/test_reflections.py -v`
Expected: FAIL — `src.memory.reflections` does not exist.

- [ ] **Step 3: Write the minimal implementation**

Create `agent/src/memory/reflections.py`:

```python
from __future__ import annotations

from typing import cast

import structlog

from src.database import execute, fetch_one

logger = structlog.get_logger()


async def store_reflection(
    org_id: str,
    episode_id: str,
    lesson: str,
    confidence: float,
    tags: list[str] | None = None,
) -> str:
    row = await fetch_one(
        """
        INSERT INTO reflections (org_id, episode_id, lesson, confidence, tags)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id::text
        """,
        org_id,
        episode_id,
        lesson,
        confidence,
        tags or [],
    )
    if row is None:
        raise RuntimeError("reflection row missing after insert")
    logger.info("reflection_stored", id=row["id"], episode_id=episode_id)
    return cast(str, row["id"])


async def link_episode_reflection(
    org_id: str, episode_id: str, reflection_id: str
) -> None:
    await execute(
        """
        INSERT INTO memory_links (org_id, from_type, from_id, to_type, to_id, relation)
        VALUES ($1, 'episode', $2, 'reflection', $3, 'yields_reflection')
        """,
        org_id,
        episode_id,
        reflection_id,
    )
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/memory/test_reflections.py -v`
Expected: PASS (2 passed).

- [ ] **Step 5: Commit**

```bash
git add src/memory/reflections.py tests/memory/test_reflections.py
git commit -m "feat(memory): reflections storage + episode->reflection provenance link"
```

---

## Task 12: `reflect` node — 9th graph node (P2.4, node)

**Files:**
- Create: `agent/src/agents/nodes/reflect.py`
- Modify: `agent/src/agents/graph.py`
- Test: `agent/tests/agents/nodes/test_reflect.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/agents/nodes/test_reflect.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_reflect_writes_lesson_for_published_run():
    from src.agents.nodes.reflect import reflect_node

    state = {
        "org_id": "org-1",
        "episode_id": "ep-1",
        "question": "how to deploy",
        "confidence_score": 0.9,
        "published_urls": [{"platform": "draftly"}],
        "human_feedback": "",
    }

    parsed = type("R", (), {"lesson": "Deploy via CLI", "confidence": 0.8, "tags": ["deploy"]})()
    with patch(
        "src.agents.nodes.reflect.call_llm_structured",
        new_callable=AsyncMock,
        return_value=(parsed, ""),
    ), patch(
        "src.agents.nodes.reflect.store_reflection",
        new_callable=AsyncMock,
        return_value="ref-1",
    ) as mock_ref, patch(
        "src.agents.nodes.reflect.link_episode_reflection", new_callable=AsyncMock
    ) as mock_link:
        result = await reflect_node(state)

    assert result["_reflected"] is True
    mock_ref.assert_awaited_once_with("org-1", "ep-1", "Deploy via CLI", 0.8, ["deploy"])
    mock_link.assert_awaited_once_with("org-1", "ep-1", "ref-1")


@pytest.mark.asyncio
async def test_reflect_runs_for_failed_run():
    from src.agents.nodes.reflect import reflect_node

    state = {
        "org_id": "org-1",
        "episode_id": "ep-2",
        "question": "why is deploy broken",
        "confidence_score": 0.2,
        "published_urls": [],
        "human_feedback": "incomplete",
    }

    parsed = type("R", (), {"lesson": "Check env first", "confidence": 0.4, "tags": []})()
    with patch(
        "src.agents.nodes.reflect.call_llm_structured",
        new_callable=AsyncMock,
        return_value=(parsed, ""),
    ), patch(
        "src.agents.nodes.reflect.store_reflection",
        new_callable=AsyncMock,
        return_value="ref-2",
    ) as mock_ref, patch(
        "src.agents.nodes.reflect.link_episode_reflection", new_callable=AsyncMock
    ):
        result = await reflect_node(state)

    assert result["_reflected"] is True
    mock_ref.assert_awaited_once()


@pytest.mark.asyncio
async def test_reflect_skips_when_no_episode():
    from src.agents.nodes.reflect import reflect_node

    with patch(
        "src.agents.nodes.reflect.call_llm_structured", new_callable=AsyncMock
    ) as mock_llm, patch(
        "src.agents.nodes.reflect.store_reflection", new_callable=AsyncMock
    ) as mock_ref:
        result = await reflect_node({"org_id": "org-1"})

    assert result["_reflected"] is True
    mock_llm.assert_not_awaited()
    mock_ref.assert_not_awaited()


@pytest.mark.asyncio
async def test_reflect_is_idempotent():
    from src.agents.nodes.reflect import reflect_node

    with patch(
        "src.agents.nodes.reflect.call_llm_structured", new_callable=AsyncMock
    ) as mock_llm:
        result = await reflect_node({"org_id": "o", "episode_id": "e", "_reflected": True})

    assert result["_reflected"] is True
    mock_llm.assert_not_awaited()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/agents/nodes/test_reflect.py -v`
Expected: FAIL — `src.agents.nodes.reflect` does not exist.

- [ ] **Step 3: Write the minimal implementation**

Create `agent/src/agents/nodes/reflect.py`:

```python
from __future__ import annotations

import structlog
from pydantic import BaseModel, Field

from src.agents.state import DocumentationState
from src.integrations.llm import call_llm_structured
from src.memory.reflections import link_episode_reflection, store_reflection

logger = structlog.get_logger()

_SYSTEM_PROMPT = (
    "You distill one durable lesson from a documentation-agent run. "
    "Output JSON matching the schema: {lesson, confidence, tags}."
)


class ReflectionOutput(BaseModel):
    lesson: str
    confidence: float = Field(ge=0.0, le=1.0)
    tags: list[str] = []


async def reflect_node(state: DocumentationState) -> dict:
    """Persist a per-run reflection. Runs even for failed/rejected runs."""
    episode_id = state.get("episode_id")
    if not episode_id or state.get("_reflected"):
        return {"_reflected": True}

    org_id = state["org_id"]
    outcome = "published" if state.get("published_urls") else "rejected"
    prompt = (
        f"Question: {state.get('question', '')}\n"
        f"Outcome: {outcome}\n"
        f"Final confidence: {state.get('confidence_score', 0)}\n"
        f"Human feedback: {state.get('human_feedback', '')}\n"
        "What lesson should the agent remember from this run?"
    )

    parsed, error = await call_llm_structured(
        prompt,
        ReflectionOutput,
        system_prompt=_SYSTEM_PROMPT,
    )
    if parsed is None:
        logger.warning("reflect_fallback", error=error)
        parsed = ReflectionOutput(lesson="No lesson captured", confidence=0.5, tags=[])

    reflection_id = await store_reflection(
        org_id, episode_id, parsed.lesson, parsed.confidence, parsed.tags
    )
    await link_episode_reflection(org_id, episode_id, reflection_id)

    return {"_reflected": True, "reflection_id": reflection_id}
```

Wire into `agent/src/agents/graph.py`:

```python
from src.agents.nodes.reflect import reflect_node
```

```python
    graph.add_node("collect_trace", collect_trace_node)
    graph.add_node("reflect", reflect_node)
```

Change the final edges:

```python
    graph.add_edge("publish", "collect_trace")
    graph.add_edge("collect_trace", "reflect")
    graph.add_edge("reflect", END)
```

Also update the architecture note/docs claiming 9 nodes (the claim becomes true).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `uv run pytest tests/agents/nodes/test_reflect.py tests/analytics/test_traces.py -v`
Expected: PASS.

- [ ] **Step 5: Run ruff + mypy**

Run: `uv run ruff check src/agents/nodes/reflect.py src/agents/graph.py tests/agents/nodes/test_reflect.py && uv run mypy src/agents/nodes/reflect.py src/agents/graph.py`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/agents/nodes/reflect.py src/agents/graph.py tests/agents/nodes/test_reflect.py
git commit -m "feat(graph): add 9th reflect node persisting per-run reflections"
```

---

## Task 13: `hybrid_search` — filter → vector rank → dedupe (P3.1, function)

**Files:**
- Modify: `agent/src/memory/vector_store.py`
- Test: `agent/tests/memory/test_hybrid_search.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/memory/test_hybrid_search.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_hybrid_search_filters_by_org_and_dedupes():
    from src.memory import vector_store

    rows = [
        {"id": "1", "content_type": "documentation", "content_id": "doc-1",
         "content": "a", "metadata": {}, "similarity": 0.9},
        {"id": "2", "content_type": "documentation", "content_id": "doc-1",
         "content": "b", "metadata": {}, "similarity": 0.7},
        {"id": "3", "content_type": "knowledge", "content_id": "k-1",
         "content": "c", "metadata": {}, "similarity": 0.5},
    ]
    with patch.object(
        vector_store, "embed_text", new_callable=AsyncMock, return_value=[0.1, 0.2]
    ), patch(
        "src.database.fetch_all", new_callable=AsyncMock, return_value=rows
    ) as mock_fetch:
        results = await vector_store.hybrid_search(
            "org-1", "how to deploy", content_types=["documentation"], k=10, days=180
        )

    assert len(results) == 2  # doc-1 deduped, k-1 kept
    sql = mock_fetch.await_args.args[0]
    assert "org_id = $1" in sql
    assert "content_type = ANY" in sql
    assert "<=>" in sql
    assert "LIMIT" in sql
    assert results[0]["similarity"] == 0.9


@pytest.mark.asyncio
async def test_hybrid_search_requires_org_filter():
    from src.memory import vector_store

    with patch.object(
        vector_store, "embed_text", new_callable=AsyncMock, return_value=[0.1]
    ), patch(
        "src.database.fetch_all", new_callable=AsyncMock, return_value=[]
    ) as mock_fetch:
        await vector_store.hybrid_search("org-1", "q")

    sql = mock_fetch.await_args.args[0]
    assert sql.count("$1") >= 1  # org_id always bound


@pytest.mark.asyncio
async def test_hybrid_search_parses_metadata_and_allows_days_none():
    from src.memory import vector_store

    rows = [
        {"id": "1", "content_type": "documentation", "content_id": "doc-1",
         "content": "a", "metadata": '{"k": "v"}', "similarity": 0.9},
    ]
    with patch.object(
        vector_store, "embed_text", new_callable=AsyncMock, return_value=[0.1]
    ), patch(
        "src.database.fetch_all", new_callable=AsyncMock, return_value=rows
    ) as mock_fetch:
        results = await vector_store.hybrid_search(
            "org-1", "q", k=5, days=None
        )

    assert results[0]["metadata"] == {"k": "v"}  # raw JSON string parsed to dict
    args = mock_fetch.await_args
    assert args.args[2] is None  # days param is None
    assert "$3::INT IS NULL" in args.args[0]
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/memory/test_hybrid_search.py -v`
Expected: FAIL — `hybrid_search` does not exist.

- [ ] **Step 3: Write the minimal implementation**

Add to `agent/src/memory/vector_store.py`:

```python
async def hybrid_search(
    org_id: str,
    query_text: str,
    content_types: list[str] | None = None,
    k: int = 10,
    days: int | None = 180,
) -> list[dict]:
    """Staged retrieval: SQL filter (org/type/recency) → vector rank → dedupe.

    ``days=None`` disables the recency filter (full recall); a value limits to
    rows newer than that many days.
    """
    from src.database import fetch_all

    embedding = await embed_text(query_text)

    type_clause = "($2::STRING[] IS NULL OR content_type = ANY($2))"
    rows = await fetch_all(
        f"""
        SELECT id::text as id, content, metadata, content_type, content_id, created_at,
               1 - (embedding <=> $4::VECTOR) AS similarity
        FROM embeddings
        WHERE org_id = $1 AND {type_clause}
          AND ($3::INT IS NULL OR created_at > now() - ($3::INT * INTERVAL '1 day'))
        ORDER BY embedding <=> $4::VECTOR
        LIMIT $5
        """,
        org_id,
        content_types,
        days,
        json.dumps(embedding).replace(" ", ""),
        k,
    )

    seen: set[str] = set()
    results: list[dict] = []
    for row in rows:
        content_id = row.get("content_id")
        if content_id and content_id in seen:
            continue
        if content_id:
            seen.add(content_id)
        metadata = row.get("metadata")
        if isinstance(metadata, str):
            try:
                metadata = json.loads(metadata)
            except (ValueError, TypeError):
                metadata = {}
        results.append(
            {
                "id": row.get("id", ""),
                "content_type": row.get("content_type", ""),
                "content_id": content_id or "",
                "content_text": row.get("content", ""),
                "metadata": metadata or {},
                "similarity": float(row.get("similarity", 0.0)),
            }
        )
    return results
```

Note: `json.dumps(embedding)` yields `[0.1, 0.2]`; the `.replace(" ", "")` normalizes to `[0.1,0.2]` for the `::VECTOR` cast. The recency clause uses the `($3::INT IS NULL OR ...)` idiom (same shape as `type_clause`) so `days=None` means full recall instead of `created_at > NULL` (which would silently match zero rows). `metadata` comes back as a raw JSON string from the asyncpg pool (no jsonb codec is registered in `src/database.py`); it is parsed to a dict so the return contract matches `search_similar` (`doc.metadata` is already a dict).

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/memory/test_hybrid_search.py -v`
Expected: PASS (2 passed).

- [ ] **Step 5: Commit**

```bash
git add src/memory/vector_store.py tests/memory/test_hybrid_search.py
git commit -m "feat(vector): staged hybrid_search with SQL filter, vector rank, dedupe"
```

---

## Task 14: `memory_retrieve_node` uses `hybrid_search` (P3.1, node)

**Files:**
- Modify: `agent/src/agents/nodes/memory.py`
- Test: `agent/tests/agents/nodes/test_memory_node.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/agents/nodes/test_memory_node.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_memory_retrieve_uses_hybrid_search_and_keeps_shape():
    from src.agents.nodes.memory import memory_retrieve_node

    hybrid = [
        {"id": "1", "content_type": "documentation", "content_id": "doc-1",
         "content_text": "a", "metadata": {}, "similarity": 0.9},
    ]
    with patch(
        "src.agents.nodes.memory.hybrid_search", new_callable=AsyncMock, return_value=hybrid
    ) as mock_hybrid, patch(
        "src.agents.nodes.memory.search_threads", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.search_memory", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.get_reviewer_memory", new_callable=AsyncMock, return_value=[]
    ):
        result = await memory_retrieve_node({"org_id": "org-1", "question": "how to deploy"})

    mock_hybrid.assert_awaited_once()
    assert result["existing_docs"] == hybrid
    assert result["semantic_context"] == hybrid
    assert result["similar_threads"] == []
    assert result["reviewer_feedback_history"] == []
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/agents/nodes/test_memory_node.py -v`
Expected: FAIL — `hybrid_search` is not imported into the node module.

- [ ] **Step 3: Write the minimal implementation**

Update `agent/src/agents/nodes/memory.py`:

```python
from src.memory.vector_store import hybrid_search
```

Replace the semantic search block:

```python
    # 1. Hybrid semantic search via Distributed Vector Index (SQL filter + rank + dedupe)
    #    days=None restores full recall: search_similar (the pre-T14 path) had no recency
    #    window, and a 180-day cutoff would silently drop older org docs from
    #    existing_docs (defeating cross-run dedupe) and semantic_context.
    semantic_results = await hybrid_search(org_id, question, k=10, days=None)
```

Keep the rest (episodic, organizational, reviewer) unchanged.

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/agents/nodes/test_memory_node.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/memory.py tests/agents/nodes/test_memory_node.py
git commit -m "feat(memory): route memory retrieval through hybrid_search"
```

---

## Task 15: Consolidation job (stub-first) (P3.2)

**Files:**
- Create: `agent/src/memory/consolidation.py`
- Modify: `agent/src/api/app.py`
- Modify: `agent/src/config.py`
- Test: `agent/tests/memory/test_consolidation.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/memory/test_consolidation.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_consolidate_increments_frequency_on_repeat_lesson():
    from src.memory import consolidation

    episodes = [
        {"id": "ep-1", "input_summary": "Always use transactions."},
        {"id": "ep-2", "input_summary": "Always use transactions."},
    ]
    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock, return_value=episodes
    ), patch(
        "src.memory.consolidation.store_reflection", new_callable=AsyncMock
    ) as mock_store, patch(
        "src.memory.consolidation.increment_reflection_frequency",
        new_callable=AsyncMock,
    ) as mock_inc:
        created = await consolidation.consolidate("org-1")

    assert created == 1  # only the unique lesson is stored once
    mock_store.assert_awaited_once()
    mock_inc.assert_awaited_once()


@pytest.mark.asyncio
async def test_consolidation_loop_respects_enabled_flag():
    from src.analytics import consolidation_loop

    with patch(
        "src.analytics.consolidation_loop.consolidate", new_callable=AsyncMock
    ) as mock_cons, patch(
        "src.analytics.consolidation_loop.settings"
    ) as mock_settings:
        mock_settings.consolidation_enabled = False
        mock_settings.consolidation_interval_hours = 6
        await consolidation_loop._run_consolidation_once(["org-1"])

    mock_cons.assert_not_awaited()
```


@pytest.mark.asyncio
async def test_consolidate_skips_episodes_with_existing_reflections():
    from src.memory import consolidation

    with patch(
        "src.memory.consolidation.fetch_all", new_callable=AsyncMock, return_value=[]
    ) as mock_fetch, patch(
        "src.memory.consolidation.store_reflection", new_callable=AsyncMock
    ) as mock_store:
        created = await consolidation.consolidate("org-1")

    assert created == 0
    mock_store.assert_not_awaited()
    sql = mock_fetch.await_args.args[0]
    assert "NOT EXISTS" in sql
    assert "episode_id = episodes.id" in sql
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/memory/test_consolidation.py -v`
Expected: FAIL — `consolidation` module and `consolidation_loop` do not exist.

- [ ] **Step 3: Write the minimal implementation**

Add to `agent/src/config.py`:

```python
    # Memory consolidation
    consolidation_enabled: bool = False
    consolidation_interval_hours: int = 6
```

Create `agent/src/memory/consolidation.py`:

```python
from __future__ import annotations

import structlog

from src.database import fetch_all
from src.memory.reflections import increment_reflection_frequency, store_reflection

logger = structlog.get_logger()


def _lesson_from_episode(input_summary: str) -> str:
    return (input_summary or "").strip()[:140]


async def consolidate(org_id: str) -> int:
    """Stub consolidation: one reflection per unique episode lesson (no LLM yet)."""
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

    seen: set[str] = set()
    stored = 0
    for ep in episodes:
        lesson = _lesson_from_episode(ep.get("input_summary") or "")
        if not lesson:
            continue
        normalized = lesson.lower()
        if normalized in seen:
            await increment_reflection_frequency(ep["id"])
            continue
        seen.add(normalized)
        await store_reflection(org_id, ep["id"], lesson, 0.6, ["consolidated"])
        stored += 1
    logger.info("consolidation_complete", org_id=org_id, stored=stored)
    return stored
```

NOTE: the stub calls `increment_reflection_frequency(ep["id"])` with the *episode* id as a placeholder for the real reflection id — acceptable for the stub (test only asserts it is awaited once). A future LLM-backed consolidation replaces this entirely.

NOTE (idempotency): the `NOT EXISTS` guard is REQUIRED — without it the 7-day window re-INSERTs a fresh reflection for every episode every 6h run (~28x/week). With the guard, each episode consolidates at most once; bounded duplicate lessons can still arise when several episodes share a normalized lesson (each gets its own reflection), which is acceptable for the stub.

Also add the `increment_reflection_frequency` helper to `src/memory/reflections.py` (needs `execute` import):

```python
async def increment_reflection_frequency(reflection_id: str) -> None:
    await execute(
        "UPDATE reflections SET frequency = frequency + 1 WHERE id = $1",
        reflection_id,
    )
```

Create `agent/src/analytics/consolidation_loop.py`:

```python
from __future__ import annotations

import asyncio

import structlog

from src.config import settings
from src.memory.consolidation import consolidate

logger = structlog.get_logger()


async def _run_consolidation_once(org_ids: list[str]) -> None:
    if not settings.consolidation_enabled:
        return
    for org_id in org_ids:
        try:
            await consolidate(org_id)
        except Exception:
            logger.error("consolidation_failed", org_id=org_id)


async def _consolidation_loop(org_ids: list[str]) -> None:
    while True:
        await asyncio.sleep(settings.consolidation_interval_hours * 3600)
        await _run_consolidation_once(org_ids)
```

Wire into `agent/src/api/app.py` lifespan (guarded by a global task, similar to `start_trace_retention`) — add `start_consolidation(org_ids)`/`stop_consolidation()` and call them in the lifespan with `org_ids=[]` (placeholder; a future task resolves the org list from the DB).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `uv run pytest tests/memory/test_consolidation.py -v`
Expected: PASS (2 passed).

- [ ] **Step 5: Commit**

```bash
git add src/memory/consolidation.py src/memory/reflections.py src/analytics/consolidation_loop.py src/config.py src/api/app.py tests/memory/test_consolidation.py
git commit -m "feat(memory): stub consolidation job grouping recent episodes into reflections"
```

---

## Task 16: Token usage capture in LLM layer (P4.1)

**Files:**
- Modify: `agent/src/integrations/llm.py`
- Modify: `agent/src/agents/graph.py`
- Modify: `agent/src/analytics/traces.py`
- Test: `agent/tests/integrations/test_llm.py`

- [ ] **Step 1: Write the failing test**

Append to `agent/tests/integrations/test_llm.py`:

NOTE: the file currently does NOT import `AsyncMock`/`patch` (it uses only `monkeypatch`). Add `from unittest.mock import AsyncMock, Mock, patch` to the top imports alongside the appended tests.

```python
@pytest.mark.asyncio
async def test_call_llm_records_token_usage_in_contextvar():
    from src.integrations import llm as llm_module

    class _Msg:
        content = "hi"
        usage_metadata = {"total_tokens": 42}

    mock_llm = AsyncMock()
    mock_llm.ainvoke.return_value = _Msg()

    llm_module.reset_token_usage()
    with patch.object(llm_module, "get_llm", return_value=mock_llm):
        text = await llm_module.call_llm("prompt")

    assert text == "hi"
    assert llm_module.get_token_usage() == 42


@pytest.mark.asyncio
async def test_reset_token_usage_zeroes_counter():
    from src.integrations import llm as llm_module

    llm_module._token_usage.set(100)
    llm_module.reset_token_usage()
    assert llm_module.get_token_usage() == 0


@pytest.mark.asyncio
async def test_call_llm_structured_records_token_usage_in_contextvar():
    from src.integrations import llm as llm_module

    class _Msg:
        content = "hi"
        usage_metadata = {"total_tokens": 42}

    class _Schema(BaseModel):
        pass

    mock_llm = AsyncMock()
    mock_llm.with_structured_output = Mock(return_value=mock_llm)
    mock_llm.ainvoke.return_value = {
        "raw": _Msg(),
        "parsed": _Schema(),
        "parsing_error": None,
    }

    llm_module.reset_token_usage()
    with patch.object(llm_module, "get_llm", return_value=mock_llm):
        parsed, err = await llm_module.call_llm_structured("prompt", _Schema)

    assert parsed is not None
    assert err == ""
    assert llm_module.get_token_usage() == 42
```

NOTE: do NOT write `mock_llm.with_structured_output.return_value = mock_llm`. On an `AsyncMock` the method is an AsyncMock child whose call returns a *coroutine* (so `structured_llm.ainvoke(...)` raises `AttributeError: 'coroutine' object has no attribute 'ainvoke'`), whereas production `with_structured_output` is synchronous (returns a Runnable). Assign a plain `Mock(return_value=mock_llm)` instead — this was a plan bug fixed at implementation time (`a387d5c`).

**Regression tests (added at code-review follow-up):**

Append to `agent/tests/integrations/test_llm.py`:

```python
@pytest.mark.asyncio
async def test_call_llm_structured_nvidia_skips_include_raw(monkeypatch):
    class _NvidiaRunnable:
        def __init__(self, verdict):
            self._verdict = verdict

        async def ainvoke(self, messages):
            return self._verdict

    class _NvidiaLLM:
        def __init__(self):
            self.include_raws: list[bool] = []

        def with_structured_output(self, schema, method=None, include_raw=False):
            self.include_raws.append(include_raw)
            if include_raw:
                raise NotImplementedError("include_raw=True is not implemented")
            return _NvidiaRunnable(_FakeVerdict(explanation="e", result="satisfied"))

    fake = _NvidiaLLM()
    monkeypatch.setattr("src.integrations.llm.get_llm", lambda *a, **kw: fake)
    result, error = await call_llm_structured(prompt="q", schema=_FakeVerdict, provider="nvidia")
    assert isinstance(result, _FakeVerdict)
    assert error == ""
    assert all(r is False for r in fake.include_raws)
```

Create `agent/tests/agents/test_graph.py` (wrapper reset/read isolation):

```python
import pytest

from src.agents.graph import _wrap_node_with_tracing
from src.integrations import llm as llm_module


@pytest.mark.asyncio
async def test_wrapped_node_records_isolated_token_usage():
    async def noisy(state):
        llm_module._token_usage.set(99)
        return {"ok": True}

    wrapped = _wrap_node_with_tracing("probe", noisy)
    state: dict = {}
    await wrapped(state)
    assert state["_node_traces"][0].node_name == "probe"
    assert state["_node_traces"][0].token_usage == 99

    async def silent(state):
        return {"ok": True}

    await _wrap_node_with_tracing("probe2", silent)({})
    assert llm_module.get_token_usage() == 0
```

Append to `agent/tests/analytics/test_traces.py` (persistence round-trip; requires the `_trace_to_payload` helper):

```python
def test_node_trace_token_usage_survives_payload_roundtrip():
    from src.analytics import traces

    trace = traces.AgentTrace(
        trace_id="t1", org_id="org-1", workflow_id="w1",
        question="q", question_type="how_to", source="cli",
        nodes_executed=["ai_review"],
        node_traces=[traces.NodeTrace(
            node_name="ai_review",
            start_time=datetime.utcnow(),
            end_time=datetime.utcnow(),
            duration_ms=100.0,
            token_usage=42,
        )],
        total_duration_ms=100.0,
    )
    payload = json.loads(traces._trace_to_payload(trace))
    restored = traces._dict_to_trace(payload)
    assert restored.node_traces[0].token_usage == 42
```

(Add `import json` / `from datetime import datetime` to `tests/analytics/test_traces.py` if not already present.)

NOTE: this test is the contract that the rubric grader's LLM-as-a-judge calls (the only caller of `call_llm_structured`) are counted — without it, per-node token attribution for the `ai_review` node would be ~0, understating the most token-heavy step in the pipeline.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/integrations/test_llm.py -v`
Expected: FAIL — `_token_usage`/`reset_token_usage` do not exist (3 tests).

- [ ] **Step 3: Write the minimal implementation**

Add to `agent/src/integrations/llm.py`:

```python
import contextvars

_token_usage: contextvars.ContextVar[int] = contextvars.ContextVar(
    "llm_token_usage", default=0
)


def reset_token_usage() -> None:
    _token_usage.set(0)


def get_token_usage() -> int:
    return _token_usage.get()


def _record_usage(response: Any) -> None:
    usage = getattr(response, "usage_metadata", None)
    if usage:
        _token_usage.set(_token_usage.get() + int(usage.get("total_tokens", 0) or 0))
    else:
        logger.debug("llm_usage_unavailable", response_type=type(response).__name__)
```

NOTE: the `logger.debug("llm_usage_unavailable", ...)` branch covers providers that never populate `usage_metadata` (NVIDIA) so the 0-token attribution is not silent.

In `call_llm`, after `response = await asyncio.wait_for(...)` add `_record_usage(response)`.

The rubric grader (the sole `call_llm_structured` caller) must also be counted. `with_structured_output` normally returns only the parsed Pydantic model, which carries no `usage_metadata` — so rewrite `call_llm_structured` to use `include_raw=True` and record usage from the raw AIMessage:

```python
async def call_llm_structured(
    prompt: str,
    schema: type[BaseModel],
    system_prompt: str = "",
    model: str | None = None,
    provider: str = "requesty",
    temperature: float = 0.0,
    max_tokens: int = 4096,
) -> tuple[BaseModel | None, str]:
    """Call an LLM with structured output. Never raises.

    Returns ``(parsed_model, error)`` where ``error`` is ``""`` on success.
    Uses ``include_raw=True`` for requesty so token usage from the raw
    AIMessage is recorded into the ``_token_usage`` contextvar. NVIDIA
    rejects ``include_raw=True`` (NotImplementedError), so for nvidia it
    binds method-only and returns the parsed model directly (no usage
    metadata is available from that provider).
    """
    messages: list[BaseMessage] = []
    if system_prompt:
        messages.append(SystemMessage(content=system_prompt))
    messages.append(HumanMessage(content=prompt))

    for method in ("json_schema", "function_calling"):
        try:
            llm = get_llm(
                model, temperature=temperature, max_tokens=max_tokens, provider=provider
            )
            if provider == "requesty":
                structured_llm = llm.with_structured_output(
                    schema, method=method, include_raw=True
                )
            else:
                structured_llm = llm.with_structured_output(schema, method=method)
            raw_result = await asyncio.wait_for(
                structured_llm.ainvoke(messages), timeout=settings.llm_timeout
            )
        except Exception as e:
            logger.warning(
                "structured_output_attempt_failed",
                provider=provider,
                method=method,
                error=str(e),
            )
            continue
        if provider == "requesty":
            if isinstance(raw_result, dict) and isinstance(raw_result.get("parsed"), schema):
                _record_usage(raw_result.get("raw"))
                return raw_result["parsed"], ""
        elif isinstance(raw_result, schema):
            return raw_result, ""
    return None, "structured_output_failed"
```

NOTE: do NOT pass `include_raw=True` to the nvidia provider — `ChatNVIDIA.with_structured_output` raises `NotImplementedError` whenever `include_raw=True` (verified in installed `langchain_nvidia_ai_endpoints/chat_models.py` ~1259), which would kill BOTH fallback attempts and make every nvidia structured call return `(None, "structured_output_failed")`. This was a plan bug fixed at implementation review time (`a387d5c`).

NOTE: if a provider returns `None` for `usage_metadata`, `_record_usage` no-ops (tokens default to 0) — never crashes the grading call.

IMPORTANT — the existing `call_llm_structured` tests in `agent/tests/integrations/test_llm.py` use fakes (`_FakeStructuredLLM` at line 197, `_FallbackLLM` at line 233) whose `with_structured_output`/`ainvoke` return the parsed model directly. Under `include_raw=True` the runnable now returns `{"raw": ..., "parsed": ..., "parsing_error": ...}`, so update those fakes:
- `with_structured_output(self, schema, method=None, include_raw=False)` — accept the kwarg (otherwise the call raises TypeError and the rewrite "fails" into `structured_output_failed`, breaking `test_call_llm_structured_returns_parsed_model`).
- `ainvoke` returns `{"raw": None, "parsed": self._verdict, "parsing_error": None}`.

Affected tests: `test_call_llm_structured_returns_parsed_model`, `test_call_llm_structured_falls_back_to_function_calling`. (`_never_raises`/`_absorbs_get_llm_failure` fail before the runnable is reached and need no change beyond the kwarg acceptance above.)

- [ ] **Step 4: Wire usage into node traces**

Add to `agent/src/agents/graph.py`:

```python
from src.integrations.llm import get_token_usage, reset_token_usage
```

In `_wrap_node_with_tracing`:

```python
    async def traced_node(state: DocumentationState) -> dict:
        start_time = datetime.utcnow()
        error = None
        reset_token_usage()
        try:
            result = await node_fn(state)
            return result
        except Exception as e:
            error = str(e)
            raise
        finally:
            end_time = datetime.utcnow()
            duration_ms = (end_time - start_time).total_seconds() * 1000
            node_trace = NodeTrace(
                node_name=node_name,
                start_time=start_time,
                end_time=end_time,
                duration_ms=duration_ms,
                error=error,
                token_usage=get_token_usage(),
            )
            if "_node_traces" not in state:
                state["_node_traces"] = []
            state["_node_traces"].append(node_trace)
```

Add `token_usage: int = 0` to `NodeTrace` in `agent/src/analytics/traces.py`.

IMPORTANT — persist `token_usage` through the trace round-trip. In `_store_traces` (traces.py ~166) add `"token_usage": nt.token_usage,` to the per-node dict, and in `_dict_to_trace` (~194) add `token_usage=nt.get("token_usage", 0),`. Without both, the DB row and `get_traces_for_analysis` lose per-node attribution (in-memory only). Extract the inline `json.dumps(...)` payload into a testable helper `_trace_to_payload(trace: AgentTrace) -> str` so the round-trip is unit-testable.

IMPORTANT — wrap the `reflect` node too. In `graph.py` the nodes added as `graph.add_node("collect_trace", collect_trace_node)` / `graph.add_node("reflect", reflect_node)` — `reflect` calls `call_llm_structured`, so it MUST go through `_wrap_node_with_tracing` or its usage is never read from the contextvar:

```python
    graph.add_node("collect_trace", collect_trace_node)
    graph.add_node("reflect", _wrap_node_with_tracing("reflect", reflect_node))
```

(`collect_trace` stays unwrapped — it makes no LLM calls.)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `uv run pytest tests/integrations/test_llm.py tests/analytics/test_traces.py -v`
Expected: PASS.

- [ ] **Step 6: Run ruff + mypy**

Run: `uv run ruff check src/integrations/llm.py src/agents/graph.py src/analytics/traces.py tests/integrations/test_llm.py && uv run mypy src/integrations/llm.py src/agents/graph.py src/analytics/traces.py`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/integrations/llm.py src/agents/graph.py src/analytics/traces.py tests/integrations/test_llm.py
git commit -m "feat(telemetry): capture per-node token usage via contextvar"
```

---

## Task 17: Normalized per-node trace rows (P4.2)

**Files:**
- Modify: `agent/src/analytics/traces.py`
- Modify: `agent/src/agents/graph.py`
- Test: `agent/tests/analytics/test_traces.py`

- [ ] **Step 1: Write the failing test**

Append to `agent/tests/analytics/test_traces.py`:

```python
@pytest.mark.asyncio
async def test_store_traces_writes_per_node_rows():
    from src.analytics import traces as traces_module

    node1 = traces_module.NodeTrace(
        node_name="research", duration_ms=10.0, token_usage=5, error=None
    )
    node2 = traces_module.NodeTrace(
        node_name="write_docs", duration_ms=20.0, token_usage=9, error=None
    )
    trace = traces_module.AgentTrace(
        trace_id="t1",
        org_id="o1",
        workflow_id="w1",
        question="q",
        question_type="s",
        source="cli",
        node_traces=[node1, node2],
    )

    with patch(
        "src.analytics.traces.execute", new_callable=AsyncMock
    ) as mock_exec:
        await traces_module._store_traces([trace])

    sqls = [c.args[0] for c in mock_exec.call_args_list]
    node_sqls = [s for s in sqls if "agent_trace_nodes" in s]
    assert len(node_sqls) == 2
    assert "node_name" in node_sqls[0]
    params = mock_exec.call_args_list[1].args
    assert "research" in params
    assert 5 in params


def test_sanitize_state_truncates_long_values():
    from src.analytics.traces import _sanitize_state

    state = {"long_field": "x" * 5000, "key": "short"}
    out = _sanitize_state(state)
    assert out["key"] == json.dumps("short")
    assert len(out["long_field"]) <= 2000
```

NOTE: the test must use a NON-dropped key (e.g. `long_field`) — `draft_content` is in `DROP_KEYS` so it is removed, not truncated — and the expected value is `json.dumps("short")` because the sanitizer JSON-encodes values. The plan's original test contradicted its own sanitizer; fixed at implementation time (`23edbc5`).

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/analytics/test_traces.py -v`
Expected: FAIL — no `agent_trace_nodes` insert, no `_sanitize_state`.

- [ ] **Step 3: Write the minimal implementation**

In `agent/src/analytics/traces.py`, extend `NodeTrace`:

```python
@dataclass
class NodeTrace:
    node_name: str
    start_time: datetime | None = None
    end_time: datetime | None = None
    duration_ms: float = 0.0
    input_state: dict | None = None
    output_state: dict | None = None
    error: str | None = None
    token_usage: int = 0
    succeeded: bool = True
```

NOTE: `input_state`/`output_state`/`token_usage` already exist on `NodeTrace` (pre-existing fields / Task 16). Only `succeeded: bool = True` is new.

Add a sanitizer:

```python
def _sanitize_state(state: Mapping[str, Any] | None) -> dict:
    """Keep traces compact + PII-safe: drop raw content, cap value length."""
    if not state:
        return {}
    max_len = 2000
    drop_keys = {
        "draft_content", "knowledge_package", "message_history",
        "subagent_results", "messages", "_node_traces",
    }
    out: dict[str, Any] = {}
    for k, v in state.items():
        if k in drop_keys:
            continue
        text = json.dumps(v, default=str)
        out[k] = text[:max_len]
    return out
```

NOTE: `DROP_KEYS` MUST include `"messages"` — the LangGraph `add_messages` channel (state.py) holds raw `HumanMessage`/`AIMessage` content (PII); dropping only `message_history` leaks it via `default=str`. Also drop `"_node_traces"` so each node row doesn't embed a str-repr dump of the whole prior trace history. Signature is `Mapping[str, Any] | None` (not `dict`) because `DocumentationState` is a TypedDict (mypy).

Populate input/output state in `_wrap_node_with_tracing` (`agent/src/agents/graph.py`):

```python
        finally:
            end_time = datetime.utcnow()
            duration_ms = (end_time - start_time).total_seconds() * 1000
            node_trace = NodeTrace(
                node_name=node_name,
                start_time=start_time,
                end_time=end_time,
                duration_ms=duration_ms,
                error=error,
                token_usage=get_token_usage(),
                succeeded=error is None,
                input_state=_sanitize_state(state),
                output_state=_sanitize_state(result) if error is None else None,
            )
```

Import `_sanitize_state` from `src.analytics.traces` in `graph.py`.

In `_trace_to_payload` (the helper extracted at Task-16 review), extend the per-node dict to include `start_time`/`end_time`/`succeeded` (`token_usage` is already there):

```python
            "node_traces": [
                {
                    "node_name": nt.node_name,
                    "start_time": nt.start_time,
                    "end_time": nt.end_time,
                    "duration_ms": nt.duration_ms,
                    "token_usage": nt.token_usage,
                    "succeeded": nt.succeeded,
                    "error": nt.error,
                }
                for nt in trace.node_traces
            ],
```

IMPORTANT — keep `_trace_to_payload` as the single serialization path; do NOT re-inline the payload into `_store_traces` (the T16 follow-up added `test_node_trace_token_usage_survives_payload_roundtrip` which imports it).

In `_store_traces`, after inserting the trace row (still via `_trace_to_payload(trace)`), insert per-node rows:

```python
async def _store_traces(traces: list[AgentTrace]) -> None:
    for trace in traces:
        await execute(
            """
            INSERT INTO agent_traces (id, org_id, workflow_id, trace_data, created_at)
            VALUES ($1, $2, $3, $4, $5)
            """,
            trace.trace_id,
            trace.org_id,
            trace.workflow_id,
            _trace_to_payload(trace),
            trace.timestamp,
        )
        for nt in trace.node_traces:
            await execute(
                """
                INSERT INTO agent_trace_nodes (
                    org_id, trace_id, workflow_id, node_name,
                    start_time, end_time, duration_ms, token_usage,
                    input_state, output_state, error, succeeded
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12)
                """,
                trace.org_id,
                trace.trace_id,
                trace.workflow_id,
                nt.node_name,
                nt.start_time,
                nt.end_time,
                nt.duration_ms,
                nt.token_usage,
                json.dumps(nt.input_state or {}),
                json.dumps(nt.output_state or {}),
                nt.error,
                nt.succeeded,
            )
```

IMPORTANT — do NOT drop or abbreviate the `trace_data` serialization in `_trace_to_payload`. It is the ONLY place `rubric_results` persists: `get_traces_for_analysis` rehydrates it (`_dict_to_trace`) and the analyzer → improver → hill_climber loop converts failing rubric criteria into `rubric_versions` edits. The payload keeps every key, only extending the per-node dict with `start_time`/`end_time`/`token_usage`/`succeeded`.

Also restore the extended fields in `_dict_to_trace` (payload → model round-trip), otherwise reload fabricates timestamps and drops `succeeded`:

```python
def _parse_ts(value: Any) -> datetime | None:
    if value is None:
        return None
    try:
        return datetime.fromisoformat(str(value))
    except ValueError:
        return datetime.utcnow()


def _dict_to_trace(data: dict) -> AgentTrace:
    node_traces = [
        NodeTrace(
            node_name=nt["node_name"],
            start_time=_parse_ts(nt.get("start_time")),
            end_time=_parse_ts(nt.get("end_time")),
            duration_ms=nt.get("duration_ms", 0),
            error=nt.get("error"),
            token_usage=nt.get("token_usage", 0),
            succeeded=nt.get("succeeded", True),
        )
        for nt in data.get("node_traces", [])
    ]
    ...
```

And a round-trip test asserting the timing/succeeded/error fields survive (alongside `test_node_trace_token_usage_survives_payload_roundtrip`).

NOTE (data integrity, added at code-review follow-up): `agent_trace_nodes.trace_id` has NO FK (schema.sql:346) — the retention purge deletes `agent_traces` rows, orphaning node rows forever. Task 18 adds the `agent_trace_nodes` purge; this task adds migration `017_add_trace_node_fk.sql`:

```sql
DELETE FROM agent_trace_nodes
WHERE trace_id IS NOT NULL AND trace_id NOT IN (SELECT id FROM agent_traces);

ALTER TABLE agent_trace_nodes
ADD CONSTRAINT agent_trace_nodes_trace_id_fkey
FOREIGN KEY (trace_id) REFERENCES agent_traces(id) ON DELETE CASCADE;
```

The pre-cleanup DELETE makes the FK add safe on existing data with orphans. Do NOT add this FK to `schema.sql` (it does not define `agent_traces` — that table comes from migration 013); the FK lives only in migration 017.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `uv run pytest tests/analytics/test_traces.py -v`
Expected: PASS.

- [ ] **Step 5: Run ruff + mypy**

Run: `uv run ruff check src/analytics/traces.py src/agents/graph.py tests/analytics/test_traces.py && uv run mypy src/analytics/traces.py src/agents/graph.py`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/analytics/traces.py src/agents/graph.py tests/analytics/test_traces.py
git commit -m "feat(traces): persist sanitized per-node trace rows in agent_trace_nodes"
```

---

## Task 18: TTL policies per table (P4.3)

**Files:**
- Modify: `agent/src/analytics/traces.py`
- Modify: `agent/src/config.py`
- Test: `agent/tests/analytics/test_traces.py`

- [ ] **Step 1: Write the failing test**

Append to `agent/tests/analytics/test_traces.py`:

```python
@pytest.mark.asyncio
async def test_purge_expired_traces_covers_trace_nodes_and_slack():
    from src.analytics import traces as traces_module

    with patch(
        "src.analytics.traces.fetch_all", new_callable=AsyncMock
    ) as mock_fetch:
        mock_fetch.return_value = []
        deleted = await traces_module._purge_expired_traces()

    assert deleted == 0
    sqls = [c.args[0] for c in mock_fetch.call_args_list]
    assert any("DELETE FROM agent_trace_nodes" in s for s in sqls)
    assert any("DELETE FROM slack_conversations" in s for s in sqls)
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/analytics/test_traces.py::test_purge_expired_traces_covers_trace_nodes_and_slack -v`
Expected: FAIL — only `agent_traces` is purged.

- [ ] **Step 3: Write the minimal implementation**

Add to `agent/src/config.py`:

```python
    # Retention
    slack_retention_days: int = 30
```

Rewrite `_purge_expired_traces` in `agent/src/analytics/traces.py`:

```python
async def _purge_expired_traces() -> int:
    """Delete expired rows for telemetry tables; episodic memory is preserved."""
    policies = (
        ("agent_traces", settings.trace_retention_days),
        ("agent_trace_nodes", settings.trace_retention_days),
        ("slack_conversations", settings.slack_retention_days),
    )
    total = 0
    for table, days in policies:
        rows = await fetch_all(
            f"DELETE FROM {table} "
            "WHERE created_at < now() - ($1::INT * INTERVAL '1 day') RETURNING id",
            days,
        )
        total += len(rows)
    return total
```

Note: table names come from a hardcoded tuple (not user input), so the f-string is safe.

NOTE (test update, fixed at implementation time `916759b`): the new 3-DELETE implementation breaks the pre-existing `test_purge_expired_traces_deletes_by_retention_window` (it asserted a single call, `deleted == 2`, `mock_fetch.await_args`). Update it to `deleted == 6` and `any(...)` SQL assertions — it still verifies the retention-window SQL and count.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `uv run pytest tests/analytics/test_traces.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/analytics/traces.py src/config.py tests/analytics/test_traces.py
git commit -m "feat(ttl): purge agent_trace_nodes and slack_conversations; keep episodic memory"
```

---

## Task 19: Memory-quality metrics + `/api/memory/stats` (P4.4)

**Files:**
- Modify: `agent/src/api/routes/memory.py`
- Modify: `frontend/api/types.ts`
- Test: `agent/tests/api/test_memory_routes.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/api/test_memory_routes.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_memory_stats_includes_quality_metrics():
    from src.api.routes.memory import memory_stats

    table_rows = [
        {"name": "support_threads", "count": 3},
        {"name": "documentation", "count": 2},
        {"name": "embeddings", "count": 10},
        {"name": "review_sessions", "count": 1},
        {"name": "agent_memory", "count": 4},
        {"name": "audit_logs", "count": 5},
    ]
    with patch("src.api.routes.memory.fetch_all", new_callable=AsyncMock) as mock_all, patch(
        "src.api.routes.memory.fetch_one", new_callable=AsyncMock
    ) as mock_one:
        async def _fetch_all(sql, *args):
            if "memory_links" in sql:
                return [
                    {"relation": "yields_reflection", "count": 3},
                ]
            if "platform_counts" in sql or "audit_logs" in sql and "GROUP BY" in sql:
                return []
            return table_rows

        async def _fetch_one(sql, *args):
            if "agent_memory" in sql and "last_accessed" in sql:
                return {"count": 1}
            if "agent_memory" in sql:
                return {"count": 4}
            if "content_id" in sql:
                return {"count": 2}
            if "reflections" in sql:
                return {"count": 2, "avg_confidence": 0.7}
            if "episodes" in sql:
                return {"avg": 0.8}
            if "agent_workflows" in sql:
                return {"count": 0}
            return None

        mock_all.side_effect = _fetch_all
        mock_one.side_effect = _fetch_one

        result = await memory_stats(token={"org_id": "org-1"})

    assert result["stale_memory_count"] == 1
    assert result["stale_memory_rate"] == 0.25
    assert result["duplicate_embedding_groups"] == 2
    assert result["reflections"] == {"count": 2, "avg_confidence": 0.7}
    assert result["memory_link_counts"] == {"yields_reflection": 3}
    assert result["resolution_proxy_avg_confidence"] == 0.8
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/api/test_memory_routes.py -v`
Expected: FAIL — no quality metric keys returned.

- [ ] **Step 3: Write the minimal implementation**

IMPORTANT — `src/api/routes/memory.py` currently imports `fetch_all`/`fetch_one` *function-locally* (line 12: `from src.database import fetch_all, fetch_one` inside `memory_stats`). The test patches `src.api.routes.memory.fetch_all`/`fetch_one`, which only intercepts module-level names. FIRST move the import to the top of the file:

```python
from src.database import fetch_all, fetch_one
```

(and delete the function-local line). Then extend `memory_stats` in `src/api/routes/memory.py`, inside the `if org_id:` branch (after `active_workflows`):

```python
        stale = await fetch_one(
            "SELECT COUNT(*)::int as count FROM agent_memory "
            "WHERE org_id = $1 AND last_accessed < now() - interval '90 days'",
            org_id,
        )
        total_mem = await fetch_one(
            "SELECT COUNT(*)::int as count FROM agent_memory WHERE org_id = $1",
            org_id,
        )
        stale_count = stale["count"] if stale else 0
        total_count = total_mem["count"] if total_mem else 0
        result["stale_memory_count"] = stale_count
        result["stale_memory_rate"] = (
            round(stale_count / total_count, 2) if total_count else 0.0
        )

        dups = await fetch_one(
            "SELECT COUNT(*)::int as count FROM ("
            "  SELECT content_id FROM embeddings "
            "  WHERE org_id = $1 AND content_id IS NOT NULL "
            "  GROUP BY content_id HAVING COUNT(*) > 1"
            ") t",
            org_id,
        )
        result["duplicate_embedding_groups"] = dups["count"] if dups else 0

        reflections = await fetch_one(
            "SELECT COUNT(*)::int as count, "
            "COALESCE(AVG(confidence), 0)::float as avg_confidence "
            "FROM reflections WHERE org_id = $1 AND status = 'active'",
            org_id,
        )
        result["reflections"] = {
            "count": reflections["count"] if reflections else 0,
            "avg_confidence": reflections["avg_confidence"] if reflections else 0.0,
        }

        link_rows = await fetch_all(
            "SELECT relation, COUNT(*)::int as count FROM memory_links "
            "WHERE org_id = $1 GROUP BY relation",
            org_id,
        )
        result["memory_link_counts"] = {r["relation"]: r["count"] for r in link_rows}

        resolution = await fetch_one(
            "SELECT COALESCE(AVG(quality_score), 0)::float as avg "
            "FROM episodes WHERE org_id = $1 "
            "AND created_at > now() - interval '30 days'",
            org_id,
        )
        result["resolution_proxy_avg_confidence"] = (
            resolution["avg"] if resolution else 0.0
        )
```

And in the `else` branch set the same keys to neutral defaults (`0`/`{}`/`0.0`).

Update `frontend/api/types.ts` `MemoryStats`:

```typescript
export interface MemoryStats {
  support_threads: number;
  documentation: number;
  embeddings: number;
  review_sessions: number;
  agent_memory: number;
  audit_logs: number;
  platform_counts?: PlatformCounts;
  active_workflows?: number;
  stale_memory_count?: number;
  stale_memory_rate?: number;
  duplicate_embedding_groups?: number;
  reflections?: { count: number; avg_confidence: number };
  memory_link_counts?: Record<string, number>;
  resolution_proxy_avg_confidence?: number;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `uv run pytest tests/api/test_memory_routes.py -v`
Expected: PASS.

- [ ] **Step 5: Verify frontend types compile**

Run (in `frontend/`): `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Run ruff + mypy**

Run: `uv run ruff check src/api/routes/memory.py tests/api/test_memory_routes.py && uv run mypy src/api/routes/memory.py`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/api/routes/memory.py tests/api/test_memory_routes.py
git commit -m "feat(metrics): expose memory-quality metrics in /api/memory/stats"
```

- [ ] **Step 8: Follow-up — make `last_accessed` live + fix duplicate metric (post-review `4c18811`)**

Code-quality review found two of the new metrics were dead/misleading:
- `stale_memory_count`/`stale_memory_rate` always 0.0: `agent_memory.last_accessed` is never written — `store_memory` doesn't set it and `update_memory_access` (organizational.py:85) has zero callers, so the predicate `last_accessed < now() - interval '90 days'` is NULL for every row.
- `duplicate_embedding_groups` systematically inflated: `store_document_chunks` (chunking.py:26-62) stores every chunk under the SAME `content_id`, so `GROUP BY content_id HAVING COUNT(*) > 1` counts every multi-chunk document as a "duplicate".

Fix 1 — `src/memory/organizational.py` `store_memory` (~line 33): add `last_accessed` to the INSERT column list and `now()` to the VALUES tuple; add `last_accessed = now()` to the `ON CONFLICT (org_id, key) DO UPDATE SET` clause. Re-storing a memory counts as active use.

Fix 2 — write-on-read in the two agent_memory read paths (import `update_memory_access` from `src.memory.organizational`):
- `src/agents/nodes/memory.py` `memory_retrieve_node` step 3, after `org_results = await search_memory(...)`:
  ```python
  for r in org_results:
      await update_memory_access(r["id"])
  ```
- `src/agents/tools/memory_tools.py` `search_organizational_memory`, after `results = await search_memory(...)`:
  ```python
  for r in results:
      await update_memory_access(r["id"])
  ```

Fix 3 — `src/api/routes/memory.py` dup subquery: change `GROUP BY content_id HAVING COUNT(*) > 1` to `GROUP BY content_id, content HAVING COUNT(*) > 1` (only genuinely re-embedded identical chunks count).

Tests:
- `tests/memory/test_organizational.py`: `test_store_memory_sets_last_accessed` — mock fetch_one/fetch_one_conn, assert the INSERT SQL contains `last_accessed` and the ON CONFLICT clause sets `last_accessed = now()`.
- `tests/agents/nodes/test_memory_node.py`: assert `update_memory_access` is awaited once per org_results row id (patch `src.agents.nodes.memory.update_memory_access`).
- NEW `tests/agents/test_memory_tools.py`: `test_search_organizational_memory_touches_last_accessed` — patch `src.agents.tools.memory_tools.search_memory` to return rows with ids and `update_memory_access`; call the tool; assert awaited with each id.
- `tests/api/test_memory_routes.py`: add `test_memory_stats_no_org_returns_neutral_defaults` (`token={}` → all 7 new keys defaulted to `0`/`{}`/`0.0`) and `test_memory_stats_zero_total_mem_returns_zero_rate` (agent_memory total count = 0 → `stale_memory_rate == 0.0`).

Verification: `uv run pytest` (full suite), `uv run ruff check src tests`, `uv run mypy src` — clean. Frontend types unchanged. Commit: `fix(metrics): make last_accessed live and correct duplicate-embedding metric`.

---

## Task 20: Full verification (final)

**Files:**
- No code changes.

- [ ] **Step 1: Run the full test suite**

Run: `uv run pytest`
Expected: all tests pass (baseline + new).

- [ ] **Step 2: Run lint + type check**

Run: `uv run ruff check src tests && uv run mypy src`

NOTE (pre-existing baseline, verified at `129f929`): the repo-wide lint/type gates were NOT green before this plan began:
- `ruff check src tests` reports 28 pre-existing errors, ALL in test files untouched by this plan (`tests/analytics/test_analyzer.py`, `test_hill_climber.py`, `test_improver.py`, `tests/integrations/*`, `tests/test_*runner.py`, `tests/test_cli_draftly.py`). Zero errors in `src/`.
- `mypy src` reports 1 pre-existing error: `src/integrations/slack_mcp.py:47` (httpx vs httpx2 client type) — out of scope, do not fix.

The gate for this plan's work: `uv run ruff check src tests` must report ZERO errors in files touched by this plan, and `mypy src` must be unchanged (only the pre-existing `slack_mcp.py:47` error + the known `pyproject.toml` unused-section note). Verify this was true at each task's commit; final confirmation at HEAD.

- [ ] **Step 3: Smoke-check migration against the live cluster (optional, with backup)**

Only after the above pass and with a recent backup: apply `016_add_memory_domains.sql` via the `psql` command recorded in `MIGRATIONS.md`, then run one workflow end-to-end and confirm `episodes`/`reflections`/`agent_trace_nodes` rows appear.

SKIPPED by user decision (2026-08-05): migrations 016 and 017 were already validated live against a scratch cluster during T8/T17 (table existence, FK via `SHOW CONSTRAINTS`); retention purge was exercised live during T18. A fresh-cluster apply (schema.sql + 016 + 017) was instead attempted on a local scratch DB but aborted by the user; the scratch DB (`finalverify`) was dropped.

- [ ] **Step 4: Update the parent repo plan status**

Mark this plan's status section as DONE and note any pivots encountered during execution.

---

## Task Checklist (execution tracking)

- [x] T1 — baseline `pytest` green
- [x] T2 — `transaction()` + conn helpers
- [x] T3 — `store_memory` upsert + conn
- [x] T4 — `store_audit_log` conn
- [x] T5 — publish node atomic
- [x] T6 — embedding delete by predicate
- [x] T7 — trace retention purge + wiring
- [x] T8 — migration 016 + schema.sql sync + MIGRATIONS.md
- [x] T9 — embeddings promoted columns
- [x] T10 — episodes in collect_trace
- [x] T11 — reflections storage + links
- [x] T12 — reflect node + graph wiring
- [x] T13 — `hybrid_search`
- [x] T14 — memory_retrieve_node uses hybrid_search
- [x] T15 — consolidation stub + loop
- [x] T16 — token usage capture
- [x] T17 — normalized per-node traces + sanitizer
- [x] T18 — TTL policies
- [x] T19 — stats endpoint + frontend types
- [x] T20 — full `pytest` + `ruff` + `mypy` green
