# Plan: ADLC Section 4 — Monitor Metrics Collection + Frontend Display

> Status: Draft (implementing spec `../specs/2026-08-05-adlc-monitor-metrics.md`)
> Date: 2026-08-05

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Write one failing test at a time, implement, commit.

## 1. What & why

ADLC §4 (Monitor) defines Agent Quality, Execution, and Product metric
families. The backend already stores most raw signals but three gaps block a
dashboard: (1) traces never persist `human_decisions` / `verification_results`,
(2) `support_threads` has no `escalated` status, (3) there is no `/api/metrics/*`
surface. The frontend has no Monitor page or chart library. This plan closes
those gaps and ships a full-stack Monitor page using **recharts**.

## 2. Golden path (what a user sees)

1. A support question runs through the hybrid graph; on completion
   `collect_trace_node` persists an episode, a trace **including
   human decisions and rubric verification results**, and (if the run ended
   without publishing) marks its support thread `escalated`.
2. `GET /api/metrics/*` returns org-scoped §4 aggregates computed in
   `src/analytics/metrics.py`.
3. The frontend **Monitor** page (new sidebar nav item) polls those endpoints
   every 30 s and renders KPI cards, trend charts, node-health table,
   recurring problems, and a per-run trace inspector.

## 3. Task list

- [ ] **T1** Enrich trace payload in `collect_trace_node` (graph.py) + tests
- [ ] **T2** Migration `020` — add `escalated` to `support_threads.status` + graph escalation + tests
- [ ] **T3** `src/analytics/metrics.py` aggregations + tests
- [ ] **T4** `src/api/routes/metrics.py` (5 endpoints) + register in `app.py` + API tests
- [ ] **T5** Frontend: add recharts, metrics types, `api/metrics.ts`
- [ ] **T6** Frontend: `hooks/useMonitorData.ts`
- [ ] **T7** Frontend: Monitor page + panels + Sidebar nav
- [ ] **T8** Verification pass (lint, typecheck, tests, build)

## 4. Commands

```sh
# Backend (run from agent/)
poetry run ruff check src tests        # or: ruff check src tests
poetry run mypy src
poetry run pytest tests/agents/test_graph.py tests/analytics/test_metrics.py tests/api/test_metrics_routes.py

# Frontend (run from frontend/)
pnpm lint
pnpm build
```

Migration application is handled by the existing migration runner (see
`agent/src/database.py` / `infrastructure`); no manual step beyond writing the
`.sql` file.

---

## T1 — Enrich trace payload

**Goal:** `AgentTrace.human_decisions` and `verification_results` are populated
so they persist via `_trace_to_payload` (which already serializes both fields).

**Files:**
- `agent/src/agents/graph.py` — edit `collect_trace_node`
- `agent/tests/agents/test_graph.py` — new tests

**State fields (verified):** `human_decision: Literal["approve","reject","revise",""]`,
`human_feedback: str`, `rubric_status: dict`, `rubric_evaluations: list`, all on
`DocumentationState`.

### TDD steps

1. Write failing test in `agent/tests/agents/test_graph.py`:
   - Build a minimal `DocumentationState` with `human_decision="revise"`,
     `human_feedback="Add a table"`, `rubric_status={"satisfied": False,
     "needs_revision": True, "research_needed": False}`, `confidence_score=0.7`,
     `published_urls=[]`, `org_id`, `workflow_id`, `question`, plus a fake
     collector capturing the `AgentTrace`.
   - Assert `trace.human_decisions == [{"decision": "revise", "feedback": "Add a table"}]`
     and `trace.verification_results == [state["rubric_status"]]`.
   - Also assert an **empty** case: no `human_decision` → `human_decisions == []`;
     no `rubric_status` → `verification_results == []`.
2. Run test → red.
3. Implement in `collect_trace_node` (graph.py:57-71). Add to the `AgentTrace(...)`
   constructor call:

```python
human_decisions=(
    [
        {
            "decision": state.get("human_decision", ""),
            "feedback": state.get("human_feedback", ""),
        }
    ]
    if state.get("human_decision")
    else []
),
verification_results=(
    [state["rubric_status"]] if state.get("rubric_status") else []
),
```

4. Run tests → green. `poetry run ruff check src/agents/graph.py && poetry run mypy src/agents/graph.py`.
5. Commit: `feat(agent): persist human decisions and verification results in traces`.

---

## T2 — `escalated` status + graph escalation

**Goal:** `support_threads.status` accepts `escalated`; completed-but-unpublished
runs mark their thread escalated.

**Files:**
- `agent/infrastructure/cockroachdb/migrations/020_add_escalated_status.sql` — new
- `agent/src/agents/graph.py` — extend `collect_trace_node`
- `agent/tests/agents/test_graph.py` — new tests

### 2.1 Migration

`020_add_escalated_status.sql` (inline CHECK constraints auto-name as
`support_threads_status_check` in CockroachDB):

```sql
-- 020: Allow 'escalated' status on support_threads so completed-but-unpublished
-- runs can be flagged for human follow-up (ADLC §4 Product metric).

ALTER TABLE support_threads DROP CONSTRAINT support_threads_status_check;
ALTER TABLE support_threads ADD CONSTRAINT support_threads_status_check
  CHECK (status IN ('open', 'processing', 'resolved', 'escalated'));
```

Verify the constraint name before committing (see 2.4 note).

### 2.2 Graph escalation

In `collect_trace_node`, after the trace is collected, add an escalation step:
when the run completed without publishing and `state.get("support_thread_id")`
is set, set that thread to `escalated` unless already `resolved`.

```python
from src.database import execute

async def _escalate_unpublished_thread(state: DocumentationState) -> None:
    """Mark a thread escalated when the run finished without publishing."""
    support_thread_id = state.get("support_thread_id")
    if support_thread_id and not bool(state.get("published_urls")):
        await execute(
            """
            UPDATE support_threads
            SET status = 'escalated'
            WHERE id = $1 AND status <> 'resolved'
            """,
            support_thread_id,
        )
```

Call it inside the existing `try` in `collect_trace_node` (before/after the
trace collect). Any DB error is logged, never fatal:

```python
try:
    await _escalate_unpublished_thread(state)
except Exception as e:
    logger.error("thread_escalation_failed", error=str(e))
```

### 2.3 TDD steps

1. Write failing tests in `agent/tests/agents/test_graph.py` (patch
   `src.agents.graph.execute` with `AsyncMock`):
   - published run with `support_thread_id` → `execute` **not** called.
   - unpublished run with `support_thread_id` → `execute` called once with SQL
     containing `status = 'escalated'`.
   - unpublished run **without** `support_thread_id` → `execute` not called.
2. Run → red. Implement → green.
3. Commit: `feat(agent): add escalated support_thread status for unpublished runs`.

### 2.4 Migration verification note

If the applied schema named the constraint differently, the runner will fail —
troubleshoot with `SHOW CONSTRAINTS FROM support_threads;` and adjust the
`DROP CONSTRAINT` name in the migration (keep the file name/number unchanged).

---

## T3 — `src/analytics/metrics.py`

**Goal:** pure async aggregations over `src.database` `fetch_one`/`fetch_all`.

**Files:**
- `agent/src/analytics/metrics.py` — new
- `agent/tests/analytics/test_metrics.py` — new

### Design

Module-level constants: `DEFAULT_WINDOW_DAYS = 7`, `HIGH_ITERATION_THRESHOLD = 8`.

`_since(window_days)` → `datetime.utcnow() - timedelta(days=window_days)`.

`_bucket_expr(granularity)` → SQL string for bucket formatting:
- `"hour"` → `to_char(date_trunc('hour', created_at), 'YYYY-MM-DD"T"HH24:00:00')`
- `"day"` (default) → `to_char(date_trunc('day', created_at), 'YYYY-MM-DD')`

`_rate(num, den)` → `round(num / den, 4) if den else 0.0`.

`_norm_topic(text)` → lowercase, strip punctuation/whitespace, collapse spaces;
empty result → `"untitled"`.

### 3.1 `compute_summary(org_id, window_days=7) -> dict`

```python
async def compute_summary(org_id: str, window_days: int = DEFAULT_WINDOW_DAYS) -> dict:
    since = _since(window_days)

    episodes_row = await fetch_one(
        """
        SELECT COUNT(*) AS total_episodes,
               COUNT(*) FILTER (WHERE outcome = 'published') AS published,
               AVG(quality_score) AS avg_confidence,
               MAX(quality_score) AS max_confidence
        FROM episodes
        WHERE org_id = $1 AND created_at >= $2
        """,
        org_id, since,
    ) or {}

    reviews_row = await fetch_one(
        """
        SELECT COUNT(*) AS total_review_decisions,
               COUNT(*) FILTER (WHERE r.status = 'approved') AS approvals,
               COUNT(*) FILTER (WHERE r.status = 'rejected') AS rejections,
               COUNT(*) FILTER (WHERE r.status = 'needs_changes') AS needs_changes
        FROM review_sessions r
        JOIN documentation d ON d.id = r.doc_id
        WHERE d.org_id = $1 AND r.created_at >= $2
        """,
        org_id, since,
    ) or {}

    runs_row = await fetch_one(
        """
        SELECT COUNT(*) AS total_runs,
               MAX(jsonb_array_length(trace_data->'node_traces')) AS max_iterations,
               COUNT(*) FILTER (
                   WHERE jsonb_array_length(trace_data->'node_traces') > $3
               ) AS high_iteration_runs
        FROM agent_traces
        WHERE org_id = $1 AND created_at >= $2
        """,
        org_id, since, HIGH_ITERATION_THRESHOLD,
    ) or {}

    failed_runs_row = await fetch_one(
        """
        SELECT COUNT(*) AS failed_runs
        FROM agent_workflows
        WHERE org_id = $1 AND status = 'failed' AND created_at >= $2
        """,
        org_id, since,
    ) or {}

    tool_errors_row = await fetch_one(
        """
        SELECT COUNT(*) AS failed_tool_calls
        FROM agent_events
        WHERE org_id = $1 AND created_at >= $2
          AND event_type LIKE '%failed'
        """,
        org_id, since,
    ) or {}

    node_stats_row = await fetch_one(
        """
        SELECT AVG(duration_ms) AS avg_latency_ms,
               PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms) AS p95_latency_ms,
               COALESCE(SUM(token_usage), 0) AS total_tokens,
               COUNT(*) FILTER (WHERE succeeded = false) AS node_errors
        FROM agent_trace_nodes
        WHERE org_id = $1 AND created_at >= $2
        """,
        org_id, since,
    ) or {}

    docs_row = await fetch_one(
        """
        SELECT COUNT(*) FILTER (WHERE status = 'draft') AS drafts,
               COUNT(*) FILTER (WHERE version > 1) AS updates
        FROM documentation
        WHERE org_id = $1 AND created_at >= $2
        """,
        org_id, since,
    ) or {}

    threads_row = await fetch_one(
        """
        SELECT COUNT(*) FILTER (WHERE status = 'resolved') AS resolved,
               COUNT(*) FILTER (WHERE status = 'escalated') AS escalated
        FROM support_threads
        WHERE org_id = $1 AND created_at >= $2
        """,
        org_id, since,
    ) or {}

    total_episodes = int(episodes_row.get("total_episodes") or 0)
    published = int(episodes_row.get("published") or 0)
    total_review_decisions = int(reviews_row.get("total_review_decisions") or 0)
    approvals = int(reviews_row.get("approvals") or 0)
    rejections = int(reviews_row.get("rejections") or 0)
    needs_changes = int(reviews_row.get("needs_changes") or 0)
    total_runs = int(runs_row.get("total_runs") or 0)
    failed_runs = int(failed_runs_row.get("failed_runs") or 0)

    return {
        "quality": {
            "total_episodes": total_episodes,
            "published": published,
            "publish_rate": _rate(published, total_episodes),
            "avg_confidence": round(float(episodes_row.get("avg_confidence") or 0.0), 4),
            "max_confidence": round(float(episodes_row.get("max_confidence") or 0.0), 4),
            "acceptance_rate": _rate(approvals, total_review_decisions),
            "rejection_rate": _rate(rejections, total_review_decisions),
            "needs_changes_rate": _rate(needs_changes, total_review_decisions),
            "total_review_decisions": total_review_decisions,
        },
        "execution": {
            "total_runs": total_runs,
            "failed_runs": failed_runs,
            "run_failure_rate": _rate(failed_runs, total_runs),
            "failed_tool_calls": int(tool_errors_row.get("failed_tool_calls") or 0),
            "node_errors": int(node_stats_row.get("node_errors") or 0),
            "avg_latency_ms": round(float(node_stats_row.get("avg_latency_ms") or 0.0), 1),
            "p95_latency_ms": round(float(node_stats_row.get("p95_latency_ms") or 0.0), 1),
            "total_tokens": int(node_stats_row.get("total_tokens") or 0),
            "high_iteration_runs": int(runs_row.get("high_iteration_runs") or 0),
            "max_iterations": int(runs_row.get("max_iterations") or 0),
        },
        "product": {
            "drafts": int(docs_row.get("drafts") or 0),
            "updates": int(docs_row.get("updates") or 0),
            "approvals": approvals,
            "rejections": rejections,
            "resolved": int(threads_row.get("resolved") or 0),
            "escalated": int(threads_row.get("escalated") or 0),
        },
    }
```

### 3.2 `compute_node_health(org_id, window_days=7) -> list[dict]`

```python
async def compute_node_health(org_id: str, window_days: int = DEFAULT_WINDOW_DAYS) -> list[dict]:
    since = _since(window_days)
    rows = await fetch_all(
        """
        SELECT node_name,
               COUNT(*) AS runs,
               COUNT(*) FILTER (WHERE succeeded = false) AS errors,
               AVG(duration_ms) AS avg_duration_ms,
               PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms) AS p95_duration_ms,
               COALESCE(SUM(token_usage), 0) AS total_tokens
        FROM agent_trace_nodes
        WHERE org_id = $1 AND created_at >= $2
        GROUP BY node_name
        ORDER BY runs DESC
        """,
        org_id, since,
    )
    result = []
    for row in rows:
        runs = int(row["runs"])
        errors = int(row["errors"])
        result.append({
            "node_name": row["node_name"],
            "runs": runs,
            "errors": errors,
            "error_rate": _rate(errors, runs),
            "avg_duration_ms": round(float(row["avg_duration_ms"] or 0.0), 1),
            "p95_duration_ms": round(float(row["p95_duration_ms"] or 0.0), 1),
            "total_tokens": int(row["total_tokens"]),
        })
    return result
```

### 3.3 `compute_timeseries(org_id, granularity="day", window_days=7) -> dict`

Merge per-source bucket rows in Python (portable, no giant UNION). Bucket key =
`bucket_expr` alias `bucket`.

```python
async def compute_timeseries(
    org_id: str,
    granularity: str = "day",
    window_days: int = DEFAULT_WINDOW_DAYS,
) -> dict:
    since = _since(window_days)
    bucket = _bucket_expr(granularity)

    async def buckets(sql: str) -> list[tuple[str, float]]:
        rows = await fetch_all(sql, org_id, since)
        return [(row["bucket"], row["value"]) for row in rows]

    runs = await buckets(
        f"""
        SELECT {bucket} AS bucket, COUNT(*) AS value
        FROM agent_traces WHERE org_id = $1 AND created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    latency = await buckets(
        f"""
        SELECT {bucket} AS bucket, AVG(duration_ms) AS value
        FROM agent_trace_nodes WHERE org_id = $1 AND created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    tokens = await buckets(
        f"""
        SELECT {bucket} AS bucket, COALESCE(SUM(token_usage), 0) AS value
        FROM agent_trace_nodes WHERE org_id = $1 AND created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    errors = await buckets(
        f"""
        SELECT {bucket} AS bucket, COUNT(*) FILTER (WHERE succeeded = false) AS value
        FROM agent_trace_nodes WHERE org_id = $1 AND created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    drafts = await buckets(
        f"""
        SELECT {bucket} AS bucket, COUNT(*) AS value
        FROM documentation WHERE org_id = $1 AND created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    approvals = await buckets(
        f"""
        SELECT {bucket} AS bucket, COUNT(*) AS value
        FROM review_sessions r
        JOIN documentation d ON d.id = r.doc_id
        WHERE d.org_id = $1 AND r.status = 'approved' AND r.created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    rejections = await buckets(
        f"""
        SELECT {bucket} AS bucket, COUNT(*) AS value
        FROM review_sessions r
        JOIN documentation d ON d.id = r.doc_id
        WHERE d.org_id = $1 AND r.status = 'rejected' AND r.created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )
    resolved = await buckets(
        f"""
        SELECT {bucket} AS bucket, COUNT(*) AS value
        FROM support_threads WHERE org_id = $1 AND status = 'resolved' AND created_at >= $2
        GROUP BY bucket ORDER BY bucket
        """
    )

    count_sources = {
        "runs": runs,
        "errors": errors,
        "drafts": drafts,
        "approvals": approvals,
        "rejections": rejections,
        "resolved": resolved,
    }
    bucket_map: dict[str, dict] = {}
    for key, source in count_sources.items():
        for b, v in source:
            bucket_map.setdefault(b, {"bucket": b})[key] = int(v)
    for b, v in latency:
        bucket_map.setdefault(b, {"bucket": b})["avg_latency_ms"] = round(float(v), 1)
    for b, v in tokens:
        bucket_map.setdefault(b, {"bucket": b})["tokens"] = int(v)

    default = {"runs": 0, "avg_latency_ms": None, "tokens": 0,
               "drafts": 0, "approvals": 0, "rejections": 0, "errors": 0, "resolved": 0}
    buckets_out = []
    for b in sorted(bucket_map):
        entry = {**default, **bucket_map[b]}
        buckets_out.append(entry)
    return {"granularity": granularity, "buckets": buckets_out}
```

> Note: never use `locals()`/`globals()` in the implementation — the
> `count_sources` dict-loop above is the pattern to follow.

### 3.4 `compute_problems(org_id, window_days=7, limit=10) -> list[dict]`

```python
async def compute_problems(
    org_id: str,
    window_days: int = DEFAULT_WINDOW_DAYS,
    limit: int = 10,
) -> list[dict]:
    since = _since(window_days)
    rows = await fetch_all(
        """
        SELECT question_summary, status
        FROM support_threads
        WHERE org_id = $1 AND created_at >= $2
          AND question_summary IS NOT NULL AND question_summary <> ''
        """,
        org_id, since,
    )
    counts: dict[str, dict] = {}
    for row in rows:
        topic = _norm_topic(str(row["question_summary"]))
        entry = counts.setdefault(
            topic, {"count": 0, "sample_question": str(row["question_summary"])}
        )
        entry["count"] += 1
    ranked = sorted(
        counts.items(), key=lambda kv: kv[1]["count"], reverse=True
    )
    return [{**entry, "topic": topic} for topic, entry in ranked[:limit]]

### 3.5 `get_recent_traces(org_id, limit=20) -> list[dict]`

Read `agent_traces`, parse `trace_data` JSONB, and flatten `node_traces` for the
trace inspector. Mirror `traces.py` JSONB handling (`json.loads` if `trace_data`
arrives as `str`, else use as-is).

```python
async def get_recent_traces(org_id: str, limit: int = 20) -> list[dict]:
    rows = await fetch_all(
        """
        SELECT id, workflow_id, trace_data, created_at
        FROM agent_traces
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        """,
        org_id, limit,
    )
    result = []
    for row in rows:
        data = row["trace_data"]
        if isinstance(data, str):
            data = json.loads(data)
        result.append({
            "id": str(row["id"]),
            "workflow_id": row["workflow_id"],
            "created_at": row["created_at"],
            "question": data.get("question", ""),
            "question_type": data.get("question_type", "unknown"),
            "source": data.get("source", ""),
            "nodes_executed": data.get("nodes_executed", []),
            "total_duration_ms": data.get("total_duration_ms", 0),
            "final_confidence": data.get("final_confidence", 0.0),
            "published": data.get("published", False),
            "rubric_results": data.get("rubric_results", []),
            "verification_results": data.get("verification_results", []),
            "human_decisions": data.get("human_decisions", []),
            "node_traces": data.get("node_traces", []),
        })
    return result
```

### 3.6 TDD steps

1. Write `agent/tests/analytics/test_metrics.py` patching
   `src.analytics.metrics.fetch_one` / `fetch_all` with `AsyncMock` (return
   canned rows / side_effect for multi-query functions). Test each function:
   - `compute_summary`: canned episodes/reviews/runs/threads rows → assert
     rates, percents, ints.
   - `compute_node_health`: 2 node rows → error_rate math, sorting order.
   - `compute_timeseries`: canned runs+latency rows for same bucket → merged
     bucket; empty fetch → `{"granularity": "day", "buckets": []}`.
   - `compute_problems`: `["How do I deploy?", "how do I deploy?", ""]` →
     1 topic, count 2.
   - `get_recent_traces`: canned row with `trace_data` as `str` JSONB → parsed.
2. Run → red. Implement → green.
3. `poetry run ruff check src/analytics/metrics.py && poetry run mypy src/analytics/metrics.py`
4. Commit: `feat(agent): add ADLC monitor metrics aggregations`.

---

## T4 — `/api/metrics/*` endpoints

**Goal:** expose the aggregations, org-scoped, behind `get_verified_token`.

**Files:**
- `agent/src/api/routes/metrics.py` — new
- `agent/src/api/app.py` — import + register
- `agent/tests/api/test_metrics_routes.py` — new

### 4.1 Router

```python
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from src.api.auth import get_verified_token
from src.analytics import metrics as metrics_service

router = APIRouter()


@router.get("/summary")
async def get_summary(
    window_days: int = Query(7, ge=1, le=90),
    token: dict = Depends(get_verified_token),
) -> dict:
    org_id = token.get("org_id")
    if not org_id:
        return {}
    return await metrics_service.compute_summary(org_id, window_days=window_days)


@router.get("/node-health")
async def get_node_health(
    window_days: int = Query(7, ge=1, le=90),
    token: dict = Depends(get_verified_token),
) -> list[dict]:
    org_id = token.get("org_id")
    if not org_id:
        return []
    return await metrics_service.compute_node_health(org_id, window_days=window_days)


@router.get("/timeseries")
async def get_timeseries(
    granularity: str = Query("day", pattern="^(day|hour)$"),
    window_days: int = Query(7, ge=1, le=90),
    token: dict = Depends(get_verified_token),
) -> dict:
    org_id = token.get("org_id")
    if not org_id:
        return {"granularity": granularity, "buckets": []}
    return await metrics_service.compute_timeseries(
        org_id, granularity=granularity, window_days=window_days
    )


@router.get("/problems")
async def get_problems(
    window_days: int = Query(7, ge=1, le=90),
    limit: int = Query(10, ge=1, le=50),
    token: dict = Depends(get_verified_token),
) -> list[dict]:
    org_id = token.get("org_id")
    if not org_id:
        return []
    return await metrics_service.compute_problems(org_id, window_days=window_days, limit=limit)


@router.get("/traces")
async def get_traces(
    limit: int = Query(20, ge=1, le=100),
    token: dict = Depends(get_verified_token),
) -> list[dict]:
    org_id = token.get("org_id")
    if not org_id:
        return []
    return await metrics_service.get_recent_traces(org_id, limit=limit)
```

### 4.2 Register in `app.py`

- Import block (lines 27-41): add `metrics` to the existing
  `from src.api.routes import activity, clerk, discord, docs, github, health,
  improvements, knowledge, memory, review, reviewers, reviews, slack` list.
- Router block (lines 105-117): add
  `app.include_router(metrics.router, prefix="/api/metrics", tags=["metrics"])`.

### 4.3 TDD steps

1. Write `agent/tests/api/test_metrics_routes.py` mirroring
   `test_activity_events.py`:
   - `@pytest.mark.asyncio`, `mock_token = {"org_id": "org-1"}`.
   - `patch("src.api.routes.metrics.metrics_service.compute_summary", new_callable=AsyncMock, return_value={"quality": {...}})` →
     assert response passthrough and org scoping.
   - Same for node-health / timeseries / problems / traces; assert empty-org
     returns `{}` / `[]`.
   - Timeseries `granularity="week"` → FastAPI 422 (validation via `pattern`).
2. Run → red. Implement → green.
3. `poetry run ruff check src/api/routes/metrics.py && poetry run mypy src/api/routes/metrics.py`
4. Commit: `feat(agent): expose /api/metrics endpoints`.

---

## T5 — Frontend API layer (recharts + types)

**Goal:** typed API module + chart dependency.

**Files:**
- `frontend/package.json` — add `recharts`
- `frontend/api/types.ts` — extend
- `frontend/api/metrics.ts` — new

### 5.1 Install

```sh
pnpm add recharts   # run in frontend/
```

### 5.2 Types (append to `frontend/api/types.ts`)

```ts
export interface MetricsQuality {
  total_episodes: number;
  published: number;
  publish_rate: number;
  avg_confidence: number;
  max_confidence: number;
  acceptance_rate: number;
  rejection_rate: number;
  needs_changes_rate: number;
  total_review_decisions: number;
}

export interface MetricsExecution {
  total_runs: number;
  failed_runs: number;
  run_failure_rate: number;
  failed_tool_calls: number;
  node_errors: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  total_tokens: number;
  high_iteration_runs: number;
  max_iterations: number;
}

export interface MetricsProduct {
  drafts: number;
  updates: number;
  approvals: number;
  rejections: number;
  resolved: number;
  escalated: number;
}

export interface MetricsSummary {
  quality: MetricsQuality;
  execution: MetricsExecution;
  product: MetricsProduct;
}

export interface NodeHealth {
  node_name: string;
  runs: number;
  errors: number;
  error_rate: number;
  avg_duration_ms: number;
  p95_duration_ms: number;
  total_tokens: number;
}

export interface MetricsBucket {
  bucket: string;
  runs: number;
  avg_latency_ms: number | null;
  tokens: number;
  drafts: number;
  approvals: number;
  rejections: number;
  errors: number;
  resolved: number;
}

export interface MetricsTimeseries {
  granularity: "day" | "hour";
  buckets: MetricsBucket[];
}

export interface RecurringProblem {
  topic: string;
  count: number;
  sample_question: string;
}

export interface NodeTraceInfo {
  node_name: string;
  start_time?: string;
  end_time?: string;
  duration_ms: number;
  token_usage: number;
  succeeded: boolean;
  error?: string | null;
}

export interface TraceInspectorRow {
  id: string;
  workflow_id: string;
  created_at: string;
  question: string;
  question_type: string;
  source: string;
  nodes_executed: string[];
  total_duration_ms: number;
  final_confidence: number;
  published: boolean;
  rubric_results: unknown[];
  verification_results: unknown[];
  human_decisions: unknown[];
  node_traces: NodeTraceInfo[];
}
```

### 5.3 `frontend/api/metrics.ts` (mirror `activity.ts`)

```ts
import { request } from "./client";
import type {
  MetricsSummary,
  MetricsTimeseries,
  NodeHealth,
  RecurringProblem,
  TraceInspectorRow,
} from "./types";

export async function getMetricsSummary(windowDays = 7): Promise<MetricsSummary> {
  return request<MetricsSummary>(`/metrics/summary?window_days=${windowDays}`);
}

export async function getNodeHealth(windowDays = 7): Promise<NodeHealth[]> {
  return request<NodeHealth[]>(`/metrics/node-health?window_days=${windowDays}`);
}

export async function getMetricsTimeseries(
  granularity: "day" | "hour" = "day",
  windowDays = 7,
): Promise<MetricsTimeseries> {
  return request<MetricsTimeseries>(
    `/metrics/timeseries?granularity=${granularity}&window_days=${windowDays}`,
  );
}

export async function getRecurringProblems(
  windowDays = 7,
  limit = 10,
): Promise<RecurringProblem[]> {
  return request<RecurringProblem[]>(
    `/metrics/problems?window_days=${windowDays}&limit=${limit}`,
  );
}

export async function getRecentTraces(limit = 20): Promise<TraceInspectorRow[]> {
  return request<TraceInspectorRow[]>(`/metrics/traces?limit=${limit}`);
}
```

### 5.4 Steps

1. `pnpm add recharts`.
2. Append types; create `metrics.ts`.
3. `pnpm lint && pnpm build` in `frontend/`.
4. Commit: `feat(frontend): add metrics API module and types with recharts`.

---

## T6 — `frontend/hooks/useMonitorData.ts`

**Goal:** 30 s polling of the five metrics endpoints; mirrors `useEventSummary`.

```ts
import { useEffect, useRef, useState } from "react";
import { getMetricsSummary, getNodeHealth, getMetricsTimeseries, getRecurringProblems, getRecentTraces } from "../api/metrics";
import type { MetricsSummary, MetricsTimeseries, NodeHealth, RecurringProblem, TraceInspectorRow } from "../api/types";

const DEFAULT_INTERVAL_MS = 30000;

export interface MonitorData {
  summary: MetricsSummary | null;
  nodeHealth: NodeHealth[];
  timeseries: MetricsTimeseries | null;
  problems: RecurringProblem[];
  traces: TraceInspectorRow[];
}

export function useMonitorData(intervalMs: number = DEFAULT_INTERVAL_MS) {
  const [data, setData] = useState<MonitorData>({
    summary: null,
    nodeHealth: [],
    timeseries: null,
    problems: [],
    traces: [],
  });
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef(intervalMs);
  intervalRef.current = intervalMs;

  useEffect(() => {
    let active = true;

    const poll = async () => {
      try {
        const [summary, nodeHealth, timeseries, problems, traces] = await Promise.all([
          getMetricsSummary(),
          getNodeHealth(),
          getMetricsTimeseries("day"),
          getRecurringProblems(),
          getRecentTraces(20),
        ]);
        if (!active) return;
        setData({ summary, nodeHealth, timeseries, problems, traces });
      } catch {
        // silent — keep last data
      } finally {
        if (active) setLoading(false);
      }
    };

    poll();
    const interval = setInterval(poll, intervalRef.current);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  return { data, loading };
}
```

**Steps:** create file; `pnpm lint && pnpm build`.
**Commit:** `feat(frontend): add useMonitorData polling hook`.

---

## T7 — Monitor page + panels + nav

**Goal:** a `Monitor` sidebar item and page rendering §4 metrics.

**Files:**
- `frontend/components/Sidebar.tsx` — add nav link
- `frontend/app/(app)/monitor/page.tsx` — new page (`"use client"`)
- `frontend/components/monitor/SectionCard.tsx` — new shared shell
- `frontend/components/monitor/KpiSection.tsx`
- `frontend/components/monitor/QualityPanel.tsx`
- `frontend/components/monitor/ExecutionPanel.tsx`
- `frontend/components/monitor/ProductPanel.tsx`
- `frontend/components/monitor/TraceInspector.tsx`

### 7.1 Nav (Sidebar.tsx)

Add to the `links` array:

```ts
{ to: "/monitor", label: "Monitor", icon: "monitor_heart" },
```

### 7.2 Chart theme (shared)

recharts needs concrete hex colors (CSS vars are not readable inside SVG
attrs). Use the existing M3 dark palette constants in one module
(`frontend/components/monitor/chartTheme.ts`):

```ts
export const CHART_COLORS = {
  primary: "#c0c1ff",
  primaryContainer: "#8083ff",
  secondary: "#4edea3",
  secondaryContainer: "#00a572",
  tertiary: "#ffb2b7",
  tertiaryContainer: "#ff516a",
  error: "#ffb4ab",
  onSurface: "#dae2fd",
  onSurfaceVariant: "#c7c4d7",
  surfaceContainerHighest: "#2d3449",
};
```

### 7.3 `SectionCard.tsx`

```tsx
"use client";

import type { ReactNode } from "react";

export function SectionCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="glass-panel p-4 md:p-5" aria-label={title}>
      <h2 className="text-sm font-semibold tracking-wide text-[var(--color-on-surface-variant)] uppercase">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
```

> Before writing page/component markup, consult
> `node_modules/next/dist/docs/` per `frontend/AGENTS.md` for the Next 16
> conventions (routing, client components, metadata). Reuse the existing
> `glass-panel` / `StatsCard` / `MetricCard` styling from the command center.

### 7.4 `page.tsx` (sketch)

```tsx
"use client";

import { useMonitorData } from "../../hooks/useMonitorData";
import { SectionCard } from "../../components/monitor/SectionCard";
import { KpiSection } from "../../components/monitor/KpiSection";
import { QualityPanel } from "../../components/monitor/QualityPanel";
import { ExecutionPanel } from "../../components/monitor/ExecutionPanel";
import { ProductPanel } from "../../components/monitor/ProductPanel";
import { TraceInspector } from "../../components/monitor/TraceInspector";

export default function MonitorPage() {
  const { data, loading } = useMonitorData();

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-on-surface)]">Monitor</h1>
        <p className="text-sm text-[var(--color-on-surface-variant)]">
          ADLC §4 — agent quality, execution, and product metrics (30s polling).
        </p>
      </header>
      {loading && data.summary === null ? (
        <p className="text-sm text-[var(--color-on-surface-variant)]">Loading metrics…</p>
      ) : (
        <>
          <KpiSection summary={data.summary} execution={data.summary?.execution} />
          <div className="grid gap-6 lg:grid-cols-2">
            <QualityPanel timeseries={data.timeseries} summary={data.summary} />
            <ExecutionPanel nodeHealth={data.nodeHealth} execution={data.summary?.execution} />
            <ProductPanel summary={data.summary} problems={data.problems} />
            <SectionCard title="Recent runs">
              <TraceInspector traces={data.traces} />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}
```

### 7.5 Panels

- **KpiSection** — `StatsCard`/`MetricCard` grid: Drafts, Approvals, Rejection
  rate, Acceptance rate, Resolved, Avg latency, p95 latency, Tokens, Failed runs.
- **QualityPanel** — recharts `LineChart` of confidence trend (`avg_confidence`
  per bucket is not in the API — plot `approvals` and `rejections` counts per
  bucket, plus a `PieChart` acceptance/rejection donut from
  `summary.quality.acceptance_rate` / `rejection_rate`).
- **ExecutionPanel** — `BarChart` of errors per bucket + node-health table
  (name, runs, error rate, avg ms, p95 ms, tokens) + failed tool-call count.
- **ProductPanel** — `BarChart` drafts/updates/resolved/escalated per bucket +
  recurring-problems badge list (topic + count).
- **TraceInspector** — table of `TraceInspectorRow`; expandable row reveals
  per-node timeline (`node_name`, `duration_ms`, `succeeded`, `error`, tokens)
  and `human_decisions` / `verification_results` summaries.

Wrap all recharts components in `ResponsiveContainer` with a fixed height
(e.g. `h-64`); use `CHART_COLORS` for strokes/fills; axis tick fill
`CHART_COLORS.onSurfaceVariant`; tooltip content style uses the surface colors.

### 7.6 Steps

1. Add nav link; create `chartTheme.ts` and `SectionCard.tsx`.
2. Create panels + page.
3. `pnpm lint && pnpm build`.
4. Commit: `feat(frontend): add ADLC monitor page with recharts`.

---

## T8 — Verification pass

1. Backend (from `agent/`):
   ```sh
   poetry run ruff check src tests
   poetry run mypy src
   poetry run pytest tests/agents/test_graph.py tests/analytics/test_metrics.py tests/api/test_metrics_routes.py
   ```
2. Optionally run the API locally and curl:
   ```sh
   curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/api/metrics/summary?window_days=7"
   curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/api/metrics/traces?limit=5"
   ```
3. Frontend (from `frontend/`): `pnpm lint && pnpm build`.
4. Verify the migration applies cleanly on a scratch DB; confirm constraint name
   with `SHOW CONSTRAINTS FROM support_threads;` (see T2.4).
5. Commit any fixups. Cross-check spec §8.

## 5. Risks / notes

- **JSONB type from asyncpg:** `trace_data` may arrive as `str` — `get_recent_traces`
  guards with `isinstance(data, str)` + `json.loads` (mirrors `traces.py`).
- **Constraint name:** inline CHECK auto-names as `support_threads_status_check`;
  confirm at migration time.
- **review_sessions has no org_id** — always join through `documentation.org_id`.
- **Escalation side effects:** only updates rows whose status is not `resolved`;
  never touches docs/publishing.
- **Frontend Next 16:** consult `node_modules/next/dist/docs/` before writing
  page code; follow existing `(app)` route group conventions.
