# Memory

## Overview

Draftly uses **CockroachDB as the persistent cognitive memory layer** for its
autonomous documentation engineering platform. Support conversations from
Slack, Discord, GitHub Issues, and the CLI flow through a LangGraph pipeline;
every run writes durable memory — episodes, semantic facts, reviewer feedback,
reflections, traces, and published artifacts — back into the same CockroachDB
cluster, and future runs retrieve from it.

Two CockroachDB capabilities make this possible:

- **Distributed Vector Indexing** (`CSPANN` over the `embeddings` table) — semantic
  retrieval without a separate vector database.
- **Cloud Managed MCP Server** (`agent/src/integrations/cockroach_mcp.py`) —
  read-only, audited SQL access so agent nodes can inspect and reason over
  persistent memory (status: Implemented, see
  [Using the Cloud Managed MCP Server](#using-the-cloud-managed-mcp-server)).

Schema: `agent/infrastructure/cockroachdb/schema.sql`, migrations `001–017` in
`agent/infrastructure/cockroachdb/migrations/`. See `context/SCHEMA.md` for the
full table map.

---

## Architecture

```text
                 Slack • Discord • GitHub Issues • CLI
                              │
                              ▼
                    ingest → memory_retrieve
                              │
                   research → synthesize → write_docs
                              │
                    ai_review → human_review
                              │
                     publish → collect_trace → reflect
                              │
                              ▼
               Agent Memory (src/memory/)
        ┌─────────────┬──────────────┬─────────────┐
        ▼             ▼              ▼             ▼
  vector_store    organizational   episodic    reflections
  (embeddings)    (agent_memory)   (episodes)   (reflections)
        │             │              │             │
        └─────────────┴──────┬───────┴─────────────┘
                             ▼
                        CockroachDB
              (Distributed Vector Index + Managed MCP)
```

The graph (`agent/src/agents/graph.py`) is a deterministic workflow:
ingest → memory_retrieve → research → synthesize → write_docs → ai_review →
human_review → publish → collect_trace → reflect.

| Node | Memory role |
|------|-------------|
| `ingest` | Creates the support thread (status `open`) and initializes memory state keys |
| `memory_retrieve` | Reads memory: hybrid search, episodic threads, organizational patterns, reviewer feedback, MCP schema + verified resolutions |
| `publish` | Writes memory: organizational memory (versioned upsert), reviewer feedback, audit log, chunked embeddings; resolves the thread |
| `collect_trace` | Persists per-node execution telemetry (`agent_traces`, `agent_trace_nodes`) |
| `reflect` | Distills one durable lesson per run into `reflections` and links it to the episode |
| (background) | Optional consolidation loop (`consolidation_enabled`, default off) batches episodes into higher-level memories |

---

## Memory Domains

| Domain | Tables | Modules |
|--------|--------|---------|
| Organizational (semantic) memory | `agent_memory`, `agent_memory_versions` | `organizational.py` |
| Episodic memory | `episodes`, `support_threads` | `episodic.py`, `episodes.py` |
| Reviewer memory | `reviewers`, `review_sessions` | `reviewer.py`, `reviewers.py` |
| Reflection memory | `reflections`, `memory_links` | `reflections.py` |
| Procedural memory | `agent_memory` (type `procedural`) | `procedural.py` |
| Trace memory | `agent_traces`, `agent_trace_nodes`, `evaluation_results` | collect_trace node |
| Artifact memory | `documentation`, `embeddings` | `vector_store.py`, `chunking.py` |
| Consolidation | `agent_memory`, `memory_links` | `consolidation.py` |

---

## Write Paths

### Publish node (`agent/src/agents/nodes/publish.py`)

Runs inside one transaction, then stores embeddings after commit:

1. `store_memory` (`organizational.py:24`) — versioned upsert keyed on
   `(org_id, key)`: the previous value is archived into `agent_memory_versions`
   before the upsert, preserving full provenance.
2. Reviewer feedback (if `human_feedback` present) stored as memory type
   `reviewer` with `confidence = 1.0`.
3. `store_audit_log` → `audit_logs` (`actor="agent"`, action
   `publish_documentation`).
4. Support thread marked `resolved` with the published content as resolution.
5. After commit: `store_document_chunks` (`chunking.py`) embeds the document
   into `embeddings` (rebuildable index, kept out of the transaction).

### Reflect node (`agent/src/agents/nodes/reflect.py`)

LLM distills `{lesson, confidence, tags}` from the run outcome →
`store_reflection` (`reflections.py`) + `link_episode_reflection` (memory link
`episode → reflection`, relation `yields_reflection`). Runs even for
failed/rejected runs; skips when already reflected (`_reflected`).

### Episode creation (`agent/src/agents/graph.py:55`)

Every workflow starts by storing an episode (`store_episode`), so each run has
provenance: source platform, thread summary, evidence, review outcome,
metrics, publication status.

### Consolidation (`agent/src/analytics/consolidation_loop.py`)

Background loop (interval `consolidation_interval_hours`, default 6h, gated by
`consolidation_enabled`, default off) batches completed episodes
(`consolidation_batch_size`, default 20) and uses the LLM to fold repeated
experiences into higher-level semantic/procedural memories.

---

## Read Path (`agent/src/agents/nodes/memory.py`)

`memory_retrieve_node` assembles context in four stages plus MCP context:

1. **Hybrid semantic search** — `hybrid_search(org_id, question, k=10, days=None)`
   (`vector_store.py`): SQL metadata filtering + `CSPANN` cosine vector search
   over `embeddings`, ranked and deduplicated. `days=None` keeps full recall so
   cross-run dedupe (`existing_docs`) never silently drops older org docs.
2. **Episodic search** — `search_threads(org_id, sanitized_question, limit=5)`
   (Postgres full-text: `plainto_tsquery` against `question_summary`/`title`).
3. **Organizational memory** — `search_memory(org_id, key_pattern, limit=5)`
   ordered by `confidence DESC, created_at DESC`; each hit bumps `last_accessed`.
4. **Reviewer memory** — `get_reviewer_memory(org_id, limit=5)`.
5. **CockroachDB MCP** — `schema_context()` (UC-2) and
   `verified_resolutions(org_id, question)` (UC-8); schema is appended to
   `semantic_context` when present.

State keys produced (all initialized in `ingest.py` and runners): `similar_threads`,
`existing_docs`, `reviewer_feedback_history`, `semantic_context`,
`schema_context`, `verified_resolutions`. Downstream, `synthesize.py` injects
the top 3 of each into the knowledge package.

Vector store internals (`vector_store.py`): `AsyncCockroachDBVectorStore`,
`embeddings` table, dimension **3072**, cosine distance, OpenAI embeddings via
Requesty (`requesty_api_key`/`requesty_base_url`/`embedding_model`).

API surface: `GET /api/memory/stats`, `GET /api/memory/search`,
`GET /api/memory/versions` (`agent/src/api/routes/memory.py`).

---

## Using the Cloud Managed MCP Server

> **Status: Implemented (2026-08-09).** Read-only agent-runtime use cases
> UC-1/2/3/5/8 are wired via the CockroachDB Cloud Managed MCP Server:
> `agent/src/integrations/cockroach_mcp.py` (client, read-only whitelist,
> UC helpers) used by the review, memory, ingest, and reflect nodes.
> See `docs/superpowers/specs/2026-08-09-cockroachdb-cloud-mcp-server.md`
> and `context/MCP_AGENT_RUNTIME_USE_CASES.md`.

The Managed MCP Server gives the agent audited, read-only SQL access to
persistent memory — complementing vector retrieval with precise inspection:

| Use case | Helper | Wired into |
|----------|--------|------------|
| UC-1 Evidence-backed review | `review_evidence` | review node (`grade_with_rubric` evidence) |
| UC-2 Runtime schema discovery | `schema_context` | memory node (`semantic_context` suffix) |
| UC-3 Recurrence analytics | `recurrence_signal` | ingest node (`recurrence_signal`) |
| UC-5 Operational introspection | `operational_context` | reflect node (prompt context) |
| UC-8 Verified resolutions | `verified_resolutions` | memory node (`verified_resolutions`) |

Configuration (env vars in `agent/.env`): `COCKROACH_CLOUD_API_KEY`,
`COCKROACH_CLOUD_CLUSTER_ID`, optional `COCKROACH_MCP_URL`
(default `https://cockroachlabs.cloud/mcp`) and `COCKROACH_MCP_DATABASE`
(default `defaultdb`). The factory returns `None` when unconfigured and every
helper falls back to a safe default — the graph never depends on MCP
availability.

Server constraints: 1 statement per call, 16,384-char SQL limit, 20s timeout,
10 KiB response, implicit `LIMIT 25`, `show_statement` capped at 100 rows.

---

## Live Memory Snapshot (2026-08-09)

Cluster state at the time of writing (read-only inspection via `src.database`):

| Domain | Count |
|--------|-------|
| `agent_memory` — organizational | 19 |
| `agent_memory` — reviewer | 19 |
| Reflections | 1 (1 org) |
| Documentation — approved | 22 |
| Documentation — draft | 10 |
| Support threads — resolved | 18 |
| Support threads — open | 15 |
| Embeddings (chunks) | 398 |
| Episodes | 1 |
| Agent traces | 1 |

Current reflection lesson (frequency 1, confidence 0.9):

> When the final confidence is 0.0 and the outcome is 'published', it
> indicates a failure to resolve the user's question. The agent should have
> recognized the need to clarify the distinction between the two patterns
> (retrieve, offload, delegate vs skills-guided retrieval) and provided
> concrete criteria for choosing one over the other, such as task complexity,
> autonomy level, or resource constraints.

---

## Memory Quality Criteria

Not every observation belongs in long-term memory. Persist information that is:

- **Reusable** — relevant beyond the current task.
- **Reliable** — supported by authoritative evidence.
- **Actionable** — changes future behavior.
- **Durable** — not transient reasoning.

Evaluation failures identify knowledge gaps; validated failure patterns may
become evaluation cases or regression tests (see `context/EVALUATION.md`), but
must not automatically become authoritative knowledge without validation (see
`context/decisions/002-cockroachdb-memory.md`).

---

## Best Practices

1. Separate memory domains (semantic, episodic, procedural, trace, artifact,
   reflection) instead of a generic JSON table.
2. Persist distilled knowledge over raw conversations; expire raw chat data per
   retention policy.
3. Use hybrid retrieval — SQL filtering + distributed vector search — to
   improve precision and shrink prompt size.
4. Treat every LangGraph execution as an episode with complete provenance.
5. Generate a reflection after every run so the platform accumulates
   procedural knowledge instead of rediscovering patterns.
6. Store embeddings and operational metadata together to avoid vector-DB
   synchronization drift.
7. Use the Managed MCP Server for secure, read-only agent access to inspect
   schemas, validate documentation, and analyze historical runs.
8. Preserve provenance and version history for every memory (the
   `agent_memory_versions` archive does this for upserts).
9. Consolidate repeated experiences into higher-level memories so retrieval
   focuses on durable knowledge.
10. Continuously evaluate memory quality (retrieval precision, reflection
    usefulness, reviewer acceptance, documentation reuse, workflow success).

---

## Reference

| Domain | Module(s) | Key tables |
|--------|-----------|------------|
| Organizational memory | `organizational.py` | `agent_memory`, `agent_memory_versions`, `audit_logs` |
| Multi-tenant orgs | `organizations.py` | `organizations`, `user_organizations` |
| Episodic memory | `episodic.py`, `episodes.py` | `episodes`, `support_threads` |
| Reviewer memory | `reviewer.py`, `reviewers.py` | `reviewers`, `review_sessions` |
| Reflections | `reflections.py` | `reflections`, `memory_links` |
| Procedural memory | `procedural.py` | `agent_memory` |
| Consolidation | `consolidation.py` | `agent_memory`, `memory_links` |
| Vector store + chunking | `vector_store.py`, `chunking.py` | `embeddings`, `documentation` |
| Trace data | collect_trace node | `agent_traces`, `agent_trace_nodes`, `evaluation_results` |
| Users | `users.py` | `clerk_users`, `user_organizations` |

All modules live in `agent/src/memory/`. Schema and migrations:
`agent/infrastructure/cockroachdb/` (`schema.sql`, `migrations/001–017`).
