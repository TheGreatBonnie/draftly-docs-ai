# Spec: CockroachDB Portal Concurrency Fix (graph resume failure)

> Status: Draft (for implementation plan `../plans/2026-08-06-cockroachdb-portal-concurrency-fix.md`)
> Date: 2026-08-06

## 1. Context

Production logs (2026-08-05) show a failure on the human-review → publish
resume path:

- `08:09:38 publish_started` → `08:09:39 memory_stored` →
  `08:09:40 graph_resume_failed` with:

  ```
  cannot perform operation sql.BindStmt while a different portal is open
  (unimplemented: multiple active portals is in preview...)
  ```

- The resume used `AsyncCockroachDBSaver.from_conn_string(...)` in
  `src/agents/runners/resume.py:30`; the failing statement fired inside
  `publish_node` roughly 1s after `memory_stored`.
- `POST /api/reviews/{id}/decide` returned 200, but the graph never resumed
  and the document was never published/embedded. The initial run (08:05-08:07)
  succeeded; the failure occurs only on **resume**.

CockroachDB supports **one active portal per session**. A portal is left open
when a prepared statement is executed but not fully consumed (or not closed
before the next execute). Two independent code paths in this app create that
condition:

1. **psycopg pipeline mode (checkpointer).** `AsyncCockroachDBSaver` enables
   psycopg pipeline mode whenever `Capabilities().has_pipeline()` is true —
   which is a **libpq client-version check only** (libpq 18.0 is installed, so
   it always returns true). Pipeline mode sends `Parse`/`Bind`/`Execute`
   without interleaved `Sync`, opening multiple portals concurrently, which
   CRDB rejects. The saver has a safe fallback (serialized statements via
   `conn.transaction()`) that activates only when
   `checkpointer.supports_pipeline is False`, and that attribute is read
   **lazily per call** — so it can be forced after construction.
2. **asyncpg single-row fetches (`src/database.py`).** `fetch_one` (lines
   38-41), `fetch_val` (56-58), and `fetch_one_conn` (82-85) use
   `fetchrow`/`fetchval`, which asyncpg translates to
   `Execute(max_rows=1)`. When the result exceeds one row, CRDB **suspends**
   the portal instead of closing it; the next statement on that pooled
   connection fails with "a different portal is open". `get_review_thread_id()`
   (src/memory/reviewer.py) runs at the start of every resume and uses
   `fetch_one`. This is a known CRDB pitfall (sqlx#2077, asyncpg#580).

The CRDB preview setting `multiple_active_portals_enabled` only supports
read-only SELECTs without subqueries — it cannot fix the write paths in this
app and is not a viable fix.

## 2. Goal

The resume path (approve → publish → embed → notify) runs to completion
against CockroachDB:

- No `sql.BindStmt while a different portal is open` errors, in the
  checkpointer or in pooled asyncpg helpers.
- Logs show `graph_resumed`/`publish_completed`; the doc is marked approved,
  embeddings are inserted, and the Discord reply is sent.

## 3. Decisions

- **Fix A (in scope):** Introduce a single factory
  `create_checkpointer()` in `agent/src/agents/checkpointer.py` that opens
  `AsyncCockroachDBSaver.from_conn_string(settings.cockroachdb_url)` and
  forces `supports_pipeline = False` after entry. All 5 call sites
  (resume, discord_runner, slack_runner, github_runner, cli/draftly) switch
  to it. This is the minimal, deterministic fix — no dependency on a
  libpq-version check.
- **Fix B (in scope):** Rework `fetch_one`, `fetch_val`, `fetch_one_conn` in
  `src/database.py` to fully drain results via `fetch()` (returning the first
  row / first column, `None` when empty) instead of `fetchrow`/`fetchval`
  (`Execute(max_rows=1)`), so no portal is ever left suspended on a pooled
  connection. Behavior parity is preserved for callers.
- **Rejected:** touching `pool_recycle` on the vector store engine (option C)
  — it does not address the root cause and adds coupling to a shared engine.
- **Out of scope / follow-up:** `GET /review/{id}` returns 404 for an external
  crawler (review page route appears missing); noted for a separate change.
  Whether a newer `langchain-cockroachdb` detects CRDB and disables pipeline
  mode automatically is a research note in the plan, not a blocker.

## 4. Verification

- Unit tests: factory forces `supports_pipeline = False` and passes
  `settings.cockroachdb_url`; asyncpg helpers drain and return first row /
  first column / `None` on empty; runner tests still pass with the factory
  patched.
- Full backend suite: `pytest` (from `agent/`) green.
- E2E: approve a review in the web UI → expect `graph_resumed` +
  `publish_completed` events, doc `approved`, embeddings inserted, Discord
  reply — no `graph_resume_failed` in logs.
