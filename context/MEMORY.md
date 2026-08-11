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

**Diagram 1 — Execution Pipeline.** Support requests enter from four
channels and move through the LangGraph node chain; `memory_retrieve` is
where memory is read, `publish` / `collect_trace` / `reflect` are where it's
written. `ai_review` routes: a passing rubric goes to human review, while
`needs_revision` re-runs `write_docs` and `research_needed` re-runs
`research`. Human review is a pause point — the graph resumes with an
approve, reject, or revise decision; reject skips publish but still reaches
`collect_trace` / `reflect`.

```text

        +----------------------------------+
        |          Input Channels          |
        |   Slack / Discord / GitHub / CLI |
        +----------------------------------+
                          |
                          v
        +----------------------------------+
        |        Ingest / Retrieve         |
        |    ingest ---> memory_retrieve   |
        +----------------------------------+
                          |
                          v
        +----------------------------------+
        |             Generate             |
        |  research ---> synthesize --->   |
        |            write_docs            |
        +----------------------------------+
                          |
                          v
        +----------------------------------+
        |              Review              |
        |             ai_review            |
        +----------------------------------+
                          |
        +-----------+-----------+-----------+
        |           |           |           |
    needs fix   needs       approved    approved
    (re-write)  research    (human)     (direct)
        |           |           |           |
        v           v           v           v
+----------+  +----------+  +----------+  +----------+
| write_   |  | research |  | human_   |  | publish  |
| docs     |  | (re-run) |  | review   |  | (direct) |
+----+-----+  +----+-----+  +----+-----+  +----+-----+
     |            |            |            |
     +------+-----+            +------+-----+
            |                        |
            |                        v
            +----> back to    +-----------+
                  Generate    |  Persist  |
                  (loop)      | publish ->|
                              | collect_  |
                              | trace ->  |
                              | reflect   |
                              +-----------+

```

**Diagram 2 — Memory Domain Architecture.** The seven memory domains living
under `agent/src/memory/` (see the Memory Domains table below for tables and
modules). Consolidation isn't drawn here — it's a background loop, described
separately, that folds Episodic memory into Reflection memory.

```text
+------------------------------------------------+
|        Agent Memory (agent/src/memory/)        |
|------------------------------------------------|
|                                                |
|    +----------+  +----------+  +----------+    |
|    | Semantic |  | Episodic |  | Reviewer |    |
|    +----------+  +----------+  +----------+    |
|                                                |
|    +----------+  +----------+  +----------+    |
|    |Reflection|  | Workflow |  |  Trace   |    |
|    +----------+  +----------+  +----------+    |
|                                                |
|                  +----------+                  |
|                  | Artifact |                  |
|                  +----------+                  |
|                                                |
|        (background) consolidation folds        |
|      Episodic experience into Reflection       |
+------------------------------------------------+
                        |
                        v
             CockroachDB (Diagram 3)
```

**Diagram 3 — Persistent Storage.** All seven domains share one CockroachDB
cluster. The agent writes via SQL (`publish`, `collect_trace`, `reflect`),
reads via hybrid semantic search (`memory_retrieve`), and inspects read-only
through the Cloud Managed MCP Server.

```text
    +------------------------------------------+
    |            Agent Memory Layer            |
    +------------------------------------------+
                        |
             +-------+--+----------+
             |          |          |
            write      read     read-only
            (SQL)     (hybrid)    (MCP)
             |          |          |
             v          v          v
    +------------------------------------------+
    |               CockroachDB                |
    |------------------------------------------|
    | Distributed vector index                 |
    | (CSPANN over embeddings, 3072-dim)       |
    |                                          |
    | Cloud Managed MCP Server                 |
    | (read-only, audited SQL)                 |
    |------------------------------------------|
    | Episodic / Semantic / Reviewer /         |
    | Reflection / Workflow / Trace /          |
    | Artifact all in one cluster              |
    | (see Memory Domains table)               |
    +------------------------------------------+
```

The graph (`agent/src/agents/graph.py`) is a deterministic workflow:
ingest → memory_retrieve → research → synthesize → write_docs → ai_review →
human_review → publish → collect_trace → reflect.

| Node              | Memory role                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `ingest`          | Creates the support thread (status `open`) and initializes memory state keys                                                   |
| `memory_retrieve` | Reads memory: hybrid search, episodic threads, organizational patterns, reviewer feedback, MCP schema + verified resolutions   |
| `publish`         | Writes memory: organizational memory (versioned upsert), reviewer feedback, audit log, chunked embeddings; resolves the thread |
| `collect_trace`   | Persists per-node execution telemetry (`agent_traces`, `agent_trace_nodes`)                                                    |
| `reflect`         | Distills one durable lesson per run into `reflections` and links it to the episode                                             |
| (background)      | Optional consolidation loop (`consolidation_enabled`, default off) batches episodes into higher-level memories                 |

---

## Memory Domains

One-liner: **Semantic = knowledge, Episodic = experience, Reviewer =
corrections, Reflection = lessons, Workflow = execution, Trace = telemetry,
Artifact = output** — all stored in the same CockroachDB cluster, with
consolidation folding repeated experience into durable knowledge.

| Domain                           | Tables                                                           | Modules                          |
| -------------------------------- | ---------------------------------------------------------------- | -------------------------------- |
| Organizational (semantic) memory | `agent_memory`, `agent_memory_versions`                          | `organizational.py`              |
| Episodic memory                  | `episodes`, `support_threads`                                    | `episodic.py`, `episodes.py`     |
| Reviewer memory                  | `agent_memory` (type `reviewer`), `review_sessions`, `reviewers` | `reviewer.py`, `reviewers.py`    |
| Reflection memory                | `reflections`, `memory_links`                                    | `reflections.py`                 |
| Workflow (procedural) memory     | `agent_workflows`                                                | `procedural.py`                  |
| Trace memory                     | `agent_traces`, `agent_trace_nodes`, `evaluation_results`        | collect_trace node               |
| Artifact memory                  | `documentation`, `embeddings`                                    | `vector_store.py`, `chunking.py` |
| Consolidation                    | `reflections`, `memory_links`                                    | `consolidation.py`               |

### Organizational (Semantic) Memory — "what we know"

Stable, slowly-changing product knowledge: best practices, known solutions,
configuration options, deployment workflows.

- **Write:** publish node stores the approved documentation as an entry keyed
  on `(org_id, key)`; every overwrite archives the old value into
  `agent_memory_versions` (versioned upsert, `organizational.py:24`).
- **Read:** `search_memory` by key pattern, ordered `confidence DESC, created_at
DESC`; each hit bumps `last_accessed` for staleness tracking.
- **Example:** a published "How to configure SSO" guide becomes a reusable
  memory entry that resurfaces when SSO comes up again.

### Episodic Memory — "what happened"

Experiences: every support conversation and every completed run. Each episode
carries provenance — platform, thread summary, evidence, review outcome,
metrics, publication status.

- **Write:** `create_thread` at ingest (`episodic.py:24`), `store_episode` at
  graph start (`graph.py:55`).
- **Read:** `search_threads` — Postgres full-text (`plainto_tsquery`) against
  `question_summary`/`title`, most recent first.
- **Example:** "Last week a GitHub issue asked about LDAP auth" — that thread is
  an episode retrievable by the next similar question.

### Reviewer Memory — "what humans corrected"

Past human review decisions and feedback — the corrections the human-in-the-loop
applied to the agent's output.

- **Write:** publish node stores `human_feedback` as memory type `reviewer`
  with `confidence = 1.0`.
- **Read:** `get_reviewer_memory` in `memory_retrieve_node` →
  `reviewer_feedback_history` state key → injected by `synthesize.py`.
- **Example:** "Reviewer required CLI examples in auth docs" shapes every
  future auth draft.

### Reflection Memory — "what we learned"

One distilled lesson per run, produced by the LLM in the final node
(`reflect.py:27`) as `{lesson, confidence, tags}`, then linked to the episode
via `memory_links` (relation `yields_reflection`). Runs even for
failed/rejected runs; `frequency` counts repeated lessons.

- **Read:** consolidation dedupes against active lessons
  (`find_active_reflection`, `reflections.py:36`); `frequency` marks lessons
  that recur across runs.
- **Example (live in the cluster):** "confidence 0.0 + published = the run
  failed to resolve the question; clarify the two retrieval patterns" —
  frequency 1, confidence 0.9.

### Workflow (Procedural) Memory — "how the work is running"

The agent's own execution records: per-workflow graph state, current node,
status, and error (`agent_workflows`, `procedural.py`).

- **Write:** `create_workflow` / `update_workflow` (`procedural.py:24,47`) —
  helpers exist but are not yet called from any graph path, so rows stay at
  status `running`.
- **Read:** MCP UC-5 operational introspection counts
  `agent_workflows.status = 'failed'`; analytics metrics and
  `/api/memory/stats` also read the table.

### Trace Memory — "what the run cost"

Per-node telemetry captured by `collect_trace`: latency, retries, token
consumption, errors, outputs (`agent_traces`, `agent_trace_nodes`,
`evaluation_results`). Powers debugging, DeepEval metrics, and the MCP UC-5
operational introspection (e.g. which node retries most).

### Artifact Memory — "what we published"

The published documentation itself plus its chunk embeddings in the 3072-dim
distributed vector index (`documentation`, `embeddings`). This is what
`hybrid_search` retrieves and what `existing_docs` uses for cross-run dedupe.

### Consolidation — the memory janitor

Background loop (`consolidation_loop.py`, gated by `consolidation_enabled`,
default off) that batches recent episodes (last 7 days, no reflection yet) and
LLM-distills cross-episode lessons into `reflections` (`consolidation.py:55`);
a lesson that already exists only increments its `frequency`, and each new
reflection is linked to the episodes it synthesizes via `memory_links`.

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
`consolidation_enabled`, default off) batches recent episodes without a
reflection (`consolidation_batch_size`, default 20) and uses the LLM
(`temperature 0`) to distill cross-episode lessons into `reflections`
(`consolidation.py:55`): an existing active lesson only increments its
`frequency`, a new lesson is stored and linked to the episodes it synthesizes
via `memory_links`.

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

| Use case                       | Helper                 | Wired into                                 |
| ------------------------------ | ---------------------- | ------------------------------------------ |
| UC-1 Evidence-backed review    | `review_evidence`      | review node (`grade_with_rubric` evidence) |
| UC-2 Runtime schema discovery  | `schema_context`       | memory node (`semantic_context` suffix)    |
| UC-3 Recurrence analytics      | `recurrence_signal`    | ingest node (`recurrence_signal`)          |
| UC-5 Operational introspection | `operational_context`  | reflect node (prompt context)              |
| UC-8 Verified resolutions      | `verified_resolutions` | memory node (`verified_resolutions`)       |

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

| Domain                          | Count     |
| ------------------------------- | --------- |
| `agent_memory` — organizational | 19        |
| `agent_memory` — reviewer       | 19        |
| Reflections                     | 1 (1 org) |
| Documentation — approved        | 22        |
| Documentation — draft           | 10        |
| Support threads — resolved      | 18        |
| Support threads — open          | 15        |
| Embeddings (chunks)             | 398       |
| Episodes                        | 1         |
| Agent traces                    | 1         |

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

| Domain                  | Module(s)                        | Key tables                                                |
| ----------------------- | -------------------------------- | --------------------------------------------------------- |
| Organizational memory   | `organizational.py`              | `agent_memory`, `agent_memory_versions`, `audit_logs`     |
| Multi-tenant orgs       | `organizations.py`               | `organizations`, `user_organizations`                     |
| Episodic memory         | `episodic.py`, `episodes.py`     | `episodes`, `support_threads`                             |
| Reviewer memory         | `reviewer.py`, `reviewers.py`    | `agent_memory`, `review_sessions`, `reviewers`            |
| Reflections             | `reflections.py`                 | `reflections`, `memory_links`                             |
| Procedural memory       | `procedural.py`                  | `agent_workflows`                                         |
| Consolidation           | `consolidation.py`               | `episodes` (read), `reflections`, `memory_links`          |
| Vector store + chunking | `vector_store.py`, `chunking.py` | `embeddings`, `documentation`                             |
| Trace data              | collect_trace node               | `agent_traces`, `agent_trace_nodes`, `evaluation_results` |
| Users                   | `users.py`                       | `clerk_users`, `user_organizations`                       |

All modules live in `agent/src/memory/`. Schema and migrations:
`agent/infrastructure/cockroachdb/` (`schema.sql`, `migrations/001–017`).
