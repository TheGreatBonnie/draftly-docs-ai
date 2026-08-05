# Spec: ADLC Section 4 — Monitor Metrics Collection + Frontend Display

> Status: Draft (for implementation plan `../plans/2026-08-05-adlc-monitor-metrics.md`)
> Date: 2026-08-05

## 1. Context

ADLC §4 (context/ADLC.md) defines three metric families — **Agent Quality**,
**Execution**, and **Product** — plus production trace observability. Today the
backend already captures most raw signals:

- `agent_events` — every structlog event (nodes, runners, tools, human review
  decisions) flushed to CockroachDB and exposed via
  `GET /api/activity/events` + `/events/summary`.
- `agent_traces` / `agent_trace_nodes` — per-node latency/tokens/errors per
  run, written by `TraceCollector` but **readable only by the internal
  `HillClimber`, never by an HTTP endpoint**.
- `documentation`, `support_threads`, `review_sessions`, `episodes` — product
  and human-review outcome data, partially exposed by `/api/memory/stats`,
  `/api/reviews`, `/api/docs`.

Gaps that block a §4 dashboard:

1. `collect_trace_node` (agent/src/agents/graph.py) never persists
   `human_decisions` or `verification_results` into `trace_data` (both fields
   exist on `AgentTrace` but are left empty).
2. No `support_threads` status for **escalated** questions (CHECK constraint
   only allows open/processing/resolved).
3. No `/api/metrics/*` endpoints aggregating the three metric families.
4. Frontend has a partial Command Center but no dedicated Monitor page, no
   chart library, and no API module/types for metrics.

## 2. Goal

Make ADLC §4 Monitor metrics derivable from the backend and visible in the
frontend:

- A backend `src/analytics/metrics.py` that computes §4 summaries (Agent
  Quality, Execution, Product) via org-scoped SQL aggregations.
- Four new HTTP endpoints under `/api/metrics/*`.
- `support_threads` gains an `escalated` status; completed-but-unpublished runs
  mark their thread escalated.
- Persisted traces carry `human_decisions` and `verification_results`.
- A new frontend **Monitor** page (nav item) rendering KPI cards, trend charts,
  per-node health, recurring problems, and a per-run trace inspector.

## 3. Decisions

- **Quality metrics use proxies only** (no sampled LLM judge in production):
  - correctness/completeness/response quality → `episodes.quality_score`
    (confidence) + `trace_data.rubric_results`.
  - hallucination/source quality → derived from review rejections +
    `verification_passed` + tool/search failure events.
  - retrieval relevance → memory-retrieve node success + downstream
    acceptance (documented as a weak proxy).
- **Charts use recharts** (new frontend dependency), themed to the existing
  dark Material-3 palette via a wrapper component.
- **Scope: full backend + frontend.**

## 4. Data model (already present, referenced by this spec)

| Source | Fields used | Metric family |
|---|---|---|
| `agent_traces.trace_data` (JSONB) | `final_confidence`, `published`, `rubric_results`, `verification_results`, `human_decisions`, `node_traces[*].{duration_ms, token_usage, succeeded, error}` | Quality + Execution |
| `agent_trace_nodes` | `node_name`, `duration_ms`, `token_usage`, `succeeded`, `error` | Execution |
| `agent_events` | `event_type`, `level`, `workflow_id` (failures: `search_failed`, `*_pipeline_failed`, `slack_mcp_tool_call_failed`, ...) | Execution |
| `episodes` | `outcome`, `quality_score`, `duration_ms`, `created_at` | Quality + Product |
| `documentation` | `doc_type`, `status`, `version`, `created_at`, `updated_at` | Product |
| `support_threads` | `status`, `question_summary`, `resolved_at`, `created_at` | Product |
| `review_sessions` | `status` (approved/rejected/needs_changes), `completed_at` | Quality + Product |
| `agent_workflows` | `status` (running/paused/completed/failed) | Execution |

## 5. Backend design

### 5.1 Enriched trace payload (`agent/src/agents/graph.py`)

`collect_trace_node` builds `AgentTrace` with:

```python
human_decisions=[
    {"decision": state.get("human_decision", ""),
     "feedback": state.get("human_feedback", "")},
] if state.get("human_decision") else [],
verification_results=[state["rubric_status"]] if state.get("rubric_status") else [],
```

### 5.2 Escalation (`agent/infrastructure/cockroachdb/migrations/020_*.sql` + graph.py)

- `ALTER TABLE support_threads DROP CONSTRAINT support_threads_status_check;`
- `ALTER TABLE support_threads ADD CONSTRAINT support_threads_status_check CHECK (status IN ('open','processing','resolved','escalated'));`
- In `collect_trace_node`: when a completed run did **not** publish and has a
  `support_thread_id`, set that thread's status to `escalated` (unless already
  resolved).

### 5.3 `agent/src/analytics/metrics.py`

Pure async functions over `src.database.fetch_all`/`fetch_one`:

- `compute_summary(org_id, window_days=7) -> dict`
  - `quality`: `{total_episodes, published, publish_rate, avg_confidence, max_confidence, acceptance_rate, rejection_rate, needs_changes_rate, total_review_decisions}`
  - `execution`: `{total_runs, failed_runs, run_failure_rate, failed_tool_calls, node_errors, avg_latency_ms, p95_latency_ms, total_tokens, high_iteration_runs, max_iterations}`
  - `product`: `{drafts, updates, approvals, rejections, resolved, escalated}`
- `compute_node_health(org_id, window_days=7) -> list[dict]` — per-node
  `{node_name, runs, errors, error_rate, avg_duration_ms, p95_duration_ms, total_tokens}`.
- `compute_timeseries(org_id, granularity="day"|"hour", window_days=7) -> dict`
  — buckets `{bucket, runs, avg_latency_ms, tokens, drafts, approvals, rejections, errors, resolved}`.
- `compute_problems(org_id, window_days=7, limit=10) -> list[dict]` — top
  recurring topics from normalized `support_threads.question_summary`,
  `{topic, count, sample_question}`.
- `get_recent_traces(org_id, limit=20) -> list[dict]` — parsed `agent_traces`
  rows for the trace inspector.

### 5.4 `agent/src/api/routes/metrics.py`

Registered at `/api/metrics` in `app.py`:

| Endpoint | Returns |
|---|---|
| `GET /api/metrics/summary?window_days=7` | `compute_summary` |
| `GET /api/metrics/node-health?window_days=7` | `compute_node_health` |
| `GET /api/metrics/timeseries?granularity=day&window_days=7` | `compute_timeseries` |
| `GET /api/metrics/problems?window_days=7&limit=10` | `compute_problems` |
| `GET /api/metrics/traces?limit=20` | `get_recent_traces` |

All org-scoped via `get_verified_token`.

## 6. Frontend design

### 6.1 API layer

- `frontend/api/metrics.ts` — `getMetricsSummary`, `getNodeHealth`,
  `getMetricsTimeseries`, `getRecurringProblems`, `getRecentTraces`.
- `frontend/api/types.ts` — `MetricsSummary`, `NodeHealth`,
  `MetricsTimeseries`, `MetricsBucket`, `RecurringProblem`, `TraceInspectorRow`,
  `NodeTraceInfo`.

### 6.2 Data hook

`frontend/hooks/useMonitorData.ts` — 30s polling of summary + node health +
timeseries + problems + traces (mirrors `useDashboardData`).

### 6.3 Page & components

- `frontend/app/(app)/monitor/page.tsx` — "Monitor" page.
- `components/Sidebar.tsx` — add `{ to: "/monitor", label: "Monitor", icon: "monitor_heart" }`.
- New components under `components/monitor/`:
  - `KpiSection.tsx` — `StatsCard` grid (drafts, approvals, rejection rate,
    acceptance rate, resolved, avg latency, p95 latency, tokens, failed runs).
  - `QualityPanel.tsx` — confidence trend + acceptance/rejection donut + rubric
    pass bars (recharts `LineChart`/`PieChart`).
  - `ExecutionPanel.tsx` — latency × error bar chart + node health table +
    failed tool-call list.
  - `ProductPanel.tsx` — docs by status bar + approvals-vs-rejections +
    resolved-vs-escalated + recurring-problems badge list.
  - `TraceInspector.tsx` — recent-runs table with expandable per-node timeline.
  - `SectionCard.tsx` — shared panel shell (reuse `.glass-panel` / `glass-card`).

## 7. Out of scope

- Sampled production LLM judge for hallucination/source-quality scoring.
- CPU/memory resource-usage collection.
- Real-time (sub-second) streaming; polling is sufficient.
- Clustering recurring problems beyond normalized-title grouping.

## 8. Verification

- Backend: `ruff check`, `mypy`, `pytest` in `agent/`; curl endpoints against a
  running API with `COCKROACHDB_URL`.
- Frontend: `pnpm lint` and `pnpm build` in `frontend/` (Next.js 16 — consult
  `node_modules/next/dist/docs/` before writing page code, per
  `frontend/AGENTS.md`).
