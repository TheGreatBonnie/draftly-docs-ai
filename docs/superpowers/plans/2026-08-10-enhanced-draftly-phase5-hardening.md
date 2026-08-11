# Enhanced Draftly — Phase 5 Hardening Implementation Plan (stretch)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Depends on:** Phases 0–4 complete. This phase is **stretch** — each task is independent; do them in any order when time permits, and skip freely.

**Goal:** Production-grade edges: gates surfaced in the UI, online-evaluation sampling policy, async evaluation queue, ADLC observability, and an optional ECS/terraform pattern matching the legacy `agent/` infra.

**Architecture notes:** builds flat on the `draftly/` package + `frontend/`. No new domain concepts — all five tasks harden existing machinery.

**Working directory:** backend from `draftly/`, frontend from `frontend/`. Commits to the root repo.

---

## Task 1: Gates surfaced in the UI

**Files:**
- Backend: add gate status to `GET /api/dashboard` (`gate_status: green|yellow|red` computed from the latest evaluation via `evaluations.gates.evaluate_gate`).
- Frontend: `draftly/evaluations` page shows green/yellow/red banners; the overview page shows the current gate badge; policy violations rendered prominently (red, hard-block).

**Verify:** a failing dataset run shows RED in the UI; approving a review after repairs flips it back.

**Commit:** `feat(frontend): surface eval gates and policy hard blocks`

---

## Task 2: Online-eval sampling policy

**Files:**
- Create: `draftly/evaluations/sampling.py`
- Create: `draftly/tests/evaluations/test_sampling.py`

**Spec:**
- `SamplingPolicy` pydantic: `mode: Literal["none", "sampled", "all"]`, `rate: float = 0.1`, `high_risk_rate: float = 1.0`.
- `should_sample(policy, event) -> bool`: high-severity events (impact HIGH, breaking-change labels, support gaps) sample at `high_risk_rate`; others at `rate`.
- Wire into `runtime/handlers.py`: sampled events run evaluation asynchronously (see Task 3) instead of blocking the run.

**Verify:** unit tests for each mode; a HIGH event always samples in `sampled` mode.

**Commit:** `feat(draftly): online-evaluation sampling policy`

---

## Task 3: Async evaluation queue

**Files:**
- Create: `draftly/evaluations/queue.py`
- Create: `draftly/tests/evaluations/test_queue.py`

**Spec:**
- In-process `asyncio.Queue` + worker task started in the FastAPI lifespan; `submit_evaluation(org_id, change, checks)` enqueues; worker runs the build loop and persists results.
- Queue depth + processed counters exposed on `GET /api/dashboard` (`eval_queue: {depth, processed}`).
- No new infra (no Temporal — YAGNI per spec D8); the queue is per-process.

**Verify:** enqueuing N evaluations processes them in order with correct persisted `evaluation_runs` rows; counters update.

**Commit:** `feat(draftly): async evaluation queue with worker`

---

## Task 4: ADLC observability (run metrics)

**Files:**
- Create: `draftly/observability.py` (lightweight metrics: counters/gauges)
- Edit: `draftly/app/routes/dashboard.py` (add `metrics`)

**Spec:**
- Track per-org counters: runs started/completed/failed, events ingested (deduped vs new), repairs performed, evaluations run, reviews decided, publications opened.
- `GET /api/dashboard/metrics` returns them; structlog log lines include the counters on shutdown.

**Verify:** live-DB test: after a scenario run, counters reflect the artifacts.

**Commit:** `feat(draftly): ADLC run metrics counters`

---

## Task 5: Optional ECS/terraform pattern (mirrors `agent/`)

**Files:**
- Create: `draftly/infra/` (terraform module: ECS task, service, ALB rule, env vars; DB stays external CockroachDB)

**Spec:**
- Port the legacy `agent/` infra pattern (check the `agent/` submodule's terraform layout first and mirror it): container image build via `Dockerfile` at `draftly/Dockerfile` (uv-based), `infra/main.tf`/`variables.tf`/`outputs.tf`, env wiring for `COCKROACHDB_URL`, `REQUESTY_API_KEY`, `CLERK_*`, `GITHUB_*`.
- Document runbook in `docs/` (deploy steps, rollback).

**Verify:** `terraform validate` + `terraform plan` succeed against a scratch workspace (no apply required).

**Commit:** `infra(draftly): ECS terraform pattern and Dockerfile`

---

## Task 6: Phase 5 verification

- [ ] `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v` green.
- [ ] Dashboard shows gate badges and queue depth; sampled runs process via the queue.
- [ ] Metrics endpoint returns nonzero counters after a scenario run.
- [ ] `terraform validate` clean.

Commit any fixes with a descriptive message.
