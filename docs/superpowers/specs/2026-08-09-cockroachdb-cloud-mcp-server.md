# Spec: CockroachDB Cloud Managed MCP Server — Agent-Runtime Use Cases

> Status: Draft (for implementation plan `../plans/2026-08-09-cockroachdb-cloud-mcp-server.md`)
> Date: 2026-08-09

## 1. Context

Draftly stores its entire memory in CockroachDB and reads it through two access
paths: SQLAlchemy + asyncpg (transactional application layer) and
`AsyncCockroachDBVectorStore` (semantic retrieval over the distributed vector
index). The **CockroachDB Cloud Managed MCP Server**
(`https://cockroachlabs.cloud/mcp`) adds a third, qualitatively different
access path: a **secure, audited, SQL-level interface** the agent itself can
use to inspect, analyze, and reason over its own persistent memory.

This is one of the two CockroachDB tools the hackathon submission uses
(Distributed Vector Indexing being the other). The full intended capability is
documented in `context/MCP_AGENT_RUNTIME_USE_CASES.md` (8 use cases). This
spec scopes the implementation to the five that carry the strongest judging
story: **UC-1 (evidence-backed review), UC-2 (self-describing memory discovery),
UC-3 (recurring-question analytics), UC-5 (operational introspection), UC-8
(verified knowledge responses)**. UC-4 (`explain_query`) rides along as a
whitelisted tool but is not separately wired. UC-6/UC-7 are deferred.

## 2. Connection Model

- **URL:** `https://cockroachlabs.cloud/mcp` (configurable).
- **Transport:** MCP streamable HTTP — the same transport Draftly already uses
  for Slack MCP (`agent/src/integrations/slack_mcp.py`).
- **Auth:** service-account API key sent as `Authorization: Bearer <key>`.
- **Cluster scoping:** `mcp-cluster-id: <cluster-id>` header — all tool calls
  operate on the Draftly cluster only.
- **Read-only by design:** the runtime connection uses **read-only consent**
  and a client-side **whitelist of read-only tools only**; any write tool the
  server advertises is dropped. Runtime writes stay in the transactional
  SQLAlchemy layer, never through MCP.
- **Server-enforced limits to respect:** one statement per call, 16,384-char
  max SQL length, 20s timeout, 10 KiB max response, implicit `LIMIT 25` on
  unqualified `SELECT`s (explicit `LIMIT` ≤ 10,000, no `LIMIT ALL`),
  `show_statement` ≤ 100 rows and introspection-only, `explain_query` only for
  `SELECT`/`INSERT`/`CREATE TABLE` (no `EXPLAIN ANALYZE`), and blocked system
  schemas (`system`, `crdb_internal`, `pg_catalog`, `information_schema`,
  `pg_extension`).

### 2.1 Tool signatures (verified against Cloud MCP docs)

| Tool | Params used |
|---|---|
| `list_tables` | `database` (required), `limit`, `offset` |
| `get_table_schema` | `database`, `table`, `schema` (default `public`) |
| `select_query` | `query` (single `SELECT` statement) |
| `explain_query` | `query` |
| `show_statement` | `query` (single `SHOW`), `limit` |
| `list_databases` | `limit`, `offset` |
| `list_clusters` / `get_cluster` / `show_running_queries` | none / `limit` |

## 3. Decisions

- **New module `agent/src/integrations/cockroach_mcp.py`**, mirroring the
  existing Slack MCP client pattern: module-level cache keyed by cluster id,
  `CockroachMCPClient` (mcp SDK `ClientSession` + `streamable_http_client`,
  `httpx.AsyncClient` for headers), lazy `mcp` import inside `connect()`.
- **Public API (all read-only, all safe-fallback):**
  - `get_cockroach_mcp_tools() -> CockroachMCPClient | None` — factory from
    `settings`; returns `None` when unconfigured (empty API key / cluster id)
    or on connection failure (no caching of failures).
  - `review_evidence(state) -> dict` — UC-1: memory evidence + issues +
    confidence delta for the review node.
  - `schema_context(database=None) -> list[dict] | None` — UC-2: runtime
    `list_tables` + `SHOW INDEXES` / `SHOW CONSTRAINTS`.
  - `recurrence_signal(org_id, question) -> dict` — UC-3: aggregated
    recurring-question + resolved-thread counts (30-day window).
  - `operational_context(org_id) -> str | None` — UC-5: workflow status counts
    + failed-trace count (7-day window) rendered as JSON string.
  - `verified_resolutions(org_id, question) -> list[dict] | None` — UC-8:
    exact resolved-thread lookup by `question_summary ILIKE`.
  - `_sql_literal`, `_ensure_limit`, `_extract_rows`, `_select`,
    `_describe_table` — internal helpers (escaping, `LIMIT` enforcement,
    `CallToolResult` → `list[dict]`, guarded `select_query`, per-table
    index/constraint fetch). `_describe_table` issues its two `SHOW` calls via
    `asyncio.gather`; `schema_context` caps to the 5 most recent tables and
    gathers all `_describe_table` calls to bound latency.
- **Config additions (`agent/src/config.py`):** `cockroach_mcp_url`
  (default `https://cockroachlabs.cloud/mcp`), `cockroach_cloud_api_key`
  (`SecretStr`, default `""`), `cockroach_cloud_cluster_id` (str, default
  `""`), `cockroach_mcp_database` (str, default `defaultdb`). Env names:
  `COCKROACH_MCP_URL`, `COCKROACH_CLOUD_API_KEY`, `COCKROACH_CLOUD_CLUSTER_ID`,
  `COCKROACH_MCP_DATABASE`.
- **State additions (`agent/src/agents/state.py`):** `schema_context: list`,
  `recurrence_signal: dict`, `verified_resolutions: list`. `ingest.py`
  initializes all three.
- **Node wiring (each one TDD task):**
  - UC-1 in `review.py`: call `review_evidence(state)` (fetched before grading);
    feed `memory_evidence` into `grade_with_rubric`'s `evidence` param (appended
    to the knowledge-package evidence); append `memory_evidence` to
    `combined_feedback`, extend review `issues` with evidence issues, and apply
    `confidence_delta` (floored at 0.0).
  - UC-2 in `memory.py`: call `schema_context()`; append the result to the
    `semantic_context` list when non-empty.
  - UC-3 in `ingest.py`: call `recurrence_signal(org_id, question)`; store in
    state (default `{}` when unavailable).
  - UC-5 in `reflect.py`: call `operational_context(org_id)`; append the JSON
    string to the reflection prompt when non-empty.
  - UC-8 in `memory.py`: call `verified_resolutions(org_id, question)`;
    store in state (default `[]` when unavailable).
- **Fallback contract:** every node degrades to its current behavior when MCP
  is unconfigured or a call fails — same lazy, non-fatal pattern as
  `research.py:70-88`. No node may block or fail because MCP returned `None`.
- **Observability:** every `select_query` call is structlog-logged
  (`cockroach_mcp_select`, rows count); client connect/failure is logged. The
  API key is never logged (it only lives in the `httpx` headers dict).

## 4. SQL Reference (exact statements the helpers issue)

All statements qualify tables as `<db>.public.<table>`; org id / thread id /
title values are inlined via `_sql_literal` (single-quote doubling). Default
`LIMIT` kept explicit and ≤ 25.

- UC-1 thread resolution:
  ```sql
  SELECT question_summary, resolution
  FROM {db}.public.support_threads
  WHERE org_id = :org AND id = :thread_id
  ```
- UC-1 published versions (title match):
  ```sql
  SELECT title, version, status
  FROM {db}.public.documentation
  WHERE org_id = :org AND title ILIKE :title
  ORDER BY version DESC LIMIT 5
  ```
- UC-1 organizational facts + reviewer feedback:
  ```sql
  SELECT key, value, confidence
  FROM {db}.public.agent_memory
  WHERE org_id = :org AND memory_type = 'organizational'
  ORDER BY created_at DESC LIMIT 5

  SELECT d.title, r.status, r.reviewer_feedback
  FROM {db}.public.review_sessions r
  JOIN {db}.public.documentation d ON d.id = r.doc_id
  WHERE d.org_id = :org
  ORDER BY r.created_at DESC LIMIT 5
  ```
- UC-3 recurrence:
  ```sql
  SELECT question_summary, COUNT(*) AS occurrences
  FROM {db}.public.support_threads
  WHERE org_id = :org AND created_at >= now() - INTERVAL '30 days'
  GROUP BY question_summary
  ORDER BY occurrences DESC LIMIT 10

  SELECT COUNT(*) AS thread_count
  FROM {db}.public.support_threads
  WHERE org_id = :org AND status = 'resolved'
    AND created_at >= now() - INTERVAL '30 days'
  ```
- UC-5 operational:
  ```sql
  SELECT current_node, status, COUNT(*) AS count
  FROM {db}.public.agent_workflows
  WHERE org_id = :org AND created_at >= now() - INTERVAL '7 days'
  GROUP BY current_node, status ORDER BY count DESC LIMIT 25

  SELECT COUNT(*) AS failed_runs
  FROM {db}.public.agent_traces
  WHERE org_id = :org AND trace_data->'verification'->>'status' = 'failed'
  ```
- UC-8 verified resolutions:
  ```sql
  SELECT question_summary, resolution, resolved_at
  FROM {db}.public.support_threads
  WHERE org_id = :org AND status = 'resolved'
    AND question_summary ILIKE :pattern
  ORDER BY resolved_at DESC LIMIT 5
  ```

## 5. Verification

- Unit tests, all against mocked MCP sessions (no real network / no live
  cluster): client whitelisting drops write tools; factory returns `None`
  when unconfigured and on connection failure; each UC helper returns its
  structured result when the session returns rows and its safe default when
  the session is unavailable; each node wiring test asserts state output with
  MCP present and MCP absent (fallback preserved).
- Full backend suite green: `pytest` (from `agent/`).
- Lint: `ruff check` on touched files only (no new violations).
- **Manual smoke test (requires the user's Cloud MCP connection env vars):**
  `COCKROACH_CLOUD_API_KEY` + `COCKROACH_CLOUD_CLUSTER_ID` set in
  `agent/.env`, then a CLI/API run exercises `cockroach_mcp_select` log lines
  and the review node's `memory_evidence` with real rows.

## 6. Non-goals (this spec)

- No runtime writes via MCP; no replacement of the vector store; no
  `explain_query` node wiring (tool whitelisted only); no UC-6/UC-7; no
  S3 / Bedrock / Lambda workstreams (separate specs/plans).

## 7. References

- `context/MCP_AGENT_RUNTIME_USE_CASES.md` — full 8-use-case spec (UC-1/2/3/5/8 implemented here)
- `context/MEMORY.md`, `context/SCHEMA.md`, `context/ARCHITECTURE.md`
- `agent/src/integrations/slack_mcp.py` — client pattern to mirror
- `agent/src/config.py`, `agent/src/agents/state.py` — extension points
- CockroachDB Cloud MCP docs: connect page + tool reference (verified § 2.1)
