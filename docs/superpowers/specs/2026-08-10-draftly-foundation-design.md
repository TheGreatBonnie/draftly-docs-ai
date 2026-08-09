# Spec: Draftly Foundation — `draftly/` Package Base (SP1)

> Status: Draft (for implementation plan `../plans/2026-08-10-draftly-foundation.md`)
> Date: 2026-08-10

## 1. Context

Draftly is evolving from a support-conversation documentation pipeline into an
autonomous, event-driven documentation engineering platform (see `example/`
design docs). The enhanced platform is being built greenfield in the empty
`draftly/` package, with the mature `agent/` submodule as reference only. The
example docs define the composed stack — Deep Agents harness, LangChain
framework, LangGraph runtime, CockroachDB memory, DeepEval feedback — with the
core principle that **business logic is Draftly domain operations**
(`DocumentationEvent → Impact → Plan → Change → Evaluation → Review →
Publication`), not LangGraph nodes or agent code.

This spec scopes **SP1: the foundation**. It stands up the `draftly/` package
with configuration, the CockroachDB schema and migrations, the seven-domain
memory layer, the domain-operations object model, the normalized event model,
and the FastAPI application shell. No agent harness (SP3), drift engine (SP5),
or DeepEval loop (SP6) yet.

## 2. Goals

1. A clean, tested `draftly/` package that is the single home for the enhanced
   platform (Python 3.11, uv).
2. Full persistent memory available from day one by porting the seven memory
   domains from `agent/src/memory/`.
3. A domain-operations object model (pure pydantic, no infra dependencies) that
   later agent/LLM layers *execute* rather than replace.
4. A normalized `DocumentationEvent` model + router so "everything becomes a
   documentation event".
5. A FastAPI shell with Clerk auth and health/events/memory/docs routes.
6. A TDD test suite that runs against a live CockroachDB (mirroring `agent/`).

## 3. Architecture

```
draftly/
├── app/                      # FastAPI shell: main.py (factory+lifespan), auth.py,
│   └── routes/               #   health.py, events.py, memory.py, docs.py,
│                             #   drift.py (stub), evaluations.py (stub)
├── domain/                   # Pure pydantic business objects:
│   ├── events.py             #   DocumentationEvent + event types
│   ├── impact.py             #   DocumentationImpact
│   ├── plan.py               #   DocumentationPlan
│   ├── change.py             #   DocumentationChange
│   ├── evaluation.py         #   DocumentationEvaluation
│   ├── review.py             #   DocumentationReview
│   └── publication.py        #   DocumentationPublication
├── runtime/
│   └── events.py             # Event router: normalization, priority, dedup, persist
├── memory/                   # Seven-domain memory (ported from agent/):
│   ├── cockroachdb.py        #   pool lifecycle
│   ├── vector_store.py       #   embed_text, hybrid_search (SQL filter + CSPANN + rank/dedupe)
│   ├── chunking.py           #   document chunking + batch embedding storage
│   ├── organizational.py     #   agent_memory + agent_memory_versions
│   ├── episodes.py           #   support_threads + episodes
│   ├── reflections.py        #   reflections + memory_links
│   ├── reviewers.py          #   review_sessions + reviewer feedback
│   ├── procedural.py         #   workflow runs
│   ├── organizations.py      #   orgs + installations
│   ├── users.py              #   clerk users + memberships
│   └── consolidation.py      #   episodic → reflection consolidation
├── config.py                 # pydantic Settings (ported from agent/src/config.py)
├── infrastructure/
│   └── cockroachdb/
│       ├── schema.sql        # full schema
│       └── migrations/       # numbered migrations (001_foundation ...)
├── scripts/init_db.py        # apply schema + migrations to a cluster
├── tests/                    # pytest suite (unit + live-DB)
├── pyproject.toml            # uv project, Python 3.11
└── main.py                   # uvicorn → draftly.app.main:app
```

### 3.1 Compose, don't rewrite

The existing `agent/` submodule contains mature, tested pieces. SP1 **ports** the
following as reference and adapts them to the new layout — it does not
hand-copy wholesale, and it does not re-derive already-solved problems:

- `database.py` (asyncpg pool wrapper, fetch/execute helpers)
- CockroachDB schema + migration patterns (`agent/infrastructure/cockroachdb/`)
- Memory modules under `agent/src/memory/`
- Embedding config (3072-dim via OpenAI through Requesty)
- Clerk JWT auth (`agent/src/api/auth.py`)
- Settings shape (`agent/src/config.py`)

## 4. Decisions

### 4.1 Package and tooling

- `pyproject.toml` (uv, `requires-python >= 3.11`). Runtime deps for SP1:
  `fastapi`, `uvicorn`, `pydantic`, `pydantic-settings`, `asyncpg`, `structlog`,
  `python-dotenv`. SP3+ adds `langgraph`, `langchain`, `langchain-deepagents`,
  `deepeval` (dev), `apscheduler`, `tenacity`.
- Dev deps: `pytest`, `pytest-asyncio` (`asyncio_mode = "auto"`), `ruff`,
  `mypy`, `httpx` (API tests).
- CI workflow mirroring `agent/`: ruff → mypy → pytest against a live
  CockroachDB service container.

### 4.2 Configuration

`config.py` — pydantic `BaseSettings` with `model_config = {"extra": "ignore"}`,
porting the settings fields that SP1 needs from `agent/src/config.py`:
CockroachDB URL, LLM providers (Requesty + NVIDIA per-stage models), embedding
model, Slack/Discord/GitHub keys, Clerk publishable/secret/signing secrets,
SendGrid, app/review dashboard URLs, and placeholder blocks for scheduler and
evaluation thresholds (populated by SP3+/SP6). Graph-specific knobs are dropped.

### 4.3 Database

- `infrastructure/cockroachdb/schema.sql` plus numbered migrations.
- **Ported tables** (mature and tested in `agent/`): `organizations`,
  `clerk_users`, `user_organizations`, `support_threads`, `documentation`,
  `embeddings` (with CSPANN vector index, 3072-dim), `review_sessions`,
  `reviewers`, `audit_logs`, `episodes`, `reflections`, `memory_links`,
  `agent_memory`, `agent_memory_versions`, `agent_workflows`, `agent_traces`,
  `agent_trace_nodes`, `evaluation_results`, `github_installations`,
  `slack_installations`, `slack_conversations`, `discord_workflows`,
  `discord_trigger_channels`.
- **New tables**:
  - `documentation_events` — normalized inbound events.
  - `drift_records` — stub columns now (event, document, severity, evidence,
    status), fully used by SP5.
  - `evaluation_runs` — id, agent_run_id, repository_id, commit_sha, pr_number,
    release_version, dataset_version, score, status, created_at.
  - `evaluation_failures` — evaluation_run_id, metric, score, threshold, reason,
    affected_document, source_reference, resolution, resolved_at.
  - `scheduled_jobs` — job id, cron spec, org, trigger type, last run, status.
- Multi-tenant isolation via `org_id` referencing `organizations(clerk_org_id)`
  with `ON DELETE CASCADE`, as in `agent/`.
- `scripts/init_db.py` applies schema + migrations and cluster settings (ported).

### 4.4 Memory layer

Port the seven-domain memory design. Every module keeps the same public
contracts as `agent/` so SP3+ can reuse the retrieval logic unchanged:

- **Semantic (organizational):** `agent_memory`, `agent_memory_versions` with
  versioned upsert + audit logging (`organizational.py`).
- **Episodic:** `support_threads`, `episodes` (`episodes.py`).
- **Reviewer:** `review_sessions`, reviewer feedback as memory type `reviewer`
  (`reviewers.py`).
- **Reflection:** `reflections`, `memory_links` (episode → reflection)
  (`reflections.py`).
- **Procedural:** `agent_workflows` (renamed to workflow runs)
  (`procedural.py`).
- **Trace:** `agent_traces`, `agent_trace_nodes`, `evaluation_results` (tables
  ported; collectors land in SP3/SP6).
- **Artifact:** `documentation`, `embeddings` via hybrid search
  (`vector_store.py` + `chunking.py`).
- **Consolidation:** `consolidation.py` folds episodes into reflections.

### 4.5 Domain object model

Pure pydantic models in `domain/`, no database/LLM dependencies. These are the
business concept the agent stack later executes:

- `DocumentationEvent`: `id, type, source, repository, actor, timestamp,
  payload, related_entities, priority, status`. Event types enumerated:
  `github.pr.opened`, `github.pr.merged`, `github.release.created`,
  `github.issue.created`, `slack.support_question`, `discord.support_question`,
  `scheduled.*`, `manual.*`.
- `DocumentationImpact`: `event_id, affected_documents, change_summary,
  severity, evidence`.
- `DocumentationPlan`: `event_id, tasks, affected_pages, evidence, strategy`.
- `DocumentationChange`: `event_id, document, body, rationale, sources`.
- `DocumentationEvaluation`: `run_id, metrics, scores, thresholds, failures,
  status`.
- `DocumentationReview`: `evaluation_id, decision (approve/revise/reject),
  feedback`.
- `DocumentationPublication`: `review_id, target_repo, pr_number, url, status`.

### 4.6 Event model / router

`runtime/events.py`:

- Per-integration normalizers (GitHub webhook, Slack message, Discord message,
  scheduler tick) produce `DocumentationEvent`.
- Router interface: `register_handler(event_type, handler)`,
  `route(event) -> None` with priority ordering (lower int = higher) and a
  dedup key derived from `(source, type, payload entity id)`. Handler
  registration is consumed by SP3+ (manager) and SP4 (event ingestion).
- `store_event` persists to `documentation_events`.

**Deferred to SP3+:** trace collector, event flusher, telemetry, streaming.

### 4.7 FastAPI shell

- `app/main.py` — app factory + lifespan (init DB pool; placeholder for event
  flusher/hill-climbing that SP3+ wires).
- `app/auth.py` — Clerk JWT verification, admin/reviewer role deps (ported).
- Routes: `health.py` (`GET /api/health`), `events.py` (list/ingest),
  `memory.py` (stats/search/versions, ported), `docs.py` (list/detail, ported),
  `drift.py` + `evaluations.py` (stubs returning empty lists; filled by SP5/SP6).

## 5. Testing

TDD throughout, mirroring `agent/` conventions (pytest, `asyncio_mode="auto"`,
live CockroachDB for integration):

- `tests/test_config.py` — settings load/override.
- `tests/domain/test_events.py` — DocumentationEvent validation + enum.
- `tests/domain/test_objects.py` — all domain objects round-trip
  (construct → validate → serialize) and reject invalid states.
- `tests/runtime/test_event_router.py` — GitHub webhook + Slack fixtures
  normalize into `DocumentationEvent`; priority ordering; dedup; persistence.
- `tests/infrastructure/test_schema.py` — schema + migrations apply cleanly to
  a fresh cluster.
- `tests/memory/` — hybrid retrieval relevance, episodic/organizational/
  reviewer/reflection read+write, chunking + embedding round-trip.
- `tests/api/` — health, events, memory, docs routes with Clerk auth
  (mock `get_verified_token`).

## 6. Requirements

### Functional

| ID | Requirement |
|----|-------------|
| F1 | `uv run pytest` green on the foundation suite (unit + live-DB). |
| F2 | Schema + migrations apply cleanly to a fresh CockroachDB cluster via `scripts/init_db.py`. |
| F3 | Domain objects round-trip and reject invalid states. |
| F4 | GitHub + Slack fixtures normalize into `DocumentationEvent`, dedup, persist to `documentation_events`. |
| F5 | `/api/health`, `/api/events`, `/api/memory/*`, `/api/docs` respond with Clerk auth. |
| F6 | Seven memory domains are ported and their read/write paths pass integration tests. |
| F7 | ruff + mypy clean. |

### Non-functional

| ID | Requirement |
|----|-------------|
| N1 | Ported modules keep the same public contracts as `agent/` so SP3+ reuse stays trivial. |
| N2 | No agent harness, drift, or DeepEval code in SP1 beyond stubs and placeholders. |
| N3 | Deferred work (trace collectors, event flusher, streaming, scheduler) is not scaffolded prematurely. |
| N4 | Multi-tenant isolation (`org_id`) enforced at the data layer for every ported table. |

## 7. Out of scope

- Deep Agents harness, LangGraph runtime, HITL (SP3).
- GitHub PR/release webhook handlers, scheduler, queue/retry (SP4).
- Drift detection engine (SP5).
- DeepEval three-level loop, Evaluation Agent (SP6).
- RelayOps demo environment (SP2).
- Frontend drift/eval dashboard (SP7).

## 8. Risks

| Risk | Mitigation |
|------|------------|
| Porting drift introduces subtle schema/behavior differences | Keep `agent/` as reference; adapt, don't hand-copy; ported memory modules keep identical contracts (N1) |
| Large schema surface slows SP1 | Port the full tested set now (trimming tested tables costs more later); new tables are minimal stubs |
| Live-DB tests are slow/flaky in CI | Mirror `agent/`'s service-container pattern; keep pure-unit tests for domain/config |
| Event router scope creep (handlers, telemetry) | SP1 defines only the router interface + normalize/dedup/persist (N3) |

## 9. Success criteria

1. `uv run pytest` green; `uv run ruff check .` and `uv run mypy src` clean.
2. Fresh cluster: `python -m scripts.init_db` applies schema + migrations without
   error and the memory domain tables are queryable.
3. Domain objects round-trip; invalid states rejected.
4. A GitHub webhook fixture and a Slack message fixture normalize to
   `DocumentationEvent`, dedup on re-ingest, and persist rows.
5. `GET /api/health`, `GET /api/events`, `GET /api/memory/stats` return
   authenticated responses against a running uvicorn app.
6. SP1 contains no LangGraph/DeepEval/APScheduler code (N2).
