# Plan: CockroachDB Portal Concurrency Fix (graph resume failure)

> Status: Draft (implementing spec `../specs/2026-08-06-cockroachdb-portal-concurrency-fix.md`)
> Date: 2026-08-06

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Write one failing test at a time, implement, commit.

## 1. What & why

Resuming a human-approved review fails in production with
`cannot perform operation sql.BindStmt while a different portal is open`
because CockroachDB allows only one active portal per session, and this app
opens parallel portals in two independent ways:

1. **A — psycopg pipeline mode** in `AsyncCockroachDBSaver`: enabled whenever
   the libpq client version supports it (always true here), it pipelines
   `Parse/Bind/Execute` without `Sync`, opening multiple portals. The saver's
   serialized fallback engages only when `supports_pipeline` is `False`, which
   we can force after construction (read lazily per call).
2. **B — asyncpg `fetchrow`/`fetchval`** (`Execute(max_rows=1)`): CRDB
   suspends the portal when the result exceeds the row limit, leaving it open
   and poisoning the pooled connection. `get_review_thread_id()` hits this on
   every resume.

Fix both. No schema, migration, or API changes.

## 2. Golden path (what a user sees)

1. A review reaches "Needs review" with `max_iterations_reached`.
2. The human clicks **Approve** → `POST /api/reviews/{id}/decide` →
   `resume_review` opens the checkpointer via `create_checkpointer()`
   (pipeline disabled) and the graph resumes.
3. `publish_node` writes the doc, inserts embeddings, marks the thread
   resolved, sends the Discord reply — the asyncpg helpers it uses fully
   drain their portals.
4. Logs show `graph_resumed` + `publish_completed`; no
   `graph_resume_failed`.

## 3. Task list

- [ ] **T1** `create_checkpointer()` factory (`agent/src/agents/checkpointer.py`) + tests
- [ ] **T2** Wire factory into 5 call sites + update 4 runner/CLI test files
- [ ] **T3** Drain-based asyncpg helpers in `src/database.py` + tests
- [ ] **T4** Verification pass (ruff, full pytest from `agent/`)

## 4. Commands

```sh
# Backend (run from agent/)
poetry run ruff check src tests     # or: .venv/bin/ruff check src tests
poetry run pytest tests/agents/test_checkpointer.py tests/database/test_transaction.py \
  tests/test_discord_runner.py tests/test_slack_runner.py tests/test_github_runner.py \
  tests/test_cli_draftly.py
poetry run pytest                     # full suite
```

---

## T1 — `create_checkpointer()` factory

**Goal:** A single async context manager that yields an
`AsyncCockroachDBSaver` with `supports_pipeline = False`, so psycopg pipeline
mode (multiple parallel portals) is never used against CockroachDB.

**Files:**
- `agent/src/agents/checkpointer.py` — new file (create `agents/__init__.py`
  first if missing — it exists)
- `agent/tests/agents/test_checkpointer.py` — new tests

### Design

```python
# agent/src/agents/checkpointer.py
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from langchain_cockroachdb import AsyncCockroachDBSaver

from src.config import settings


@asynccontextmanager
async def create_checkpointer() -> AsyncIterator[AsyncCockroachDBSaver]:
    """Open the LangGraph checkpointer with psycopg pipeline mode disabled.

    CRDB allows one active portal per session; pipeline mode (Parse/Bind/
    Execute with no Sync) opens multiple portals and fails with "cannot
    perform operation sql.BindStmt while a different portal is open".
    supports_pipeline is read lazily per statement, so forcing it after
    construction is safe.
    """
    async with AsyncCockroachDBSaver.from_conn_string(
        settings.cockroachdb_url
    ) as checkpointer:
        checkpointer.supports_pipeline = False
        yield checkpointer
```

### TDD steps

1. Write `agent/tests/agents/test_checkpointer.py`:

```python
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from src.agents import checkpointer


@pytest.mark.asyncio
async def test_create_checkpointer_forces_pipeline_off() -> None:
    mock_saver = MagicMock()
    mock_saver.supports_pipeline = True
    mock_saver.setup = AsyncMock()
    mock_saver.__aenter__ = AsyncMock(return_value=mock_saver)
    mock_saver.__aexit__ = AsyncMock(return_value=False)

    with (
        patch("src.agents.checkpointer.AsyncCockroachDBSaver") as MockSaver,
        patch.object(
            checkpointer.settings, "cockroachdb_url", "postgresql://u:h@c:26257/db"
        ),
    ):
        MockSaver.from_conn_string.return_value = mock_saver

        async with checkpointer.create_checkpointer() as saver:
            assert saver is mock_saver
            assert saver.supports_pipeline is False

    MockSaver.from_conn_string.assert_awaited_once_with("postgresql://u:h@c:26257/db")
```

2. Run it — fails (no module). Create `agent/src/agents/checkpointer.py`
   (or `agents/__init__.py` if the package dir is missing) and the factory
   above. Test goes green.
3. Commit.

---

## T2 — Wire factory into call sites + update tests

**Goal:** Every checkpointer open goes through `create_checkpointer()`.

**Files:**
- `agent/src/agents/runners/resume.py` — replace import + `async with` (line ~30)
- `agent/src/agents/runners/discord_runner.py` — same (line ~148)
- `agent/src/agents/runners/slack_runner.py` — same (line ~165)
- `agent/src/agents/runners/github_runner.py` — same (line ~140)
- `agent/src/cli/draftly.py` — same (line ~91)
- `agent/tests/test_discord_runner.py` (2 sites: lines ~109, ~181)
- `agent/tests/test_slack_runner.py` (line ~131)
- `agent/tests/test_github_runner.py` (line ~149)
- `agent/tests/test_cli_draftly.py` (line ~38)

### Edits — implementation

In each of the 5 source files, the pattern changes from:

```python
from langchain_cockroachdb import AsyncCockroachDBSaver
# ...
async with AsyncCockroachDBSaver.from_conn_string(settings.cockroachdb_url) as checkpointer:
```

to:

```python
from src.agents.checkpointer import create_checkpointer
# ...
async with create_checkpointer() as checkpointer:
```

`settings` may become unused in a file — drop the import only if ruff flags it
(check each file; `settings` is used elsewhere in resume.py for other keys).

### TDD steps (test updates — run before switching imports to see them fail)

Existing runner tests patch the saver **class** and its `from_conn_string`.
Switch the patch target to the **factory** in the runner module:

1. `agent/tests/test_discord_runner.py` (both occurrences):

```python
# before
patch("src.agents.runners.discord_runner.AsyncCockroachDBSaver") as MockSaver,
# ...
MockSaver.from_conn_string.return_value = mock_saver_instance

# after
patch("src.agents.runners.discord_runner.create_checkpointer") as MockFactory,
# ...
MockFactory.return_value = mock_saver_instance
```

2. Same transformation in `test_slack_runner.py`, `test_github_runner.py`
   (`src.agents.runners.slack_runner.create_checkpointer` /
   `src.agents.runners.github_runner.create_checkpointer`), and
   `test_cli_draftly.py` (`src.cli.draftly.create_checkpointer`).
   `mock_saver_instance`/`mock_checkpointer` wiring is unchanged — the factory
   call returns the async context manager directly, so `__aenter__` still
   yields `mock_checkpointer`.

3. Run `pytest tests/test_discord_runner.py tests/test_slack_runner.py tests/test_github_runner.py tests/test_cli_draftly.py`:
   - With only tests updated (imports untouched): pass, because the patch
     target doesn't exist yet — patch() would raise `AttributeError` on an
     existing module missing the attribute. To make the red step real, apply
     one source-file import swap first, or verify with
     `pytest tests/test_discord_runner.py` after editing that one runner.
   - Pragmatic order: swap all 5 imports, then update all 4 test files, then
     run the 4 files — each file's tests fail until its patch target is fixed.
4. `resume.py` has no dedicated test file; it is covered by T4's full-suite
   run and by the existing `test_review_node.py`/API tests where applicable.
5. Commit.

---

## T3 — Drain-based asyncpg helpers

**Goal:** `fetch_one`, `fetch_val`, `fetch_one_conn` never leave a suspended
portal on a pooled connection: fetch the full result set, return the first
row / first column (or `None`).

**Files:**
- `agent/src/database.py` — rework 3 helpers (lines 38-41, 56-58, 82-85)
- `agent/tests/database/test_transaction.py` — update 1 test, add 3

### TDD steps

1. Update `agent/tests/database/test_transaction.py`
   `test_fetch_one_conn_runs_on_conn` and add the new tests:

```python
@pytest.mark.asyncio
async def test_fetch_one_conn_runs_on_conn():
    from src.database import fetch_one_conn

    mock_conn = AsyncMock()
    mock_conn.fetch.return_value = [{"id": "1"}]
    row = await fetch_one_conn(mock_conn, "SELECT * FROM t")
    assert row == {"id": "1"}
    mock_conn.fetch.assert_awaited_once_with("SELECT * FROM t")
    mock_conn.fetchrow.assert_not_called()


@pytest.mark.asyncio
async def test_fetch_one_conn_empty_returns_none():
    from src.database import fetch_one_conn

    mock_conn = AsyncMock()
    mock_conn.fetch.return_value = []
    assert await fetch_one_conn(mock_conn, "SELECT * FROM t") is None


@pytest.mark.asyncio
async def test_fetch_one_returns_none_when_empty():
    from src.database import fetch_one

    mock_pool = AsyncMock()
    mock_pool.fetch.return_value = []
    with patch("src.database.get_pool", new_callable=AsyncMock, return_value=mock_pool):
        assert await fetch_one("SELECT * FROM t") is None


@pytest.mark.asyncio
async def test_fetch_val_returns_first_column_of_first_row():
    from src.database import fetch_val

    mock_pool = AsyncMock()
    mock_pool.fetch.return_value = [{"col": 42}]
    with patch("src.database.get_pool", new_callable=AsyncMock, return_value=mock_pool):
        assert await fetch_val("SELECT col FROM t") == 42
```

2. Run — `test_fetch_one_conn_runs_on_conn` fails (fetchrow never called).
3. Implement in `agent/src/database.py`:

```python
async def fetch_one(query: str, *args: Any) -> dict[str, Any] | None:
    pool = await get_pool()
    rows = await pool.fetch(query, *args)
    return cast(dict[str, Any] | None, rows[0] if rows else None)


async def fetch_val(query: str, *args: Any) -> Any | None:
    pool = await get_pool()
    rows = await pool.fetch(query, *args)
    return rows[0][0] if rows else None
```

and:

```python
async def fetch_one_conn(
    conn: asyncpg.Connection, query: str, *args: Any
) -> dict[str, Any] | None:
    rows = await conn.fetch(query, *args)
    return cast(dict[str, Any] | None, rows[0] if rows else None)
```

Behavior parity with the old helpers (first row / first column / `None`) is
preserved; only the portal lifecycle changes. `fetch_all` (line 44) already
drains via `fetch()` — no change.
4. Run `pytest tests/database/test_transaction.py` — green. Commit.

---

## T4 — Verification pass

**Goal:** No regressions, evidence for the fix.

1. `poetry run ruff check src tests` — clean (fix any unused-import fallout
   from T2).
2. Full suite: `poetry run pytest` from `agent/` — green.
3. Research note (do not block): check PyPI for `langchain-cockroachdb`
   releases after 0.3.0 — if a newer version detects CockroachDB and disables
   pipeline mode natively, record it as a candidate upgrade in the spec's
   follow-up notes.
4. E2E (staging): approve a review in the web UI; confirm in logs
   `graph_resumed` + `publish_completed`, doc `approved`, embeddings inserted,
   Discord reply sent, and no `graph_resume_failed` / portal errors.

## Open Questions

- None blocking. Side observation carried over from the spec: `GET /review/{id}`
  returns 404 for an external crawler — tracked separately, not part of this plan.
