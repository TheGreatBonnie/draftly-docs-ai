# CockroachDB Cloud Managed MCP Server — Agent-Runtime Use Cases in Draftly

> **Status: aspirational / planned.** No CockroachDB Cloud MCP server is
> implemented in the repository yet — the only MCP code today is the inbound
> Slack MCP integration (`agent/src/integrations/slack_mcp.py`). This document
> describes the intended capability and its agent-runtime use cases. It is a
> companion to `context/MEMORY.md` (§ "Using the Cloud Managed MCP Server"),
> `context/SCHEMA.md`, and `context/ARCHITECTURE.md`.

## 1. Purpose

Draftly stores its entire memory in CockroachDB: semantic memory
(`embeddings` with a distributed vector index), episodic memory
(`support_threads`), organizational memory (`agent_memory`), reviewer memory
(`review_sessions`), procedural memory (`agent_workflows`), and learning
signals (`agent_traces`, `harness_improvements`, `prompt_versions`,
`rubric_versions`).

The application already reads and writes this memory through two access paths:

1. **SQLAlchemy + asyncpg** — transactional application data layer.
2. **`AsyncCockroachDBVectorStore`** (`langchain_cockroachdb`,
   `agent/src/memory/vector_store.py`) — semantic retrieval over the
   distributed vector index.

The **CockroachDB Cloud Managed MCP Server** (`https://cockroachlabs.cloud/mcp`)
adds a third access path that is qualitatively different: it gives the agent
itself a **secure, audited, SQL-level interface** to inspect, analyze, and
reason over its own persistent memory — without a custom proxy or bespoke
integration.

> Summary: Distributed Vector Indexing enables *retrieval*. The Managed MCP
> Server enables *understanding*: schema discovery, precise SQL analysis,
> evidence-based validation, and operational introspection, all driven by the
> agent at runtime.

## 2. Connection Model

### 2.1 Endpoint and transport

- URL: `https://cockroachlabs.cloud/mcp`
- Transport: HTTP(S) via the MCP **streamable HTTP** protocol (the same
  transport Draftly already uses for Slack MCP in
  `agent/src/integrations/slack_mcp.py`).

### 2.2 Authentication

| Mode | Where used in Draftly | Notes |
|---|---|---|
| **Service account API key** (`Authorization: Bearer <key>`) | Agent runtime (LangGraph nodes) | Autonomous, no interactive step. Permissions come from the service account's Cloud RBAC role (Cluster Admin or Cluster Operator recommended by Cockroach Labs) and the read/write consent granted to the connection. |
| **OAuth 2.1 + PKCE** (`mcp:read` / `mcp:write` scopes) | Developer workflow (Claude Code, Cursor, opencode) | Interactive user flow; the standard path for human developers inspecting the cluster during development and for the demo video. |

### 2.3 Cluster scoping and consent

- **Single-cluster scope:** send an `mcp-cluster-id: <cluster-id>` header so
  all MCP tool calls operate on the Draftly cluster only. Tool calls passing a
  different `cluster_id` fail.
- **Read-only consent by default:** Draftly's runtime connection must use
  **read-only consent**. Writes at runtime go through the application data
  layer (SQLAlchemy), never through MCP (see § 7).

### 2.4 Server-enforced limits (design constraints)

These limits bound how the agent may use the tools and must be reflected in
tool descriptions and node prompts:

| Limit | Value |
|---|---|
| Statements per tool call | Exactly one SQL statement |
| Maximum SQL length | 16,384 characters |
| Query timeout | 20 seconds |
| Maximum response size | 10 KiB |
| Implicit `LIMIT` on `SELECT` | 25 rows (explicit `LIMIT` up to 10,000; `LIMIT ALL` forbidden) |
| `show_statement` | Schema/cluster introspection only (`SHOW SCHEMAS`, `SHOW INDEXES`, `SHOW CONSTRAINTS`, `SHOW REGIONS`, …); max 100 rows |
| `explain_query` | `SELECT`, `INSERT`, `CREATE TABLE` only; no `EXPLAIN ANALYZE` (it would execute) |
| Blocked schemas | `system`, `crdb_internal`, `pg_catalog`, `information_schema`, `pg_extension` |

## 3. Tool Catalog Mapped to Draftly Memory Tables

| MCP tool | Draftly use | Key tables |
|---|---|---|
| `list_clusters` | Enumerate clusters reachable by the service account | — |
| `get_cluster` | Cluster-level health/locality context for decisions | — |
| `list_databases` | Tenant inventory across the cluster | `defaultdb` + per-tenant databases |
| `list_tables` | Discover memory tables for an org | All 22 tables in `context/SCHEMA.md` |
| `get_table_schema` | Introspect memory schema (columns, types, FKs) without hardcoded SQL | All tables |
| `select_query` | Precise SQL analysis over memory (headline read tool) | `support_threads`, `documentation`, `agent_memory`, `review_sessions`, `agent_workflows`, `agent_traces`, `embeddings` (metadata only) |
| `explain_query` | Validate SQL plans without execution | Any query pattern |
| `show_statement` | `SHOW INDEXES`, `SHOW CONSTRAINTS`, `SHOW REGIONS`, `SHOW SCHEMAS` | All tables |
| `show_running_queries` | Live diagnostics of agent-generated workload | — |
| `create_database` / `create_table` / `insert_rows` (write) | **Not used at runtime**; staging/prototyping only (§ 7) | — |

## 4. Agent-Runtime Use Cases

The use cases below are ordered by value to the product and to the
hackathon judging criteria ("Agentic Memory Design", "Technical
Implementation", "Production Readiness").

### UC-1 — Evidence-backed documentation review (headline)

**Nodes:** `ai_review_node_hybrid` (`agent/src/agents/nodes/review.py`),
`human_review_node` (HITL).

**Problem:** Today the reviewer compares draft claims against the *retrieved
context* using LLM judgment. It cannot independently verify that a claim
matches the ground truth rows in memory.

**Solution:** Before routing a draft to publish or human review, the reviewer
issues targeted `select_query` calls to verify claims against authoritative
rows:

- The original thread's resolution:
  ```sql
  SELECT question_summary, resolution
  FROM support_threads
  WHERE org_id = :org_id AND id = :thread_id;
  ```
- The currently published version of a related document:
  ```sql
  SELECT version, content
  FROM documentation
  WHERE org_id = :org_id AND title ILIKE :title
  ORDER BY version DESC
  LIMIT 5;
  ```
- Organizational facts and prior reviewer feedback:
  ```sql
  SELECT key, value, confidence
  FROM agent_memory
  WHERE org_id = :org_id AND memory_type = 'organizational';

  SELECT doc_id, status, reviewer_feedback
  FROM review_sessions
  WHERE org_id = :org_id
  ORDER BY completed_at DESC
  LIMIT 10;
  ```

**Outcome:** Claims that contradict persisted memory are flagged as
"unsupported" with the exact contradicting row cited; the reviewer's
confidence score (`confidence_before`/`confidence_after`) becomes
evidence-grounded. This is the strongest demonstration that memory is the
thing that makes the agent reliable in production — not just RAG retrieval.

### UC-2 — Self-describing memory discovery

**Nodes:** `research_node_hybrid` (`agent/src/agents/nodes/research.py`),
`memory_retrieve_node` (`agent/src/agents/nodes/memory.py`).

**Problem:** Node code hardcodes the memory queries it knows about. When the
schema evolves (15 → 22 tables via migrations) or a tenant has custom
structures, the agent cannot discover what memory actually exists.

**Solution:** The research node uses `list_tables`, `get_table_schema`, and
`show_statement` to build a runtime picture of the org's memory:

```
SHOW INDEXES FROM support_threads;
SHOW CONSTRAINTS FROM documentation;
SHOW SCHEMAS;
```

The retrieved schema description augments the research context so downstream
nodes reason over the *actual* structure (e.g., which columns carry
`org_id`, which tables hold episodes vs. procedures), rather than assuming.

**Outcome:** The agent adapts to schema changes and tenant differences
without code changes; `memory_retrieve_node` can fall back to SQL-level
queries when the semantic path is inconclusive.

### UC-3 — Recurring-question detection and gap analytics

**Nodes:** `ingest_node_hybrid`, `synthesize_node`.

**Problem:** Draftly's core capability #1 is "detect recurring technical
questions," but recurrence is currently only implicit in vector similarity
scores.

**Solution:** `select_query` provides explicit aggregation over episodic
memory:

```sql
SELECT question_summary, COUNT(*) AS occurrences
FROM support_threads
WHERE org_id = :org_id
  AND created_at >= now() - INTERVAL '30 days'
GROUP BY question_summary
ORDER BY occurrences DESC
LIMIT 25;
```

Gap detection between questions asked and documentation published:

```sql
SELECT COUNT(*) AS thread_count
FROM support_threads
WHERE org_id = :org_id
  AND status = 'resolved'
  AND created_at >= now() - INTERVAL '30 days';
```

The ingest node can prioritize threads whose question pattern already
appears N times, and the synthesize node can explicitly state "this topic
has been asked 5 times but has no published doc."

**Outcome:** A concrete, queryable signal for documentation-priority
decisions — a quantitative answer to "what should Draftly write next?"

### UC-4 — SQL plan validation without execution

**Nodes:** `research_node_hybrid`, `ai_review_node_hybrid`.

**Problem:** When the agent (or a dynamic tool from `tool_configs`)
constructs a SQL pattern, it has no safe way to validate it.

**Solution:** `explain_query` executes an `EXPLAIN` (not `EXPLAIN ANALYZE`)
for `SELECT`, `INSERT`, and `CREATE TABLE` statements. The plan reveals
whether the query uses indexes (e.g., `idx_support_threads_org`,
`idx_doc_status`) or will scan. The agent can report a plan summary into
research context and choose better-formed queries.

**Outcome:** Safer agent-generated SQL and an observable, judged technical
practice ("uses the tools correctly and safely").

### UC-5 — Operational intelligence and the ADLC loop

**Nodes:** `reflect_node` (`agent/src/agents/nodes/reflect.py`), hill-climbing
loop (see `context/LOOP_ENGINEERING.md`, `context/ADLC.md`).

**Problem:** Execution traces are stored in `agent_traces`, but analysis of
them is batch-oriented; the agent cannot ask operational questions about its
own behavior at runtime.

**Solution:** MCP read tools give the agent and its reflection loop
operational queries:

```sql
SELECT current_node, status, COUNT(*)
FROM agent_workflows
WHERE org_id = :org_id
  AND created_at >= now() - INTERVAL '7 days'
GROUP BY current_node, status;

SELECT COUNT(*) AS failed_runs
FROM agent_traces
WHERE org_id = :org_id
  AND trace_data->'verification'->>'status' = 'failed';
```

Plus `show_running_queries` and `get_cluster` for live diagnostics: the
reflect node can record "agent run X generated 3 long-running queries" as a
candidate failure/regression case per the project's Reliability Principle
(every meaningful production failure becomes an evaluation candidate).

**Outcome:** The learning loop becomes introspective: the agent observes its
own database workload, feeds `agent_traces`/`harness_improvements`, and
proposes improvements grounded in measured behavior.

### UC-6 — Tenant inventory and memory footprint

**Nodes:** `ingest_node_hybrid` (multi-tenant setup), ops tooling.

**Problem:** Draftly is multi-tenant (all tables keyed by
`organizations(clerk_org_id)`). Understanding which tenants exist and how
much memory each holds is needed for onboarding and capacity reasoning.

**Solution:**

```sql
SELECT clerk_org_id, clerk_org_name
FROM organizations
ORDER BY created_at DESC;

SELECT org_id, COUNT(*) AS docs
FROM documentation
GROUP BY org_id
ORDER BY docs DESC
LIMIT 25;
```

`list_clusters` / `list_databases` additionally enumerate the cluster scope
reachable by the connection.

**Outcome:** The agent can reason about tenant topology at runtime and the
ops team gets an audit-friendly view of memory distribution.

### UC-7 — Memory health and staleness audits

**Nodes:** `memory_retrieve_node`, scheduled maintenance workflow.

**Problem:** Stale or contradictory memory degrades retrieval quality
silently.

**Solution:** Scheduled `select_query` checks:

```sql
-- Documents that may be stale (no update in 180 days)
SELECT title, version, updated_at
FROM documentation
WHERE org_id = :org_id
  AND status = 'published'
  AND updated_at < now() - INTERVAL '180 days'
LIMIT 25;

-- Open threads older than 30 days (candidate for follow-up)
SELECT question_summary, created_at
FROM support_threads
WHERE org_id = :org_id
  AND status = 'open'
  AND created_at < now() - INTERVAL '30 days'
LIMIT 25;
```

**Outcome:** The agent proactively surfaces memory decay instead of waiting
for a retrieval miss; candidates feed `harness_improvements` or human review.

### UC-8 — Verified knowledge responses to support questions

**Nodes:** support-response path (capability #9: "respond to support
questions using verified knowledge").

**Problem:** Responding to a Slack/Discord/GitHub question should not rest on
recall alone when the exact resolution is in memory.

**Solution:** Before responding, the agent runs a precise lookup:

```sql
SELECT resolution
FROM support_threads
WHERE org_id = :org_id
  AND status = 'resolved'
  AND question_summary ILIKE :pattern
ORDER BY resolved_at DESC
LIMIT 5;
```

And verifies a published document still matches:

```sql
SELECT status, version, updated_at
FROM documentation
WHERE org_id = :org_id AND title ILIKE :title
LIMIT 5;
```

**Outcome:** Support answers cite verified, in-memory resolutions with the
option to link the published documentation — a production-grade memory read
path for conversational responses.

## 5. Where the MCP client fits in the codebase

The implementation mirrors the existing Slack MCP client pattern:

| Concern | Existing pattern | New module |
|---|---|---|
| MCP client wrapper | `agent/src/integrations/slack_mcp.py` (mcp SDK, `ClientSession` + `streamable_http_client`, module-level cache) | `agent/src/integrations/cockroach_mcp.py` |
| Config/secrets | `agent/src/config.py` (`Settings`, pydantic-settings env vars) | `cockroach_cloud_api_key`, `cockroach_cloud_cluster_id` |
| Node wiring | research.py:70-88 (lazy client lookup, safe fallback, structlog on failure) | research / review / reflect nodes |
| Tool wrappers | `agent/src/agents/tools/memory_tools.py` (`@tool` + LangChain) | Optional LLM-bound wrapper for UC-1/UC-8 |

Guardrails to implement in the wrapper: **whitelist read-only tools only**
(`get_table_schema`, `select_query`, `explain_query`, `show_statement`,
`list_tables`, `list_databases`, `list_clusters`), drop any write tool from
the discovered set, inject `mcp-cluster-id`, and never log the API key.

## 6. Observability and audit

- The managed server is fully audited by Cockroach Labs (every tool
  invocation passes Cloud auth, RBAC checks, rate limits, and logging) — the
  runtime gets enterprise-grade audit without self-hosting a proxy.
- Draftly-side: every MCP call should be structlog-logged
  (`cockroach_mcp_tool_call`, duration, tool, success) and summarized into
  `agent_traces` so the ADLC loop can evaluate MCP usage itself.
- Read-only consent + single-cluster scope + least-privilege service account
  satisfies the "secure, observable, scalable" production-readiness bar.

## 7. Explicit non-goals and boundaries

| Not a goal | Why |
|---|---|
| MCP as the app write path | Runtime writes must stay in the transactional SQLAlchemy layer; a second write path invites inconsistency. Write tools (`create_table`, `insert_rows`) are only for staging/prototyping demos. |
| MCP as the retrieval path | Vector similarity over the distributed vector index (`hybrid_search`) is superior and already implemented; `select_query` cannot use the CSPANN index and is limited to 10 KiB responses. |
| Replacing the vector store | MCP complements retrieval with understanding; it does not replace `AsyncCockroachDBVectorStore`. |
| Hot-path reads | MCP is for agent/ops-scale access (single statements, 20s timeout); the app's pooled connection layer serves application traffic. |
| Accessing system schemas | Server blocks `system`, `crdb_internal`, `pg_catalog`, `information_schema`; the agent must not attempt them. |

## 8. Alignment with hackathon judging criteria

| Criterion | How the MCP use cases serve it |
|---|---|
| Agentic Memory Design | UC-1, UC-3, UC-7 make CockroachDB a working memory layer that the agent verifies against, not a toy lookup |
| Technical Implementation | Safe client wrapper (§ 5), read-only whitelist, `explain_query` validation (UC-4) |
| Real-World Impact | UC-3 (what to document next), UC-8 (verified support answers) |
| Production Readiness | Managed audit, least-privilege service account, cluster scoping, observability (§ 6) |
| Creativity & Originality | UC-5: an agent that introspects its own database workload through MCP |

## 9. References

- `context/MEMORY.md` — memory architecture and the two CockroachDB capabilities
- `context/SCHEMA.md` — the 22-table schema the MCP queries operate on
- `context/ARCHITECTURE.md` — LangGraph node architecture
- `context/LOOP_ENGINEERING.md`, `context/ADLC.md` — learning loop (UC-5)
- `agent/src/integrations/slack_mcp.py` — the client pattern to mirror
- CockroachDB docs: *Connect to the CockroachDB Cloud MCP Server*
