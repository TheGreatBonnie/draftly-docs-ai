# Draftly Sub-Projects Roadmap

This document explains each sub-project (SP) in the Draftly platform build-out. It
anchors the roadmap from the SP1 foundation spec
(`docs/superpowers/specs/2026-08-10-draftly-foundation-design.md`, "Out of scope"
section) and the design reference docs in `example/`:

- `example/draftly_runtime_framework_harness.md` — Deep Agents / LangGraph / LangChain layering.
- `example/draftly-deepeval-integration.md` — DeepEval as an in-loop quality gate.
- `example/draftly-purpose.md` — the product purpose and flywheel.
- `example/github-features.md` — GitHub PR/release + scheduler event sources.
- `example/relyops.md` — the RelayOps demo environment concept.
- `example/draftly-purpose-statement.md` — one-paragraph positioning.

Draftly's guiding architectural principle (from the harness doc, section 19):

> Don't make LangGraph the business logic, and don't make Deep Agents the business
> logic either. The business concept is expressed as Draftly domain operations
> (`DocumentationEvent → DocumentationImpact → DocumentationPlan → DocumentationChange
→ DocumentationEvaluation → DocumentationReview → DocumentationPublication`), and
> the agent infrastructure _executes_ those concepts.

---

## The sub-projects at a glance

| #   | Name                       | Core deliverable                                                              | Status                    |
| --- | -------------------------- | ----------------------------------------------------------------------------- | ------------------------- |
| SP1 | Foundation                 | `draftly/` package, schema, memory, domain model, event router, FastAPI shell | **DONE**                  |
| SP2 | RelayOps demo environment  | Living fictional-startup repo for demos                                       | Skipped                   |
| SP3 | Agent harness              | Deep-Agents manager, LangGraph runtime, HITL, full autonomous loop            | In design                 |
| SP4 | Event ingestion            | Webhooks, scheduler, queue/retry                                              | Partially pulled into SP3 |
| SP5 | Drift detection engine     | Proactive stale/missing-docs analysis                                         | Future                    |
| SP6 | DeepEval evaluation system | Three-level quality loop, Evaluation Agent                                    | Eval gate pulled into SP3 |
| SP7 | Frontend dashboard         | Drift/eval/review UI                                                          | Future                    |

---

## SP1 — Foundation

**What it is:** the base `draftly/` package. Configuration, the CockroachDB schema and
migrations, the seven-domain memory layer, the domain-operations object model, the
normalized event model + router, and the FastAPI application shell.

**What it delivers:**

- Config (`config.py`) with LLM providers, Clerk auth, integrations, and SP3+/SP6
  placeholder blocks.
- CockroachDB schema (30 tables) + idempotent `apply_schema` + `scripts/init_db.py`.
- Memory layer ported from `agent/` (vector store, chunking, organizational,
  episodes, reflections, reviewers, procedural, organizations, users, consolidation)
  with the same public contracts.
- Pure-pydantic domain objects: `DocumentationEvent`, `DocumentationImpact`,
  `DocumentationPlan`, `DocumentationChange`, `DocumentationEvaluation`,
  `DocumentationReview`, `DocumentationPublication`.
- Event router with per-integration normalizers, priority dispatch, and concurrent-safe
  dedup (`store_event`).
- FastAPI shell: Clerk JWT auth, `/api/health`, `/api/events`, `/api/memory/*`, and
  `drift.py` + `evaluations.py` stubs.
- A TDD suite that runs against a live CockroachDB.

**Status: DONE.** 64 files, ~6.5k lines, merged to `master`. Fresh-DB CI-equivalent
suite: 43 passed, 1 skipped; cloud full suite: 44 passed; ruff + mypy clean.

---

## SP2 — RelayOps demo environment

**What it is:** a deliberately evolving fictional startup repository that acts as
Draftly's "customer". RelayOps is a developer platform for event-driven workflows
(CLI, REST API, SDK, webhooks, auth, deployments). The repo ships with a product
roadmap (`simulation/roadmap.md`), intentional documentation-debt scenarios, and
simulated GitHub PRs/releases + Slack/Discord support conversations.

**Why it exists:** the changes are the dataset. A static repo cannot demonstrate
drift detection, impact analysis, repair, or eval-driven iteration. The doc
(`example/relyops.md`) is explicit: "the fictional startup isn't really the product —
RelayOps is the continuously changing environment that proves Draftly works."

**Status: SKIPPED** by explicit decision. Consequence: the docs-PR target for SP3
defaults to this repository (`draftly-docs-ai`) via a configurable `github_docs_repo`
setting, so the demo can point anywhere later.

---

## SP3 — Agent harness (Deep Agents + LangGraph + HITL)

**What it is:** the brain. A Deep-Agents **Documentation Engineering Manager** that
takes a normalized `DocumentationEvent` and executes the domain lifecycle
(`Impact → Plan → Change → Eval gate → Review → Publication`) by calling domain-op
tools, delegating open-ended research to subagents, pausing for human approval, and
persisting every step to CockroachDB.

**Stack (verified against current APIs):**

- **Deep Agents** (`deepagents` v0.7+, `create_deep_agent`) — the harness: planning,
  todos, subagent delegation, context management.
- **LangGraph** — the runtime: durable execution, state, HITL via `interrupt()`,
  checkpointer (`langgraph-checkpoint-postgres` backed by CockroachDB).
- **LangChain** — model/tool abstraction (provider-agnostic chat model factory).
- **DeepEval** — in-loop evaluation gate (custom judge via `DeepEvalBaseLLM`).
- **GitHub API** — read-only research + real docs-PR creation on approval.
- **CockroachDB** — long-term memory and durable run state.

**Components (as designed):**

- `agent/manager.py` — `create_deep_agent()` with a `HarnessProfile` that excludes the
  built-in shell/filesystem tools (the manager's "files" are `DocumentationChange`
  objects).
- `agent/state.py` — `DraftlyRunState` (custom state schema).
- `agent/tools/` — domain ops (`record_impact`, `make_plan`, `draft_change`,
  `evaluate_changes`, `request_review`, `propose_publication`, `publish`), memory tools
  (SP1 memory layer), read-only GitHub tools, support-conversation search.
- `agent/subagents.py` — GitHubResearcher, SupportResearcher, DocsResearcher, Writer.
- `agent/evaluator.py` — DeepEval gate (GEval docs metrics + task completion,
  per-metric thresholds, repair loop up to `max_repair_iterations`).
- `agent/run.py` + `app/routes/runs.py` — start/resume; HITL decision endpoint.
- `agent/traces.py` + `runtime/flusher.py` — the SP1-deferred trace collector and
  event flusher.

**Scope absorbed from later SPs (by design decision):**

- From SP4: read-only GitHub research tools + real GitHub docs-PR creation.
- From SP6: the in-loop DeepEval gate with GEval metrics and failure-driven repair.

**Status: IN DESIGN** (this document's companion spec, `2026-08-10-draftly-agent-harness-design.md`,
is being written).

---

## SP4 — Event ingestion (webhooks, scheduler, queue/retry)

**What it is:** everything that _feeds_ the agent. Real platform handlers on top of the
SP1 event router:

- GitHub PR/release/issue webhook endpoints (`github.pr.opened`, `github.release.created`, ...).
- Slack and Discord ingestion (support-question events).
- APScheduler layer for proactive jobs (`scheduled.documentation_audit`,
  `scheduled.deepeval_evaluation`, `scheduled.support_mining`).
- Queue/retry for event delivery, plus the scheduler-dedup semantics noted in SP1's
  carry-forward notes (deterministic `entity_id` for repeated scheduled runs).

**What stays in SP4 after SP3:** webhook endpoints, scheduler + cron jobs, queue/retry
infrastructure, and real Slack/Discord ingestion. The manager already consumes events
and does read-only GitHub research, so SP4 connects the external sources to the router
without touching the harness.

---

## SP5 — Drift detection engine

**What it is:** a proactive analyzer that continuously compares software reality (PRs,
releases, changed files, support signals) against the documentation and flags
outdated/missing docs as `drift_records` — even when no event triggered a run. This is
the "nobody asked, Draftly checks anyway" layer (`example/draftly-purpose.md`, section
3; `example/github-features.md`, "The killer feature").

**Relationship to SP3:** SP3 _reacts_ to an event. SP5 _discovers_ drift on its own and
feeds a new `scheduled.*`/`manual.*` event back into SP3. Uses the severity/evidence
columns stubbed in SP1's `drift_records` (and requires the SP1 carry-forward alignment
of the severity vocabulary: `low/medium/high/critical` vs `info/warning/critical`).

---

## SP6 — DeepEval evaluation system

**What it is:** the full quality/learning loop at three levels
(`example/draftly-deepeval-integration.md`):

1. **Pre-merge** — regression suite in CI that gates Draftly code changes.
2. **Scheduled** — nightly benchmark against a baseline; regression detection.
3. **Production** — async/sampled online evaluation of live traces (Confident AI).

Also includes an **Evaluation Agent** subagent that reads metric failures, inspects
traces, identifies root cause, and routes repairs, plus datasets, thresholds, and a
failure taxonomy.

**What stays in SP6 after SP3:** the three-level production model, datasets/regression
baselines, the Evaluation Agent subagent, and Confident AI online eval. The in-loop
eval gate (metrics + repair iteration) is already in SP3.

---

## SP7 — Frontend drift/eval dashboard

**What it is:** the UI: documentation-health score, drift list, open docs PRs, DeepEval
scores, recent activity, and review/approve controls (the RelayOps demo dashboard from
`example/relyops.md`, section 24).

**Dependencies:** runs/reviews from SP3, drift from SP5, eval results from SP6. This is
why SP1 deferred telemetry and streaming — they pay off only once the dashboard exists.

---

## Sequencing notes

- SP2 was skipped; its role as "living demo subject" is currently served by this repo.
- SP3 absorbs SP4's GitHub read/publish and SP6's eval gate, staged internally
  (Stage A: persistence + traces; Stage B: manager + HITL; Stage C: eval gate;
  Stage D: GitHub publish + flusher + API).
- SP4, SP5, SP6 (three-level system), and SP7 remain as future sub-projects in this
  order: SP4 (feed the agent), SP5 (proactive drift), SP6 (production evaluation),
  SP7 (dashboard).
