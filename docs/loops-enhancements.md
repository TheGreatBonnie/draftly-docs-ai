# Draftly AI — Loop Engineering Enhancements

**Date:** 2026-08-09
**Status:** Planned (implementation tracked in [docs/superpowers/plans/2026-08-09-loop-engineering-enhancements.md](superpowers/plans/2026-08-09-loop-engineering-enhancements.md))

## Executive Summary

Draftly AI is an agentic documentation system built on a 10-node hybrid LangGraph pipeline (`ingest → memory_retrieve → research → synthesize → write_docs → ai_review → human_review → publish → collect_trace → reflect`) backed by CockroachDB (30 tables, vector embeddings, async checkpointer). The system runs four self-improvement loops — the **Agent Loop**, **Verification Loop**, **Event-Driven Loop**, and **Hill-Climbing Loop**.

This document explains the comprehensive enhancement package for all four loops: parallelism and resilience in the agent runtime, human-in-the-loop review quality, event-driven integrations, and safe automated improvement rollout. Each section covers the current implementation, the enhancement, why it matters, and where to find the implementation tasks.

Implementation is split into four independently shippable phases (19 bite-sized TDD tasks total). Every task lands with tests, its own config keys, and its own commit.

---

## Loop 1: Agent Loop — Parallelism, Streaming, Resilience

### What it does today

The agent loop runs the 8-stage pipeline on every documentation request. Current state:

- **Memory retrieval is serial** — `agent/src/agents/nodes/memory.py:27-48` awaits `hybrid_search`, `search_threads`, `search_memory`, and `get_reviewer_memory` one after another, then `schema_context()` and `verified_resolutions()`.
- **Research tasks are serial** — `agent/src/agents/nodes/research.py:30` iterates `for task in investigation_plan[:5]:`, executing each investigation task in sequence regardless of independence.
- **No per-node timeout or retry** — a hung node (slow LLM, dead external service) blocks the whole run; a transient failure fails the run immediately.
- **No streaming** — runners (`agent/src/agents/runners/slack_runner.py:164-169`) call `graph.ainvoke(...)` and emit nothing until the final result; the frontend monitor cannot show per-stage progress.
- **Static tool selection** — every research question gets the same full toolset, even trivial ones.

### Enhancement

1. **Parallel memory retrieval** — the four independent searches (and schema/verified context) run concurrently via `asyncio.gather(..., return_exceptions=True)`. Failures are isolated: a dead search logs a warning and contributes an empty result; the node never raises.
2. **Parallel research tasks** — the per-task body is extracted into `_execute_investigation_task(task)` and executed concurrently under `asyncio.Semaphore(3)`, preserving result order. Failed tasks are excluded from context without killing the run.
3. **Per-node timeout and retry** — `_wrap_node_with_tracing` in `agent/src/agents/graph.py` wraps node execution in `asyncio.wait_for(timeout=settings.node_timeout_seconds)` and retries up to `node_retry_attempts` with a short backoff. Every failure is still recorded in the node trace.
4. **Streaming run events** — behind the `runner_stream_events` flag, runners switch from `ainvoke` to `graph.astream(..., stream_mode="updates")` and emit a `node_event` structlog record per finished node (captured by the existing `EventCollector` in `agent/src/analytics/events.py:56`, so events land in `agent_events`). This is the foundation for live per-stage progress in the UI.
5. **Complexity-based tool selection** — simple questions (short, no code/markdown markers) skip the GitHub search tool entirely, cutting latency and tokens; complex questions keep the full toolset.

### Why it matters

- **Latency:** memory + research are the two most expensive serial sections; parallelizing them cuts pipeline time roughly in half on average.
- **Reliability:** timeouts prevent infinite hangs; retries absorb transient LLM/provider errors; failure isolation means one flaky tool can't sink a run.
- **Observability:** streaming node events give the monitor page real per-stage status instead of a binary running/done.
- **Cost:** simple questions stop paying for unnecessary tool calls.

### Plan reference

Tasks 1.1–1.5 in [2026-08-09-loop-engineering-enhancements.md](superpowers/plans/2026-08-09-loop-engineering-enhancements.md) (Phase 1).

---

## Loop 2: Verification Loop — Human-in-the-Loop Review Quality

### What it does today

The review node (`agent/src/agents/nodes/review.py`) grades generated docs against the active rubric (`grade_with_rubric` in `agent/src/agents/middleware/rubric.py`, up to `rubric_max_iterations` auto-revisions) and runs the deterministic verification pipeline (`run_verification_pipeline` at `review.py:154`, implemented in `agent/src/agents/verification/`) — link, code-block, citation, and format checks. Results:

- `satisfied` → publish
- `needs_revision` → loop back to `write_docs` (auto-revise)
- `max_iterations_reached` → escalate to `human_review`

The deterministic checks cover structure (links, code blocks, citations, format) but not semantics. Rubric selection is global — every run is graded against the same criteria, with no experiment feedback.

### Enhancement

1. **Human judge escalation** (`agent/src/agents/human_judge.py`) — when a revision still fails the rubric *and* the model's confidence is below `human_judge_threshold` (0.75), a judge LLM (`request_human_judge`) reviews content + feedback and returns a verdict. A `needs_revision` verdict routes the run to `human_review` instead of another blind auto-revise. Behind the `human_judge_enabled` flag (default off).
2. **Rubric A/B experiments** (`agent/src/agents/experiments.py`) — a deterministic hash (`org_id + question`) assigns eligible runs to rubric variant A or B; both variants grade the same content (`run_rubric_experiment`), and both outcomes are logged as `rubric_experiment` events for the hill-climbing loop to consume. Behind `rubric_experiment_enabled` + `rubric_experiment_sample_rate`.
3. **Richer deterministic checks** — two new checks in `agent/src/agents/verification/deterministic.py`:
   - `verify_code_fences_balanced` — unpaired ``` / `~~~` blocks (critical when the block contains code, else warning).
   - `verify_links_live` — HTTP HEAD against extracted URLs; 4xx/5xx → broken-link issue, timeout → warning (never critical).
4. **Calibration metrics in trace analysis** — `_summarize_traces` in `agent/src/analytics/analyzer.py:66` now appends a calibration block computed with `confusion_counts` / `precision_recall` from `agent/src/agents/calibration.py` over failed traces, so the analysis prompt sees false-negative rates instead of raw failure counts.

### Why it matters

- **Quality:** the system stops brute-forcing revisions when the model is clearly lost — a human judge (or human reviewer) takes over with the judge's notes attached.
- **Safety:** rubric changes are no longer deployed blindly; experiments generate data before any default changes.
- **Signal:** calibration metrics close the loop between review confidence and actual outcomes, improving the feedback the hill climber learns from.
- **Catching real errors:** unbalanced code fences and dead links are the most common doc defects after a model rewrite; both are now caught deterministically before publish.

### Plan reference

Tasks 2.1–2.5 (Phase 2).

---

## Loop 3: Event-Driven Loop — Scheduled Jobs, GitHub Events, Queues, Retry

### What it does today

The event-driven loop is *core-implemented*: webhooks (Slack, Discord, GitHub) trigger the pipeline; `agent/src/api/routes/github.py:146-226` handles only `installation` and `issues` events. Background tasks in the FastAPI lifespan (`agent/src/api/app.py`) run event flushing, retention, and consolidation. There is **no** scheduling, no GitHub release/PR handling, no event queue, and no retry policy.

### Enhancement

1. **Scheduled documentation jobs** (`agent/src/integrations/cron.py`) — APScheduler (`AsyncIOScheduler`) with cron-triggered jobs configured as `"crontab|org_id|channel_id|trigger_type"` specs (`cron_jobs` config). `run_scheduled_pipeline` dispatches to the appropriate runner; jobs run with `max_instances=1` so long pipelines never overlap themselves. Lifecycle wired into the app lifespan behind `cron_enabled`.
2. **GitHub release and PR handlers** — the webhook now handles `release` (`published` → `run_release_changelog_pipeline` in `agent/src/agents/runners/github_runner.py`, which synthesizes a release-notes doc request into the existing pipeline) and `pull_request` (`opened` → `run_pr_review_pipeline`, commenting review status on the thread). Both behind `github_release_handler_enabled`; all other events remain ignored.
3. **Priority event queue** (`agent/src/integrations/event_queue.py`) — an asyncio-safe queue with integer priorities (lower = higher), FIFO within a priority, dedup by event key, and a size cap (`event_queue_max_size`). The `event_worker` loop consumes events and invokes a handler, logging handler failures without dying. Behind `event_queue_enabled`.
4. **Retry wrapper** (`agent/src/integrations/retry.py`) — tenacity-based exponential backoff with jitter (`base_delay` → `max_delay`), retrying only `TransientRunnerError` and `RateLimitExceeded`; everything else re-raises immediately. Webhook dispatch and queue handlers wrap runner calls when `runner_max_retries > 0`.

### Why it matters

- **Proactivity:** docs refresh on a schedule (weekly changelogs, nightly API docs) without waiting for a user message.
- **Coverage:** releases and PRs — the two highest-signal GitHub events after issues — now drive documentation automatically.
- **Throughput safety:** a priority queue prevents a flood of low-value events from starving critical webhooks, and dedup stops repeated events from launching duplicate pipelines.
- **Resilience:** rate limits and transient provider errors are absorbed with backoff instead of failing the event outright; no retry storms.

### Plan reference

Tasks 3.1–3.5 (Phase 3).

---

## Loop 4: Hill-Climbing Loop — Safe Automated Improvement

### What it does today

The hill-climbing loop analyzes production traces and proposes improvements to the agent's prompts, rubrics, and tool configs:

1. `TraceCollector` (`agent/src/analytics/traces.py:126`) buffers node traces and flushes at `trace_analysis_interval` (100).
2. `HillClimber.run_analysis_cycle` (`agent/src/analytics/hill_climber.py`) pulls 7 days of traces (`get_traces_for_analysis`), sends them to the analysis model (`analyze_production_traces`), generates `ImprovementProposal`s (`agent/src/analytics/improver.py:54`), and stores them.
3. Proposals are reviewed via the 10-endpoint improvements API (`agent/src/api/routes/improvements.py`); `apply_improvement` (`improver.py:129`) flips the active prompt/rubric version.
4. `auto_apply_improvements` (`hill_climber.py:64`) — default **off**; every proposal currently requires explicit approval.

Gaps today: the climber is **global** (`org_id=""`) with no per-org isolation; applying a proposal is a binary flip with **no trial period and no measurement of whether quality actually improved**; all traces are stored at full fidelity with no sampling or payload caps.

### Enhancement

1. **Per-org hill climbing** — the flush callback changes to `on_flush(traces)`; flushed traces are grouped by `org_id`, and a singleton `HillClimber` per org (`get_hill_climber(org_id)`) analyzes only its own traces. Organizations stop influencing each other's prompts and rubrics.
2. **Shadow-mode A/B rollout** (migration `021_improvement_shadow_rollout.sql`) — `apply_improvement(proposal_id, mode)` gains a `"shadow"` mode: the new prompt version is written with `is_active = false`, `baseline_score` is captured from the active version's `performance_score`, and the proposal is flagged `shadow_eligible`. A hash-based `choose_rollout_mode` sends ~`ab_shadow_percent`% (10) of eligible proposals to shadow when `ab_rollout_enabled`. Only after measurement can a shadow proposal be promoted to direct apply.
3. **Post-apply quality delta** — after applying, `measure_quality_delta(proposal_id)` compares average final trace confidence 7 days before vs. after `applied_at` and records `baseline_score` / `current_score` on the proposal. The improvement becomes *measurable*, not just deployed.
4. **Trace sampling and payload caps** — `_store_traces` keeps every failed trace but samples successful ones at `trace_sampling_rate` (default 1.0), and truncates payload/input/output fields to `trace_max_payload_chars` (100 KB) with a truncation marker. Trace volume and row size stop growing without bound.

### Why it matters

- **Correctness:** per-org climbing means a fintech org's prompt changes never leak into a startup's docs loop.
- **Safety:** shadow mode turns "auto-apply" from a risky binary flip into a measured trial — quality must improve (delta ≥ threshold) before promotion, making `auto_apply_improvements` viable to enable.
- **Accountability:** every applied proposal carries a before/after score; the monitor can show "this change improved confidence by X".
- **Cost control:** sampling and truncation bound trace storage in CockroachDB as runs scale.

### Plan reference

Tasks 4.1–4.4 (Phase 4).

---

## Cross-Cutting Changes

### New configuration flags (`agent/src/config.py`)

| Flag | Default | Loop |
|---|---|---|
| `node_timeout_seconds` | `120.0` | 1 |
| `node_retry_attempts` | `1` | 1 |
| `runner_stream_events` | `False` | 1 |
| `human_judge_enabled` | `False` | 2 |
| `human_judge_threshold` | `0.75` | 2 |
| `rubric_experiment_enabled` | `False` | 2 |
| `rubric_experiment_sample_rate` | `0.0` | 2 |
| `cron_enabled` | `False` | 3 |
| `cron_jobs` | `[]` | 3 |
| `github_release_handler_enabled` | `True` | 3 |
| `event_queue_enabled` | `False` | 3 |
| `event_queue_max_size` | `1000` | 3 |
| `runner_max_retries` | `2` | 3 |
| `ab_rollout_enabled` | `False` | 4 |
| `ab_shadow_percent` | `10` | 4 |
| `trace_sampling_rate` | `1.0` | 4 |
| `trace_max_payload_chars` | `100000` | 4 |

Every enhancement is off by default — the system stays behaviorally identical until each feature is explicitly enabled.

### New dependencies

- `tenacity` — retry/backoff (Loop 3)
- `apscheduler` — cron scheduling (Loop 3)

### Database changes

- Migration `021_improvement_shadow_rollout.sql` — `harness_improvements` gains `shadow_eligible`, `baseline_score`, `current_score`, `applied_version` columns plus an `(org_id, applied_at)` index; mirrored in `infrastructure/cockroachdb/schema.sql`.

---

## Status

| Loop | Enhancement | Plan tasks | Status |
|---|---|---|---|
| 1 — Agent | Parallelism, streaming, resilience | 1.1–1.5 | ⏳ Planned |
| 2 — Verification | Human judge, rubric A/B, richer checks, calibration | 2.1–2.5 | ⏳ Planned |
| 3 — Event-Driven | Cron, GitHub release/PR, queue, retry | 3.1–3.5 | ⏳ Planned |
| 4 — Hill-Climbing | Per-org, shadow rollout, quality delta, sampling | 4.1–4.4 | ⏳ Planned |
