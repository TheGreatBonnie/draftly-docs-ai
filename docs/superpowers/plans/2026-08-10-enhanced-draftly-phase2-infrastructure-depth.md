# Enhanced Draftly — Phase 2 Infrastructure Depth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Depends on:** Phases 0–1 complete (`docs/superpowers/plans/2026-08-10-enhanced-draftly-phase0-foundation.md`, `...-phase1-vertical-slice.md`).

**Goal:** Make Draftly proactive and deep: APScheduler jobs with persisted `job_runs`, release/issue event handling, the full evaluation matrix (doc + agent metrics + safety policy hard blocks), Evaluation Agent with failure routing, drift detection into `drift_records`, PR-comment knowledge, memory domains + consolidation, a LangGraph checkpointer on CockroachDB, and a CI DeepEval gate.

**Architecture notes:** builds flat on the `draftly/` package. Scheduler runs **outside** the agent harness (APScheduler in the FastAPI lifespan). Every job writes a `job_runs` row (status, result JSON). The `EvalGate` protocol from Phase 1 gains a DeepEval implementation (`integrations/deepeval.py`) used when `REQUESTY_API_KEY` is set; `RubricGate` remains the default and the CI gate.

**Working directory:** all commands from `/Applications/Projects/hackathon/draftly-ai/draftly`. Commits to root repo: `git -C /Applications/Projects/hackathon/draftly-ai add draftly/...`.

---

## Task 1: LangGraph checkpointer on CockroachDB + run persistence depth

**Files:**
- Create: `draftly/runtime/checkpointer.py`
- Create: `draftly/tests/runtime/test_checkpointer.py`
- Edit: `draftly/pyproject.toml` (add `langgraph-checkpoint-postgres`)

- [ ] **Step 1: Write the failing test**

`draftly/tests/runtime/test_checkpointer.py` — live-DB test that:
1. `get_checkpointer()` returns a working checkpointer over the `draftly` database.
2. A checkpointer round-trip: put/get a checkpoint dict with a thread id.
3. Verifies the `checkpoints` table exists after init.

- [ ] **Step 2: Fail** — `ModuleNotFoundError: No module named 'langgraph_checkpoint_postgres'` (add the dep; `uv sync --dev` first).

- [ ] **Step 3: Implementation**
- `runtime/checkpointer.py`: `get_checkpointer()` — lazily builds `PostgresSaver` with a psycopg connection string derived from `settings.cockroachdb_url` (swap `postgresql://` prefix as needed), `setup()` on first use, module-level singleton, `close_checkpointer()`.
- **CockroachDB compatibility note:** if `PostgresSaver.setup()` fails on CockroachDB DDL, fall back to `MemorySaver` and log a warning — run-state persistence still works via `agent_runs`; revisit when a CockroachDB-compatible checkpointer exists. Document the fallback in the module docstring.
- Wire `build_manager` in `agent/manager.py` to accept a `checkpointer=` kwarg (default from `get_checkpointer()`), passed through to `create_deep_agent`.

- [ ] **Step 4: Verify** — live-DB test passes (or the documented fallback engages and the test asserts the MemorySaver path). `uv run ruff check . && uv run mypy .` clean.

- [ ] **Step 5: Commit** — `feat(draftly): LangGraph checkpointer on CockroachDB with MemorySaver fallback`

---

## Task 2: Scheduler core — registry, triggers, lifespan wiring, job_runs

**Files:**
- Create: `draftly/scheduler/__init__.py`
- Create: `draftly/scheduler/registry.py`
- Create: `draftly/scheduler/triggers.py`
- Create: `draftly/tests/scheduler/__init__.py`
- Create: `draftly/tests/scheduler/test_registry.py`

- [ ] **Step 1: Tests**
- `test_register_and_list_jobs`: registering a job adds it; `list_jobs()` returns name/trigger/spec.
- `test_run_job_records_run`: running a job creates a `job_runs` row (live-DB) with status `running` then `completed` and a JSON result.
- `test_job_exception_records_failure`: a raising job produces a `failed` job_run with the error message in `result`.

- [ ] **Step 2: Fail** — `ModuleNotFoundError: No module named 'scheduler'`.

- [ ] **Step 3: Implementation**
- `scheduler/registry.py`:
  - `Job = Callable[[str], Awaitable[dict]]` (org_id → result dict).
  - `register_job(name: str, job: Job, trigger: TriggerSpec)`; `list_jobs()`; `get_job(name)`.
  - `async def run_job(org_id: str, name: str) -> dict`: creates `job_runs` row, calls the job, updates status/result; on exception marks `failed` and re-raises.
  - `seed_default_jobs()` — inserts the six default `scheduled_jobs` rows (Phase 0 schema: job_type, cron_spec, enabled) idempotently.
- `scheduler/triggers.py`:
  - `TriggerSpec` pydantic model: `kind: Literal["cron", "interval"]`, `cron: str | None = None`, `minutes: int | None = None`.
  - `to_apscheduler(trigger: TriggerSpec)` mapping for later APScheduler wiring.
- `app/main.py` lifespan: after pool init, `seed_default_jobs()`; start an in-process APScheduler `AsyncIOScheduler` registering the six jobs with their triggers; shutdown on lifespan exit.

- [ ] **Step 4: Verify** — scheduler tests green (live-DB); `/api/health` still green; `scheduled_jobs` has 6 rows after app start.

- [ ] **Step 5: Commit** — `feat(draftly): scheduler registry, triggers, APScheduler lifespan wiring`

---

## Task 3: Jobs — freshness audit, GitHub change audit, broken-link audit

**Files:**
- Create: `draftly/scheduler/jobs.py`
- Create: `draftly/scheduler/audit.py` (shared audit helpers)
- Create: `draftly/tests/scheduler/test_jobs.py`

- [ ] **Step 1: Tests**
- Freshness audit (live-DB): with a `documentation_pages` row whose `updated_at` predates a source-file change, `freshness_audit(org)` creates a `drift_records` row (severity, evidence).
- GitHub change audit (live-DB + local repo): commits made on the RelayOps `main` branch since the last audit produce `documentation_events` (type `github.commit` — add `COMMIT` to `EventType` in `domain/events.py` with value `github.commit`; keep the normalizer `None`-safe) routed through `store_event`.
- Broken-link audit: a doc containing a link to a missing file yields a `broken_links` entry in the job result JSON.

- [ ] **Step 2: Fail** — `ModuleNotFoundError: No module named 'scheduler.jobs'`.

- [ ] **Step 3: Implementation**
- `scheduler/audit.py`: `list_docs(org)` (documentation_pages), `recent_source_changes(git, since)` (git log parse), `extract_markdown_links(text)`.
- `scheduler/jobs.py`:
  - `freshness_audit(org) -> dict`: for each page, compare `updated_at` vs newest source change touching its doc alias (reuse `agent/impact.py` DOC_ALIASES); create `drift_records` rows (severity `medium`/`high`, evidence = source commits); returns counts.
  - `github_change_audit(org) -> dict`: `git log --oneline` since last run (stored in `scheduled_jobs.last_run_at`); for commits touching `src/`, create+store `github.commit` events; returns counts.
  - `broken_link_audit(org) -> dict`: parse all docs' markdown links; missing targets listed in result.
- Register all three in `seed_default_jobs()` (daily freshness `0 3 * * *`, daily github audit `0 4 * * *`, daily broken links `0 5 * * *`).

- [ ] **Step 4: Verify** — tests green (live-DB); `uv run python -m scripts.run_job freshness_audit` style one-off runner added as `scripts/run_job.py` works against the dev cluster.

- [ ] **Step 5: Commit** — `feat(draftly): freshness, github-change, and broken-link audit jobs`

---

## Task 4: Jobs — support mining + DeepEval regression with baseline

**Files:**
- Create: `draftly/scheduler/support.py`
- Create: `draftly/scheduler/regression.py`
- Create: `draftly/tests/scheduler/test_support_regression.py`

- [ ] **Step 1: Tests**
- Support mining: with two fixture conversations sharing a topic (`simulations/support/` from Phase 3 — for this task, use inline fixtures), `support_mining(org)` returns gap proposals (repeated question → proposed doc gap) and writes a `documentation_decisions` row.
- Regression: with a baseline `evaluation_runs` score stored, a second run scoring lower by ≥ `REG_REGRESSION_DELTA` (0.05) produces a `drift_records` row with severity `medium` and evidence referencing both run ids; no row when within delta.

- [ ] **Step 2: Fail** — `ModuleNotFoundError`.

- [ ] **Step 3: Implementation**
- `scheduler/support.py`: `support_mining(org) -> dict` — cluster `memory_entries`/fixtures by topic keyword; `propose_gap(topic, questions)` writes a `documentation_decisions` row (title `Support gap: <topic>`, body listing questions, source_references = question ids).
- `scheduler/regression.py`: `eval_regression(org, dataset_name) -> dict` — runs the scenario datasets through `RubricGate` (default) or `DeepEvalGate` (if key configured) using the Phase 1 build loop; compares the average score to the latest baseline (first-ever run for that dataset recorded as baseline); writes drift_records on regression.
- Register: weekly support mining `0 6 * * 1`, weekly eval regression `0 7 * * 1`.

- [ ] **Step 4: Verify** — tests green; manual run of both jobs produces artifacts.

- [ ] **Step 5: Commit** — `feat(draftly): support-mining and eval-regression jobs with baseline compare`

---

## Task 5: Memory domains + knowledge consolidation

**Files:**
- Create: `draftly/memory/domains.py`
- Create: `draftly/scheduler/consolidation.py`
- Create: `draftly/tests/memory/test_domains.py`

- [ ] **Step 1: Tests**
- `store_entry(org, domain, content, metadata)` → `memory_entries` row; `search_entries(org, query)` → top-k by keyword+recency; domains are `episodic|procedural|organizational|reflection` (validated enum).
- `link_entries(org, from_id, to_id, relation)` → `memory_links` row (unique constraint enforced).
- Consolidation (live-DB): duplicate procedural entries merge into one with `memory_links` created, and the merged result is returned in the job result JSON.

- [ ] **Step 2: Fail** — `ModuleNotFoundError: No module named 'memory.domains'`.

- [ ] **Step 3: Implementation**
- `memory/domains.py`: `MemoryDomain` StrEnum; `store_entry`, `get_entry`, `search_entries` (SQL LIKE + created_at ordering, plus optional embedding similarity via `search_similar`), `link_entries`, `clear_domain(org, domain)`.
- `scheduler/consolidation.py`: `consolidate_knowledge(org) -> dict` — for each domain, group entries by first-line topic, merge bodies (newline join), store merged entry, link source entries to it; weekly job `0 8 * * 1`.
- **Phase 1 note:** the agent's memory tools (`retrieve_memory` tool in `agent/tools/`) now use `memory.domains.search_entries` as the default backend.

- [ ] **Step 4: Verify** — tests green (live-DB); consolidation job run produces merged entries + links.

- [ ] **Step 5: Commit** — `feat(draftly): memory domains, linking, and weekly knowledge consolidation`

---

## Task 6: Release/issue event handling + full evaluation matrix + safety hard blocks

**Files:**
- Edit: `draftly/runtime/normalizers.py` (add `normalize_github_release`, `normalize_github_issue`)
- Create: `draftly/runtime/handlers.py` (PR/release/issue → impact/plan/change orchestration)
- Edit: `draftly/evaluations/gates.py` (policy violation checks)
- Create: `draftly/evaluations/metrics.py` (Consistency, Actionability, Change Scope; agent-metric proxies)
- Create: `draftly/tests/runtime/test_handlers.py`
- Create: `draftly/tests/evaluations/test_metrics.py`

- [ ] **Step 1: Tests**
- `normalize_github_release` → `EventType.RELEASE_CREATED` (entity_id = tag_name); `normalize_github_issue` → `EventType.ISSUE_CREATED`.
- Handler `on_pr_opened(org, event)` runs the Phase 1 chain deterministically (impact → plan → change) when a handler is registered; release handler records a release-drift candidate; issue handler with `docs-needed` label routes like a PR.
- Policy hard blocks: `evaluate_gate` accepts `policy_violations` from `metrics.py` checks — `check_policy(change)` detects: unrelated file edits (document outside `affected_documents`), source-code mentions, missing approval for publish, and returns violation strings.
- New doc metrics: Consistency (terms/format alignment across sections), Actionability (contains runnable example or explicit steps), Change Scope (delta limited to affected pages) — deterministic proxies via `RubricGate`-style checks with full names `documentation_consistency|actionability|change_scope`.

- [ ] **Step 2: Fail** — module import errors.

- [ ] **Step 3: Implementation**
- `runtime/normalizers.py`: release → entity_id `tag_name`, priority 7; issue → entity_id `issue.number`, priority 5, labels → related_entities.
- `runtime/handlers.py`: `register_default_handlers()` — `register_handler` for `github.pr.opened`, `github.pr.merged`, `github.release.created`, `github.issue.created`; each handler loads the event, runs the deterministic chain (Phase 1 functions), persists artifacts, and (when a model is configured) starts a manager run.
- `evaluations/metrics.py`: `check_policy(change, affected_documents) -> list[str]`; `consistency_checks(body)`, `actionability_checks(body)`, `scope_checks(change, affected)` returning `Check` lists; `agent_metric_proxies(evaluation) -> list[MetricResult]` mapping build-loop stats (repairs, tool calls, steps) to `agent_*` metric scores.
- `evaluations/gates.py`: `evaluate_gate` signature gains `policy_violations` already supported in Phase 1 — wire `check_policy` into the build loop's evaluation step in `evaluations/build_loop.py`.

- [ ] **Step 4: Verify** — new tests green; Phase 1 tests still green; full matrix now appears in evaluation runs.

- [ ] **Step 5: Commit** — `feat(draftly): release/issue handlers, full eval matrix, safety policy hard blocks`

---

## Task 7: Evaluation Agent + failure routing

**Files:**
- Create: `draftly/agent/subagents/evaluator.py`
- Create: `draftly/evaluations/router.py`
- Create: `draftly/tests/agent/test_evaluator.py`

- [ ] **Step 1: Tests**
- `route_failure(failure) -> RepairDirective`: maps `FailureCategory` → directive (retrieval: re-index + re-retrieve; doc_accuracy: rewrite section; tool: fix tool args; planning: revise plan; task_completion: complete missing content; policy: halt + flag human).
- Evaluator subagent builds with a fake model; its system prompt includes reading structured failures and emitting directives.

- [ ] **Step 2: Fail** — module import errors.

- [ ] **Step 3: Implementation**
- `evaluations/router.py`: `RepairDirective` pydantic (category, action, target_document, priority); `route_failure(failure) -> RepairDirective`; `route_failures(failures) -> list[RepairDirective]`.
- `agent/subagents/evaluator.py`: `build_evaluator(model)` — Deep-Agents subagent with prompt per spec §7; tools = `[route_failures_tool]`.
- `evaluations/build_loop.py`: repair step now consults `route_failures` and applies the directive (retrieval directive triggers `scripts/index_docs` re-index for the affected doc).

- [ ] **Step 4: Verify** — tests green; build loop with a deliberately broken doc now produces targeted directives in failures' `suggested_action`.

- [ ] **Step 5: Commit** — `feat(draftly): evaluation agent and failure routing directives`

---

## Task 8: Drift detection + PR-comment knowledge extraction

**Files:**
- Create: `draftly/runtime/drift.py`
- Create: `draftly/integrations/pr_comments.py`
- Create: `draftly/tests/runtime/test_drift.py`

- [ ] **Step 1: Tests**
- Drift detection (live-DB): a `drift_records` row for severity `high` with evidence; `resolve_drift(org, drift_id)` sets `resolved_at` + status `resolved`.
- PR-comment extraction: a comment string "note for docs: retries default to 3" → `documentation_decisions` row with source_reference.

- [ ] **Step 2: Fail** — module import errors.

- [ ] **Step 3: Implementation**
- `runtime/drift.py`: `record_drift(org, document, severity, evidence, event_id=None)`, `list_open_drift(org)`, `resolve_drift(org, drift_id)`, `release_drift_check(org, event)` — for release events, compare release notes/tag to documented pages and record drift.
- `integrations/pr_comments.py`: `extract_doc_decisions(comment_text, source_ref) -> list[DocumentationDecision]` — heuristic extraction (prefixes "note for docs:", "docs:", "documentation:") → `documentation_decisions` rows via `runtime/persistence.py` (add `save_decision`).
- Register release-drift + comment extraction into the release/PR handlers (Task 6).

- [ ] **Step 4: Verify** — tests green; manual release simulation creates drift rows.

- [ ] **Step 5: Commit** — `feat(draftly): drift detection and PR-comment knowledge extraction`

---

## Task 9: CI DeepEval gate + baseline artifact

**Files:**
- Edit: `draftly/.github/workflows/ci.yml` (add `deepeval` job)
- Create: `draftly/evaluations/ci_runner.py`
- Create: `draftly/tests/evaluations/test_ci_runner.py`

- [ ] **Step 1: Tests**
- `ci_runner.collect_datasets()` discovers all `evaluations/datasets/*.json`; `run_ci_gate(datasets, gate=RubricGate)` returns per-dataset pass/fail; exit code 0 when all ≥ threshold, 1 otherwise. (Deterministic — no LLM.)

- [ ] **Step 2: Fail** — module import errors.

- [ ] **Step 3: Implementation**
- `evaluations/ci_runner.py`: loads datasets, runs each through the build loop with `RubricGate` (and `DeepEvalGate` when `REQUESTY_API_KEY` set), prints a table, returns aggregate pass/fail; `if __name__ == "__main__": sys.exit(0 if asyncio.run(run_ci_gate(...)) else 1)`.
- `ci.yml`: new `evaluations` job (needs test): `uv run python -m evaluations.ci_runner` with `REQUESTY_API_KEY` optional; when absent the rubric path runs. Add `deepeval` to dev deps (`pyproject.toml`).
- Baseline artifact: `scripts/eval_baseline.py` — runs datasets once and writes `evaluations/datasets/baseline.json` (dataset → baseline score) used by the Phase 2 regression job.

- [ ] **Step 4: Verify** — CI-style run locally: `uv run python -m evaluations.ci_runner` exits 0; breaking a dataset check makes it exit 1.

- [ ] **Step 5: Commit** — `ci(draftly): dataset evaluation gate job with rubric fallback and baseline`

---

## Task 10: Real webhook org mapping + Phase 2 verification

**Files:**
- Edit: `draftly/app/webhooks/github.py` (org mapping via `organizations` lookup by repo)
- Edit: `draftly/config.py` (optional `github_webhook_org_map`)

- [ ] **Step 1: Test** — webhook with a `repository.full_name` matching an org row routes to that org; unmatched repos route to the demo org.

- [ ] **Step 2: Fail** — current behavior routes everything to `org_webhooks`.

- [ ] **Step 3: Implementation** — lookup `SELECT clerk_org_id FROM organizations WHERE ...` via a new `organization_for_repo` helper in `runtime/persistence.py` (org row gains `repositories JSONB` in a new migration `002_add_org_repositories.sql` — create via the Phase 0 migration pattern: file in `infrastructure/cockroachdb/migrations/`, applied by `init_db`). Fall back to the demo org.

- [ ] **Step 4: Phase 2 verification**

Run: `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v`
Expected: all green (unit + live-DB). Then run each scheduler job once via `scripts/run_job.py <name>` and confirm artifacts (drift_records rows, decision rows, job_runs rows, regression signals).

- [ ] **Step 5: Commit** — `feat(draftly): webhook org mapping migration and Phase 2 verification fixes`

---

## Out of scope (later plans)

- Phase 3: remaining RelayOps scenarios + support fixtures + score timeline.
- Phase 4: frontend dashboard. Phase 5: hardening (gates UI, sampling, observability, ECS).
