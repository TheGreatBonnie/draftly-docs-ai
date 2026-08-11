# Loop Engineering Enhancements — Implementation Plan (TDD)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade all four self-improvement loops of the Draftly agent to production-grade: Loop 1 (agent runtime) gains parallelism, per-node timeouts/retries, streaming run events, and complexity-based research budgets; Loop 2 (verification) gains LLM human-judge escalation, rubric A/B experiments, richer deterministic checks, and calibration metrics in trace analysis; Loop 3 (event-driven) gains cron scheduling, GitHub release/PR handlers, a priority event queue, and a retry wrapper; Loop 4 (hill climbing) gains per-org analysis, shadow-mode A/B rollout with quality-delta measurement, and trace sampling/payload caps. Every feature is off by default — the system stays behaviorally identical until explicitly enabled.

**Architecture:** The pipeline is a 10-node hybrid LangGraph (`ingest → memory_retrieve → research → synthesize → write_docs → ai_review → human_review → publish → collect_trace → reflect`) built by `build_hybrid_graph()` in `agent/src/agents/graph.py`, with every node wrapped by `_wrap_node_with_tracing` (timing + token usage + sanitized I/O snapshots into `NodeTrace`). Traces flow through `TraceCollector` (`agent/src/analytics/traces.py`) into `HillClimber.run_analysis_cycle` (`agent/src/analytics/hill_climber.py`), which analyzes batches, generates `ImprovementProposal`s, and (behind `auto_apply_improvements`) applies rubric improvements via `apply_improvement` (`agent/src/analytics/improver.py`). The FastAPI lifespan (`agent/src/api/app.py`) wires collectors, retention, flusher, and consolidation. Enhancements land in four sequentially-numbered task groups (Tasks 2–7 Loop 1, Tasks 8–12 Loop 2, Tasks 13–17 Loop 3, Tasks 18–21 Loop 4); each group is independently shippable.

**Tech Stack:** Python 3.11, pydantic v2 / pydantic-settings, LangGraph (async checkpointer via `AsyncCockroachDBSaver`), httpx, structlog (events captured by `EventCollector`), tenacity + apscheduler (new deps, Task 13), pytest + pytest-asyncio (`asyncio_mode = "auto"` in `agent/pyproject.toml`), ruff.

**Runtime model:** All 17 new settings keys default to the conservative value (see Task 2, 5, 6, 8, 10, 13, 19, 21 — each task lists its keys). Existing behavior is byte-for-byte unchanged until a flag is flipped in `agent/.env`.

**Key implementation facts (verified):**
- Memory node (`agent/src/agents/nodes/memory.py:27-48`) runs `hybrid_search`, `search_threads`, `search_memory`, `get_reviewer_memory` **serially**, then `schema_context()`/`verified_resolutions()` serially. No `asyncio.gather` anywhere.
- Research node (`agent/src/agents/nodes/research.py:30`) executes `for task in investigation_plan[:5]:` **serially**; tasks are dicts with a `description` key (`agent/src/agents/planners/investigation.py`); the node calls `search_web.ainvoke({"query": ..., "max_results": 3})`.
- `_wrap_node_with_tracing` (`agent/src/agents/graph.py:112-146`) has **no timeout, no retry** — a hung node blocks the run; exceptions re-raise after recording a failed `NodeTrace`.
- Runners call `graph.ainvoke(state, config)` once (`agent/src/agents/runners/slack_runner.py:169`); `graph.astream(..., stream_mode="updates")` is the LangGraph API for streaming node updates.
- `TraceCollector.flush` (`agent/src/analytics/traces.py:140-151`) calls `self._on_flush_callback()` with **no arguments**; `_FlushCallback` is `Callable[[], Coroutine[...]]` (line 17). `HillClimber` is constructed once in the lifespan with `org_id=""` (`agent/src/api/app.py:67`); `run_analysis_cycle` filters traces by its own `org_id` (`agent/src/analytics/hill_climber.py:42-45`).
- `apply_improvement` (`agent/src/analytics/improver.py:129-206`) writes new `prompt_versions`/`rubric_versions` rows with `is_active = true`; `harness_improvements` currently has **no** `applied_at`/`performance_score` columns (only `id, org_id, improvement_type, proposed_changes, rationale, status, reviewed_by, reviewed_at, review_reason, created_at, updated_at` per `infrastructure/cockroachdb/migrations/013_loop_engineering.sql:14-26`) — migration 021 adds them.
- `DeterministicVerifier.verify_code_blocks` only tracks backtick fences — **tilde (`~~~`) fences are unchecked**. `verify_links` is structural only; there is no live HTTP check (`agent/src/agents/verification/deterministic.py`).
- Calibration helpers (`agent/src/agents/calibration.py`) provide `confusion_counts`, `precision_recall`, `cohen_kappa` — pure functions, currently unused by the analyzer.
- GitHub webhook (`agent/src/api/routes/github.py:146-226`) handles only `installation` and `issues` events; `verify_webhook_signature` is already in place; `run_github_pipeline(payload, installation_token)` exists in `agent/src/agents/runners/github_runner.py`.
- `harness_improvements` and `agent_traces` are **not** in `infrastructure/cockroachdb/schema.sql` (22 tables, curated) — migration tests for 021 must NOT assert schema.sql sync (unlike 016's tables); the file exists, migration 020 is the latest.
- Existing test counts (baseline, per file): `test_config.py` 2, `test_memory_node.py` 5, `test_graph.py` 7, `test_slack_runner.py` 5, `test_review_node.py` 11, `test_verification.py` 6, `test_analyzer.py` 9, `test_github_webhook.py` 9, `test_traces.py` 22, `test_hill_climber.py` 3, `test_improver.py` 7. Full suite: **483 tests green**.
- **Docs alignment (docs.langchain.com, verified):** Task 5 uses LangGraph-native `set_node_defaults(timeout=..., retry_policy=RetryPolicy(...))` + `NodeTimeoutError` (native per-node timeouts need `langgraph>=1.2`; lockfile pins 1.2.10) instead of a hand-rolled `asyncio.wait_for` loop — the tracing wrapper only gains a `CancelledError` catch so timed-out nodes still record a failed trace. Task 6 streams via `astream(..., stream_mode="updates", version="v2")` (v2 `StreamPart` format needs `langgraph>=1.1`). Tasks 14/16/19/21 are deliberate self-hosted equivalents of LangSmith Deployment features (native cron jobs, online A/B evaluation with sampling rules, `LANGSMITH_TRACING_SAMPLING_RATE`) that do not apply to this runtime; parallel memory/research use in-node `asyncio.gather`, which the docs treat as an application-level choice (graph-level fan-out/`Send` is the alternative).

**Verification commands (run in `agent/`):**
- `uv run pytest`
- `uv run ruff check src tests`

---

## Task 1: Baseline check + branch

**Files:** none (no code changes).

- [ ] **Step 1: Confirm green baseline**

Run (in `agent/`): `git status --short && uv run pytest -q`
Expected: reasonably clean tree, full suite green (483 passed). Record the pass count.

- [ ] **Step 2: Create the feature branch**

Run (in `agent/`): `git checkout -b feat/loop-engineering-enhancements`
Expected: branch created.

---

## Task 2: Loop 1 — config additions

**Files:**
- Modify: `agent/src/config.py` (add fields after `trace_retention_days: int = 90`, line 108)
- Test: modify `agent/tests/test_config.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/test_config.py`:

```python
def test_loop1_runtime_settings_defaults(monkeypatch):
    monkeypatch.setenv("COCKROACHDB_URL", "postgresql://dummy/dummy")
    s = Settings(_env_file=None)
    assert s.node_timeout_seconds == 120.0
    assert s.node_retry_attempts == 1
    assert s.runner_stream_events is False


def test_loop1_runtime_settings_env_override(monkeypatch):
    monkeypatch.setenv("COCKROACHDB_URL", "postgresql://dummy/dummy")
    monkeypatch.setenv("NODE_TIMEOUT_SECONDS", "30")
    monkeypatch.setenv("NODE_RETRY_ATTEMPTS", "2")
    monkeypatch.setenv("RUNNER_STREAM_EVENTS", "true")
    s = Settings(_env_file=None)
    assert s.node_timeout_seconds == 30.0
    assert s.node_retry_attempts == 2
    assert s.runner_stream_events is True
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_config.py -q`
Expected: FAIL — `Settings` has no attribute `node_timeout_seconds`.

- [ ] **Step 3: Implement the config fields**

Add to `agent/src/config.py`, immediately after the `trace_retention_days: int = 90` line (108):

```python
    # Loop 1 — agent runtime resilience + streaming (all default-off)
    node_timeout_seconds: float = 120.0
    node_retry_attempts: int = 1
    runner_stream_events: bool = False
```

Env vars map automatically: `NODE_TIMEOUT_SECONDS`, `NODE_RETRY_ATTEMPTS`, `RUNNER_STREAM_EVENTS`.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_config.py -q`
Expected: PASS (4 passed).

- [ ] **Step 5: Commit**

```bash
git add src/config.py tests/test_config.py
git commit -m "feat(loop1): add runtime timeout, retry, streaming settings"
```

---

## Task 3: Loop 1 — parallel memory retrieval

**Files:**
- Modify: `agent/src/agents/nodes/memory.py` (add `_retrieve_in_parallel` helper; replace the serial block)
- Test: modify `agent/tests/agents/nodes/test_memory_node.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/agents/nodes/test_memory_node.py` (add `import asyncio` at the top if missing):

```python
@pytest.mark.asyncio
async def test_retrieval_runs_searches_in_parallel():
    """All four retrievals must be in flight at once (barrier-based, deterministic)."""
    from src.agents.nodes.memory import _retrieve_in_parallel

    barrier = asyncio.Barrier(4)

    async def blocked(*args, **kwargs):
        await asyncio.wait_for(barrier.wait(), 1.0)
        return []

    with (
        patch("src.agents.nodes.memory.hybrid_search", new=blocked),
        patch("src.agents.nodes.memory.search_threads", new=blocked),
        patch("src.agents.nodes.memory.search_memory", new=blocked),
        patch("src.agents.nodes.memory.get_reviewer_memory", new=blocked),
    ):
        result = await _retrieve_in_parallel("org-1", "How to deploy?", "how to deploy", "how")

    assert result["semantic"] == []
    assert result["episodic"] == []


@pytest.mark.asyncio
async def test_retrieval_isolates_single_search_failure():
    """One failing search degrades to an empty list; the others still return."""
    from src.agents.nodes.memory import _retrieve_in_parallel

    async def hybrid_ok(*args, **kwargs):
        return [{"content_type": "documentation", "id": "d1"}]

    async def failing(*args, **kwargs):
        raise RuntimeError("search backend down")

    with (
        patch("src.agents.nodes.memory.hybrid_search", new=hybrid_ok),
        patch("src.agents.nodes.memory.search_threads", new=failing),
        patch("src.agents.nodes.memory.search_memory", new=hybrid_ok),
        patch("src.agents.nodes.memory.get_reviewer_memory", new=hybrid_ok),
    ):
        result = await _retrieve_in_parallel("org-1", "q", "q", "q")

    assert result["semantic"] == [{"content_type": "documentation", "id": "d1"}]
    assert result["episodic"] == []
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_memory_node.py -q`
Expected: FAIL — `_retrieve_in_parallel` not defined (ImportError).

- [ ] **Step 3: Implement the helper and rewire the node**

Add to `agent/src/agents/nodes/memory.py` (module imports `asyncio`, `structlog`, and the four search functions already exist at the top of the file):

```python
async def _retrieve_in_parallel(
    org_id: str, question: str, sanitized: str, pattern: str
) -> dict:
    """Run the four independent memory retrievals concurrently (Loop 1).

    Each failed retrieval degrades to an empty list (logged); the node never raises.
    """
    def _coerce(value: Any, default: list) -> list:
        if isinstance(value, Exception):
            logger.warning("memory_retrieve_partial_failure", error=str(value))
            return default
        return value if value else default

    semantic, episodic, org, reviewer = await asyncio.gather(
        hybrid_search(org_id, question, k=10, days=None),
        search_threads(org_id, sanitized, limit=5),
        search_memory(org_id, key_pattern=pattern, limit=5),
        get_reviewer_memory(org_id, limit=5),
        return_exceptions=True,
    )
    return {
        "semantic": _coerce(semantic, []),
        "episodic": _coerce(episodic, []),
        "org": _coerce(org, []),
        "reviewer": _coerce(reviewer, []),
    }
```

Then replace the serial block in `memory_retrieve_node` (lines ~27-40) with:

```python
    retrieved = await _retrieve_in_parallel(org_id, question, sanitized, pattern)
    semantic_results = retrieved["semantic"]
    episodic_results = retrieved["episodic"]
    org_results = retrieved["org"]
    reviewer_results = retrieved["reviewer"]
    for r in org_results:
        await update_memory_access(r["id"])
```

And run the schema/verified lookups concurrently (replacing the two serial awaits):

```python
    schema, verified = await asyncio.gather(
        schema_context(),
        verified_resolutions(org_id, question),
        return_exceptions=True,
    )
    schema = None if isinstance(schema, Exception) else schema
    verified = (
        [] if isinstance(verified, Exception) or verified is None else verified
    )
```

Note: `sanitized` and `pattern` are computed between the original calls — keep computing them before `_retrieve_in_parallel`. The existing 5 node tests cover the rest of the node's behavior and must stay green.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_memory_node.py -q`
Expected: PASS (7 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/memory.py tests/agents/nodes/test_memory_node.py
git commit -m "feat(loop1): parallelize memory retrieval in memory node"
```

---

## Task 4: Loop 1 — parallel research tasks

**Files:**
- Modify: `agent/src/agents/nodes/research.py` (extract `_execute_investigation_task`, parallelize the loop)
- Test: create `agent/tests/agents/nodes/test_research.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/agents/nodes/test_research.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest


def _plan(n):
    return [
        {"id": f"task_{i}", "description": f"query {i}", "priority": "high"}
        for i in range(n)
    ]


@pytest.mark.asyncio
async def test_research_runs_tasks_in_parallel():
    """All three investigation tasks must be in flight at once (barrier-based)."""
    import asyncio

    from src.agents.nodes.research import research_node_hybrid

    barrier = asyncio.Barrier(3)

    async def blocked_search(*args, **kwargs):
        await asyncio.wait_for(barrier.wait(), 1.0)
        return {"results": [{"title": "t", "url": "https://e.com", "content": "c"}]}

    with (
        patch(
            "src.agents.planners.investigation.create_investigation_plan",
            return_value=_plan(3),
        ),
        patch(
            "src.agents.skills.get_skill_for_question",
            return_value={"name": "general"},
        ),
        patch("src.agents.tools.web_tools.search_web.ainvoke", new=blocked_search),
        patch("src.integrations.llm.call_llm", new_callable=AsyncMock, return_value="ok"),
    ):
        result = await research_node_hybrid({"org_id": "o1", "question": "q"})

    assert result["subagent_results"]["web_results"]


@pytest.mark.asyncio
async def test_research_isolates_task_failure():
    """One failing search is excluded; the surviving results still synthesize."""
    from src.agents.nodes.research import research_node_hybrid

    calls = 0

    async def flaky_search(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            raise RuntimeError("web down")
        return {"results": [{"title": "t", "url": "https://e.com", "content": "c"}]}

    with (
        patch(
            "src.agents.planners.investigation.create_investigation_plan",
            return_value=_plan(2),
        ),
        patch(
            "src.agents.skills.get_skill_for_question",
            return_value={"name": "general"},
        ),
        patch("src.agents.tools.web_tools.search_web.ainvoke", new=flaky_search),
        patch("src.integrations.llm.call_llm", new_callable=AsyncMock, return_value="ok"),
    ):
        result = await research_node_hybrid({"org_id": "o1", "question": "q"})

    assert len(result["subagent_results"]["web_results"]) == 1


@pytest.mark.asyncio
async def test_research_caps_concurrency():
    """With 5 tasks and a 3-semaphore, never more than 3 searches in flight."""
    import asyncio

    from src.agents.nodes.research import research_node_hybrid

    counter = {"in_flight": 0, "peak": 0}
    lock = asyncio.Lock()

    async def tracked_search(*args, **kwargs):
        async with lock:
            counter["in_flight"] += 1
            counter["peak"] = max(counter["peak"], counter["in_flight"])
        await asyncio.sleep(0.05)
        async with lock:
            counter["in_flight"] -= 1
        return {"results": [{"title": "t", "url": "https://e.com", "content": "c"}]}

    with (
        patch(
            "src.agents.planners.investigation.create_investigation_plan",
            return_value=_plan(5),
        ),
        patch(
            "src.agents.skills.get_skill_for_question",
            return_value={"name": "general"},
        ),
        patch("src.agents.tools.web_tools.search_web.ainvoke", new=tracked_search),
        patch("src.integrations.llm.call_llm", new_callable=AsyncMock, return_value="ok"),
    ):
        await research_node_hybrid({"org_id": "o1", "question": "q"})

    assert counter["peak"] <= 3
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_research.py -q`
Expected: FAIL — the first test times out (`asyncio.TimeoutError` from the barrier) because the node executes tasks serially.

- [ ] **Step 3: Implement the parallel research execution**

In `agent/src/agents/nodes/research.py`, add `import asyncio` at the top and extract the per-task body:

```python
async def _execute_investigation_task(
    task: dict, question: str, semaphore: asyncio.Semaphore
) -> dict | None:
    """Run one investigation task's web search, bounded by the semaphore (Loop 1)."""
    from src.agents.tools.web_tools import search_web

    query = task.get("description", task.get("task", question))
    async with semaphore:
        try:
            return await search_web.ainvoke({"query": query, "max_results": 3})
        except Exception as e:
            logger.warning("search_failed", query=query, error=str(e))
            return None
```

Replace the serial loop (lines 29-36) with:

```python
    # Execute web searches concurrently with a bounded 3-way semaphore
    semaphore = asyncio.Semaphore(3)
    web_results = [
        r
        for r in await asyncio.gather(
            *(
                _execute_investigation_task(t, question, semaphore)
                for t in investigation_plan[:5]
            )
        )
        if r is not None
    ]
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_research.py -q`
Expected: PASS (3 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/research.py tests/agents/nodes/test_research.py
git commit -m "feat(loop1): parallelize research task execution with bounded concurrency"
```

---

## Task 5: Loop 1 — per-node timeout and retry

**Files:**
- Modify: `agent/src/agents/graph.py` (`_wrap_node_with_tracing`; add settings import)
- Test: modify `agent/tests/agents/test_graph.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/agents/test_graph.py` (add `import asyncio` at the top if missing):

```python
@pytest.mark.asyncio
async def test_native_node_timeout_records_failure_and_raises(monkeypatch):
    """A node exceeding the default timeout raises NodeTimeoutError and records a failed trace."""
    from langgraph.errors import NodeTimeoutError
    from langgraph.graph import END, START, StateGraph
    from langgraph.types import RetryPolicy

    from src.agents.graph import _wrap_node_with_tracing
    from src.agents.state import DocumentationState
    from src.config import settings

    monkeypatch.setattr(settings, "node_timeout_seconds", 0.05)
    monkeypatch.setattr(settings, "node_retry_attempts", 0)

    seen: list[dict] = []

    async def slow_node(state):
        seen.append(state)  # capture the runtime state the wrapper mutates
        await asyncio.sleep(1.0)
        return {}

    graph = (
        StateGraph(DocumentationState)
        .add_node("slow", _wrap_node_with_tracing("slow", slow_node))
        .add_edge(START, "slow")
        .add_edge("slow", END)
        .set_node_defaults(
            timeout=settings.node_timeout_seconds,
            retry_policy=RetryPolicy(max_attempts=settings.node_retry_attempts + 1),
        )
        .compile()
    )

    with pytest.raises(NodeTimeoutError):
        await graph.ainvoke({"org_id": "o1", "question": "q"})

    assert seen[0]["_node_traces"][-1].succeeded is False
    assert seen[0]["_node_traces"][-1].error is not None


@pytest.mark.asyncio
async def test_native_node_retries_transient_failure(monkeypatch):
    """The runtime retry policy re-runs a flaky node and succeeds on the second attempt."""
    from langgraph.graph import END, START, StateGraph
    from langgraph.types import RetryPolicy

    from src.agents.graph import _wrap_node_with_tracing
    from src.agents.state import DocumentationState
    from src.config import settings

    monkeypatch.setattr(settings, "node_timeout_seconds", 5.0)
    monkeypatch.setattr(settings, "node_retry_attempts", 1)

    calls = 0

    async def flaky_node(state):
        nonlocal calls
        calls += 1
        if calls == 1:
            raise ValueError("transient")
        return {"draft_content": "ok"}

    graph = (
        StateGraph(DocumentationState)
        .add_node("flaky", _wrap_node_with_tracing("flaky", flaky_node))
        .add_edge(START, "flaky")
        .add_edge("flaky", END)
        .set_node_defaults(
            timeout=settings.node_timeout_seconds,
            retry_policy=RetryPolicy(max_attempts=settings.node_retry_attempts + 1),
        )
        .compile()
    )

    result = await graph.ainvoke({"org_id": "o1", "question": "q"})

    assert calls == 2
    assert result["draft_content"] == "ok"


@pytest.mark.asyncio
async def test_native_node_exhausts_retries_and_raises(monkeypatch):
    """After retries are exhausted the original exception bubbles up."""
    from langgraph.graph import END, START, StateGraph
    from langgraph.types import RetryPolicy

    from src.agents.graph import _wrap_node_with_tracing
    from src.agents.state import DocumentationState
    from src.config import settings

    monkeypatch.setattr(settings, "node_timeout_seconds", 5.0)
    monkeypatch.setattr(settings, "node_retry_attempts", 1)

    calls = 0

    async def always_fails(state):
        nonlocal calls
        calls += 1
        raise ValueError("boom")

    graph = (
        StateGraph(DocumentationState)
        .add_node("bad", _wrap_node_with_tracing("bad", always_fails))
        .add_edge(START, "bad")
        .add_edge("bad", END)
        .set_node_defaults(
            timeout=settings.node_timeout_seconds,
            retry_policy=RetryPolicy(max_attempts=settings.node_retry_attempts + 1),
        )
        .compile()
    )

    with pytest.raises(ValueError, match="boom"):
        await graph.ainvoke({"org_id": "o1", "question": "q"})

    assert calls == 2
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/test_graph.py -q`
Expected: FAIL — no `set_node_defaults` exists yet, so the timeout test sleeps the full 1s and then fails because `NodeTimeoutError` is never raised; the retry tests fail with `calls == 1` (no retry policy).

- [ ] **Step 3: Implement native timeout + retry via node defaults**

Use LangGraph's built-in fault-tolerance primitives (docs: [Fault tolerance](https://docs.langchain.com/oss/python/langgraph/fault-tolerance), [use-graph-api](https://docs.langchain.com/oss/python/langgraph/use-graph-api#configure-node-timeouts)) instead of hand-rolling `asyncio.wait_for` + a retry loop. Native per-node timeouts require `langgraph>=1.2`; the lockfile pins 1.2.10. The tracing wrapper stays purely observational — it must additionally record a failure when the runtime cancels the node on timeout (`NodeTimeoutError` is raised by the runtime, the node task itself receives `asyncio.CancelledError`).

In `agent/src/agents/graph.py`:

1. Add imports (after line 9 `from langgraph.graph import END, StateGraph` and line 11 `from src.agents.nodes.human import ...`):

```python
import asyncio
```
```python
from langgraph.types import RetryPolicy
```
```python
from src.config import settings
```

2. Replace the `except` clause of `traced_node` inside `_wrap_node_with_tracing` (lines 125-127) so cancelled (timed-out) nodes still record a failed `NodeTrace`:

```python
        except asyncio.CancelledError:
            error = "node timed out or was cancelled"
            raise
        except Exception as e:
            error = str(e)
            raise
```

(The `finally` block is unchanged — `NodeTimeoutError` bubbles to the graph caller; each runtime retry re-invokes the wrapper, so each attempt records its own `NodeTrace`.)

3. In `build_hybrid_graph`, right after `graph = StateGraph(DocumentationState)` (line 155), apply the policy to every node:

```python
    graph.set_node_defaults(
        timeout=settings.node_timeout_seconds,
        retry_policy=RetryPolicy(max_attempts=settings.node_retry_attempts + 1),
    )
```

Notes: `set_node_defaults` applies at compile time to all nodes (including `collect_trace`); per-node `add_node(..., timeout=..., retry_policy=...)` would override. The native `RetryPolicy` gives exponential backoff (0.5s initial, ×2, max 128s, jitter) — supersedes the old fixed 0.5s sleep. `node_retry_attempts = 0` → `max_attempts = 1` (single attempt, no retry). Per LangGraph defaults, `NodeTimeoutError` is retryable like any other exception unless a `retry_on` filter is added — keep the default for parity.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/test_graph.py -q`
Expected: PASS (10 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/graph.py tests/agents/test_graph.py
git commit -m "feat(loop1): add per-node timeout and retry in graph wrapper"
```

---

## Task 6: Loop 1 — streaming run events

**Files:**
- Modify: `agent/src/agents/runners/slack_runner.py` (settings import; astream branch)
- Test: modify `agent/tests/test_slack_runner.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/test_slack_runner.py` (imports `structlog` are local to the test):

```python
@pytest.mark.asyncio
async def test_runner_streams_node_events_when_enabled(monkeypatch) -> None:
    """With runner_stream_events on, the runner uses astream and logs node_event."""
    import structlog
    from structlog.testing import capture_logs

    from src.agents.runners.slack_runner import run_slack_pipeline
    from src.config import settings

    monkeypatch.setattr(settings, "runner_stream_events", True)

    mock_result = {"draft_content": "Draft docs", "human_decision": "approved", "doc_id": "doc-1"}

    async def fake_astream(state, config, stream_mode="updates", version="v2"):
        yield {"type": "updates", "data": {"write_docs": {"draft_content": "Draft docs"}}}
        yield {"type": "updates", "data": {"ai_review": {"human_decision": "approved", "doc_id": "doc-1"}}}

    with (
        patch("src.database.get_pool", new_callable=AsyncMock),
        patch("src.memory.organizations.get_org_by_slack", new_callable=AsyncMock) as mock_get_org,
        patch("src.integrations.slack_mcp.get_slack_mcp_tools", new_callable=AsyncMock),
        patch("src.integrations.slack_store.installation_store.async_find_installation", new_callable=AsyncMock, return_value=None),
        patch("src.memory.organizations.store_slack_workflow", new_callable=AsyncMock),
        patch("src.memory.organizations.update_slack_workflow_status", new_callable=AsyncMock),
        patch("src.memory.organizations.link_workflow_to_document", new_callable=AsyncMock),
        patch("src.agents.runners.slack_runner.create_checkpointer") as MockFactory,
        patch("src.agents.runners.slack_runner.build_hybrid_graph") as mock_build,
        patch("src.integrations.slack_conversation.conversation_store.add_message", new_callable=AsyncMock),
        capture_logs() as captured,
    ):
        mock_get_org.return_value = {"id": "org1", "name": "Test Org"}
        mock_checkpointer = AsyncMock()
        mock_checkpointer.setup = AsyncMock()
        mock_graph = AsyncMock()
        mock_graph.ainvoke = AsyncMock(return_value=mock_result)
        mock_graph.astream = fake_astream
        mock_saver_instance = AsyncMock()
        mock_saver_instance.__aenter__ = AsyncMock(return_value=mock_checkpointer)
        mock_saver_instance.__aexit__ = AsyncMock(return_value=False)
        MockFactory.return_value = mock_saver_instance
        mock_build.return_value.compile.return_value = mock_graph

        await run_slack_pipeline(
            team_id="T123", channel="C456", thread_ts="1.2", ts="1.2",
            text="How do I configure webhooks?", user="U789",
        )

    mock_graph.ainvoke.assert_not_awaited()
    node_events = [c for c in captured if c.get("event") == "node_event"]
    assert {e["node_name"] for e in node_events} == {"write_docs", "ai_review"}


@pytest.mark.asyncio
async def test_runner_uses_ainvoke_when_streaming_disabled(monkeypatch) -> None:
    """Default config: single ainvoke, astream never touched."""
    from src.agents.runners.slack_runner import run_slack_pipeline
    from src.config import settings

    monkeypatch.setattr(settings, "runner_stream_events", False)

    mock_result = {"draft_content": "Draft docs", "human_decision": "approved", "doc_id": "doc-1"}

    with (
        patch("src.database.get_pool", new_callable=AsyncMock),
        patch("src.memory.organizations.get_org_by_slack", new_callable=AsyncMock) as mock_get_org,
        patch("src.integrations.slack_mcp.get_slack_mcp_tools", new_callable=AsyncMock),
        patch("src.integrations.slack_store.installation_store.async_find_installation", new_callable=AsyncMock, return_value=None),
        patch("src.memory.organizations.store_slack_workflow", new_callable=AsyncMock),
        patch("src.memory.organizations.update_slack_workflow_status", new_callable=AsyncMock),
        patch("src.memory.organizations.link_workflow_to_document", new_callable=AsyncMock),
        patch("src.agents.runners.slack_runner.create_checkpointer") as MockFactory,
        patch("src.agents.runners.slack_runner.build_hybrid_graph") as mock_build,
        patch("src.integrations.slack_conversation.conversation_store.add_message", new_callable=AsyncMock),
    ):
        mock_get_org.return_value = {"id": "org1", "name": "Test Org"}
        mock_checkpointer = AsyncMock()
        mock_checkpointer.setup = AsyncMock()
        mock_graph = AsyncMock()
        mock_graph.ainvoke = AsyncMock(return_value=mock_result)
        mock_saver_instance = AsyncMock()
        mock_saver_instance.__aenter__ = AsyncMock(return_value=mock_checkpointer)
        mock_saver_instance.__aexit__ = AsyncMock(return_value=False)
        MockFactory.return_value = mock_saver_instance
        mock_build.return_value.compile.return_value = mock_graph

        await run_slack_pipeline(
            team_id="T123", channel="C456", thread_ts="1.2", ts="1.2",
            text="How do I configure webhooks?", user="U789",
        )

    mock_graph.ainvoke.assert_awaited_once()
    mock_graph.astream.assert_not_awaited()
```

Note: `structlog.testing.capture_logs()` requires `structlog` to be importable in the test env (it is a runtime dep). The patched names match the existing `test_run_slack_pipeline_propagates_workflow_id` test — copy that patch list if any symbol has drifted.

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_slack_runner.py -q`
Expected: FAIL — `settings` has no `runner_stream_events` (or no astream branch in the runner).

- [ ] **Step 3: Implement the streaming branch**

In `agent/src/agents/runners/slack_runner.py`, add the settings import at the top (next to the existing imports):

```python
from src.config import settings
```

Replace `result = await graph.ainvoke(state, config)` (line 169) with:

```python
                if settings.runner_stream_events:
                    result = {}
                    async for chunk in graph.astream(
                        state, config, stream_mode="updates", version="v2"
                    ):
                        if chunk["type"] != "updates":
                            continue
                        for node_name, update in chunk["data"].items():
                            logger.info(
                                "node_event",
                                event_type="node_finished",
                                node_name=node_name,
                                org_id=org_id,
                                workflow_id=workflow_id,
                            )
                            result.update(update)
                else:
                    result = await graph.ainvoke(state, config)
```

Notes: `version="v2"` yields the unified `StreamPart` shape (`{"type": ..., "data": ...}`) recommended by the [LangGraph streaming docs](https://docs.langchain.com/oss/python/langgraph/streaming) (v2 requires `langgraph>=1.1`; lockfile has 1.2.10). Concatenating per-node `updates` yields the same final state as `ainvoke` for this state model. If token-level streaming is ever wanted, the newer [event-streaming](https://docs.langchain.com/oss/python/langgraph/event-streaming) API (`stream_events`) or `stream_mode="messages"` (docs' auto-streaming makes in-node `model.invoke()` stream) are the alternatives — out of scope here.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_slack_runner.py -q`
Expected: PASS (7 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/runners/slack_runner.py tests/test_slack_runner.py
git commit -m "feat(loop1): emit node events via astream behind runner_stream_events flag"
```

---

## Task 7: Loop 1 — complexity-based research budget

**Files:**
- Modify: `agent/src/agents/nodes/research.py` (add `_select_research_skills`, cap task count)
- Test: modify `agent/tests/agents/nodes/test_research.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/agents/nodes/test_research.py`:

```python
def test_simple_question_returns_small_skill_set():
    from src.agents.nodes.research import _select_research_skills

    assert _select_research_skills("How do I add a user?") == {"web"}


def test_complex_question_returns_full_skill_set():
    from src.agents.nodes.research import _select_research_skills

    assert _select_research_skills("SELECT * FROM users ```diff ...") == {"web", "github"}


@pytest.mark.asyncio
async def test_simple_question_caps_research_budget():
    """Simple questions run at most 2 investigation tasks instead of 5."""
    from src.agents.nodes.research import research_node_hybrid

    queries: list[str] = []

    async def recording_search(*args, **kwargs):
        queries.append(kwargs.get("query", ""))
        return {"results": [{"title": "t", "url": "https://e.com", "content": "c"}]}

    with (
        patch(
            "src.agents.planners.investigation.create_investigation_plan",
            return_value=_plan(5),
        ),
        patch(
            "src.agents.skills.get_skill_for_question",
            return_value={"name": "general"},
        ),
        patch("src.agents.tools.web_tools.search_web.ainvoke", new=recording_search),
        patch("src.integrations.llm.call_llm", new_callable=AsyncMock, return_value="ok"),
    ):
        await research_node_hybrid({"org_id": "o1", "question": "How do I add a user?"})

    assert len(queries) == 2
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_research.py -q`
Expected: FAIL — `_select_research_skills` not defined (and the node runs all 5 tasks).

- [ ] **Step 3: Implement skill selection + budget cap**

In `agent/src/agents/nodes/research.py`:

```python
def _select_research_skills(question: str) -> set[str]:
    """Simple questions get a lean toolset and a smaller research budget (Loop 1)."""
    lowered = question.lower()
    code_markers = ("```", "select ", "insert into", "create table", "alter table")
    if len(question) < 120 and not any(m in lowered for m in code_markers):
        return {"web"}
    return {"web", "github"}
```

In `research_node_hybrid`, compute the budget before the plan loop and use it:

```python
    skills = _select_research_skills(question)
    max_tasks = 2 if skills == {"web"} else 5

    # Execute web searches concurrently with a bounded 3-way semaphore
    semaphore = asyncio.Semaphore(3)
    web_results = [
        r
        for r in await asyncio.gather(
            *(
                _execute_investigation_task(t, question, semaphore)
                for t in investigation_plan[:max_tasks]
            )
        )
        if r is not None
    ]
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_research.py -q`
Expected: PASS (6 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/research.py tests/agents/nodes/test_research.py
git commit -m "feat(loop1): cap research budget for simple questions via skill selection"
```

---

## Task 8: Loop 2 — human judge module

**Files:**
- Create: `agent/src/agents/human_judge.py`
- Test: create `agent/tests/test_human_judge.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/test_human_judge.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest

from src.agents.human_judge import should_escalate_to_human


@pytest.mark.parametrize(
    ("status", "confidence", "threshold", "expected"),
    [
        ("needs_revision", 0.4, 0.75, True),
        ("needs_revision", 0.8, 0.75, False),
        ("satisfied", 0.4, 0.75, False),
        ("needs_revision", 0.75, 0.75, False),
    ],
)
def test_escalation_decisions(status, confidence, threshold, expected):
    assert should_escalate_to_human(status, confidence, threshold) is expected


@pytest.mark.asyncio
async def test_judge_parses_llm_verdict():
    from src.agents.human_judge import request_human_judge

    with patch(
        "src.agents.human_judge.call_llm",
        new_callable=AsyncMock,
        return_value=(
            '{"verdict": "needs_revision", "confidence": 0.9, '
            '"notes": "Missing deployment steps"}'
        ),
    ):
        verdict = await request_human_judge("# Doc", "needs work", "org-1")

    assert verdict == {
        "verdict": "needs_revision",
        "confidence": 0.9,
        "notes": "Missing deployment steps",
    }


@pytest.mark.asyncio
async def test_judge_rejects_invalid_verdict():
    from src.agents.human_judge import request_human_judge

    with patch(
        "src.agents.human_judge.call_llm",
        new_callable=AsyncMock,
        return_value='{"verdict": "maybe", "confidence": 0.5, "notes": ""}',
    ):
        with pytest.raises(ValueError, match="invalid judge verdict"):
            await request_human_judge("# Doc", "needs work", "org-1")
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_human_judge.py -q`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the module**

Create `agent/src/agents/human_judge.py`:

```python
"""LLM-as-judge escalation for low-confidence review failures (Loop 2)."""
from __future__ import annotations

import json
import re

import structlog

from src.integrations.llm import call_llm, stage_llm_kwargs

logger = structlog.get_logger()

HUMAN_JUDGE_PROMPT = (
    "You are a senior documentation reviewer acting as a human judge.\n\n"
    "Content:\n{content}\n\n"
    "Auto-review feedback:\n{feedback}\n\n"
    "Decide whether this documentation can be approved or needs revision. "
    "Return JSON: {{\"verdict\": \"approved\" | \"needs_revision\", "
    "\"confidence\": 0.0-1.0, \"notes\": \"short explanation\"}}"
)


def should_escalate_to_human(
    rubric_status: str, confidence: float, threshold: float
) -> bool:
    """Escalate only when the rubric wants a revision and confidence is low."""
    return rubric_status == "needs_revision" and confidence < threshold


async def request_human_judge(content: str, feedback: str, org_id: str) -> dict:
    """Ask the judge LLM for a verdict on low-confidence content (Loop 2).

    Returns {"verdict": "approved"|"needs_revision", "confidence": float,
    "notes": str}. LLM errors propagate; invalid verdicts raise ValueError.
    """
    response = await call_llm(
        prompt=HUMAN_JUDGE_PROMPT.format(
            content=content[:4000], feedback=feedback[:2000]
        ),
        system_prompt=(
            "You are a careful senior reviewer. Do not be lenient; flag anything "
            "a real engineer would flag."
        ),
        **stage_llm_kwargs("review"),
    )
    match = re.search(r"\{[\s\S]*\}", response)
    payload = json.loads(match.group() if match else response)
    verdict = payload.get("verdict", "needs_revision")
    if verdict not in ("approved", "needs_revision"):
        raise ValueError(f"invalid judge verdict: {verdict}")
    return {
        "verdict": verdict,
        "confidence": float(payload.get("confidence", 0.5)),
        "notes": str(payload.get("notes", "")),
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_human_judge.py -q`
Expected: PASS (6 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/human_judge.py tests/test_human_judge.py
git commit -m "feat(loop2): add human judge escalation module"
```

---

## Task 9: Loop 2 — wire escalation into review + routing

**Files:**
- Modify: `agent/src/agents/nodes/review.py` (settings import, judge branch, rubric_status key)
- Modify: `agent/src/agents/graph.py` (`route_by_rubric`)
- Test: modify `agent/tests/test_review_node.py`, `agent/tests/agents/test_graph.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/test_review_node.py`:

```python
@pytest.mark.asyncio
async def test_escalates_to_human_judge_on_low_confidence(monkeypatch):
    """Low-confidence needs_revision escalates to the judge and routes to human_review."""
    from src.agents.nodes.review import ai_review_node_hybrid
    from src.config import settings

    monkeypatch.setattr(settings, "human_judge_enabled", True)
    monkeypatch.setattr(settings, "human_judge_threshold", 0.75)

    state = {
        "org_id": "org-1",
        "question": "How to deploy?",
        "draft_content": "# Deploy",
        "knowledge_package": {"summary": "s", "sources": []},
        "doc_id": "doc-1",
    }

    async def fake_grade(content, rubric, system_prompt="", max_iterations=None, evidence=""):
        return {
            "status": "needs_revision",
            "evaluations": [{
                "result": "needs_revision",
                "explanation": "needs work",
                "criteria": [{
                    "name": "Completeness", "passed": False,
                    "gap": "missing step", "needs_research": False,
                }],
                "iteration": 1, "grading_run_id": "rubric-1",
            }],
            "final_content": "# Deploy",
        }

    with (
        patch("src.agents.nodes.review.call_llm", new_callable=AsyncMock) as mock_call,
        patch("src.agents.middleware.rubric.grade_with_rubric", fake_grade),
        patch("src.agents.middleware.rubric.get_active_rubric", new_callable=AsyncMock) as mock_rubric,
        patch("src.agents.verification.run_verification_pipeline", new_callable=AsyncMock) as mock_verify,
        patch("src.agents.nodes.review.execute", new_callable=AsyncMock),
        patch("src.agents.nodes.review.review_evidence", new_callable=AsyncMock, return_value={
            "memory_evidence": "", "issues": [], "confidence_delta": 0.0,
        }),
        patch("src.agents.nodes.review.request_human_judge", new_callable=AsyncMock) as mock_judge,
        patch("src.agents.rubrics.extract_confidence_from_rubric_result", return_value=0.4),
    ):
        mock_call.return_value = (
            '{"confidence": 0.5, "issues": [], "suggestions": [], "passed": false}'
        )
        mock_rubric.return_value = "## rubric"
        mock_verify.return_value = _FakeVerificationResult()
        mock_judge.return_value = {
            "verdict": "needs_revision", "confidence": 0.9, "notes": "Missing steps",
        }

        result = await ai_review_node_hybrid(state)

    mock_judge.assert_awaited_once()
    assert result["rubric_status"]["human_judge_required"] is True
    feedback = json.loads(result["review_feedback"])
    assert any("Human judge" in i for i in feedback["rubric_feedback"])


@pytest.mark.asyncio
async def test_no_escalation_when_confidence_high(monkeypatch):
    from src.agents.nodes.review import ai_review_node_hybrid
    from src.config import settings

    monkeypatch.setattr(settings, "human_judge_enabled", True)
    monkeypatch.setattr(settings, "human_judge_threshold", 0.75)

    state = {
        "org_id": "org-1",
        "question": "How to deploy?",
        "draft_content": "# Deploy",
        "knowledge_package": {"summary": "s", "sources": []},
        "doc_id": "doc-1",
    }

    async def fake_grade(content, rubric, system_prompt="", max_iterations=None, evidence=""):
        return {
            "status": "needs_revision",
            "evaluations": [{
                "result": "needs_revision",
                "explanation": "needs work",
                "criteria": [{
                    "name": "Completeness", "passed": False,
                    "gap": "missing step", "needs_research": False,
                }],
                "iteration": 1, "grading_run_id": "rubric-1",
            }],
            "final_content": "# Deploy",
        }

    with (
        patch("src.agents.nodes.review.call_llm", new_callable=AsyncMock) as mock_call,
        patch("src.agents.middleware.rubric.grade_with_rubric", fake_grade),
        patch("src.agents.middleware.rubric.get_active_rubric", new_callable=AsyncMock) as mock_rubric,
        patch("src.agents.verification.run_verification_pipeline", new_callable=AsyncMock) as mock_verify,
        patch("src.agents.nodes.review.execute", new_callable=AsyncMock),
        patch("src.agents.nodes.review.review_evidence", new_callable=AsyncMock, return_value={
            "memory_evidence": "", "issues": [], "confidence_delta": 0.0,
        }),
        patch("src.agents.nodes.review.request_human_judge", new_callable=AsyncMock) as mock_judge,
        patch("src.agents.rubrics.extract_confidence_from_rubric_result", return_value=0.9),
    ):
        mock_call.return_value = (
            '{"confidence": 0.5, "issues": [], "suggestions": [], "passed": false}'
        )
        mock_rubric.return_value = "## rubric"
        mock_verify.return_value = _FakeVerificationResult()

        result = await ai_review_node_hybrid(state)

    mock_judge.assert_not_awaited()
    assert result["rubric_status"].get("human_judge_required") is False
```

Note: `_FakeVerificationResult` already exists in `tests/test_review_node.py` (used by the MCP evidence tests). `json` is already imported in that file.

Append to `agent/tests/agents/test_graph.py`:

```python
def test_route_human_judge_required_to_human_review():
    from src.agents.graph import route_by_rubric

    assert (
        route_by_rubric({"rubric_status": {"human_judge_required": True}})
        == "human_review"
    )


def test_route_by_rubric_ignores_judge_flag_when_false():
    from src.agents.graph import route_by_rubric

    assert (
        route_by_rubric({"rubric_status": {"needs_revision": True, "research_needed": False}})
        == "write_docs"
    )
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_review_node.py tests/agents/test_graph.py -q`
Expected: FAIL — `human_judge_required` key never set (or missing imports in `review.py`).

- [ ] **Step 3: Implement the wiring**

In `agent/src/agents/nodes/review.py`:

1. Add module-level imports (with the existing `from src.agents.rubrics import ...` block):

```python
from src.agents.human_judge import request_human_judge, should_escalate_to_human
from src.config import settings
```

2. After `confidence = max(0.0, confidence + evidence["confidence_delta"])` (line 170), insert:

```python
    # Loop 2: escalate low-confidence failures to the human judge
    human_judge_required = False
    if settings.human_judge_enabled and should_escalate_to_human(
        rubric_status, confidence, settings.human_judge_threshold
    ):
        verdict = await request_human_judge(
            draft_content, json.dumps(combined_feedback), state["org_id"]
        )
        if verdict["verdict"] == "needs_revision":
            human_judge_required = True
            feedback.append(f"Human judge: {verdict['notes']}")
```

Note: `combined_feedback` is defined just before this point (lines 179-184). If the judge runs, its notes must be added to `feedback` **before** `combined_feedback` is built — if the anchor has moved, place the block between the `feedback` extraction and `combined_feedback` construction.

3. Add the key to the `rubric_status` dict (line 209):

```python
            "human_judge_required": human_judge_required,
```

In `agent/src/agents/graph.py`, replace `route_by_rubric` (lines 212-218):

```python
def route_by_rubric(state: DocumentationState) -> str:
    rubric_status = state.get("rubric_status", {})
    if rubric_status.get("human_judge_required"):
        return "human_review"
    if rubric_status.get("needs_revision"):
        if rubric_status.get("research_needed"):
            return "research"
        return "write_docs"
    return "human_review"
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_review_node.py tests/agents/test_graph.py -q`
Expected: PASS (13 passed in review_node, 11 in test_graph).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/review.py src/agents/graph.py tests/test_review_node.py tests/agents/test_graph.py
git commit -m "feat(loop2): route low-confidence revisions through human judge"
```

---

## Task 10: Loop 2 — rubric A/B experiments

**Files:**
- Create: `agent/src/agents/experiments.py`
- Modify: `agent/src/agents/nodes/review.py` (experiment branch)
- Test: create `agent/tests/test_experiments.py`, modify `agent/tests/test_review_node.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/test_experiments.py`:

```python
import copy
from unittest.mock import AsyncMock, patch

import pytest


def test_group_assignment_is_deterministic():
    from src.agents.experiments import assign_experiment_group

    first = assign_experiment_group("org-1", "How to deploy?")
    second = assign_experiment_group("org-1", "How to deploy?")
    assert first == second
    assert first in ("a", "b")

    groups = {
        assign_experiment_group("org-1", f"question {i}") for i in range(20)
    }
    assert groups == {"a", "b"}


@pytest.mark.asyncio
async def test_experiment_grades_with_both_rubrics():
    from src.agents.experiments import run_rubric_experiment

    rubric_a = {"criteria": [{"name": "Clarity"}]}
    rubric_b = {"criteria": [{"name": "Clarity", "strict": True}]}

    async def fake_grade(content, rubric, system_prompt="", max_iterations=None, evidence=""):
        return {"status": "satisfied" if rubric is rubric_a else "needs_revision"}

    with patch("src.agents.middleware.rubric.grade_with_rubric", new=fake_grade):
        result = await run_rubric_experiment(
            "# Doc", "q", "org-1", rubric_a, rubric_b
        )

    assert result["rubric_a"]["status"] == "satisfied"
    assert result["rubric_b"]["status"] == "needs_revision"
    assert result["chosen"] == "a"
    assert result["agreement"] is False


def test_variant_rubric_is_a_deep_copy():
    from src.agents.experiments import variant_rubric

    base = {"criteria": [{"name": "Clarity", "description": "Be clear"}]}
    variant = variant_rubric(base)

    assert variant is not base
    assert variant == base  # untouched when no clarity criterion matches
    base["criteria"][0]["description"] = "changed"
    assert variant["criteria"][0]["description"] == "Be clear"
```

Append to `agent/tests/test_review_node.py`:

```python
@pytest.mark.asyncio
async def test_experiment_enabled_runs_both_rubrics(monkeypatch):
    """With the experiment on, the node grades with a second variant rubric."""
    from src.agents.nodes.review import ai_review_node_hybrid
    from src.config import settings

    monkeypatch.setattr(settings, "rubric_experiment_enabled", True)
    monkeypatch.setattr(settings, "rubric_experiment_sample_rate", 1.0)

    state = {
        "org_id": "org-1",
        "question": "How to deploy?",
        "draft_content": "# Deploy",
        "knowledge_package": {"summary": "s", "sources": []},
        "doc_id": "doc-1",
    }

    async def fake_grade(content, rubric, system_prompt="", max_iterations=None, evidence=""):
        return {
            "status": "satisfied",
            "evaluations": [{
                "result": "satisfied",
                "explanation": "ok",
                "criteria": [{
                    "name": "Completeness", "passed": True,
                    "gap": None, "needs_research": False,
                }],
                "iteration": 1, "grading_run_id": "rubric-1",
            }],
            "final_content": "# Deploy",
        }

    with (
        patch("src.agents.nodes.review.call_llm", new_callable=AsyncMock) as mock_call,
        patch("src.agents.middleware.rubric.grade_with_rubric", fake_grade),
        patch("src.agents.middleware.rubric.get_active_rubric", new_callable=AsyncMock) as mock_rubric,
        patch("src.agents.verification.run_verification_pipeline", new_callable=AsyncMock) as mock_verify,
        patch("src.agents.nodes.review.execute", new_callable=AsyncMock),
        patch("src.agents.nodes.review.review_evidence", new_callable=AsyncMock, return_value={
            "memory_evidence": "", "issues": [], "confidence_delta": 0.0,
        }),
        patch("src.agents.nodes.review.run_rubric_experiment", new_callable=AsyncMock) as mock_exp,
        patch("src.agents.nodes.review.random.random", return_value=0.5),
    ):
        mock_call.return_value = (
            '{"confidence": 0.5, "issues": [], "suggestions": [], "passed": false}'
        )
        mock_rubric.return_value = "## rubric"
        mock_verify.return_value = _FakeVerificationResult()
        mock_exp.return_value = {
            "rubric_a": {"status": "satisfied"}, "rubric_b": {"status": "needs_revision"},
            "chosen": "a", "agreement": False,
        }

        result = await ai_review_node_hybrid(state)

    mock_exp.assert_awaited_once()
    assert mock_rubric.await_count == 2
    assert result["rubric_status"]["satisfied"] is True
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_experiments.py tests/test_review_node.py -q`
Expected: FAIL — module `src.agents.experiments` not found.

- [ ] **Step 3: Implement the experiment module and wiring**

Create `agent/src/agents/experiments.py`:

```python
"""Rubric A/B experiment harness (Loop 2)."""
from __future__ import annotations

import copy
import hashlib

import structlog

logger = structlog.get_logger()


def assign_experiment_group(org_id: str, question: str) -> str:
    """Deterministic group assignment from a stable hash of org + question."""
    digest = hashlib.sha256(f"{org_id}:{question}".encode()).hexdigest()
    return "a" if int(digest[0], 16) % 2 == 0 else "b"


def variant_rubric(base_rubric: dict) -> dict:
    """Build the experiment's B variant: a deep copy, criterion tweak applied if found."""
    variant = copy.deepcopy(base_rubric)
    for c in variant.get("criteria", []):
        if c.get("name", "").lower() == "clarity":
            c["description"] = (
                c.get("description", "")
                + " Prioritize brevity over completeness."
            )
    return variant


async def run_rubric_experiment(content, question, org_id, rubric_a, rubric_b) -> dict:
    """Grade content with both rubric variants; report both outcomes (Loop 2)."""
    from src.agents.middleware.rubric import grade_with_rubric

    result_a = await grade_with_rubric(content=content, rubric=rubric_a)
    result_b = await grade_with_rubric(content=content, rubric=rubric_b)
    chosen = "a" if result_a["status"] == "satisfied" else "b"
    agreement = result_a["status"] == result_b["status"]
    logger.info(
        "rubric_experiment",
        org_id=org_id,
        question=question,
        status_a=result_a["status"],
        status_b=result_b["status"],
        chosen=chosen,
        agreement=agreement,
    )
    return {
        "rubric_a": result_a,
        "rubric_b": result_b,
        "chosen": chosen,
        "agreement": agreement,
    }
```

In `agent/src/agents/nodes/review.py`:

1. Add the import with the other `src.agents.*` imports:

```python
from src.agents.experiments import run_rubric_experiment, variant_rubric
```

2. After the rubric is loaded (`rubric = await get_active_rubric(state["org_id"], DOCUMENTATION_RUBRIC)`, line 129), insert:

```python
    # Loop 2: rubric A/B experiment — grade with both variants, keep the winner
    if (
        settings.rubric_experiment_enabled
        and random.random() < settings.rubric_experiment_sample_rate
    ):
        experiment = await run_rubric_experiment(
            draft_content,
            state["question"],
            state["org_id"],
            rubric,
            variant_rubric(rubric),
        )
        rubric = experiment["rubric_a" if experiment["chosen"] == "a" else "rubric_b"]
```

Add `import random` to the module imports if not already present.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_experiments.py tests/test_review_node.py -q`
Expected: PASS (3 in experiments, 14 in review_node).

- [ ] **Step 5: Commit**

```bash
git add src/agents/experiments.py src/agents/nodes/review.py tests/test_experiments.py tests/test_review_node.py
git commit -m "feat(loop2): add rubric A/B experiment harness"
```

---

## Task 11: Loop 2 — richer deterministic checks

**Files:**
- Modify: `agent/src/agents/verification/deterministic.py` (`verify_all` + two new checks)
- Test: modify `agent/tests/test_verification.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/test_verification.py` (the `verifier` fixture already exists):

```python
def test_tilde_code_fences_balanced(verifier):
    issues = verifier.verify_code_fences_balanced("# T\n~~~\ncode\n~~~\n")
    assert not any(i.check == "code_fence_tilde" for i in issues)


def test_tilde_code_fences_unbalanced_flagged(verifier):
    issues = verifier.verify_code_fences_balanced("# T\n~~~\ncode\n")
    fence = [i for i in issues if i.check == "code_fence_tilde"]
    assert len(fence) == 1
    assert fence[0].severity == "warning"


@pytest.mark.asyncio
async def test_verify_links_live_marks_broken_links(verifier):
    from unittest.mock import AsyncMock, patch

    class FakeResponse:
        status_code = 404

    class FakeClient:
        def __init__(self, *args, **kwargs):
            self.head = AsyncMock(return_value=FakeResponse())

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

    with patch("httpx.AsyncClient", FakeClient):
        issues = await verifier.verify_links_live("See [x](https://example.com/a)")

    broken = [i for i in issues if i.check == "link_live" and i.severity == "critical"]
    assert len(broken) == 1
    assert "https://example.com/a" in broken[0].message


@pytest.mark.asyncio
async def test_verify_links_live_timeout_is_warning(verifier):
    import httpx
    from unittest.mock import AsyncMock, patch

    class FakeClient:
        def __init__(self, *args, **kwargs):
            self.head = AsyncMock(side_effect=httpx.TimeoutException("slow"))

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

    with patch("httpx.AsyncClient", FakeClient):
        issues = await verifier.verify_links_live("See [x](https://example.com/a)")

    warnings = [i for i in issues if i.check == "link_live"]
    assert len(warnings) == 1
    assert warnings[0].severity == "warning"
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_verification.py -q`
Expected: FAIL — `verify_code_fences_balanced` / `verify_links_live` not defined.

- [ ] **Step 3: Implement the checks**

In `agent/src/agents/verification/deterministic.py`, add the two methods to `DeterministicVerifier` and register them in `verify_all` (after `issues.extend(self.verify_format(content))`, line 44):

```python
        issues.extend(self.verify_code_fences_balanced(content))
        issues.extend(await self.verify_links_live(content))
```

```python
    def verify_code_fences_balanced(self, content: str) -> list[VerificationIssue]:
        """Check tilde (~~~) code fences for balance (Loop 2). Backticks are covered
        by verify_code_blocks; tildes were previously unchecked."""
        issues: list[VerificationIssue] = []
        lines = content.split("\n")
        in_fence = False
        fence_line = 0
        for line_num, line in enumerate(lines, 1):
            stripped = line.strip()
            if not in_fence and stripped.startswith("~~~"):
                in_fence = True
                fence_line = line_num
            elif in_fence and stripped.startswith("~~~"):
                in_fence = False
        if in_fence:
            issues.append(
                VerificationIssue(
                    check="code_fence_tilde",
                    severity="warning",
                    message=f"Unclosed tilde code block starting at line {fence_line}",
                    line_number=fence_line,
                )
            )
        return issues

    async def verify_links_live(
        self, content: str, timeout: float = 5.0
    ) -> list[VerificationIssue]:
        """HEAD-check external links; 4xx/5xx are broken (critical), timeouts are
        warnings (Loop 2). Deduplicates repeated URLs."""
        import httpx

        issues: list[VerificationIssue] = []
        link_pattern = re.compile(r"\[[^\]]*\]\((https?://[^)]+)\)")
        urls = list(dict.fromkeys(link_pattern.findall(content)))
        if not urls:
            return issues
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            for url in urls:
                try:
                    response = await client.head(url)
                except (httpx.TimeoutException, httpx.TransportError):
                    issues.append(
                        VerificationIssue(
                            check="link_live",
                            severity="warning",
                            message=f"Could not verify link: {url}",
                            details={"url": url},
                        )
                    )
                    continue
                if response.status_code >= 400:
                    issues.append(
                        VerificationIssue(
                            check="link_live",
                            severity="critical",
                            message=f"Broken link ({response.status_code}): {url}",
                            details={"url": url},
                        )
                    )
        return issues
```

Note: `httpx` is already a runtime dependency. The 404/timeout tests mock `httpx.AsyncClient`, so no network access happens in tests.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_verification.py -q`
Expected: PASS (10 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/verification/deterministic.py tests/test_verification.py
git commit -m "feat(loop2): add tilde-fence and live-link deterministic checks"
```

---

## Task 12: Loop 2 — calibration metrics in trace analysis

**Files:**
- Modify: `agent/src/analytics/analyzer.py` (`_calibration_summary` helper + key in `_summarize_traces`)
- Test: modify `agent/tests/analytics/test_analyzer.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/analytics/test_analyzer.py`:

```python
def test_calibration_summary_reports_confusion_counts():
    from src.analytics.analyzer import _calibration_summary

    judged = [
        make_trace(["write_docs"], confidence=0.9, published=True),
        make_trace(["write_docs"], confidence=0.4, published=False),
    ]
    judged[0].rubric_results = [{"result": "satisfied"}]
    judged[1].rubric_results = [{"result": "needs_revision"}]

    summary = _calibration_summary(judged)

    assert "tp=1" in summary
    assert "tn=1" in summary
    assert "fn=0" in summary
    assert "precision=1.00" in summary


def test_calibration_summary_no_judged_traces():
    from src.analytics.analyzer import _calibration_summary

    assert "no rubric-judged traces" in _calibration_summary([make_trace(["write_docs"])])


def test_summarize_traces_includes_calibration_key():
    from src.analytics.analyzer import _summarize_traces

    trace = make_trace(["write_docs"], confidence=0.4, published=False)
    trace.rubric_results = [{"result": "needs_revision"}]

    summary = _summarize_traces([trace])

    assert "calibration" in summary
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/analytics/test_analyzer.py -q`
Expected: FAIL — `_calibration_summary` not defined (and no `calibration` key in the summary).

- [ ] **Step 3: Implement the calibration block**

In `agent/src/analytics/analyzer.py`, add the imports for the calibration helpers and the helper function:

```python
from src.agents.calibration import confusion_counts, precision_recall


def _calibration_summary(traces: list[AgentTrace]) -> str:
    """Confusion/calibration stats over rubric-judged runs (Loop 2).

    Predicted pass = last rubric evaluation result 'satisfied';
    actual pass = the run published. Pure, deterministic — feeds the analysis prompt.
    """
    judged = [t for t in traces if t.rubric_results]
    if not judged:
        return "calibration: no rubric-judged traces"
    y_pred = [t.rubric_results[-1].get("result") == "satisfied" for t in judged]
    y_true = [t.published for t in judged]
    tp, fp, fn, tn = confusion_counts(y_true, y_pred)
    precision, recall = precision_recall(y_true, y_pred)
    return (
        f"calibration: judged={len(judged)} tp={tp} fp={fp} fn={fn} tn={tn} "
        f"precision={precision:.2f} recall={recall:.2f}"
    )
```

Then, inside `_summarize_traces` (line ~66), add the calibration result to the summary dict that gets serialized (find the `json.dumps(...)` of the summary — add the key next to the existing totals):

```python
    summary["calibration"] = _calibration_summary(traces)
```

Note: `_summarize_traces` returns a JSON string (existing tests assert `'"total_traces": 1' in summary`), so `calibration` must be a **key** in the serialized dict, not appended text. `AgentTrace` must be imported in `analyzer.py` (it already is — used by `_summarize_traces`).

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/analytics/test_analyzer.py -q`
Expected: PASS (12 passed).

- [ ] **Step 5: Commit**

```bash
git add src/analytics/analyzer.py tests/analytics/test_analyzer.py
git commit -m "feat(loop2): surface calibration metrics in trace analysis"
```

---

## Task 13: Loop 3 — dependencies and config

**Files:**
- Modify: `agent/pyproject.toml` (via `uv add`)
- Modify: `agent/src/config.py` (event-driven settings)
- Test: modify `agent/tests/test_config.py`

- [ ] **Step 1: Add the dependencies**

Run (in `agent/`): `uv add tenacity apscheduler`
Expected: `tenacity` and `apscheduler` land in `pyproject.toml` + `uv.lock`.

- [ ] **Step 2: Write the failing test**

Append to `agent/tests/test_config.py`:

```python
def test_loop3_event_driven_settings_defaults(monkeypatch):
    monkeypatch.setenv("COCKROACHDB_URL", "postgresql://dummy/dummy")
    s = Settings(_env_file=None)
    assert s.cron_enabled is False
    assert s.cron_jobs == []
    assert s.github_release_handler_enabled is True
    assert s.event_queue_enabled is False
    assert s.event_queue_max_size == 1000
    assert s.runner_max_retries == 2
```

- [ ] **Step 3: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_config.py -q`
Expected: FAIL — `Settings` has no attribute `cron_enabled`.

- [ ] **Step 4: Implement the config fields**

Add to `agent/src/config.py`, after the Loop 1 block:

```python
    # Loop 3 — event-driven integrations (scheduling, queueing, retries)
    cron_enabled: bool = False
    cron_jobs: list[str] = []  # "crontab|org_id|channel_id|trigger_type"
    github_release_handler_enabled: bool = True
    event_queue_enabled: bool = False
    event_queue_max_size: int = 1000
    runner_max_retries: int = 2
```

- [ ] **Step 5: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_config.py -q`
Expected: PASS (5 passed).

- [ ] **Step 6: Commit**

```bash
git add pyproject.toml uv.lock src/config.py tests/test_config.py
git commit -m "chore(loop3): add tenacity, apscheduler and event-driven settings"
```

---

## Task 14: Loop 3 — scheduled documentation jobs

**Files:**
- Create: `agent/src/integrations/cron.py`
- Modify: `agent/src/api/app.py` (start/stop scheduler in lifespan)
- Test: create `agent/tests/integrations/test_cron.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/integrations/test_cron.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest

from src.integrations.cron import JobSpec, parse_job_spec, run_scheduled_pipeline


def test_parse_job_spec_valid():
    spec = parse_job_spec("0 3 * * *|org-1|C123|docs_refresh")
    assert spec == JobSpec("0 3 * * *", "org-1", "C123", "docs_refresh")


@pytest.mark.parametrize("bad", ["", "0 3 * * *|org-1|C123", "|a|b|c", "a|b|c|d|e"])
def test_parse_job_spec_malformed_raises(bad):
    with pytest.raises(ValueError, match="malformed job spec"):
        parse_job_spec(bad)


def test_start_scheduler_registers_jobs():
    from apscheduler.triggers.cron import CronTrigger

    from src.integrations.cron import start_scheduler, stop_scheduler

    class FakeScheduler:
        def __init__(self):
            self.jobs = []
            self.running = False

        def add_job(self, fn, trigger, **kwargs):
            self.jobs.append((fn, trigger, kwargs))

        def start(self):
            self.running = True

        def shutdown(self, wait=False):
            self.running = False

    fake = FakeScheduler()
    with patch("src.integrations.cron._scheduler", None):
        start_scheduler(["0 3 * * *|org-1|C123|docs_refresh"], scheduler=fake)
        assert len(fake.jobs) == 1
        fn, trigger, kwargs = fake.jobs[0]
        assert isinstance(trigger, CronTrigger)
        assert str(trigger.timezone) == "UTC"
        assert kwargs["max_instances"] == 1
        assert kwargs["replace_existing"] is True
        stop_scheduler()
    with patch("src.integrations.cron._scheduler", None):
        pass  # ensure global does not leak across tests


@pytest.mark.asyncio
async def test_run_scheduled_pipeline_dispatches_by_type():
    with patch(
        "src.agents.runners.slack_runner.run_slack_pipeline",
        new_callable=AsyncMock,
    ) as mock_run:
        await run_scheduled_pipeline("org-1", "C123", "docs_refresh")

    mock_run.assert_awaited_once()


@pytest.mark.asyncio
async def test_run_scheduled_pipeline_ignores_unknown_type():
    with patch(
        "src.agents.runners.slack_runner.run_slack_pipeline",
        new_callable=AsyncMock,
    ) as mock_run:
        await run_scheduled_pipeline("org-1", "C123", "weekly_report")

    mock_run.assert_not_awaited()
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cron.py -q`
Expected: FAIL — module `src.integrations.cron` not found.

- [ ] **Step 3: Implement the module**

Create `agent/src/integrations/cron.py`:

```python
"""Scheduled documentation jobs via APScheduler (Loop 3)."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass

import structlog
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

logger = structlog.get_logger()

_scheduler: AsyncIOScheduler | None = None


@dataclass
class JobSpec:
    crontab: str
    org_id: str
    channel_id: str
    trigger_type: str


def parse_job_spec(spec: str) -> JobSpec:
    """Parse "crontab|org_id|channel_id|trigger_type" into a JobSpec."""
    parts = spec.split("|")
    if len(parts) != 4 or not parts[0]:
        raise ValueError(f"malformed job spec: {spec!r}")
    return JobSpec(*parts)


async def run_scheduled_pipeline(org_id: str, channel_id: str, trigger_type: str) -> None:
    """Dispatch a scheduled run to the right platform runner (Loop 3)."""
    if trigger_type != "docs_refresh":
        logger.warning("scheduled_job_unsupported_type", trigger_type=trigger_type)
        return
    from src.database import fetch_one

    from src.agents.runners.slack_runner import run_slack_pipeline

    org = await fetch_one(
        "SELECT slack_workspace_id FROM organizations WHERE clerk_org_id = $1",
        org_id,
    )
    if not org or not org.get("slack_workspace_id"):
        logger.warning("scheduled_job_no_slack_workspace", org_id=org_id)
        return
    await run_slack_pipeline(
        team_id=org["slack_workspace_id"],
        channel=channel_id,
        thread_ts="",
        ts="",
        text="Scheduled documentation refresh",
        user="cron",
    )


def start_scheduler(
    jobs: list[str], scheduler: AsyncIOScheduler | None = None
) -> AsyncIOScheduler:
    """Register cron jobs and start the async scheduler (idempotent)."""
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        return _scheduler
    _scheduler = scheduler or AsyncIOScheduler()
    for spec in jobs:
        job = parse_job_spec(spec)
        _scheduler.add_job(
            lambda job=job: asyncio.create_task(
                run_scheduled_pipeline(job.org_id, job.channel_id, job.trigger_type)
            ),
            # All cron schedules are interpreted in UTC (matches LangSmith cron semantics)
            CronTrigger.from_crontab(job.crontab, timezone="UTC"),
            id=f"cron_{job.org_id}_{job.channel_id}_{job.trigger_type}",
            replace_existing=True,
            max_instances=1,
        )
        logger.info("scheduled_job_registered", spec=spec)
    if not _scheduler.running:
        _scheduler.start()
    return _scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
```

Note: the fake-scheduler test passes a duck-typed scheduler so no real APScheduler thread starts in tests; `start_scheduler` also guards on `_scheduler.running` for idempotency. In `agent/src/api/app.py` lifespan, add:

```python
    if settings.cron_enabled:
        from src.integrations.cron import start_scheduler, stop_scheduler

        start_scheduler(settings.cron_jobs)
```

and register `stop_scheduler()` in the lifespan's shutdown path (call it in the `yield`-teardown block next to the other `stop_*` calls).

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cron.py -q`
Expected: PASS (5 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cron.py src/api/app.py tests/integrations/test_cron.py
git commit -m "feat(loop3): add cron-based scheduled documentation jobs"
```

---

## Task 15: Loop 3 — GitHub release and PR handlers

**Files:**
- Modify: `agent/src/agents/runners/github_runner.py` (two new runners)
- Modify: `agent/src/api/routes/github.py` (webhook branches)
- Test: modify `agent/tests/test_github_webhook.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/test_github_webhook.py` (inside the existing `TestGithubWebhook` class):

```python
    @patch("src.api.routes.github.verify_webhook_signature")
    @patch("src.api.routes.github.get_installation_token", new_callable=AsyncMock)
    @patch("src.api.routes.github.run_release_changelog_pipeline", new_callable=AsyncMock)
    def test_release_event_triggers_changelog_runner(
        self,
        mock_release,
        mock_get_token,
        mock_verify,
        client,
    ):
        payload = {
            "action": "published",
            "release": {"tag_name": "v1.2.0", "html_url": "https://github.com/x/releases/v1.2.0"},
            "repository": {"full_name": "myorg/myrepo", "id": 12345},
            "installation": {"id": 99999},
        }
        mock_get_token.return_value = "tok"
        response = client.post(
            "/api/github/webhook",
            json=payload,
            headers={"X-GitHub-Event": "release"},
        )
        assert response.status_code == 200
        mock_release.assert_awaited_once()
        call_args = mock_release.await_args.args[0]
        assert call_args["release"]["tag_name"] == "v1.2.0"

    @patch("src.api.routes.github.verify_webhook_signature")
    @patch("src.api.routes.github.get_installation_token", new_callable=AsyncMock)
    @patch("src.api.routes.github.run_pr_review_pipeline", new_callable=AsyncMock)
    def test_pr_opened_triggers_review_runner(
        self,
        mock_pr,
        mock_get_token,
        mock_verify,
        client,
    ):
        payload = {
            "action": "opened",
            "pull_request": {"number": 7, "title": "Add docs", "body": "explains"},
            "repository": {"full_name": "myorg/myrepo", "id": 12345},
            "installation": {"id": 99999},
        }
        mock_get_token.return_value = "tok"
        response = client.post(
            "/api/github/webhook",
            json=payload,
            headers={"X-GitHub-Event": "pull_request"},
        )
        assert response.status_code == 200
        mock_pr.assert_awaited_once()

    @patch("src.api.routes.github.verify_webhook_signature")
    @patch("src.api.routes.github.get_installation_token", new_callable=AsyncMock)
    @patch("src.api.routes.github.run_release_changelog_pipeline", new_callable=AsyncMock)
    def test_release_handler_disabled_ignores_release(
        self,
        mock_release,
        mock_get_token,
        mock_verify,
        client,
        monkeypatch,
    ):
        from src.config import settings

        monkeypatch.setattr(settings, "github_release_handler_enabled", False)
        payload = {
            "action": "published",
            "release": {"tag_name": "v1.2.0"},
            "repository": {"full_name": "myorg/myrepo", "id": 12345},
            "installation": {"id": 99999},
        }
        mock_get_token.return_value = "tok"
        response = client.post(
            "/api/github/webhook",
            json=payload,
            headers={"X-GitHub-Event": "release"},
        )
        assert response.status_code == 200
        mock_release.assert_not_awaited()

    @patch("src.api.routes.github.verify_webhook_signature")
    @patch("src.api.routes.github.get_installation_token", new_callable=AsyncMock)
    @patch("src.api.routes.github.run_github_pipeline", new_callable=AsyncMock)
    def test_other_events_still_ignored(
        self,
        mock_run_pipeline,
        mock_get_token,
        mock_verify,
        client,
    ):
        payload = {"action": "created", "repository": {"id": 1}}
        mock_get_token.return_value = "tok"
        response = client.post(
            "/api/github/webhook",
            json=payload,
            headers={"X-GitHub-Event": "star"},
        )
        assert response.status_code == 200
        mock_run_pipeline.assert_not_awaited()
```

Note: confirm the webhook route path (`/api/github/webhook`) matches the existing tests in the file — copy the exact path from `test_webhook_valid_issue_event`.

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_github_webhook.py -q`
Expected: FAIL — `run_release_changelog_pipeline` / `run_pr_review_pipeline` not importable in `github.py` (or the webhook ignores release/pr events).

- [ ] **Step 3: Implement the runners and webhook branches**

In `agent/src/agents/runners/github_runner.py`, add (reusing the existing `run_github_pipeline`):

```python
async def run_release_changelog_pipeline(payload: dict, installation_token: str) -> None:
    """Release event -> synthetic issue payload -> existing GitHub pipeline (Loop 3)."""
    release = payload.get("release") or {}
    repository = payload.get("repository") or {}
    tag = release.get("tag_name", "unknown")
    synthetic = {
        "installation": payload.get("installation", {}),
        "repository": repository,
        "issue": {
            "number": 0,
            "title": f"Release {tag}",
            "body": (
                f"Generate changelog documentation for release {tag} of "
                f"{repository.get('full_name', '')}."
            ),
        },
    }
    await run_github_pipeline(synthetic, installation_token)


async def run_pr_review_pipeline(payload: dict, installation_token: str) -> None:
    """PR opened -> issue-shaped payload -> existing GitHub pipeline (Loop 3)."""
    pr = payload.get("pull_request") or {}
    synthetic = {
        "installation": payload.get("installation", {}),
        "repository": payload.get("repository", {}),
        "issue": {
            "number": pr.get("number", 0),
            "title": pr.get("title", "PR"),
            "body": pr.get("body", ""),
        },
    }
    await run_github_pipeline(synthetic, installation_token)
```

In `agent/src/api/routes/github.py`, add the imports next to the existing runner import and add the event branches after the issues branch (line ~226):

```python
from src.agents.runners.github_runner import (
    run_github_pipeline,
    run_pr_review_pipeline,
    run_release_changelog_pipeline,
)
from src.config import settings
```

```python
    if event_type == "release":
        if not settings.github_release_handler_enabled:
            return {"status": "ignored", "reason": "release_handler_disabled"}
        await run_release_changelog_pipeline(payload, token)
        return {"status": "ok", "event": "release"}

    if event_type == "pull_request" and payload.get("action") == "opened":
        await run_pr_review_pipeline(payload, token)
        return {"status": "ok", "event": "pull_request"}
```

Note: match the existing branch style — the webhook already returns early per event; adapt the `token` variable name if the existing code names it differently (e.g., `installation_token`).

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_github_webhook.py -q`
Expected: PASS (13 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/runners/github_runner.py src/api/routes/github.py tests/test_github_webhook.py
git commit -m "feat(loop3): handle github release and pull_request webhook events"
```

---

## Task 16: Loop 3 — priority event queue

**Files:**
- Create: `agent/src/integrations/event_queue.py`
- Test: create `agent/tests/integrations/test_event_queue.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/integrations/test_event_queue.py`:

```python
import asyncio
from unittest.mock import AsyncMock

import pytest

from src.integrations.event_queue import PrioritizedEvent, PriorityEventQueue, event_worker


@pytest.mark.asyncio
async def test_priority_order():
    q = PriorityEventQueue()
    await q.enqueue(PrioritizedEvent(priority=3, payload={"n": "normal"}))
    await q.enqueue(PrioritizedEvent(priority=1, payload={"n": "critical"}))

    first = q.dequeue()
    assert first.payload == {"n": "critical"}
    assert q.dequeue().payload == {"n": "normal"}


@pytest.mark.asyncio
async def test_dedup_by_key():
    q = PriorityEventQueue()
    assert await q.enqueue(PrioritizedEvent(priority=2, payload={}, dedup_key="e1")) is True
    assert await q.enqueue(PrioritizedEvent(priority=2, payload={}, dedup_key="e1")) is False
    assert q.size == 1


@pytest.mark.asyncio
async def test_queue_rejects_when_full():
    q = PriorityEventQueue(max_size=1)
    assert await q.enqueue(PrioritizedEvent(priority=2, payload={})) is True
    assert await q.enqueue(PrioritizedEvent(priority=1, payload={})) is False


@pytest.mark.asyncio
async def test_worker_handles_events_and_survives_failures():
    q = PriorityEventQueue()
    handled = []

    async def handler(event):
        handled.append(event.payload)
        if len(handled) == 1:
            raise RuntimeError("boom")

    await q.enqueue(PrioritizedEvent(priority=2, payload={"n": 1}))
    await q.enqueue(PrioritizedEvent(priority=2, payload={"n": 2}))

    stop = asyncio.Event()
    worker = asyncio.create_task(event_worker(q, handler, poll_interval=0.01, stop_event=stop))
    for _ in range(100):
        if len(handled) == 2:
            break
        await asyncio.sleep(0.01)
    stop.set()
    await worker

    assert handled == [{"n": 1}, {"n": 2}]
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_event_queue.py -q`
Expected: FAIL — module `src.integrations.event_queue` not found.

- [ ] **Step 3: Implement the queue**

Create `agent/src/integrations/event_queue.py`:

```python
"""Prioritized dedup event queue for webhook dispatch (Loop 3)."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable

import structlog

logger = structlog.get_logger()

CRITICAL, HIGH, NORMAL, LOW = 1, 2, 3, 4


@dataclass
class PrioritizedEvent:
    priority: int
    payload: dict
    dedup_key: str | None = None
    created_at: datetime = field(default_factory=datetime.utcnow)


class PriorityEventQueue:
    """FIFO-within-priority queue with dedup and a size cap (Loop 3).

    Lower priority ints are dequeued first. Handlers are awaited coroutines;
    a handler failure is logged and never kills the worker.
    """

    def __init__(self, max_size: int = 1000) -> None:
        self._max_size = max_size
        self._buckets: dict[int, list[PrioritizedEvent]] = {}
        self._seen: set[str] = set()
        self._lock = asyncio.Lock()

    @property
    def size(self) -> int:
        return sum(len(b) for b in self._buckets.values())

    async def enqueue(self, event: PrioritizedEvent) -> bool:
        async with self._lock:
            if event.dedup_key and event.dedup_key in self._seen:
                return False
            if self.size >= self._max_size:
                return False
            self._buckets.setdefault(event.priority, []).append(event)
            if event.dedup_key:
                self._seen.add(event.dedup_key)
            return True

    def dequeue(self) -> PrioritizedEvent | None:
        for priority in sorted(self._buckets):
            bucket = self._buckets[priority]
            if bucket:
                return bucket.pop(0)
        return None


async def event_worker(
    queue: PriorityEventQueue,
    handler: Callable[[PrioritizedEvent], Any],
    poll_interval: float = 0.5,
    stop_event: asyncio.Event | None = None,
) -> None:
    """Consume events and invoke the handler; never crash on handler errors."""
    while not (stop_event is not None and stop_event.is_set()):
        event = queue.dequeue()
        if event is None:
            await asyncio.sleep(poll_interval)
            continue
        try:
            await handler(event)
        except Exception as e:
            logger.error("event_worker_handler_failed", error=str(e))
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_event_queue.py -q`
Expected: PASS (4 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/event_queue.py tests/integrations/test_event_queue.py
git commit -m "feat(loop3): add prioritized dedup event queue with worker"
```

---

## Task 17: Loop 3 — retry wrapper and webhook wiring

**Files:**
- Create: `agent/src/integrations/retry.py`
- Modify: `agent/src/integrations/event_queue.py` (queue singleton)
- Modify: `agent/src/api/routes/github.py` (extract `dispatch_event`, wire retry + queue)
- Modify: `agent/src/api/app.py` (start worker when enabled)
- Test: create `agent/tests/integrations/test_retry.py`, modify `agent/tests/test_github_webhook.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/integrations/test_retry.py`:

```python
from unittest.mock import AsyncMock, patch

import pytest

from src.integrations.retry import (
    RateLimitExceeded,
    RetryPolicy,
    TransientRunnerError,
    with_retry,
)


@pytest.mark.asyncio
async def test_retry_succeeds_after_transient_failures():
    calls = 0

    async def flaky():
        nonlocal calls
        calls += 1
        if calls < 3:
            raise TransientRunnerError("boom")
        return "ok"

    policy = RetryPolicy(max_attempts=3, base_delay=0.001, max_delay=0.01)
    result = await with_retry(flaky, policy)()

    assert result == "ok"
    assert calls == 3


@pytest.mark.asyncio
async def test_retry_exhausts_and_reraises():
    async def always_fails():
        raise RateLimitExceeded("limited")

    policy = RetryPolicy(max_attempts=2, base_delay=0.001, max_delay=0.01)
    with pytest.raises(RateLimitExceeded):
        await with_retry(always_fails, policy)()


@pytest.mark.asyncio
async def test_non_retryable_exception_passthrough():
    async def bad():
        raise ValueError("nope")

    with pytest.raises(ValueError):
        await with_retry(bad, RetryPolicy(max_attempts=3))()


@pytest.mark.asyncio
async def test_retry_waits_exponentially():
    sleeps: list[float] = []
    original = __import__("tenacity.nap", fromlist=["sleep"]).sleep

    async def recorded_sleep(delay):
        sleeps.append(delay)

    async def fails_twice():
        raise TransientRunnerError("boom")

    with patch("tenacity.nap.sleep", recorded_sleep):
        with pytest.raises(TransientRunnerError):
            await with_retry(
                fails_twice,
                RetryPolicy(max_attempts=3, base_delay=1.0, max_delay=30.0),
            )()

    assert len(sleeps) == 2
    assert sleeps[1] > sleeps[0] >= 1.0
```

Note: the exponential-wait test patches `tenacity.nap.sleep` (used by the asyncio retrying path); `original` is kept only to silence an unused-import lint — drop it if ruff complains.

Append to `agent/tests/test_github_webhook.py` (in `TestGithubWebhook`):

```python
    @patch("src.api.routes.github.verify_webhook_signature")
    @patch("src.api.routes.github.get_installation_token", new_callable=AsyncMock)
    @patch("src.api.routes.github.dispatch_event", new_callable=AsyncMock)
    def test_webhook_enqueues_when_queue_enabled(
        self, mock_dispatch, mock_get_token, mock_verify, client, monkeypatch
    ):
        from src.config import settings

        monkeypatch.setattr(settings, "event_queue_enabled", True)
        monkeypatch.setattr(settings, "runner_max_retries", 0)

        class FakeQueue:
            def __init__(self):
                self.enqueued = []

            async def enqueue(self, event):
                self.enqueued.append(event)
                return True

        fake_queue = FakeQueue()
        mock_get_token.return_value = "tok"
        with patch("src.api.routes.github.get_event_queue", return_value=fake_queue):
            response = client.post(
                "/api/github/webhook",
                json={
                    "action": "opened",
                    "issue": {"number": 42, "title": "t", "body": "b"},
                    "repository": {"full_name": "myorg/myrepo", "id": 12345},
                    "installation": {"id": 99999},
                },
                headers={"X-GitHub-Event": "issues"},
            )
        assert response.status_code == 200
        mock_dispatch.assert_not_awaited()
        assert len(fake_queue.enqueued) == 1

    @patch("src.api.routes.github.verify_webhook_signature")
    @patch("src.api.routes.github.get_installation_token", new_callable=AsyncMock)
    @patch("src.api.routes.github.with_retry")
    def test_webhook_uses_retry_when_configured(
        self, mock_retry, mock_get_token, mock_verify, client, monkeypatch
    ):
        from src.config import settings

        monkeypatch.setattr(settings, "event_queue_enabled", False)
        monkeypatch.setattr(settings, "runner_max_retries", 2)

        captured = {}

        async def fake_dispatch(event_type, payload):
            captured["called"] = True
            return {"status": "ok"}

        def fake_with_retry(fn, policy):
            captured["policy"] = policy
            return fake_dispatch

        mock_retry.side_effect = fake_with_retry
        mock_get_token.return_value = "tok"

        response = client.post(
            "/api/github/webhook",
            json={
                "action": "opened",
                "issue": {"number": 42, "title": "t", "body": "b"},
                "repository": {"full_name": "myorg/myrepo", "id": 12345},
                "installation": {"id": 99999},
            },
            headers={"X-GitHub-Event": "issues"},
        )
        assert response.status_code == 200
        assert captured.get("called") is True
        assert captured["policy"].max_attempts == 3  # runner_max_retries + 1
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_retry.py tests/test_github_webhook.py -q`
Expected: FAIL — `src.integrations.retry` not found; `dispatch_event`/`get_event_queue`/`with_retry` not importable in `github.py`.

- [ ] **Step 3: Implement the retry module and wiring**

Create `agent/src/integrations/retry.py`:

```python
"""Retry/backoff wrapper for runner dispatch (Loop 3)."""
from __future__ import annotations

from dataclasses import dataclass

import structlog
from tenacity import (
    before_sleep_log,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

logger = structlog.get_logger()


class RateLimitExceeded(Exception):
    """Raised when a platform signals a rate limit."""


class TransientRunnerError(Exception):
    """Raised when a runner fails transiently (network, 5xx, timeout)."""


@dataclass
class RetryPolicy:
    max_attempts: int = 3
    base_delay: float = 1.0
    max_delay: float = 30.0


def retry_policy(policy: RetryPolicy):
    return retry(
        retry=retry_if_exception_type((TransientRunnerError, RateLimitExceeded)),
        stop=stop_after_attempt(policy.max_attempts),
        wait=wait_exponential(
            multiplier=policy.base_delay, max=policy.max_delay, exp_base=2
        ),
        before_sleep=before_sleep_log(logger, 20),
        reraise=True,
    )


def with_retry(fn, policy: RetryPolicy | None = None):
    """Wrap an async runner call in tenacity retry/backoff (Loop 3)."""
    return retry_policy(policy or RetryPolicy())(fn)
```

Add the queue singleton to `agent/src/integrations/event_queue.py`:

```python
_event_queue: PriorityEventQueue | None = None


def get_event_queue() -> PriorityEventQueue:
    """Module-level queue singleton for the webhook worker (Loop 3)."""
    global _event_queue
    if _event_queue is None:
        _event_queue = PriorityEventQueue()
    return _event_queue
```

In `agent/src/api/routes/github.py`:

1. Extract the event dispatch into a reusable coroutine (the issues branch body):

```python
async def dispatch_event(event_type: str, payload: dict, token: str) -> dict:
    """Route a verified webhook event to its runner (Loop 3)."""
    if event_type == "installation":
        ...  # existing installation branch body
    if event_type == "issues":
        ...  # existing issues branch body
    if event_type == "release":
        if not settings.github_release_handler_enabled:
            return {"status": "ignored", "reason": "release_handler_disabled"}
        await run_release_changelog_pipeline(payload, token)
        return {"status": "ok", "event": "release"}
    if event_type == "pull_request" and payload.get("action") == "opened":
        await run_pr_review_pipeline(payload, token)
        return {"status": "ok", "event": "pull_request"}
    return {"status": "ignored", "event": event_type}
```

2. Replace the webhook handler's event branches with:

```python
    runner = (
        with_retry(dispatch_event, RetryPolicy(max_attempts=settings.runner_max_retries + 1))
        if settings.runner_max_retries > 0
        else dispatch_event
    )
    if settings.event_queue_enabled:
        from src.integrations.event_queue import PrioritizedEvent, get_event_queue

        queued = await get_event_queue().enqueue(
            PrioritizedEvent(
                priority=2,
                payload={"event_type": event_type, "payload": payload, "token": token},
                dedup_key=f"{event_type}:{payload.get('issue', {}).get('id')}"
                or f"{event_type}:{payload.get('action')}",
            )
        )
        return {"status": "queued" if queued else "dropped"}
    return await runner(event_type, payload, token)
```

3. Add the worker import in `agent/src/api/app.py` lifespan (next to the flusher starts):

```python
    if settings.event_queue_enabled:
        from src.api.routes.github import handle_queued_event
        from src.integrations.event_queue import event_worker, get_event_queue

        _event_worker_task = asyncio.create_task(
            event_worker(get_event_queue(), handle_queued_event, poll_interval=0.5)
        )
```

and add `handle_queued_event` to `github.py`:

```python
async def handle_queued_event(event) -> None:
    """Worker handler: dispatch a queued webhook event with retry (Loop 3)."""
    payload = event.payload
    try:
        await dispatch_event(
            payload["event_type"], payload["payload"], payload["token"]
        )
    except Exception as e:
        logger.error("queued_event_failed", event_type=payload.get("event_type"), error=str(e))
```

Note: worker teardown (cancelling `_event_worker_task` in the lifespan shutdown) is optional but recommended — mirror the existing `stop_*` pattern.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_retry.py tests/test_github_webhook.py -q`
Expected: PASS (4 in retry, 15 in github_webhook).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/retry.py src/integrations/event_queue.py src/api/routes/github.py src/api/app.py tests/integrations/test_retry.py tests/test_github_webhook.py
git commit -m "feat(loop3): add retry wrapper and wire queue/retry into webhook dispatch"
```

---

## Task 18: Loop 4 — per-org hill climbing

**Files:**
- Modify: `agent/src/analytics/traces.py` (`_FlushCallback` signature, `flush`)
- Modify: `agent/src/analytics/hill_climber.py` (registry + `get_hill_climber`)
- Modify: `agent/src/api/app.py` (on_flush groups by org)
- Test: modify `agent/tests/analytics/test_traces.py`, `agent/tests/analytics/test_hill_climber.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/analytics/test_traces.py`:

```python
@pytest.mark.asyncio
async def test_flush_callback_receives_flushed_traces(monkeypatch):
    """The flush callback now receives the flushed trace batch (Loop 4)."""
    from src.analytics.traces import TraceCollector

    collector = TraceCollector(flush_threshold=2)
    captured: list = []

    async def on_flush(traces):
        captured.extend(traces)

    collector.set_on_flush_callback(on_flush)

    t1 = AgentTrace(trace_id="t1", org_id="o1", workflow_id="w1", question="q")
    t2 = AgentTrace(trace_id="t2", org_id="o2", workflow_id="w2", question="q")

    with patch("src.analytics.traces._store_traces", new_callable=AsyncMock):
        await collector.collect(t1)
        await collector.collect(t2)

    assert {t.trace_id for t in captured} == {"t1", "t2"}
```

Note: replace the existing flush-callback test's expectation (it currently asserts the callback is invoked without arguments) — this is the one intentional breaking change.

Append to `agent/tests/analytics/test_hill_climber.py`:

```python
@pytest.mark.asyncio
async def test_get_hill_climber_singleton_per_org():
    from src.analytics.hill_climber import get_hill_climber

    collector = TraceCollector()
    first = get_hill_climber(collector, "org-1")
    second = get_hill_climber(collector, "org-1")
    other = get_hill_climber(collector, "org-2")

    assert first is second
    assert first is not other
    assert first.org_id == "org-1"


@pytest.mark.asyncio
async def test_analysis_cycle_filters_traces_by_org():
    collector = TraceCollector()
    climber = get_hill_climber(collector, "org-1")

    with patch.object(
        collector,
        "get_traces_for_analysis",
        new_callable=AsyncMock,
        return_value=[make_trace()],
    ) as mock_get:
        result = await climber.run_analysis_cycle()

    assert result["status"] == "completed"
    assert mock_get.await_args.kwargs["org_id"] == "org-1"
```

Note: `make_trace()` builds an `AgentTrace` with `org_id="o1"` — acceptable for this test since the collector is mocked; `get_hill_climber`'s registry must be reset between tests (patch `src.analytics.hill_climber._climbers` with `{}` in the test or a fixture).

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/analytics/test_traces.py tests/analytics/test_hill_climber.py -q`
Expected: FAIL — `get_hill_climber` not defined; flush callback arity mismatch.

- [ ] **Step 3: Implement per-org climbing**

In `agent/src/analytics/traces.py`, change line 17:

```python
_FlushCallback = Callable[[list[AgentTrace]], Coroutine[Any, Any, Any | None]]
```

and in `flush` (line 148-149):

```python
            if self._on_flush_callback:
                await self._on_flush_callback(traces)
```

In `agent/src/analytics/hill_climber.py`:

```python
_climbers: dict[str, HillClimber] = {}


def get_hill_climber(trace_collector: TraceCollector, org_id: str) -> HillClimber:
    """Return the singleton HillClimber for an org (Loop 4)."""
    climber = _climbers.get(org_id)
    if climber is None:
        climber = HillClimber(trace_collector, org_id)
        _climbers[org_id] = climber
    return climber
```

In `agent/src/api/app.py`, replace the `on_flush` wiring (lines 74-78):

```python
    async def on_flush(traces: list[AgentTrace]) -> None:
        org_ids = {t.org_id for t in traces}
        for org_id in org_ids:
            climber = get_hill_climber(trace_collector, org_id)
            if await climber.should_analyze():
                asyncio.create_task(climber.run_analysis_cycle())
```

and import `get_hill_climber` (replacing the `HillClimber` import if it's no longer constructed directly).

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/analytics/test_traces.py tests/analytics/test_hill_climber.py -q`
Expected: PASS (23 in traces, 5 in hill_climber).

- [ ] **Step 5: Commit**

```bash
git add src/analytics/traces.py src/analytics/hill_climber.py src/api/app.py tests/analytics/test_traces.py tests/analytics/test_hill_climber.py
git commit -m "feat(loop4): run hill climbing per organization"
```

---

## Task 19: Loop 4 — shadow-mode A/B rollout (migration + apply mode)

**Files:**
- Modify: `agent/src/config.py` (ab_rollout settings)
- Create: `agent/infrastructure/cockroachdb/migrations/021_improvement_shadow_rollout.sql`
- Modify: `agent/src/analytics/improver.py` (`apply_improvement(..., mode)`, `choose_rollout_mode`)
- Test: create `agent/tests/infrastructure/test_migration_021.py`, modify `agent/tests/analytics/test_improver.py`

- [ ] **Step 1: Write the failing tests**

Create `agent/tests/infrastructure/test_migration_021.py`:

```python
from pathlib import Path

MIGRATION = (
    Path(__file__).resolve().parent.parent.parent
    / "infrastructure/cockroachdb/migrations/021_improvement_shadow_rollout.sql"
)


def test_migration_021_defines_shadow_rollout_columns_idempotently():
    assert MIGRATION.exists()
    sql = MIGRATION.read_text()

    for column in (
        "shadow_eligible BOOL DEFAULT false",
        "baseline_score FLOAT",
        "current_score FLOAT",
        "applied_version INT DEFAULT 0",
        "applied_at TIMESTAMPTZ",
    ):
        assert f"ADD COLUMN IF NOT EXISTS {column}" in sql

    assert "CREATE INDEX IF NOT EXISTS idx_harness_improvements_org_applied" in sql
    assert "ON harness_improvements (org_id, applied_at)" in sql
```

Append to `agent/tests/analytics/test_improver.py`:

```python
@pytest.mark.asyncio
async def test_shadow_apply_does_not_flip_active():
    """Shadow mode inserts an inactive version and records baseline (Loop 4)."""
    from src.analytics.improver import apply_improvement

    row = {
        "id": "p1", "org_id": "org-1", "improvement_type": "prompt",
        "proposed_changes": {"node": "write_docs", "improved_prompt": "new prompt"},
    }

    executed: list[tuple[str, ...]] = []

    async def fake_execute(sql, *args):
        executed.append((sql, args))

    async def fake_fetch_one(sql, proposal_id):
        return row

    async def fake_fetch_val(sql, org_id, node):
        return 3

    with (
        patch("src.analytics.improver.fetch_one", new=fake_fetch_one),
        patch("src.analytics.improver.fetch_val", new=fake_fetch_val),
        patch("src.analytics.improver.execute", new=fake_execute),
    ):
        ok = await apply_improvement("p1", mode="shadow")

    assert ok is True
    inserts = [e for e in executed if "INSERT INTO prompt_versions" in e[0]]
    assert len(inserts) == 1
    assert inserts[0][1][-1] is False  # is_active = False
    deactivations = [e for e in executed if "SET is_active = false" in e[0]]
    assert deactivations == []
    shadow_updates = [e for e in executed if "shadow_eligible = true" in e[0]]
    assert len(shadow_updates) == 1


@pytest.mark.asyncio
async def test_direct_apply_flips_active():
    """Direct mode preserves current behavior (active version + deactivation)."""
    from src.analytics.improver import apply_improvement

    row = {
        "id": "p1", "org_id": "org-1", "improvement_type": "prompt",
        "proposed_changes": {"node": "write_docs", "improved_prompt": "new prompt"},
    }

    executed: list[tuple[str, ...]] = []

    async def fake_execute(sql, *args):
        executed.append((sql, args))

    async def fake_fetch_one(sql, proposal_id):
        return row

    async def fake_fetch_val(sql, org_id, node):
        return 3

    with (
        patch("src.analytics.improver.fetch_one", new=fake_fetch_one),
        patch("src.analytics.improver.fetch_val", new=fake_fetch_val),
        patch("src.analytics.improver.execute", new=fake_execute),
    ):
        ok = await apply_improvement("p1", mode="direct")

    assert ok is True
    inserts = [e for e in executed if "INSERT INTO prompt_versions" in e[0]]
    assert inserts[0][1][-1] is True  # is_active = True
    assert any("SET is_active = false" in e[0] for e in executed)


def test_choose_rollout_mode_hash_based(monkeypatch):
    from src.analytics.improver import choose_rollout_mode
    from src.config import settings

    monkeypatch.setattr(settings, "ab_rollout_enabled", False)
    assert choose_rollout_mode("org-1", "p1") == "direct"

    monkeypatch.setattr(settings, "ab_rollout_enabled", True)
    monkeypatch.setattr(settings, "ab_shadow_percent", 100)
    assert choose_rollout_mode("org-1", "p1") == "shadow"

    monkeypatch.setattr(settings, "ab_shadow_percent", 0)
    assert choose_rollout_mode("org-1", "p1") == "direct"
```

Note: adapt the `fetch_one`/`fetch_val`/`execute` patch targets to the exact import style used by `src/analytics/improver.py` (module-level `from src.database import ...` — confirmed). The existing `test_improver.py` mocks follow the same pattern.

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/infrastructure/test_migration_021.py tests/analytics/test_improver.py -q`
Expected: FAIL — migration file missing; `apply_improvement` has no `mode` param; `choose_rollout_mode` not defined.

- [ ] **Step 3: Implement migration + apply mode**

Create `agent/infrastructure/cockroachdb/migrations/021_improvement_shadow_rollout.sql`:

```sql
-- 021: Shadow-mode A/B rollout for improvement proposals (Loop 4).
-- Lets apply_improvement write an inactive trial version, record a baseline,
-- and measure post-apply quality before promoting.

ALTER TABLE harness_improvements ADD COLUMN IF NOT EXISTS shadow_eligible BOOL DEFAULT false;
ALTER TABLE harness_improvements ADD COLUMN IF NOT EXISTS baseline_score FLOAT;
ALTER TABLE harness_improvements ADD COLUMN IF NOT EXISTS current_score FLOAT;
ALTER TABLE harness_improvements ADD COLUMN IF NOT EXISTS applied_version INT DEFAULT 0;
ALTER TABLE harness_improvements ADD COLUMN IF NOT EXISTS applied_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_harness_improvements_org_applied
    ON harness_improvements (org_id, applied_at);
```

Note: `harness_improvements` is **not** part of `infrastructure/cockroachdb/schema.sql` (curated file, 22 tables) — do NOT add schema.sql entries here (unlike migration 016's tables).

In `agent/src/analytics/improver.py`:

1. Change the signature (line 129):

```python
async def apply_improvement(proposal_id: str, mode: str = "direct") -> bool:
```

2. In the `prompt` branch, make the version write mode-aware (replace the `INSERT INTO prompt_versions ... VALUES ($1, $2, $3, $4, true)` block):

```python
            await execute(
                """
                INSERT INTO prompt_versions (org_id, node_name, prompt_text, version, is_active)
                VALUES ($1, $2, $3, $4, $5)
                """,
                org_id, node, improved, max_version + 1, mode == "direct",
            )
            if mode == "shadow":
                await execute(
                    "UPDATE harness_improvements"
                    " SET shadow_eligible = true, applied_version = $1, applied_at = now()"
                    " WHERE id = $2",
                    max_version + 1, proposal_id,
                )
```

and **skip** the `UPDATE prompt_versions SET is_active = false ...` when `mode == "shadow"` (wrap that UPDATE in `if mode == "direct":`).

3. Mirror the same change in the `rubric` branch (`rubric_versions` insert gets `is_active = mode == "direct"`, deactivation guarded, shadow update against `criterion`).

4. Add the rollout chooser at the end of the module:

```python
def choose_rollout_mode(org_id: str, proposal_id: str) -> str:
    """Hash-based shadow/direct rollout choice (Loop 4)."""
    if not settings.ab_rollout_enabled:
        return "direct"
    digest = int(hashlib.sha256(f"{org_id}:{proposal_id}".encode()).hexdigest(), 16)
    return "shadow" if digest % 100 < settings.ab_shadow_percent else "direct"
```

Add `import hashlib` and `from src.config import settings` to the module imports.

Add to `agent/src/config.py` (after the Loop 1 block):

```python
    # Loop 4 — improvement rollout (shadow-mode A/B, default off)
    ab_rollout_enabled: bool = False
    ab_shadow_percent: int = 10
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/infrastructure/test_migration_021.py tests/analytics/test_improver.py -q`
Expected: PASS (2 in migration, 10 in improver).

- [ ] **Step 5: Commit**

```bash
git add src/config.py infrastructure/cockroachdb/migrations/021_improvement_shadow_rollout.sql src/analytics/improver.py tests/infrastructure/test_migration_021.py tests/analytics/test_improver.py
git commit -m "feat(loop4): shadow-mode improvement rollout with migration 021"
```

---

## Task 20: Loop 4 — post-apply quality delta measurement

**Files:**
- Modify: `agent/src/analytics/improver.py` (`record_quality_delta`)
- Modify: `agent/src/analytics/hill_climber.py` (`measure_quality_delta`, auto-apply wiring)
- Test: modify `agent/tests/analytics/test_hill_climber.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/analytics/test_hill_climber.py`:

```python
@pytest.mark.asyncio
async def test_quality_delta_recorded_after_apply():
    """With rollout on, auto-applied rubric proposals get a measured delta (Loop 4)."""
    from src.analytics.hill_climber import get_hill_climber
    from src.config import settings

    monkeypatch = pytest.importorskip("pytest").MonkeyPatch()
    monkeypatch.setattr(settings, "auto_apply_improvements", True)
    monkeypatch.setattr(settings, "ab_rollout_enabled", True)

    class FakeProposal:
        def __init__(self):
            self.id = "p1"
            self.improvement_type = "rubric"

    collector = TraceCollector()
    climber = get_hill_climber(collector, "org-1")

    with (
        patch.object(collector, "get_traces_for_analysis", new_callable=AsyncMock, return_value=[make_trace()]),
        patch("src.analytics.hill_climber.analyze_production_traces", new_callable=AsyncMock, return_value={
            "overall_health": "good", "metrics": {}, "failure_patterns": [],
        }),
        patch("src.analytics.hill_climber.load_current_config", new_callable=AsyncMock, return_value={}),
        patch("src.analytics.hill_climber.generate_improvements", new_callable=AsyncMock, return_value={"prompts": [], "tools": [], "rubrics": []}),
        patch("src.analytics.hill_climber.create_improvement_proposals", new_callable=AsyncMock, return_value=[FakeProposal()]),
        patch("src.analytics.hill_climber.apply_improvement", new_callable=AsyncMock) as mock_apply,
        patch("src.analytics.hill_climber.measure_quality_delta", new_callable=AsyncMock) as mock_delta,
    ):
        await climber.run_analysis_cycle()

    mock_apply.assert_awaited_once_with("p1", mode="shadow")  # or "direct" per hash
    mock_delta.assert_awaited_once_with("p1")
    monkeypatch.undo()


@pytest.mark.asyncio
async def test_no_delta_when_rollout_disabled(monkeypatch):
    from src.analytics.hill_climber import get_hill_climber
    from src.config import settings

    monkeypatch.setattr(settings, "auto_apply_improvements", True)
    monkeypatch.setattr(settings, "ab_rollout_enabled", False)

    class FakeProposal:
        def __init__(self):
            self.id = "p1"
            self.improvement_type = "rubric"

    collector = TraceCollector()
    climber = get_hill_climber(collector, "org-1")

    with (
        patch.object(collector, "get_traces_for_analysis", new_callable=AsyncMock, return_value=[make_trace()]),
        patch("src.analytics.hill_climber.analyze_production_traces", new_callable=AsyncMock, return_value={
            "overall_health": "good", "metrics": {}, "failure_patterns": [],
        }),
        patch("src.analytics.hill_climber.load_current_config", new_callable=AsyncMock, return_value={}),
        patch("src.analytics.hill_climber.generate_improvements", new_callable=AsyncMock, return_value={"prompts": [], "tools": [], "rubrics": []}),
        patch("src.analytics.hill_climber.create_improvement_proposals", new_callable=AsyncMock, return_value=[FakeProposal()]),
        patch("src.analytics.hill_climber.apply_improvement", new_callable=AsyncMock),
        patch("src.analytics.hill_climber.measure_quality_delta", new_callable=AsyncMock) as mock_delta,
    ):
        await climber.run_analysis_cycle()

    mock_delta.assert_not_awaited()
```

Note: the first test asserts `mode="shadow"` OR `"direct"` depending on the org/proposal hash with `ab_shadow_percent` — to make it deterministic, `monkeypatch.setattr(settings, "ab_shadow_percent", 0)` in the test and assert `mode="direct"` instead.

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/analytics/test_hill_climber.py -q`
Expected: FAIL — `measure_quality_delta` not defined; auto-apply does not pass `mode=`.

- [ ] **Step 3: Implement measurement**

In `agent/src/analytics/improver.py`:

```python
async def record_quality_delta(proposal_id: str, baseline: float, current: float) -> None:
    """Persist the measured before/after quality on a proposal (Loop 4)."""
    await execute(
        "UPDATE harness_improvements"
        " SET baseline_score = $1, current_score = $2"
        " WHERE id = $3",
        baseline, current, proposal_id,
    )
```

In `agent/src/analytics/hill_climber.py`:

```python
async def measure_quality_delta(proposal_id: str) -> None:
    """Compare average final confidence 7d before vs after applied_at (Loop 4)."""
    from src.database import fetch_all, fetch_one

    row = await fetch_one(
        "SELECT org_id, applied_at, baseline_score"
        " FROM harness_improvements WHERE id = $1",
        proposal_id,
    )
    if not row or not row.get("applied_at"):
        return
    org_id = row["org_id"]
    baseline = row["baseline_score"] if row["baseline_score"] is not None else 0.0
    current = await fetch_val(
        "SELECT AVG((trace_data->>'final_confidence')::FLOAT)"
        " FROM agent_traces"
        " WHERE org_id = $1 AND created_at >= $2",
        org_id, row["applied_at"],
    )
    if current is None:
        return
    await record_quality_delta(proposal_id, baseline, float(current))
```

Add `from src.database import fetch_val` to the module imports, and update the auto-apply block (lines 64-71):

```python
        if settings.auto_apply_improvements:
            for proposal in proposals:
                if proposal.improvement_type == "rubric":
                    mode = choose_rollout_mode(self.org_id, proposal.id)
                    await apply_improvement(proposal.id, mode=mode)
                    if settings.ab_rollout_enabled:
                        await measure_quality_delta(proposal.id)
                    logger.info(
                        "rubric_auto_applied",
                        proposal_id=proposal.id,
                        mode=mode,
                    )
```

Add `choose_rollout_mode` to the `from src.analytics.improver import (...)` list.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/analytics/test_hill_climber.py -q`
Expected: PASS (7 passed).

- [ ] **Step 5: Commit**

```bash
git add src/analytics/improver.py src/analytics/hill_climber.py tests/analytics/test_hill_climber.py
git commit -m "feat(loop4): measure post-apply quality delta in hill climbing"
```

---

## Task 21: Loop 4 — trace sampling and payload caps

**Files:**
- Modify: `agent/src/config.py` (sampling settings)
- Modify: `agent/src/analytics/traces.py` (`_should_store`, `_capped_json`, `_store_traces`)
- Test: modify `agent/tests/analytics/test_traces.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/analytics/test_traces.py`:

```python
@pytest.mark.asyncio
async def test_successful_traces_sampled_by_rate(monkeypatch):
    """A successful trace is skipped when the random draw exceeds the rate."""
    from src.analytics.traces import _store_traces
    from src.config import settings

    monkeypatch.setattr(settings, "trace_sampling_rate", 0.2)
    monkeypatch.setattr("src.analytics.traces.random.random", lambda: 0.5)

    trace = AgentTrace(
        trace_id="t1", org_id="o1", workflow_id="w1", question="q",
        node_traces=[NodeTrace(node_name="write_docs", succeeded=True)],
    )

    with patch("src.analytics.traces.execute", new_callable=AsyncMock) as mock_execute:
        await _store_traces([trace])

    mock_execute.assert_not_awaited()


@pytest.mark.asyncio
async def test_failed_traces_always_kept(monkeypatch):
    """Failed traces are stored even at sampling rate 0.0."""
    from src.analytics.traces import _store_traces
    from src.config import settings

    monkeypatch.setattr(settings, "trace_sampling_rate", 0.0)
    monkeypatch.setattr("src.analytics.traces.random.random", lambda: 0.9)

    trace = AgentTrace(
        trace_id="t1", org_id="o1", workflow_id="w1", question="q",
        node_traces=[NodeTrace(node_name="write_docs", succeeded=False, error="boom")],
    )

    with patch("src.analytics.traces.execute", new_callable=AsyncMock) as mock_execute:
        await _store_traces([trace])

    assert mock_execute.await_count >= 2  # trace + its node trace


@pytest.mark.asyncio
async def test_payload_truncated_to_max_chars(monkeypatch):
    """Oversized structured fields are replaced with a truncation marker, keeping valid JSON."""
    import json as jsonlib

    from src.analytics.traces import _trace_to_payload
    from src.config import settings

    monkeypatch.setattr(settings, "trace_max_payload_chars", 100)

    trace = AgentTrace(
        trace_id="t1", org_id="o1", workflow_id="w1", question="q",
        rubric_results=[{"criterion": "x" * 500}],
    )

    payload = jsonlib.loads(_trace_to_payload(trace))

    assert payload["rubric_results"] == {"truncated": True}
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/analytics/test_traces.py -q`
Expected: FAIL — no sampling logic; payload not truncated.

- [ ] **Step 3: Implement sampling and caps**

In `agent/src/analytics/traces.py`, add `import random` and the helpers:

```python
def _should_store(trace: AgentTrace) -> bool:
    """Failed traces are always kept; successful ones are sampled (Loop 4)."""
    if any(not nt.succeeded for nt in trace.node_traces):
        return True
    return random.random() <= settings.trace_sampling_rate


def _capped_json(value: Any, limit: int) -> Any:
    """Serialize a field; replace oversized payloads with a truncation marker."""
    text = json.dumps(value, default=str)
    if len(text) <= limit:
        return value
    return {"truncated": True, "chars": len(text)}
```

In `_store_traces`, add the sampling gate at the top of the loop and cap the structured fields in `_trace_to_payload`:

```python
async def _store_traces(traces: list[AgentTrace]) -> None:
    for trace in traces:
        if not _should_store(trace):
            logger.info("trace_sampled_out", trace_id=trace.trace_id)
            continue
        await execute(
            ...
        )
```

In `_trace_to_payload`, replace the `rubric_results`, `verification_results`, `human_decisions`, and `metadata` keys:

```python
            "rubric_results": _capped_json(trace.rubric_results, settings.trace_max_payload_chars // 4),
            "verification_results": _capped_json(trace.verification_results, settings.trace_max_payload_chars // 4),
            "human_decisions": _capped_json(trace.human_decisions, settings.trace_max_payload_chars // 4),
            "metadata": _capped_json(trace.metadata, settings.trace_max_payload_chars // 4),
```

Add to `agent/src/config.py` (after the Loop 4 rollout block):

```python
    # Loop 4 — trace volume control
    trace_sampling_rate: float = 1.0
    trace_max_payload_chars: int = 100_000
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/analytics/test_traces.py -q`
Expected: PASS (26 passed).

- [ ] **Step 5: Commit**

```bash
git add src/config.py src/analytics/traces.py tests/analytics/test_traces.py
git commit -m "feat(loop4): add trace sampling and payload truncation"
```

---

## Task 22: Full suite + lint + docs + smoke test

**Files:** none new.

- [ ] **Step 1: Run the full suite + lint**

Run (in `agent/`):
```bash
uv run pytest -q
uv run ruff check src tests
```
Expected: full suite green (483 existing + 61 new = **544 passed**), ruff clean. Note: the `_ROW`-style lambda helper is not used in this plan's tests, but the `capture_logs()` import and `monkeypatch`-based config tests may trigger E501 line-length in ruff — fix any violations before committing.

- [ ] **Step 2: Commit any lint fixes**

```bash
git add -A
git commit -m "chore(loop4): ruff fixes for loop engineering enhancements"
```

- [ ] **Step 3: Update docs**

Update the two tracking docs so they no longer describe the enhancements as planned:

1. `context/LOOP_ENGINEERING.md` — mark the implemented enhancement subsections (1.4 Human-as-Judge, 1.5 Rubric A/B, 2.1 Cron, 2.2 GitHub Release/PR, 2.3 Event Prioritization, Loop 4 rollout items) with `✅ IMPLEMENTED (2026-08-09)` and reference `docs/loops-enhancements.md`.
2. `docs/loops-enhancements.md` — flip the Status table rows from `⏳ Planned` to `✅ Implemented`, with the feature branch name `feat/loop-engineering-enhancements`.

Commit as a separate commit:

```bash
git add context/LOOP_ENGINEERING.md docs/loops-enhancements.md
git commit -m "docs: mark loop engineering enhancements as implemented"
```

- [ ] **Step 4: Manual smoke test (optional, requires env)**

1. With all flags at defaults: run one CLI/API run and confirm behavior identical to pre-change (single `ainvoke`, serial path, no cron/queue/worker logs).
2. Flip `RUNNER_STREAM_EVENTS=true` in `agent/.env` and rerun — observe `node_event` logs per finished node.
3. Flip `CRON_ENABLED=true` with one `CRON_JOBS` entry and confirm the scheduler starts and the job logs `scheduled_job_registered`.
4. Flip `EVENT_QUEUE_ENABLED=true`, POST a GitHub issues webhook, and confirm a `queued` response plus `event_worker` handling in logs.
5. Flip `AB_ROLLOUT_ENABLED=true` + `AUTO_APPLY_IMPROVEMENTS=true` and confirm proposals apply with a measured delta (or shadow) path.

---

## Self-review notes

- **Loop → task mapping:** Loop 1 (config Task 2, memory Task 3, research Tasks 4+7, timeout/retry Task 5, streaming Task 6); Loop 2 (human judge Tasks 8+9, rubric A/B Task 10, deterministic checks Task 11, calibration Task 12); Loop 3 (deps/config Task 13, cron Task 14, GitHub handlers Task 15, queue Task 16, retry+wiring Task 17); Loop 4 (per-org Task 18, shadow rollout Task 19, quality delta Task 20, sampling Task 21); wrap-up Task 22.
- **Spec deviations / corrections from the original draft plan:**
  - Tilde fences (`~~~`) are the uncovered gap — backtick fences are already checked by `verify_code_blocks` (Task 11).
  - `harness_improvements` has **no** `applied_at`/`performance_score` columns — migration 021 adds `applied_at`, `shadow_eligible`, `baseline_score`, `current_score`, `applied_version`; it is NOT in `schema.sql`, so no schema mirror (Task 19).
  - `run_scheduled_pipeline` resolves `clerk_org_id → slack_workspace_id` via `organizations` before calling `run_slack_pipeline` (Task 14).
  - Streaming replaces `ainvoke` with `astream(stream_mode="updates", version="v2")` only when `runner_stream_events` is enabled; final result assembly is identical (Task 6).
  - Task 5 uses LangGraph-native node defaults (`set_node_defaults` + `RetryPolicy`) rather than a wrapper-level retry loop — each runtime retry records its own `NodeTrace`, timeouts surface as `NodeTimeoutError` to the caller, and the wrapper catches `CancelledError` to mark the failed trace.
  - Trace payload caps truncate **fields** (valid JSON preserved) rather than the serialized string (which would corrupt `agent_traces.trace_data` for the analyzer) (Task 21).
  - `flush`'s callback now receives the trace batch — the one intentional breaking change; existing callback assertions updated in Task 18.
- **Non-goals honored:** no frontend streaming UI, no multi-model LLM A/B, no prompt rewriting, no cron management UI, no subagent delegation, no spelling-checker integration — all remain deferred.
- **Test accounting:** 61 new tests across Tasks 2–21 (config +5, memory +2, research +6, graph +4, slack_runner +2, human_judge +6, review_node +3, experiments +3, verification +4, analyzer +3, cron +5, github_webhook +6, event_queue +4, retry +4, traces +4, hill_climber +4, improver +3, migration_021 +2). Final suite: 544 tests.
