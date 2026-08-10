# Spec: Enhanced Draftly Platform — Autonomous Documentation Engineering

> Status: Draft (for implementation planning)
> Date: 2026-08-10

## 1. Context

Draftly is an autonomous documentation engineering platform that continuously keeps a
software project's documentation accurate, complete, evaluated, and aligned with how the
product actually evolves. The design reference is the `example/` set:

- `draftly-purpose-statement.md` / `draftly-purpose.md` — the product: an autonomous
  documentation engineering system, not an AI doc writer. Closed loop
  **Build → Release → Observe → Understand → Update → Evaluate → Review → Publish →
  Repeat**; five questions (what changed / what users struggle with / what docs are
  affected / is the doc correct / what next).
- `draftly_runtime_framework_harness.md` — the layered stack: **Deep Agents** harness on
  **LangChain** framework on **LangGraph** runtime, with CockroachDB memory, DeepEval
  feedback, and GitHub/Slack/Discord/scheduler as event sources. Business logic is
  expressed as **Draftly domain operations**, not as graph/agent code.
- `draftly-deepeval-integration.md` — DeepEval as the in-loop quality ground truth:
  four evaluation layers (docs, retrieval, agent behavior, safety/policy), traces,
  datasets, custom GEval doc metrics, structured `EvaluationFailure` feedback,
  Evaluation Agent, `evaluation_runs`/`evaluation_failures` memory, three production
  levels, and gates.
- `github-features.md` — everything becomes a normalized `DocumentationEvent`;
  GitHub PR/release/issue flows, label gating, docs-PR workflow, PR-comment knowledge,
  drift detection, ten scheduled job types.
- `relyops.md` — the RelayOps fictional-startup demo environment ("the changes are the
  dataset").

## 2. Goals

1. A clean, tested `draftly/` package that is the single home for the enhanced platform
   (Python 3.11, uv), built greenfield with the mature `agent/` submodule as reference
   only.
2. An event-driven core: normalized `DocumentationEvent` ingestion (GitHub webhooks,
   scheduler ticks, simulated support fixtures) routed into agent runs.
3. A Deep-Agents Documentation Engineering Manager executing the domain lifecycle
   `Impact → Plan → Change → Evaluation → Review → Publication` with subagents, memory
   tools, HITL, and per-step CockroachDB persistence.
4. A DeepEval build loop (write → evaluate → diagnose → repair → re-evaluate) with
   custom documentation metrics, structured failure feedback, and gates.
5. A proactive scheduler (freshness audits, evaluation regression, support mining,
   broken links) that keeps Draftly working without being asked.
6. A living RelayOps demo environment (real GitHub repo created later; local git +
   simulated events until then) proving the flywheel with a documentation-score timeline.
7. A frontend drift/health dashboard (reusing the existing Next.js submodule) with
   evidence drill-down.

## 3. Decisions

| # | Decision | Rationale |
|---|----------|-----------|
| D1 | **Clean-room rebuild in `draftly/`** (empty scaffold: app/, agent/, runtime/, integrations/, memory/, scheduler/). Existing `agent/` submodule remains as legacy reference. | The example docs describe a fresh platform; the scaffold already matches the harness doc's repo layout. |
| D2 | **Fresh CockroachDB schema** in a new `draftly` database, informed by (not copying wholesale) the `agent/` 30-table design. | Platform schema should serve the event-driven platform; no legacy coupling. |
| D3 | **Stack**: `deepagents>=0.6.8` (`create_deep_agent`) harness; LangChain model/tool abstractions; LangGraph runtime (HITL via `interrupt_on`, Postgres checkpointer); `langchain-cockroachdb` vector store; `deepeval` (dev + gate); FastAPI + APScheduler. | Verified current SDKs; harness doc's composition principle. |
| D4 | **Models**: reuse the Requesty routing pattern from `agent/.env` (langchain-openai against Requesty, 3072-dim embeddings). | Existing keys/config; provider-agnostic model factory. |
| D5 | **Real GitHub webhooks first** for RelayOps once the repo exists (repo creation deferred). Until then: local-git ingestion that turns git operations (commits/PRs/releases) into events; the webhook receiver swaps in behind the same normalizer interface. | User choice; demo reliability; pluggable ingestion. |
| D6 | **Support channels are simulated fixtures** replayed as `slack.support_question` / `discord.support_question` events through the same router. | No real Slack/Discord needed for demos. |
| D7 | **Phased delivery**: vertical slice first, then infrastructure depth, then remaining scenarios, then frontend, then hardening. | User choice ("both, phased"). |
| D8 | **YAGNI cuts**: Temporal, Confident AI, Discord bot, multi-region, streaming dashboards deferred. | Not needed for the demo; added only if required. |

## 4. Architecture

```
                         DRAFTLY (draftly/ package)
                                 │
              ┌──────────────────┼───────────────────┐
      Ingestion            Domain operations       Deep Agents harness
   GitHub webhooks          DocumentationEvent       Doc Engineering Manager
   scheduler ticks          → Impact → Plan          ├ GitHub Intelligence
   support fixtures         → Change → Eval          ├ Support Intelligence
              │             → Review → Publish       ├ Docs Researcher
              ▼                                        ├ Planner / Writer / Reviewer
          Event Router                                 ├ Evaluation Agent
              │                                        └ Publisher
              └───────────────┼───────────────────────┘
                              │
                     LangChain framework (models/tools)
                              │
                     LangGraph runtime (HITL interrupts,
                     checkpointer, run state)
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
  CockroachDB (fresh     DeepEval build loop    RelayOps repo
  schema + vector        (doc + agent metrics,   (local git now;
  memory, eval history)  datasets, gates, CI)    real GitHub later)
```

Guiding principle (harness doc §19): **neither LangGraph nor Deep Agents is the business
logic**. The business concept is the domain-operation chain above; agent infrastructure
executes it. Domain objects are pure pydantic with no infra dependencies.

Pluggable ports (defined where used, filled by adapters, registered at startup, each with
a default that needs no external keys):

- `ResearchBackend` — search GitHub (PRs/releases/diffs) and support (Slack/Discord
  fixtures). Default: memory + repo-local research.
- `PublicationBackend` — open a docs PR. Default: dry-run that records intent.
- `EvalGate` — evaluate a change. Default: deterministic rubric; later the DeepEval
  implementation.
- `SchedulerBackend` — schedule jobs. Default: in-process APScheduler registry.

## 5. Repo layout

```
draftly/
├── pyproject.toml, .env.example
├── app/                    # FastAPI: webhook receiver + API for the frontend
│   ├── main.py             # app factory + lifespan (DB pool, adapter registration)
│   ├── auth.py             # Clerk JWT verification
│   ├── webhooks/github.py  # POST /webhooks/github + signature validation
│   └── routes/             # health, events, runs, drift, evaluations, reviews
├── domain/                 # pure pydantic business objects
│   ├── events.py           # DocumentationEvent + event types
│   ├── impact.py           # DocumentationImpact
│   ├── plan.py             # DocumentationPlan
│   ├── change.py           # DocumentationChange
│   ├── evaluation.py       # DocumentationEvaluation + EvaluationFailure
│   ├── review.py           # DocumentationReview
│   └── publication.py      # DocumentationPublication
├── runtime/
│   ├── events.py           # event router: normalization, priority, dedup, persist
│   ├── state.py            # LangGraph run-state glue
│   ├── persistence.py      # checkpointer → CockroachDB
│   └── hitl.py             # interrupt/resume orchestration
├── agent/
│   ├── manager.py          # create_deep_agent: Documentation Engineering Manager
│   ├── backends.py         # ResearchBackend / PublicationBackend / EvalGate protocols
│   ├── tools/              # domain-op tools + memory tools
│   ├── subagents/          # github.py, support.py, research.py, planner.py,
│   │                       #   writer.py, reviewer.py, evaluator.py, publisher.py
│   ├── skills/             # github/, documentation/, support-analysis/, evaluation/
│   └── prompts/            # manager + subagent prompts
├── integrations/
│   ├── github.py           # GitHub API client + webhook normalizer
│   ├── slack.py, discord.py# fixture adapters (support-question events)
│   ├── llm.py              # Requesty/OpenAI-compatible model factory
│   └── deepeval.py         # EvalGate adapter (SP6-equivalent, phase 2)
├── memory/
│   ├── cockroachdb.py      # pool lifecycle + query helpers
│   ├── vector_store.py     # embed_text, hybrid search (SQL filter + CSPANN + rank/dedupe)
│   ├── chunking.py         # document chunking + batch embedding storage
│   ├── domains.py          # episodic / procedural / organizational / reflection
│   └── retrieval.py        # context retrieval for the agent
├── scheduler/
│   ├── jobs.py             # job implementations (audit, eval regression, mining, links)
│   ├── triggers.py         # cron/interval triggers
│   └── registry.py         # SchedulerBackend
├── evaluations/
│   ├── datasets/           # scenario goldens (new_feature, api_change, breaking_change,
│   │                       #   support_gap, stale_docs, release_drift, bad_example)
│   ├── metrics/            # GEval doc metrics + agent metric wiring
│   ├── build_loop.py       # evaluate → failures → repair → re-evaluate
│   ├── failure_taxonomy.py # PLANNING/RETRIEVAL/TOOL/DOC_ACCURACY/... categories
│   └── gates.py            # green/yellow/red + critical-metric hard block
├── context/                # agent context-engineering rules (markdown)
│   ├── architecture.md     #   documentation_rules.md, agent_rules.md,
│   ├── memory_rules.md     #   evaluation_rules.md, failure_taxonomy.md,
│   └── diagram_rules.md
├── infrastructure/cockroachdb/
│   ├── schema.sql          # full schema
│   └── migrations/         # numbered migrations
├── scripts/init_db.py      # apply schema + migrations to a cluster
├── simulations/            # RelayOps fixtures: support/ conversations, scenario runner
├── tests/                  # pytest suite (unit + live-DB)
└── main.py                 # uvicorn → draftly.app.main:app
```

## 6. CockroachDB schema (fresh `draftly` database)

| Cluster | Tables | Notes |
|---|---|---|
| Events | `documentation_events`, `event_processing_log` | normalized inbound events; dedup key `(source, type, entity_id)`; idempotency for webhook redelivery |
| Workflow | `agent_runs`, `documentation_plans`, `documentation_changes` | run state, plan tasks, file diffs with rationale/sources |
| Impact | `documentation_impact_analyses`, `drift_records` | per-event HIGH/MED/LOW page impact; drift findings (severity vocabulary `low/medium/high/critical`, evidence, status) |
| Eval | `evaluation_runs`, `evaluation_failures` | run: id, agent_run_id, repository, commit_sha, pr_number, release_version, dataset_version, score, status; failure: metric, score, threshold, severity, reason, evidence, affected_document, source_reference, resolution, resolved_at |
| Knowledge | `documentation_pages`, `documentation_versions`, `documentation_decisions` | versioned doc state + engineering decisions |
| Memory | `memory_entries` + embeddings, `memory_domains`, `memory_links` | episodic/procedural/organizational/reflection domains; CSPANN vector index (3072-dim) |
| Governance | `human_reviews`, `publication_records` | HITL decisions, docs-PR records |
| Health | `documentation_scores` | per-version score history for the 96→84→97% graph |
| Scheduling | `scheduled_jobs`, `job_runs` | job definitions, cron spec, last/next run |

RelayOps is a **sibling git repository** (`relayops/` alongside `draftly-ai/`, own repo,
own clone used by the Writer/Publisher), seeded in Phase 0 with v0.1 and evolved by
scenarios. It is not part of the `draftly/` package.

Multi-tenant `org_id` isolation referencing `organizations(clerk_org_id)` with
`ON DELETE CASCADE` on every tenant table.

## 7. Agent design

**Documentation Engineering Manager** — `create_deep_agent` with:
- system prompt: the Documentation Engineering Manager persona (plan, delegate, inspect,
  iterate on eval failures, request approval, coordinate the change)
- `HarnessProfile` excluding shell/exec filesystem tools where unsafe; the manager's
  "files" are `DocumentationChange` objects
- HITL: `interrupt_on` for `propose_publication` / `publish` (and configurable
  autonomous mode)
- subagents: GitHub Intelligence, Support Intelligence, Docs Researcher, Planner,
  Writer, Reviewer, Evaluation Agent, Publisher (Deep-Agents `CompiledSubAgent`)
- tools: domain-op tools (`record_impact`, `make_plan`, `draft_change`,
  `evaluate_changes`, `request_review`, `propose_publication`, `publish`) + memory tools
  (retrieve/search via `memory/`)

Evaluation Agent: reads structured failures → inspects traces/evidence → identifies root
cause → routes repair (retrieval vs docs-accuracy vs tool vs planning vs task-completion).

## 8. Event mechanics

- Normalizers per source produce `DocumentationEvent` (`github.pr.opened`,
  `github.pr.merged`, `github.release.created`, `github.issue.created`,
  `slack.support_question`, `discord.support_question`, `scheduled.*`, `manual.*`).
- Router: `register_handler(event_type, handler)`; priority dispatch; dedup key
  `(source, type, entity_id)`; persist via `store_event`.
- GitHub: FastAPI `POST /webhooks/github` with `X-Hub-Signature-256` validation; local
  delivery via smee/ngrok when the real repo exists. PR labels gate activation:
  `docs-needed`/`public-api`/`breaking-change` activate; `documentation-exempt` ignores.
- Support: fixture files replayed as events by a simulator client behind the same
  normalizer interface.
- Scheduler (APScheduler, outside the harness): daily freshness audit, daily GitHub
  change audit, weekly DeepEval regression (baseline compare), weekly support mining,
  daily broken-link audit, weekly knowledge consolidation.

## 9. DeepEval build loop

- **Datasets** (goldens): new_feature, api_change, breaking_change, support_gap,
  stale_docs, release_drift, bad_example — each with input, context, expected impact,
  expected behavior.
- **Doc metrics** (GEval): Accuracy, Completeness, Grounding, Actionability,
  Consistency, Change Scope. **Agent metrics**: PlanQuality, PlanAdherence,
  ToolCorrectness, ArgumentCorrectness, TaskCompletion, StepEfficiency.
  **Safety/policy**: hard blockers (no unrelated edits, no private content, no publish
  without approval, no source-code changes, no self-merge).
- **Loop**: write → evaluate → structured failures (`EvaluationFailure`: metric, score,
  threshold, severity, reason, evidence, affected_files, suggested_action) → Evaluation
  Agent diagnosis → repair (≤3 iterations) → re-evaluate → gate.
- **Gates**: overall ≥ 0.90 AND critical metrics ≥ 0.90 AND no policy violations;
  green/yellow/red bands; a single policy breach hard-blocks regardless of score.
- **Levels**: pre-merge CI (`deepeval test run` in GitHub Actions), scheduled nightly
  regression vs baseline (creates drift/issue signal on regression), async/sampled
  online evaluation (deferred until production traffic exists).
- **Memory**: `evaluation_runs`/`evaluation_failures` feed the quality memory used by
  later planning ("OAuth failed eval in the past; fix pattern = update example + add
  migration guide").

## 10. Build phases (each with verification)

### Phase 0 — Foundations
`pyproject.toml` (uv; deps: fastapi, uvicorn, pydantic, pydantic-settings, asyncpg,
structlog, python-dotenv, langchain, langchain-openai, langchain-cockroachdb,
deepagents>=0.6.8, deepeval, apscheduler, tenacity; dev: pytest, pytest-asyncio, ruff,
mypy, httpx) · `config.py` (port of `agent/src/config.py` shape; Requesty + embedding
model; placeholder scheduler/eval-threshold blocks) · domain object model · fresh schema
+ migrations + `scripts/init_db.py` · event normalizer + router (interface +
normalize/dedup/persist) · LLM model factory · FastAPI shell (Clerk auth, health/events
routes) · Deep Agents smoke agent · seed `relayops/` v0.1 repo (src/, docs/, tests/,
roadmap).

**Verify**: `uv run pytest` green (unit + live DB); schema applies to fresh cluster;
domain objects round-trip; a GitHub fixture + Slack fixture normalize/dedup/persist;
`/api/health`, `/api/events` authenticated; ruff + mypy clean; smoke agent runs.

### Phase 1 — Vertical slice (Scenario 1: PR adds retry policies)
Local-git ingestion (git operations → events; webhook receiver prepared) · GitHub
Intelligence subagent (diff + changed files + impact analysis HIGH/MED/LOW →
`documentation_impact_analyses`) · Docs Researcher (relayops docs + memory) · Planner →
Writer (edit `relayops/` clone; `documentation_changes`) · DeepEval loop with
Accuracy/Completeness/Grounding GEval + scenario-1 dataset + structured failures + repair
≤3 + gate · HITL interrupt → review → Publisher (branch + docs PR; dry-run default) ·
`documentation_scores` before/after.

**Verify**: scenario 1 E2E: event → run → impact → change → eval fail → repair → pass →
review → PR; doc score rises (e.g. 96% → 97% or recorded delta); all steps persisted.

### Phase 2 — Infrastructure depth
Scheduler jobs (freshness audit, eval regression w/ baseline, support mining, broken
links) · release/issue event handling · full evaluation matrix (agent metrics + doc
Consistency/Actionability/Scope + safety policy hard blocks) · Evaluation Agent +
failure routing · drift detection → `drift_records` · PR-comment knowledge extraction ·
memory domains + consolidation · GitHub Actions CI with `deepeval test run` PR gate ·
real GitHub webhook receiver activated when the repo exists.

**Verify**: each job type produces expected artifacts (health report, regression signal,
gap proposals); drift_records rows; CI gate fails/passes correctly.

### Phase 3 — Remaining RelayOps scenarios
Release drift · Slack gap · Discord confirmation · scheduled audit · bad-example catch ·
breaking auth change (API key → token) · API v1→v2 migration · deliberate wrong CLI docs
· documentation-score timeline (96 → 84 → 97 pattern) · support fixtures.

**Verify**: each scenario runs E2E against the scenario runner; score timeline recorded.

### Phase 4 — Frontend (reuse existing Next.js submodule)
Documentation Health dashboard (score, drift count, open docs PRs, DeepEval score,
support gaps) · drift list with "why Draftly flagged this" drill-down (evidence: PR,
release, support counts, eval failures) · evaluation results · review/approve controls ·
activity feed · new FastAPI endpoints backing the pages.

**Verify**: dashboard pages render against live API; review action resumes a paused run.

### Phase 5 — Hardening (stretch)
Green/yellow/red gates surfaced in UI · online-eval sampling policy · async evaluation
queue · ADLC observability (run metrics) · optional ECS/terraform per existing `agent/`
infra pattern.

**Verify**: sampling + gates policy-tested; observability dashboards populated.

## 11. Testing strategy

- pytest + pytest-asyncio (`asyncio_mode = "auto"`); ruff + mypy gates, mirroring
  `agent/` conventions.
- Unit: domain models, config, normalizers, router priority/dedup, gates, failure
  taxonomy.
- Live-DB integration: schema/migrations, memory read/write, event persistence, run
  persistence, HITL resume.
- Scenario runner: replays the RelayOps timeline E2E (events → run → artifacts →
  scores); DeepEval datasets double as regression goldens.
- CI: ruff → mypy → pytest (unit + service container live DB) → `deepeval test run`.

## 12. Risks

| Risk | Mitigation |
|------|------------|
| Deep Agents SDK behavior differences (tool schemas, HITL interrupts, subagent streaming) | Pin `deepagents>=0.6.8`; smoke-verify each capability in Phase 0 before building on it |
| Webhook delivery flakiness in demos | Normalizer interface accepts fixture replay; smee/ngrok only for live GitHub |
| Live-DB tests slow/flaky | Mirror `agent/` service-container pattern; keep domain/config tests pure |
| Eval cost/latency of GEval in loop | Deterministic default EvalGate first; LLM eval gated by thresholds; repair cap (≤3) |
| Scope creep into Temporal/Confident AI/streaming | Explicitly deferred (D8); revisit only if a hard requirement appears |

## 13. Out of scope (deferred)

Temporal, Confident AI online evaluation, Discord bot, multi-region, streaming
dashboards, real Slack/Discord ingestion, production deployment beyond optional ECS
pattern (Phase 5 stretch).
