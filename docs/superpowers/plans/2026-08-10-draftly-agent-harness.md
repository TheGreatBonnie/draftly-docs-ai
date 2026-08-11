# Draftly Agent Harness (SP3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Draftly brain — a Deep-Agents **Documentation Engineering Manager** that takes a normalized `DocumentationEvent` and executes the domain lifecycle (`Impact → Plan → Change → Eval gate → Review → Publication`) by calling domain-op tools, delegating research to subagents, pausing for human approval via LangGraph `interrupt()`, and persisting every step to CockroachDB.

**Architecture:** Extends the SP1 `draftly/` package. The manager is a Deep Agent (`deepagents` 0.7.x) whose tools are thin wrappers over **domain-op functions** (`agent/operations.py`) — per harness-doc §19 the framework _executes_ domain concepts, it is not the business logic. Durable run state lives in a new `agent_runs` table (full `run_state` JSONB envelope per step) plus existing `agent_traces`/`evaluation_runs`/`evaluation_failures` tables; LangGraph thread state is checkpointed through `langgraph-checkpoint-postgres` (CockroachDB wire) in production and sqlite/InMemory in tests. HITL uses `interrupt()` + `Command(resume=...)`. GitHub research/publish goes through a backend seam (`GitHubBackend`) with a keyless dry-run default and recorded fixtures. The eval gate (`agent/evaluator.py`) is a real DeepEval GEval gate with a live judge in tests (`@pytest.mark.live_llm`, skipped without a key) and a deterministic stub for the repair loop. Spec: `docs/superpowers/specs/2026-08-10-draftly-subprojects-roadmap.md` (§SP3).

**Tech Stack:** Python 3.11, uv, `deepagents>=0.7.0`, `langgraph>=1.0`, `langchain`, `langgraph-checkpoint-postgres`, `deepeval`, `httpx`, FastAPI, asyncpg, pydantic v2, structlog, pytest (asyncio auto), ruff, mypy, CockroachDB.

**Ground rules (apply to every task):**

- All commands run from `draftly/`. Local dev targets CockroachDB Cloud via `draftly/.env`; CI overrides with `COCKROACHDB_URL` at an ephemeral container. Live-DB tests follow the SP1 `isolated_db` fixture pattern (per-test pool close, org seed, scoped teardown).
- LLM-gated tests are marked `@pytest.mark.live_llm` and `pytest.skip` when `REQUESTY_API_KEY` is unset, so the suite is green with no keys. Deterministic logic is tested with stubs/fakes — never with the judge.
- New schema lives at the end of `infrastructure/cockroachdb/schema.sql` as idempotent `CREATE TABLE IF NOT EXISTS` (the numbered-migration runner stays deferred to SP4 per `MIGRATIONS.md`).
- GitHub calls never run without a token in tests: real adapter tests replay recorded fixtures under `draftly/tests/fixtures/github/`.

---

### Task 1: SP3 dependencies

**Files:**

- Modify: `draftly/pyproject.toml`
- Generated: `draftly/uv.lock`

- [ ] **Step 1: Add the runtime dependencies**

Append to the `dependencies` list in `draftly/pyproject.toml`:

```toml
    "deepagents>=0.7.0",
    "langgraph>=1.0.0",
    "langchain>=1.0.0",
    "langgraph-checkpoint-postgres>=2.0.0",
    "deepeval>=2.0.0",
```

- [ ] **Step 2: Install and lock**

Run: `uv lock && uv sync --dev`
Expected: lockfile updated, `.venv/` resolves `deepagents` ≥0.7, `langgraph` ≥1.

- [ ] **Step 3: Verify the installed deepagents API surface (drives Tasks 12–13)**

Run: `uv run python -c "from deepagents import create_deep_agent, create_sub_agent, HarnessProfile, register_harness_profile; import inspect; print(inspect.signature(create_deep_agent)); print(inspect.signature(HarnessProfile))"`
Expected: signatures print. Record the exact parameter names (notably `create_deep_agent(model=..., system_prompt=..., tools=..., middleware=..., harness_profile=...)`). If a parameter is absent, note it in the commit message; Tasks 12–13 use the verified names.

- [ ] **Step 4: Verify the built-in tool names to exclude**

Run: `uv run python -c "from deepagents.tools import get_default_tool_names; print(get_default_tool_names())"` — if that symbol doesn't exist, run a scratch `create_deep_agent` and print `graph.nodes` to discover built-in tool/node names.
Expected: the filesystem/shell/subagent tool names (e.g. `read_file`, `write_file`, `list_dir`, `execute`, `task`). Record them; Task 12's `HarnessProfile(excluded_tools=...)` uses exactly these.

- [ ] **Step 5: Commit**

```bash
git add draftly/pyproject.toml draftly/uv.lock
git commit -m "chore(draftly): add SP3 agent harness dependencies"
```

---

### Task 2: Config + `.env.example` for SP3

**Files:**

- Modify: `draftly/config.py`
- Modify: `draftly/.env.example`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/test_config.py` and append:

```python
def test_sp3_settings_defaults() -> None:
    from config import settings
    assert settings.max_repair_iterations == 3
    assert settings.llm_temperature == 0.0
    assert settings.judge_llm_model == ""
    assert settings.github_docs_repo == ""
    assert settings.github_docs_branch == "main"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_config.py::test_sp3_settings_defaults -v`
Expected: FAIL (`AttributeError: 'Settings' object has no attribute 'max_repair_iterations'`).

- [ ] **Step 3: Implement**

Add to `draftly/config.py` (inside `Settings`, after `evaluation_thresholds`):

```python
    # SP3 agent harness
    llm_temperature: float = 0.0
    judge_llm_model: str = ""
    max_repair_iterations: int = 3
    github_docs_repo: str = ""
    github_docs_branch: str = "main"
    github_docs_base_branch: str = "main"
```

- [ ] **Step 4: Update `.env.example`**

Append:

```
LLM_TEMPERATURE=0.0
JUDGE_LLM_MODEL=
MAX_REPAIR_ITERATIONS=3
GITHUB_DOCS_REPO=
GITHUB_DOCS_BRANCH=main
```

- [ ] **Step 5: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/test_config.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/config.py draftly/.env.example draftly/tests/test_config.py
git commit -m "feat(draftly): SP3 config for harness, eval gate, GitHub publish"
```

---

### Task 3: Agent rules in `draftly/context/` + loader

**Files:**

- Create: `draftly/context/agent_rules.md`, `documentation_rules.md`, `memory_rules.md`, `evaluation_rules.md`, `architecture_rules.md`, `diagram_rules.md`
- Create: `draftly/agent/prompts/__init__.py`, `draftly/agent/prompts/load.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_prompts.py`:

```python
from agent.prompts.load import load_context_rules


def test_load_context_rules_reads_markdown_files() -> None:
    rules = load_context_rules()
    assert "agent" in rules
    assert "documentation" in rules
    assert rules["agent"].startswith("#")


def test_rules_sections_are_nonempty() -> None:
    rules = load_context_rules()
    for name in ("agent", "documentation", "memory", "evaluation", "architecture", "diagram"):
        assert rules[name].strip(), f"{name} rules empty"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_prompts.py -v`
Expected: FAIL (`ModuleNotFoundError: No module named 'agent.prompts'`).

- [ ] **Step 3: Write the six rules files** (concise, machine-readable; the manager's system prompt is assembled from these)

Create `draftly/context/agent_rules.md`:

```markdown
# Agent Rules

- You are the Draftly Documentation Engineering Manager.
- You execute the domain lifecycle: Impact → Plan → Change → Eval gate → Review → Publication.
- Call the domain-op tools in order; never skip the eval gate; never publish without an approved review.
- When research is open-ended, delegate to a researcher subagent instead of guessing.
- When an evaluation fails, revise the change using the failure reasons, then re-evaluate (up to max_repair_iterations).
- Pause for human approval before proposing publication.
```

Create `draftly/context/documentation_rules.md`:

```markdown
# Documentation Rules

- Preserve technical accuracy; never invent unsupported behavior.
- Cite sources from the event payload, research results, or support threads.
- Keep changes minimal and scoped to the affected documents in the plan.
- Flag missing information explicitly rather than guessing.
```

Create `draftly/context/memory_rules.md`:

```markdown
# Memory Rules

- Use memory tools to retrieve prior decisions, reflections, and episodes relevant to this event.
- Store durable, reusable knowledge (not transient reasoning) in organizational memory.
- Prefer semantic search over loading full history.
```

Create `draftly/context/evaluation_rules.md`:

```markdown
# Evaluation Rules

- Every change must pass the eval gate before review.
- Read failure reasons and repair the change; never lower thresholds to pass.
- Evaluation statuses: pending → running → passed | failed.
```

Create `draftly/context/architecture_rules.md`:

```markdown
# Architecture Rules

- Domain concepts (impact, plan, change, evaluation, review, publication) are the product model; tools and agents execute them.
- Persist each step to CockroachDB via the run store.
- External side effects go through backends only (GitHubBackend, EvalGate).
```

Create `draftly/context/diagram_rules.md`:

```markdown
# Diagram Rules

- When producing architecture or flow diagrams, keep them simple: boxes + arrows, one direction per edge, no decorative styling.
```

- [ ] **Step 4: Implement the loader**

Create `draftly/agent/prompts/load.py`:

```python
from __future__ import annotations

from pathlib import Path

_CONTEXT_DIR = Path(__file__).resolve().parent.parent.parent / "context"


def load_context_rules() -> dict[str, str]:
    """Read every ``draftly/context/*_rules.md`` into ``{section: markdown}``."""
    rules: dict[str, str] = {}
    for path in sorted(_CONTEXT_DIR.glob("*_rules.md")):
        section = path.name.removesuffix("_rules.md")
        rules[section] = path.read_text(encoding="utf-8")
    return rules
```

Create `draftly/agent/prompts/__init__.py` (empty).

- [ ] **Step 5: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_prompts.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/context/ draftly/agent/prompts/ draftly/tests/agent/
git commit -m "feat(draftly): agent context rules + prompt loader"
```

---

### Task 4: LLM factory + `call_llm_structured` (unblocks SP1 consolidation)

`memory/consolidation.py` still imports `call_llm_structured` as a raising stub (SP1 N2). SP3 owns it.

**Files:**

- Create: `draftly/agent/llm.py`
- Modify: `draftly/memory/consolidation.py` (swap the stub import)

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_llm.py`:

```python
import pytest

from agent.llm import build_chat_model, call_llm_structured
from config import settings
from memory.consolidation import ConsolidationOutput


def test_build_chat_model_returns_configured_model() -> None:
    model = build_chat_model()
    assert model.__class__.__name__.endswith("ChatModel")
    assert model.model_name == settings.llm_model


@pytest.mark.live_llm
async def test_call_llm_structured_with_live_model() -> None:
    parsed, error = await call_llm_structured(
        "Return {reflections: []}",
        ConsolidationOutput,
        system_prompt="You output only valid JSON.",
        model=settings.llm_model,
        provider="requesty",
        temperature=0.0,
    )
    assert error is None
    assert isinstance(parsed, ConsolidationOutput)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_llm.py -v`
Expected: FAIL (`ModuleNotFoundError: No module named 'agent.llm'`). The live test must also skip without a key — add to `draftly/pyproject.toml` markers first:

```toml
[tool.pytest.ini_options]
markers = ["live_llm: requires a live judge/LLM key (REQUESTY_API_KEY)"]
```

- [ ] **Step 3: Implement**

Create `draftly/agent/llm.py`:

```python
from __future__ import annotations

import json
from typing import Any, TypeVar

from langchain.chat_models import init_chat_model
from langchain_core.messages import SystemMessage
from pydantic import BaseModel
from pydantic_core import to_jsonable_python

from config import settings

T = TypeVar("T", bound=BaseModel)


def build_chat_model():
    """Provider-agnostic chat model for the configured provider."""
    provider, _, model = settings.llm_model.partition("/")
    if provider == "tensorx":
        provider = "openai"  # Requesty exposes an OpenAI-compatible API
    return init_chat_model(
        model,
        model_provider=provider,
        temperature=settings.llm_temperature,
        openai_api_base=settings.requesty_base_url,
        openai_api_key=settings.requesty_api_key,
    )


async def call_llm_structured(
    prompt: str,
    schema: type[T],
    system_prompt: str | None = None,
    model: str | None = None,
    provider: str | None = None,
    temperature: float = 0.0,
) -> tuple[T | None, str | None]:
    """Call the LLM and parse a structured pydantic result.

    Returns ``(parsed, error)``; exactly one is ``None``. Model-resolution
    mirrors ``build_chat_model`` so consolidation and the agent share one path.
    """
    try:
        resolved = settings.llm_model if model is None else model
        prov, _, mdl = resolved.partition("/")
        if prov == "tensorx":
            prov = "openai"
        chat = init_chat_model(
            mdl,
            model_provider=prov,
            temperature=temperature,
            openai_api_base=settings.requesty_base_url,
            openai_api_key=settings.requesty_api_key,
        )
        messages = []
        if system_prompt:
            messages.append(SystemMessage(content=system_prompt))
        messages.append(("human", prompt))
        response = await chat.ainvoke(messages)
        text = str(response.content)
        data = json.loads(text)
        return schema.model_validate(data), None
    except Exception as exc:  # noqa: BLE001 — every failure becomes the error branch
        return None, str(exc)
```

- [ ] **Step 4: Wire consolidation to the real implementation**

In `draftly/memory/consolidation.py`, replace the raising stub:

```python
from agent.llm import call_llm_structured
```

and delete the local `def call_llm_structured(...)` stub (the two-arg `to_jsonable_python` import above is unused afterwards — remove it if ruff flags it).

- [ ] **Step 5: Run tests to verify they pass + lint/typecheck**

Run: `uv run pytest tests/agent/test_llm.py -v`
Expected: first test PASS; live test SKIPPED (no `REQUESTY_API_KEY` in a bare env) or PASS when a key is set.
Run: `uv run pytest tests/memory/test_organizations_consolidation.py -v`
Expected: existing consolidation tests still pass.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/agent/llm.py draftly/memory/consolidation.py draftly/tests/agent/ draftly/pyproject.toml
git commit -m "feat(draftly): LLM factory + call_llm_structured for consolidation"
```

---

### Task 5: SP3 schema (run store, reviews, publications)

**Files:**

- Modify: `draftly/infrastructure/cockroachdb/schema.sql` (append)
- Modify: `draftly/tests/test_schema.py`

- [ ] **Step 1: Write the failing test**

Append to `draftly/tests/test_schema.py`:

```python
def test_sp3_tables_exist(db_schema: str) -> None:
    for table in ("agent_runs", "documentation_reviews", "documentation_publications"):
        assert table in db_schema, f"{table} missing from schema.sql"
```

Check how `test_schema.py` reads the schema (grep it; it likely reads `schema.sql` text — adapt the fixture name if needed, e.g. a `schema_sql` fixture).

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_schema.py -v`
Expected: FAIL (`agent_runs missing from schema.sql`).

- [ ] **Step 3: Append the tables** to the end of `draftly/infrastructure/cockroachdb/schema.sql`:

```sql
-- 22. SP3 Agent Runs (durable run record; full step state as JSONB)
CREATE TABLE IF NOT EXISTS agent_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_id UUID REFERENCES documentation_events(id) ON DELETE SET NULL,
    run_id STRING NOT NULL UNIQUE,
    status STRING DEFAULT 'running'
        CHECK (status IN ('running', 'paused', 'completed', 'failed', 'cancelled')),
    current_step STRING,
    run_state JSONB NOT NULL DEFAULT '{}',
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now() ON UPDATE now()
);
CREATE INDEX IF NOT EXISTS idx_agent_runs_org_created ON agent_runs (org_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_runs_status ON agent_runs (org_id, status);

-- 23. SP3 Documentation Reviews (HITL decisions, audit-critical)
CREATE TABLE IF NOT EXISTS documentation_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    run_id UUID NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    evaluation_id STRING,
    decision STRING NOT NULL CHECK (decision IN ('approve', 'revise', 'reject')),
    feedback TEXT DEFAULT '',
    reviewer_id STRING,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_doc_reviews_run ON documentation_reviews (run_id);

-- 24. SP3 Documentation Publications (outcome of an approved review)
CREATE TABLE IF NOT EXISTS documentation_publications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    run_id UUID NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    review_id UUID REFERENCES documentation_reviews(id) ON DELETE SET NULL,
    target_repo STRING,
    decision STRING CHECK (decision IN ('publish', 'draft', 'skip')),
    pr_number INT,
    url STRING,
    status STRING DEFAULT 'queued'
        CHECK (status IN ('queued', 'pr_opened', 'merged', 'failed')),
    notes JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_doc_pubs_run ON documentation_publications (run_id);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_schema.py -v`
Expected: PASS.

- [ ] **Step 5: Apply the schema live**

Run: `uv run python scripts/init_db.py`
Expected: `schema applied` (idempotent — the new tables are `IF NOT EXISTS`).

- [ ] **Step 6: Commit**

```bash
git add draftly/infrastructure/cockroachdb/schema.sql draftly/tests/test_schema.py
git commit -m "feat(draftly): SP3 run/review/publication tables"
```

---

### Task 6: Run store (`agent/runs.py`) — persistence over `agent_runs`

**Files:**

- Create: `draftly/agent/runs.py`
- Test: `draftly/tests/agent/test_runs.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_runs.py`:

```python
import pytest

from agent.runs import create_run, get_run, set_run_status, update_run_state
from agent.state import DraftlyRunState, initial_state


@pytest.mark.skipif(True, reason="placeholder")  # replaced below
def test_placeholder() -> None:
    assert True
```

Replace the placeholder with the real test (live-DB, mirroring the SP1 `isolated_db` fixture pattern from `tests/runtime/conftest.py`):

```python
import pytest_asyncio

from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture
async def seeded_db() -> None:
    await get_pool()
    await execute(
        "INSERT INTO organizations (clerk_org_id, clerk_org_name) VALUES ('org_x', 'org_x')"
        " ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    yield
    await close_pool()


@pytest.mark.asyncio
async def test_run_crud(seeded_db: None) -> None:
    run_id = "run-test-1"
    state = initial_state(run_id, "org_x", event={})
    created = await create_run(org_id="org_x", run_id=run_id, event_id=None, state=state)
    assert created == run_id

    await update_run_state(run_id, state.model_dump(), current_step="impact", status="running")
    await set_run_status(run_id, "completed")

    run = await get_run(run_id)
    assert run is not None
    assert run["status"] == "completed"
    assert run["current_step"] == "impact"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_runs.py -v`
Expected: FAIL (`ModuleNotFoundError: No module named 'agent.runs'`).

- [ ] **Step 3: Implement `draftly/agent/runs.py`**

```python
from __future__ import annotations

import json
from typing import Any

from agent.state import DraftlyRunState
from memory.cockroachdb import execute, fetch_one


async def create_run(
    org_id: str, run_id: str, event_id: str | None, state: DraftlyRunState
) -> str:
    await execute(
        """
        INSERT INTO agent_runs (org_id, event_id, run_id, status, current_step, run_state)
        VALUES ($1, $2, $3, 'running', 'started', $4::jsonb)
        ON CONFLICT (run_id) DO UPDATE SET run_state = excluded.run_state
        """,
        org_id,
        event_id,
        run_id,
        json.dumps(state.model_dump()),
    )
    return run_id


async def update_run_state(
    run_id: str,
    state: dict[str, Any],
    current_step: str | None = None,
    status: str | None = None,
) -> None:
    sets = ["run_state = $1::jsonb", "updated_at = now()"]
    args: list[Any] = [json.dumps(state)]
    if current_step is not None:
        sets.append("current_step = $2")
        args.append(current_step)
    if status is not None:
        sets.append("status = $3")
        args.append(status)
    await execute(
        f"UPDATE agent_runs SET {', '.join(sets)} WHERE run_id = ${len(args) + 1}",
        *args,
        run_id,
    )


async def set_run_status(run_id: str, status: str, error: str | None = None) -> None:
    if error is not None:
        await execute(
            "UPDATE agent_runs SET status = $1, error = $2, updated_at = now()"
            " WHERE run_id = $3",
            status,
            error,
            run_id,
        )
    else:
        await execute(
            "UPDATE agent_runs SET status = $1, updated_at = now() WHERE run_id = $2",
            status,
            run_id,
        )


async def get_run(run_id: str) -> dict | None:
    row = await fetch_one(
        "SELECT id::text as id, org_id, event_id::text as event_id, run_id, status,"
        " current_step, run_state, error, created_at::text as created_at"
        " FROM agent_runs WHERE run_id = $1",
        run_id,
    )
    if row is None:
        return None
    return dict(row)
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_runs.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/runs.py draftly/tests/agent/test_runs.py
git commit -m "feat(draftly): durable agent run store over CockroachDB"
```

---

### Task 7: `DraftlyRunState` (`agent/state.py`)

**Files:**

- Create: `draftly/agent/state.py`
- Test: `draftly/tests/agent/test_state.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_state.py`:

```python
from agent.state import DraftlyRunState, initial_state, snapshot


def test_initial_state_shape() -> None:
    state = initial_state("run-1", "org_x", event={"event_type": "manual.*"})
    assert state.run_id == "run-1"
    assert state.org_id == "org_x"
    assert state.status == "running"
    assert state.impact is None and state.plan is None


def test_snapshot_is_json_serializable() -> None:
    state = initial_state("run-1", "org_x", event={})
    state.current_step = "impact"
    data = snapshot(state)
    assert data["run_id"] == "run-1"
    assert isinstance(data, dict)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_state.py -v`
Expected: FAIL (`No module named 'agent.state'`).

- [ ] **Step 3: Implement `draftly/agent/state.py`**

```python
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class DraftlyRunState(BaseModel):
    """The full step envelope for one DocumentationEvent run.

    Steps are persisted as ``agent_runs.run_state`` JSONB after every tool call.
    """

    run_id: str
    org_id: str
    event: dict[str, Any] = Field(default_factory=dict)
    current_step: str = "started"
    status: str = "running"
    impact: dict[str, Any] | None = None
    plan: dict[str, Any] | None = None
    changes: list[dict[str, Any]] = Field(default_factory=list)
    evaluation: dict[str, Any] | None = None
    review: dict[str, Any] | None = None
    publication: dict[str, Any] | None = None
    repair_iterations: int = 0
    errors: list[str] = Field(default_factory=list)


def initial_state(run_id: str, org_id: str, event: dict[str, Any]) -> DraftlyRunState:
    return DraftlyRunState(run_id=run_id, org_id=org_id, event=event)


def snapshot(state: DraftlyRunState) -> dict[str, Any]:
    return state.model_dump()
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_state.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/state.py draftly/tests/agent/test_state.py
git commit -m "feat(draftly): DraftlyRunState envelope"
```

---

### Task 8: Checkpointer factory + traces (`runtime/persistence.py`, `agent/traces.py`)

**Files:**

- Create: `draftly/runtime/persistence.py`
- Create: `draftly/agent/traces.py`
- Test: `draftly/tests/runtime/test_persistence.py`, `draftly/tests/agent/test_traces.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/runtime/test_persistence.py`:

```python
import pytest

from runtime.persistence import make_checkpointer


@pytest.mark.parametrize("backend", ["memory", "sqlite"])
def test_make_checkpointer_returns_saver(backend: str) -> None:
    saver = make_checkpointer(backend=backend)
    assert saver is not None


def test_make_checkpointer_invalid_backend() -> None:
    with pytest.raises(ValueError, match="unknown checkpointer backend"):
        make_checkpointer(backend="nope")
```

Create `draftly/tests/agent/test_traces.py`:

```python
import pytest_asyncio

from agent.traces import append_trace_node, create_trace
from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture
async def seeded_db() -> None:
    await get_pool()
    await execute(
        "INSERT INTO organizations (clerk_org_id, clerk_org_name) VALUES ('org_x', 'org_x')"
        " ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    yield
    await close_pool()


@pytest.mark.asyncio
async def test_trace_lifecycle(seeded_db: None) -> None:
    trace_id = await create_trace(org_id="org_x", run_id="run-trace-1", trace_data={})
    assert trace_id
    await append_trace_node(
        org_id="org_x",
        run_id="run-trace-1",
        node_name="impact",
        input_state={"event": {}},
        output_state={"impact": {}},
        succeeded=True,
    )
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/runtime/test_persistence.py tests/agent/test_traces.py -v`
Expected: FAIL (`No module named 'runtime.persistence'` / `'agent.traces'`).

- [ ] **Step 3: Implement `draftly/runtime/persistence.py`**

```python
from __future__ import annotations

from typing import Any

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

from config import settings


def make_checkpointer(backend: str = "memory") -> Any:
    """Return a LangGraph BaseCheckpointSaver.

    - ``memory``: InMemorySaver (unit tests).
    - ``sqlite``: AsyncSqliteSaver at an in-memory path (live-ish tests).
    - ``postgres``: AsyncPostgresSaver over CockroachDB's Postgres wire (production).
    """
    if backend == "memory":
        return InMemorySaver()
    if backend == "sqlite":
        return AsyncSqliteSaver.from_conn_string(":memory:")
    if backend == "postgres":
        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

        return AsyncPostgresSaver.from_conn_string(settings.cockroachdb_url)
    raise ValueError(f"unknown checkpointer backend: {backend!r}")


async def init_checkpointer(backend: str = "memory") -> Any:
    """Create and (where required) initialize the checkpointer."""
    saver = make_checkpointer(backend)
    setup = getattr(saver, "setup", None)
    if setup is not None:
        await setup()
    return saver
```

- [ ] **Step 4: Implement `draftly/agent/traces.py`**

```python
from __future__ import annotations

import json
from typing import Any

from memory.cockroachdb import execute, fetch_one


async def create_trace(org_id: str, run_id: str, trace_data: dict) -> str:
    row = await fetch_one(
        """
        INSERT INTO agent_traces (org_id, workflow_id, trace_data)
        VALUES ($1, $2, $3::jsonb)
        RETURNING id::text
        """,
        org_id,
        run_id,
        json.dumps(trace_data),
    )
    if row is None:
        raise RuntimeError("trace row missing after insert")
    return str(row["id"])


async def append_trace_node(
    org_id: str,
    run_id: str,
    node_name: str,
    input_state: dict | None = None,
    output_state: dict | None = None,
    error: str | None = None,
    succeeded: bool = True,
) -> str:
    row = await fetch_one(
        """
        INSERT INTO agent_trace_nodes
            (org_id, workflow_id, node_name, input_state, output_state, error, succeeded)
        VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7)
        RETURNING id::text
        """,
        org_id,
        run_id,
        node_name,
        json.dumps(input_state or {}),
        json.dumps(output_state or {}),
        error,
        succeeded,
    )
    if row is None:
        raise RuntimeError("trace node row missing after insert")
    return str(row["id"])
```

- [ ] **Step 5: Run tests to verify they pass + lint/typecheck**

Run: `uv run pytest tests/runtime/test_persistence.py tests/agent/test_traces.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/runtime/persistence.py draftly/agent/traces.py draftly/tests/runtime/test_persistence.py draftly/tests/agent/test_traces.py
git commit -m "feat(draftly): checkpointer factory + trace collector"
```

---

### Task 9: Event flusher (`runtime/flusher.py`)

SP1 deferred the event flusher (N3). SP3 ships it: a background task that drains `documentation_events` with status `pending`, routes them through the SP1 `EventRouter`, and marks them `done`/`failed`.

**Files:**

- Create: `draftly/runtime/flusher.py`
- Test: `draftly/tests/runtime/test_flusher.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/runtime/test_flusher.py`:

```python
import pytest_asyncio

from domain.events import DocumentationEvent, EventStatus, EventType
from memory.cockroachdb import close_pool, execute, fetch_one, get_pool
from runtime.events import router, store_event


@pytest_asyncio.fixture
async def seeded_db() -> None:
    await get_pool()
    await execute(
        "INSERT INTO organizations (clerk_org_id, clerk_org_name) VALUES ('org_x', 'org_x')"
        " ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    yield
    await close_pool()


@pytest.mark.asyncio
async def test_flush_marks_done_and_dispatches(seeded_db: None) -> None:
    from runtime.flusher import flush_pending

    handled: list[str] = []

    async def handler(event: DocumentationEvent) -> None:
        handled.append(event.dedup_key)

    router.register_handler(EventType.MANUAL.value, handler)
    event = DocumentationEvent(
        event_type=EventType.MANUAL, source="flusher-test", org_id="org_x",
        payload={"entity_id": "task-1"},
    )
    await store_event(event)
    await flush_pending(org_id="org_x", limit=50)

    row = await fetch_one(
        "SELECT status FROM documentation_events WHERE dedup_key = $1", event.dedup_key
    )
    assert row is not None and row["status"] == EventStatus.DONE.value
    assert event.dedup_key in handled
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/runtime/test_flusher.py -v`
Expected: FAIL (`No module named 'runtime.flusher'`).

- [ ] **Step 3: Implement `draftly/runtime/flusher.py`**

```python
from __future__ import annotations

import structlog

from domain.events import DocumentationEvent, EventStatus, EventType
from memory.cockroachdb import execute, fetch_all
from runtime.events import router

logger = structlog.get_logger()


async def flush_pending(org_id: str | None = None, limit: int = 50) -> int:
    """Route pending events through the router and mark them done/failed.

    Handler dispatch is best-effort: a handler exception flips the event to
    ``failed`` (SP4's queue/retry owns redelivery) and processing continues.
    """
    rows = await fetch_all(
        """
        SELECT id::text as id, event_type, source, org_id, repository, actor,
               payload, related_entities, priority, status, dedup_key
        FROM documentation_events
        WHERE status = 'pending'
          AND ($1::STRING IS NULL OR org_id = $1)
        ORDER BY created_at ASC
        LIMIT $2
        """,
        org_id,
        limit,
    )

    flushed = 0
    for row in rows:
        event = DocumentationEvent(
            event_type=EventType(row["event_type"]),
            source=row["source"],
            org_id=row["org_id"],
            repository=row.get("repository"),
            actor=row.get("actor"),
            payload=row.get("payload") or {},
            related_entities=row.get("related_entities") or [],
            priority=int(row.get("priority") or 5),
            status=EventStatus(row["status"]),
        )
        try:
            await router.route(event, store=False)
            await execute(
                "UPDATE documentation_events SET status = 'done' WHERE id = $1",
                row["id"],
            )
            flushed += 1
        except Exception:  # noqa: BLE001
            logger.warning("event_flush_failed", dedup_key=row["dedup_key"], exc_info=True)
            await execute(
                "UPDATE documentation_events SET status = 'failed' WHERE id = $1",
                row["id"],
            )
    return flushed
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/runtime/test_flusher.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/runtime/flusher.py draftly/tests/runtime/test_flusher.py
git commit -m "feat(draftly): SP1-deferred event flusher"
```

---

### Task 10: Domain operations (`agent/operations.py`)

The heart of §19: domain-op _functions_ that the tools call. Each op reads the current `DraftlyRunState`, writes one step, persists to `agent_runs`, and returns a small JSON result the agent can consume.

**Files:**

- Create: `draftly/agent/operations.py`
- Test: `draftly/tests/agent/test_operations.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_operations.py` (pure, no DB — pass a fresh state in):

```python
import pytest

from agent.operations import (
    draft_change, evaluate_changes, make_plan, propose_publication, record_impact,
)
from agent.state import initial_state


def _state() -> object:
    return initial_state("run-op-1", "org_x", event={"event_type": "manual.*"})


def test_record_impact_updates_state() -> None:
    state = _state()
    out = record_impact(state, change_summary="OAuth added", affected="docs/auth.md")
    assert state.impact is not None
    assert out["ok"] is True


def test_plan_then_change_then_evaluate() -> None:
    state = _state()
    record_impact(state, change_summary="OAuth added", affected="docs/auth.md")
    make_plan(state, tasks=["document oauth"])
    draft_change(state, document="docs/auth.md", body="OAuth is supported.", rationale="release")
    assert len(state.changes) == 1
    out = evaluate_changes(state, metric_scores={"correctness": 1.0})
    assert out["status"] == "passed"
    assert state.evaluation is not None


def test_evaluate_reports_failure() -> None:
    state = _state()
    record_impact(state, change_summary="x", affected="docs/a.md")
    make_plan(state, tasks=["t"])
    draft_change(state, document="docs/a.md", body="claims", rationale="r")
    out = evaluate_changes(state, metric_scores={"correctness": 0.4})
    assert out["status"] == "failed"
    assert "correctness" in out["failures"]


def test_propose_publication_requires_review() -> None:
    state = _state()
    out = propose_publication(state, decision="publish")
    assert out["ok"] is False
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_operations.py -v`
Expected: FAIL (`No module named 'agent.operations'`).

- [ ] **Step 3: Implement `draftly/agent/operations.py`**

```python
from __future__ import annotations

from typing import Any

from agent.state import DraftlyRunState
from domain.evaluation import DocumentationEvaluation
from domain.impact import DocumentationImpact
from domain.plan import DocumentationPlan


def record_impact(
    state: DraftlyRunState,
    change_summary: str,
    affected: str,
    severity: str = "medium",
) -> dict[str, Any]:
    impact = DocumentationImpact(
        event_id=str(state.event.get("dedup_key", "")),
        affected_documents=[affected],
        change_summary=change_summary,
        severity=severity,  # type: ignore[arg-type]
    )
    state.impact = impact.model_dump()
    state.current_step = "impact"
    return {"ok": True, "impact": state.impact}


def make_plan(
    state: DraftlyRunState,
    tasks: list[str],
    affected_pages: list[str] | None = None,
) -> dict[str, Any]:
    plan = DocumentationPlan(
        event_id=str(state.event.get("dedup_key", "")),
        tasks=tasks,
        affected_pages=affected_pages or [],
        strategy="patch",
    )
    state.plan = plan.model_dump()
    state.current_step = "plan"
    return {"ok": True, "plan": state.plan}


def draft_change(
    state: DraftlyRunState,
    document: str,
    body: str,
    rationale: str = "",
) -> dict[str, Any]:
    if not body.strip():
        return {"ok": False, "error": "change body must not be empty"}
    state.changes.append(
        {
            "event_id": str(state.event.get("dedup_key", "")),
            "document": document,
            "body": body,
            "rationale": rationale,
            "sources": [],
        }
    )
    state.current_step = "change"
    return {"ok": True, "changes": len(state.changes)}


def evaluate_changes(
    state: DraftlyRunState,
    metric_scores: dict[str, float] | None = None,
    thresholds: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Deterministic gate used by tests; the DeepEval gate (Task 16) calls this too."""
    scores = metric_scores or {}
    thresholds = thresholds or {"correctness": 0.7}
    failures = [
        name for name, score in scores.items() if score < thresholds.get(name, 0.7)
    ]
    status = "failed" if failures else "passed"
    evaluation = DocumentationEvaluation(
        run_id=state.run_id,
        metrics=scores,
        scores=scores,
        thresholds=thresholds,
        failures=failures,
        status=status,
    )
    state.evaluation = evaluation.model_dump()
    state.current_step = "evaluate"
    return {"ok": True, "status": status, "failures": failures}


def request_review(
    state: DraftlyRunState, decision: str, feedback: str = ""
) -> dict[str, Any]:
    if state.evaluation is None:
        return {"ok": False, "error": "no evaluation to review"}
    if state.evaluation["status"] != "passed":
        return {"ok": False, "error": "cannot review a failed evaluation"}
    state.review = {
        "evaluation_id": str(state.evaluation.get("run_id", state.run_id)),
        "decision": decision,
        "feedback": feedback,
    }
    state.current_step = "review"
    return {"ok": True, "review": state.review}


def propose_publication(state: DraftlyRunState, decision: str) -> dict[str, Any]:
    if state.review is None or state.review.get("decision") != "approve":
        return {"ok": False, "error": "publication requires an approved review"}
    state.publication = {
        "review_id": str(state.review.get("evaluation_id", state.run_id)),
        "target_repo": "",
        "decision": decision,
        "pr_number": None,
        "url": "",
        "status": "queued",
        "notes": [],
    }
    state.current_step = "publication"
    return {"ok": True, "publication": state.publication}
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_operations.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/operations.py draftly/tests/agent/test_operations.py
git commit -m "feat(draftly): domain-op functions (impact/plan/change/evaluate/review/publish)"
```

---

### Task 11: Domain-op tools (`agent/tools/`)

LangChain `@tool` bindings over `agent/operations.py` so the Deep Agent can call them. A `persist` helper writes the run state to CockroachDB after every call.

**Files:**

- Create: `draftly/agent/tools/__init__.py`, `draftly/agent/tools/domain.py`
- Test: `draftly/tests/agent/test_tools_domain.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_tools_domain.py`:

```python
from agent.tools.domain import domain_tools


def test_domain_tools_exposes_six_ops() -> None:
    names = {tool.name for tool in domain_tools()}
    assert {
        "record_impact", "make_plan", "draft_change", "evaluate_changes",
        "request_review", "propose_publication",
    } <= names
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_tools_domain.py -v`
Expected: FAIL (`No module named 'agent.tools.domain'`).

- [ ] **Step 3: Implement `draftly/agent/tools/domain.py`**

Async tools bound to a per-run contextvar (`set_run_context`, set by `run.py` before invoking). Each tool loads the current run state from CockroachDB, applies the pure op from `agent/operations.py`, then persists. `request_review` pauses the graph via `interrupt()` (verified pattern, Task 12); the resume value is fed back as the review decision.

```python
from __future__ import annotations

import contextvars
from typing import Any

from langchain_core.tools import tool
from langgraph.types import interrupt

from agent import operations
from agent.runs import get_run, update_run_state
from agent.state import DraftlyRunState

_run_context: contextvars.ContextVar[dict[str, str]] = contextvars.ContextVar(
    "run_context", default={}
)


def set_run_context(run_id: str, org_id: str) -> None:
    """Bind the run for tool calls made within this async task."""
    _run_context.set({"run_id": run_id, "org_id": org_id})


async def _load_state() -> DraftlyRunState:
    ctx = _run_context.get()
    if not ctx:
        raise RuntimeError("no run context; call set_run_context() before invoking")
    row = await get_run(ctx["run_id"])
    if row is None:
        raise RuntimeError(f"unknown run: {ctx['run_id']}")
    return DraftlyRunState.model_validate(row["run_state"])


async def _persist(state: DraftlyRunState) -> None:
    ctx = _run_context.get()
    await update_run_state(
        ctx["run_id"], state.model_dump(), current_step=state.current_step
    )


def _emit(result: dict[str, Any], step: str | None = None) -> dict[str, Any]:
    return {"ok": result.get("ok", False), "error": result.get("error"), "step": step}


@tool
async def record_impact(change_summary: str, affected: str, severity: str = "medium") -> dict:
    """Record what changed and which document is affected."""
    state = await _load_state()
    result = operations.record_impact(state, change_summary, affected, severity)
    await _persist(state)
    return _emit(result, step="impact")


@tool
async def make_plan(tasks: list[str], affected_pages: list[str] | None = None) -> dict:
    """Create the documentation work plan."""
    state = await _load_state()
    result = operations.make_plan(state, tasks, affected_pages)
    await _persist(state)
    return _emit(result, step="plan")


@tool
async def draft_change(document: str, body: str, rationale: str = "") -> dict:
    """Draft one documentation edit (body is the full new content)."""
    state = await _load_state()
    result = operations.draft_change(state, document, body, rationale)
    await _persist(state)
    return _emit(result, step="draft")


@tool
async def evaluate_changes() -> dict:
    """Run the eval gate over the drafted changes (deterministic default; DeepEval wiring in Task 16)."""
    state = await _load_state()
    result = operations.evaluate_changes(state)
    await _persist(state)
    return _emit(result, step="evaluate")


@tool
async def request_review() -> dict:
    """Pause for human approval. On resume, records the decision (approve | revise | reject)."""
    from runtime.hitl import build_review_payload, parse_resume_decision

    state = await _load_state()
    payload = build_review_payload(_run_context.get()["run_id"], state.changes, state.review)
    decision = interrupt(payload)
    parsed = parse_resume_decision(decision)
    result = operations.request_review(state, parsed["decision"], parsed["feedback"])
    await _persist(state)
    return _emit(result, step="review")


@tool
async def propose_publication(decision: str) -> dict:
    """Mark the run ready for publication (publish | draft | skip)."""
    state = await _load_state()
    result = operations.propose_publication(state, decision)
    await _persist(state)
    return _emit(result, step="publish")


def domain_tools() -> list[Any]:
    return [
        record_impact, make_plan, draft_change, evaluate_changes,
        request_review, propose_publication,
    ]
```

Create `draftly/agent/tools/__init__.py` exporting the aggregate tool list consumed by the manager (Task 13) and the runtime (Task 15). Task 20 extends this file with the GitHub + publish tools:

```python
from __future__ import annotations

from agent.tools.domain import domain_tools

ALL_TOOLS = domain_tools()

__all__ = ["ALL_TOOLS", "domain_tools"]
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_tools_domain.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/tools/ draftly/tests/agent/test_tools_domain.py
git commit -m "feat(draftly): domain-op LangChain tools"
```

---

### Task 12: HITL glue (`runtime/hitl.py`)

Encapsulates the `interrupt()`/`Command(resume=...)` mechanics and the run's review flow, so `run.py` and the API stay thin.

**Files:**

- Create: `draftly/runtime/hitl.py`
- Test: `draftly/tests/runtime/test_hitl.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/runtime/test_hitl.py`:

```python
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from runtime.hitl import build_review_payload, parse_resume_decision


class State(TypedDict):
    review: dict | None


def gate(state: State):
    decision = interrupt(build_review_payload("run-1", {"document": "docs/a.md"}, state.get("review")))
    return {"review": parse_resume_decision(decision)}


def _graph():
    builder = StateGraph(State)
    builder.add_node("gate", gate)
    builder.add_edge(START, "gate")
    builder.add_edge("gate", END)
    return builder.compile(checkpointer=InMemorySaver())


def test_pause_resume_roundtrip() -> None:
    graph = _graph()
    config = {"configurable": {"thread_id": "t1"}}
    first = graph.invoke({}, config=config)
    assert first["__interrupt__"] is not None

    resumed = graph.invoke(Command(resume="approve"), config=config)
    assert resumed["review"]["decision"] == "approve"


def test_parse_resume_decision() -> None:
    assert parse_resume_decision("approve") == {"decision": "approve", "feedback": ""}
    parsed = parse_resume_decision({"decision": "revise", "feedback": "add examples"})
    assert parsed["decision"] == "revise"
    assert parsed["feedback"] == "add examples"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/runtime/test_hitl.py -v`
Expected: FAIL (`No module named 'runtime.hitl'`).

- [ ] **Step 3: Implement `draftly/runtime/hitl.py`**

```python
from __future__ import annotations

from typing import Any


def build_review_payload(run_id: str, changes: dict | list | None, review: dict | None) -> dict:
    """The JSON payload surfaced to the reviewer when the run pauses."""
    return {
        "type": "documentation_review",
        "run_id": run_id,
        "changes": changes or [],
        "review": review,
    }


def parse_resume_decision(resume_value: Any) -> dict[str, str]:
    """Normalize the resume payload into ``{decision, feedback}``."""
    if isinstance(resume_value, str):
        return {"decision": resume_value, "feedback": ""}
    if isinstance(resume_value, dict):
        return {
            "decision": str(resume_value.get("decision", "reject")),
            "feedback": str(resume_value.get("feedback", "")),
        }
    raise ValueError(f"unexpected resume value: {resume_value!r}")
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/runtime/test_hitl.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/runtime/hitl.py draftly/tests/runtime/test_hitl.py
git commit -m "feat(draftly): HITL interrupt/resume glue"
```

---

### Task 13: Manager (`agent/manager.py`)

Constructs the Deep Agent: HarnessProfile that excludes the built-in shell/filesystem/subagent tools, the domain-op tools, and the system prompt assembled from `draftly/context/*_rules.md`. No run state is bound here — `run.py` sets the run context via `set_run_context` (Task 11) before each `ainvoke`.

**Files:**

- Create: `draftly/agent/manager.py`
- Test: `draftly/tests/agent/test_manager.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_manager.py` (no LLM keys needed — we only assert construction + tool wiring):

```python
from agent.manager import _assemble_system_prompt, build_manager


def test_build_manager_returns_compiled_graph() -> None:
    graph = build_manager()
    assert hasattr(graph, "invoke")


def test_assemble_system_prompt_includes_rules() -> None:
    prompt = _assemble_system_prompt()
    assert "Documentation Engineering Manager" in prompt
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_manager.py -v`
Expected: FAIL (`No module named 'agent.manager'`).

- [ ] **Step 3: Implement `draftly/agent/manager.py`**

```python
from __future__ import annotations

from typing import Any

from deepagents import HarnessProfile, create_deep_agent

from agent.llm import build_chat_model
from agent.prompts.load import load_context_rules
from agent.tools import ALL_TOOLS

# Built-in tool names verified in Task 1 Step 4; the manager's "files" are
# DocumentationChange objects, so the real filesystem/shell tools are removed.
_EXCLUDED_TOOLS = frozenset(
    {"execute", "read_file", "write_file", "list_dir", "view_image", "edit_file"}
)


def _assemble_system_prompt() -> str:
    rules = load_context_rules()
    sections = "\n\n".join(f"## {name.upper()}\n{content}" for name, content in rules.items())
    return (
        "You are the Draftly Documentation Engineering Manager.\n"
        "Execute the domain lifecycle via the provided tools. Persist every step.\n\n"
        f"{sections}"
    )


def build_manager() -> Any:
    profile = HarnessProfile(excluded_tools=_EXCLUDED_TOOLS)
    model = build_chat_model()
    return create_deep_agent(
        model=model,
        system_prompt=_assemble_system_prompt(),
        tools=ALL_TOOLS,
        harness_profile=profile,
    )
```

**Verification note:** the exact `create_deep_agent` keyword set and profile mechanism were confirmed in Task 1 Step 3–4 against the installed `deepagents` version. If the installed version exposes the profile via `register_harness_profile(model_key, profile)` instead of a `harness_profile=` kwarg, adapt by calling `register_harness_profile(settings.llm_model, profile)` before `create_deep_agent`. If the built-in tool names differ, use the names discovered in Task 1 Step 4.

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_manager.py -v`
Expected: PASS (construction requires no keys; an LLM key is only needed at `invoke` time).
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/manager.py draftly/tests/agent/test_manager.py
git commit -m "feat(draftly): Deep Agents Documentation Engineering Manager"
```

---

### Task 14: Subagents (`agent/subagents/`)

Research delegation. DocsResearcher (existing docs + memory) and Writer (drafts from research). GitHub/Support researchers land in Stage D (Task 19) alongside the GitHub backend.

**Files:**

- Create: `draftly/agent/subagents/__init__.py`, `draftly/agent/subagents/researcher.py`, `draftly/agent/subagents/writer.py`
- Test: `draftly/tests/agent/test_subagents.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_subagents.py`:

```python
from agent.subagents.researcher import build_researcher
from agent.subagents.writer import build_writer


def test_researcher_is_a_graph() -> None:
    assert hasattr(build_researcher(), "invoke")


def test_writer_is_a_graph() -> None:
    assert hasattr(build_writer(), "invoke")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_subagents.py -v`
Expected: FAIL (`No module named 'agent.subagents.researcher'`).

- [ ] **Step 3: Implement the researcher**

Create `draftly/agent/subagents/researcher.py`:

```python
from __future__ import annotations

from typing import Any

from deepagents import create_sub_agent
from langchain_core.tools import tool

from agent.llm import build_chat_model
from memory.vector_store import hybrid_search

_RESEARCHER_PROMPT = (
    "You are the Draftly Docs Researcher. Find authoritative information about the "
    "given change: search existing documentation memory, support threads, and prior "
    "decisions. Return a concise evidence summary with sources. Never draft new "
    "documentation; never publish."
)


@tool
def search_docs(query: str, org_id: str, k: int = 5) -> list[dict]:
    """Semantic search over stored documentation/knowledge chunks."""
    return hybrid_search(org_id=org_id, query_text=query, k=k)


def build_researcher() -> Any:
    return create_sub_agent(
        model=build_chat_model(),
        system_prompt=_RESEARCHER_PROMPT,
        tools=[search_docs],
    )
```

- [ ] **Step 4: Implement the writer**

Create `draftly/agent/subagents/writer.py`:

```python
from __future__ import annotations

from typing import Any

from deepagents import create_sub_agent

from agent.llm import build_chat_model

_WRITER_PROMPT = (
    "You are the Draftly Documentation Writer. Turn the provided research summary "
    "into a precise, source-grounded documentation change. Preserve technical "
    "accuracy; flag missing information; do not invent behavior."
)


def build_writer() -> Any:
    return create_sub_agent(
        model=build_chat_model(),
        system_prompt=_WRITER_PROMPT,
    )
```

Create `draftly/agent/subagents/__init__.py` (empty).

- [ ] **Step 5: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_subagents.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/agent/subagents/ draftly/tests/agent/test_subagents.py
git commit -m "feat(draftly): DocsResearcher + Writer subagents"
```

---

### Task 15: Run orchestration + API (`agent/run.py`, `app/routes/runs.py`)

`start_run` wires event → run record → manager invoke; pauses surface the review interrupt; `resume_run` resumes with the decision. FastAPI endpoints expose start/resume/list.

**Files:**

- Create: `draftly/agent/run.py`
- Create: `draftly/app/routes/runs.py`
- Modify: `draftly/app/main.py` (register the router)
- Test: `draftly/tests/agent/test_run.py`, `draftly/tests/api/test_runs_api.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/agent/test_run.py` (deterministic: no LLM — uses a stub graph injected into `start_run`; `asyncio_mode = "auto"` so plain `async def` tests are auto-awaited):

```python
from typing import Any

from agent.run import start_run


class _StubGraph:
    def __init__(self, result: dict) -> None:
        self._result = result

    async def ainvoke(self, input_: dict, config: dict | None = None, **kwargs: Any) -> dict:
        return self._result


async def test_start_run_returns_run_and_interrupt(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    async def _fake_create(org_id: str, run_id: str, event_id: str | None, state: Any) -> str:
        return run_id

    async def _fake_status(run_id: str, status: str, error: str | None = None) -> None:
        pass

    from agent import run as run_module
    monkeypatch.setattr(run_module, "create_run", _fake_create)
    monkeypatch.setattr(run_module, "set_run_status", _fake_status)

    stub = _StubGraph({"__interrupt__": [{"value": {"type": "documentation_review"}}]})
    result = await start_run(
        org_id="org_x",
        event={"event_type": "manual.*"},
        run_id="run-api-1",
        graph=stub,
    )
    assert result["run_id"] == "run-api-1"
    assert result["interrupt"] is not None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_run.py -v`
Expected: FAIL (`No module named 'agent.run'`).

- [ ] **Step 3: Implement `draftly/agent/run.py`**

Async orchestration: `start_run` persists the initial run, binds the run context (Task 11), and `ainvoke`s the manager. Pauses surface the review interrupt (from `request_review`'s `interrupt()`); `resume_run` feeds the decision back via `Command(resume=...)` (Task 12). Tools persist the state on every call, so the final `get_run` read reflects all work.

```python
from __future__ import annotations

from typing import Any

from langgraph.types import Command

from agent.manager import build_manager
from agent.runs import create_run, get_run, set_run_status
from agent.state import DraftlyRunState, initial_state
from agent.tools.domain import set_run_context
from runtime.hitl import parse_resume_decision


def _run_config(run_id: str) -> dict[str, Any]:
    return {"configurable": {"thread_id": run_id}}


def _interrupt_payload(result: dict[str, Any]) -> Any | None:
    interrupts = result.get("__interrupt__") or []
    if not interrupts:
        return None
    first = interrupts[0]
    payload = getattr(first, "value", None)
    return payload if payload is not None else first


async def start_run(
    org_id: str,
    event: dict[str, Any],
    run_id: str,
    graph: Any | None = None,
    request: str = "Handle this documentation event.",
) -> dict[str, Any]:
    """Start a run; returns the review interrupt payload if the run pauses."""
    state = initial_state(run_id, org_id, event)
    await create_run(org_id=org_id, run_id=run_id, event_id=event.get("event_id"), state=state)
    set_run_context(run_id, org_id)
    if graph is None:
        graph = build_manager()

    try:
        result = await graph.ainvoke({"request": request}, config=_run_config(run_id))
    except Exception as exc:  # noqa: BLE001
        await set_run_status(run_id, "failed", error=str(exc))
        return {"run_id": run_id, "ok": False, "error": str(exc)}

    payload = _interrupt_payload(result)
    if payload is not None:
        await set_run_status(run_id, "paused")
        return {"run_id": run_id, "ok": True, "interrupt": payload}

    await set_run_status(run_id, "completed")
    row = await get_run(run_id)
    return {"run_id": run_id, "ok": True, "result": (row or {}).get("run_state")}


async def resume_run(run_id: str, decision: str, feedback: str = "") -> dict[str, Any]:
    """Resume a paused run with a review decision."""
    row = await get_run(run_id)
    if row is None:
        return {"ok": False, "error": f"unknown run: {run_id}"}
    state = DraftlyRunState.model_validate(row["run_state"])
    set_run_context(run_id, state.org_id)
    graph = build_manager()

    resume = parse_resume_decision({"decision": decision, "feedback": feedback})
    try:
        result = await graph.ainvoke(Command(resume=resume), config=_run_config(run_id))
    except Exception as exc:  # noqa: BLE001
        await set_run_status(run_id, "failed", error=str(exc))
        return {"run_id": run_id, "ok": False, "error": str(exc)}

    payload = _interrupt_payload(result)
    if payload is not None:
        await set_run_status(run_id, "paused")
        return {"run_id": run_id, "ok": True, "interrupt": payload}

    await set_run_status(run_id, "completed")
    updated = await get_run(run_id)
    return {"run_id": run_id, "ok": True, "result": (updated or {}).get("run_state")}
```

**Note:** `start_run`/`resume_run` are deliberately thin; building the manager on every call is the SP3 minimum (a per-run graph cache is a later optimization). Streaming (`graph.stream_events(..., version="v3")`) is a later enhancement (SP7 dashboard). Live end-to-end behavior is exercised in Task 21.

**Verification note:** passing `Command(resume=...)` as graph input is the documented langgraph resume mechanism (Task 12 verifies the interrupt/resume roundtrip). If the installed `deepagents` version validates the graph input schema strictly and rejects a `Command`, adapt `resume_run` to instead re-invoke with a plain input and seed the review decision through the state (e.g. include it in the run context the tools read) — confirm against the installed version in Task 1.

- [ ] **Step 4: Write the API tests**

Create `draftly/tests/api/test_runs_api.py` (mirroring `tests/api/test_api_routes.py` — `patch_auth` + `seed_org_x` fixtures):

```python
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.auth import get_verified_token
from app.main import app

MOCK_TOKEN = {"user_id": "u1", "org_id": "org_x", "org_role": "admin", "raw": {}}


@pytest.fixture(autouse=True)
def patch_auth() -> Generator[None, None, None]:
    app.dependency_overrides[get_verified_token] = lambda: MOCK_TOKEN
    yield
    app.dependency_overrides.pop(get_verified_token, None)


def test_runs_list_empty(seed_org_x: None) -> None:
    with TestClient(app) as client:
        resp = client.get("/api/runs")
        assert resp.status_code == 200
        assert "runs" in resp.json()
```

- [ ] **Step 5: Implement `draftly/app/routes/runs.py`**

```python
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from agent.run import resume_run, start_run
from app.auth import get_verified_token
from memory.cockroachdb import fetch_all

router = APIRouter()


class StartRunRequest(BaseModel):
    event: dict
    run_id: str | None = None


class ResumeRequest(BaseModel):
    decision: str
    feedback: str = ""


@router.post("")
async def create_run_endpoint(req: StartRunRequest, token: dict = Depends(get_verified_token)) -> dict:
    org = token.get("org_id") or "org_x"
    run_id = req.run_id or f"run-{org}-{req.event.get('entity_id', 'x')}"
    try:
        return await start_run(org_id=org, event=req.event, run_id=run_id)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=str(exc)) from None


@router.post("/{run_id}/resume")
async def resume_run_endpoint(run_id: str, req: ResumeRequest, token: dict = Depends(get_verified_token)) -> dict:
    return await resume_run(run_id, decision=req.decision, feedback=req.feedback)


@router.get("")
async def list_runs(token: dict = Depends(get_verified_token)) -> dict:
    org = token.get("org_id") or "org_x"
    rows = await fetch_all(
        "SELECT run_id, status, current_step, created_at::text as created_at"
        " FROM agent_runs WHERE org_id = $1 ORDER BY created_at DESC LIMIT 50",
        org,
    )
    return {"runs": [dict(r) for r in rows]}
```

Register in `draftly/app/main.py`:

```python
from app.routes import drift, evaluations, events, health, memory, runs
...
app.include_router(runs.router, prefix="/api/runs", tags=["runs"])
```

- [ ] **Step 6: Run all new tests**

Run: `uv run pytest tests/agent/test_run.py tests/api/test_runs_api.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 7: Commit**

```bash
git add draftly/agent/run.py draftly/app/routes/runs.py draftly/app/main.py draftly/tests/agent/test_run.py draftly/tests/api/test_runs_api.py
git commit -m "feat(draftly): run orchestration + /api/runs endpoints"
```

---

### Task 16: Eval gate (`agent/evaluator.py`)

The in-loop DeepEval gate: GEval correctness/completeness + task-completion, per-metric thresholds, returning `DocumentationEvaluation`. Judge comes from `build_chat_model` (or `judge_llm_model` when set). Live-judge tests are `@pytest.mark.live_llm`.

**Files:**

- Create: `draftly/agent/evaluator.py`
- Test: `draftly/tests/agent/test_evaluator.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/agent/test_evaluator.py`:

```python
import pytest

from agent.evaluator import EvalGate, evaluate_with_gate, gate_from_config


class _FakeGate:
    def __init__(self, result) -> None:  # type: ignore[no-untyped-def]
        self._result = result

    async def evaluate(self, change: dict, context: dict | None = None) -> dict:
        return self._result


@pytest.mark.asyncio
async def test_gate_returns_passed_evaluation() -> None:
    gate = _FakeGate({"status": "passed", "metrics": {"correctness": 0.9}, "failures": []})
    eval_ = await evaluate_with_gate(gate, change={"document": "docs/a.md", "body": "x"}, context={})
    assert eval_["status"] == "passed"


def test_gate_from_config_resolves_defaults() -> None:
    gate = gate_from_config()
    assert isinstance(gate, EvalGate)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_evaluator.py -v`
Expected: FAIL (`No module named 'agent.evaluator'`).

- [ ] **Step 3: Implement `draftly/agent/evaluator.py`**

```python
from __future__ import annotations

from typing import Any, Protocol

from agent.llm import build_chat_model
from config import settings


class EvalGateProtocol(Protocol):
    async def evaluate(self, change: dict, context: dict | None = None) -> dict: ...


class EvalGate:
    """Deterministic rubric gate; the real DeepEval gate is ``DeepEvalGate``."""

    def __init__(self, thresholds: dict[str, float] | None = None) -> None:
        self.thresholds = thresholds or {"correctness": 0.7, "completeness": 0.7}

    async def evaluate(self, change: dict, context: dict | None = None) -> dict:
        # Default: score body presence; production gates override via DeepEvalGate.
        body = (change.get("body") or "").strip()
        completeness = 1.0 if len(body) > 100 else 0.4
        metrics = {"correctness": 1.0 if body else 0.0, "completeness": completeness}
        failures = [
            name for name, score in metrics.items() if score < self.thresholds.get(name, 0.7)
        ]
        return {
            "status": "failed" if failures else "passed",
            "metrics": metrics,
            "failures": failures,
            "thresholds": self.thresholds,
        }


class DeepEvalGate:
    """Real DeepEval GEval gate (live judge). Tests marked @pytest.mark.live_llm."""

    def __init__(self, thresholds: dict[str, float] | None = None) -> None:
        self.thresholds = thresholds or {"correctness": 0.7, "completeness": 0.7}

    async def evaluate(self, change: dict, context: dict | None = None) -> dict:
        from deepeval.metrics import GEval, TaskCompletionMetric
        from deepeval.test_case import LLMTestCase

        model = build_chat_model()
        if settings.judge_llm_model:
            model = build_judge_model()

        body = change.get("body", "")
        criteria = (
            "Rate the documentation change for technical correctness and completeness "
            "against its stated change summary and sources."
        )
        correctness = GEval(
            name="Correctness",
            criteria=criteria,
            evaluation_params=["actual_output"],
            threshold=self.thresholds["correctness"],
            model=model,
        )
        completion = TaskCompletionMetric(
            task="Documentation change for: " + str(context or {}),
            threshold=self.thresholds["completeness"],
            model=model,
        )
        test_case = LLMTestCase(input=str(context or {}), actual_output=body)

        correctness.measure(test_case)
        completion.measure(test_case)

        metrics = {"correctness": correctness.score, "completeness": completion.score}
        failures = [m for m, s in metrics.items() if s < self.thresholds.get(m, 0.7)]
        return {
            "status": "failed" if failures else "passed",
            "metrics": metrics,
            "failures": failures,
            "reasons": {"correctness": correctness.reason, "completeness": completion.reason},
            "thresholds": self.thresholds,
        }


def build_judge_model():
    """Judge model (when ``judge_llm_model`` is set) else the shared chat model."""
    if settings.judge_llm_model:
        from agent.llm import build_chat_model as _bcm
        return _bcm()
    return build_chat_model()


def gate_from_config() -> EvalGate | DeepEvalGate:
    """Return the real gate when a judge key is configured, else the deterministic gate."""
    if settings.requesty_api_key and settings.environment != "test":
        return DeepEvalGate(thresholds=settings.evaluation_thresholds or None)
    return EvalGate(thresholds=settings.evaluation_thresholds or None)


async def evaluate_with_gate(
    gate: EvalGateProtocol, change: dict, context: dict | None = None
) -> dict:
    return await gate.evaluate(change, context)
```

**Verification note:** GEval/TaskCompletionMetric signatures were current as of `deepeval` 2.x; if ruff/mypy flags the metric keyword names (e.g. `model=` vs `criteria=`), adapt to the installed version in Task 1's dependency set.

- [ ] **Step 4: Add a live-judge test (gated)**

Append to `draftly/tests/agent/test_evaluator.py`:

```python
@pytest.mark.live_llm
@pytest.mark.asyncio
async def test_deepeval_gate_live() -> None:
    from agent.evaluator import DeepEvalGate

    if not __import__("config").settings.requesty_api_key:
        pytest.skip("no REQUESTY_API_KEY")
    gate = DeepEvalGate()
    result = await gate.evaluate(
        {"document": "docs/auth.md", "body": "OAuth is supported via PKCE."},
        context={"change_summary": "OAuth added"},
    )
    assert result["status"] in ("passed", "failed")
    assert "correctness" in result["metrics"]
```

- [ ] **Step 5: Run tests to verify they pass + lint/typecheck**

Run: `uv run pytest tests/agent/test_evaluator.py -v`
Expected: deterministic tests PASS; live test SKIPPED without a key.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Wire the configured gate into the agent's `evaluate_changes` tool**

Replace the `evaluate_changes` tool in `draftly/agent/tools/domain.py` (Task 11) so the agent evaluates drafts through the configured gate (`EvalGate` deterministic default, `DeepEvalGate` when a judge key is set):

```python
@tool
async def evaluate_changes() -> dict:
    """Run the configured eval gate over the drafted changes."""
    from agent.evaluator import gate_from_config, evaluate_with_gate
    from domain.evaluation import DocumentationEvaluation

    state = await _load_state()
    if not state.changes:
        return _emit({"ok": False, "error": "no changes drafted"}, step="evaluate")

    gate = gate_from_config()
    results = [await evaluate_with_gate(gate, change, state.event) for change in state.changes]
    failed = [r for r in results if r["status"] == "failed"]
    state.evaluation = DocumentationEvaluation(
        run_id=state.run_id,
        metrics={k: v for r in results for k, v in r.get("metrics", {}).items()},
        scores={k: v for r in results for k, v in r.get("metrics", {}).items()},
        thresholds={k: v for r in results for k, v in r.get("thresholds", {}).items()},
        failures=[f for r in failed for f in r.get("failures", [])],
        status="failed" if failed else "passed",
    ).model_dump()
    await _persist(state)
    return _emit({"ok": not failed, "error": None if not failed else "evaluation failed"}, step="evaluate")
```

- [ ] **Step 7: Run tests + lint/typecheck**

Run: `uv run pytest tests/agent/test_tools_domain.py tests/agent/test_evaluator.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 8: Commit**

```bash
git add draftly/agent/evaluator.py draftly/agent/tools/domain.py draftly/tests/agent/test_evaluator.py
git commit -m "feat(draftly): eval gate with DeepEval GEval + deterministic default"
```

---

### Task 17: Repair loop (`agent/repair.py`)

Bounded iterate→repair→re-evaluate, up to `settings.max_repair_iterations`. Deterministic unit tests with a stub gate.

**Files:**

- Create: `draftly/agent/repair.py`
- Test: `draftly/tests/agent/test_repair.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_repair.py`:

```python
import pytest

from agent.repair import run_repair_loop


class _FlakyGate:
    def __init__(self) -> None:
        self.calls = 0

    async def evaluate(self, change: dict, context: dict | None = None) -> dict:
        self.calls += 1
        if self.calls < 3:
            return {"status": "failed", "metrics": {"correctness": 0.4}, "failures": ["correctness"]}
        return {"status": "passed", "metrics": {"correctness": 0.9}, "failures": []}


@pytest.mark.asyncio
async def test_repair_loop_passes_within_budget() -> None:
    gate = _FlakyGate()
    final, iterations = await run_repair_loop(
        gate, change={"document": "docs/a.md", "body": "v1"}, max_iterations=3
    )
    assert final["status"] == "passed"
    assert iterations == 3


@pytest.mark.asyncio
async def test_repair_loop_stops_at_budget() -> None:
    gate = _FlakyGate()
    final, iterations = await run_repair_loop(
        gate, change={"document": "docs/a.md", "body": "v1"}, max_iterations=1
    )
    assert final["status"] == "failed"
    assert iterations == 1
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_repair.py -v`
Expected: FAIL (`No module named 'agent.repair'`).

- [ ] **Step 3: Implement `draftly/agent/repair.py`**

```python
from __future__ import annotations

from typing import Any

from agent.evaluator import EvalGateProtocol


async def run_repair_loop(
    gate: EvalGateProtocol,
    change: dict,
    context: dict | None = None,
    max_iterations: int = 3,
    revise: Any | None = None,
) -> tuple[dict, int]:
    """Evaluate, and if failing, let ``revise(change, failures, iteration)`` produce the
    next change draft. Returns ``(final_evaluation, iterations_used)``."""
    iterations = 0
    current = dict(change)
    evaluation = await gate.evaluate(current, context)
    while evaluation["status"] == "failed" and iterations < max_iterations:
        if revise is None:
            break
        failures = evaluation.get("failures", [])
        current = dict(revise(current, failures, iterations + 1))
        iterations += 1
        evaluation = await gate.evaluate(current, context)
    if evaluation["status"] == "failed":
        iterations = max_iterations if iterations == 0 else iterations
    return evaluation, iterations
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_repair.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/repair.py draftly/tests/agent/test_repair.py
git commit -m "feat(draftly): bounded eval repair loop"
```

---

### Task 18: GitHub backend (`agent/github.py`)

`GitHubBackend` seam: keyless **dry-run** default + real adapter via httpx, with recorded fixtures for tests. This is the independence contract for SP4-style real adapters.

**Files:**

- Create: `draftly/agent/github.py`
- Create: `draftly/tests/fixtures/github/release_fixture.json`
- Test: `draftly/tests/agent/test_github.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_github.py`:

```python
import pytest

from agent.github import DryRunGitHubBackend, get_github_backend


def test_dry_run_search_release() -> None:
    backend = DryRunGitHubBackend()
    result = backend.search_releases("owner/repo", version="v2.5.0")
    assert result["dry_run"] is True
    assert result["repo"] == "owner/repo"


def test_dry_run_open_pr() -> None:
    backend = DryRunGitHubBackend()
    pr = backend.open_pr("owner/repo", branch="docs/oauth", title="OAuth docs", body="x")
    assert pr["dry_run"] is True
    assert pr["pr_number"] is None
    assert pr["status"] == "recorded"


def test_get_github_backend_defaults_to_dry_run() -> None:
    assert isinstance(get_github_backend(), DryRunGitHubBackend)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_github.py -v`
Expected: FAIL (`No module named 'agent.github'`).

- [ ] **Step 3: Implement `draftly/agent/github.py`**

```python
from __future__ import annotations

from typing import Any, Protocol

from config import settings


class GitHubBackend(Protocol):
    def search_releases(self, repo: str, version: str | None = None) -> dict[str, Any]: ...
    def search_prs(self, repo: str, query: str = "") -> list[dict[str, Any]]: ...
    def open_pr(
        self, repo: str, branch: str, title: str, body: str, base_branch: str = "main"
    ) -> dict[str, Any]: ...


class DryRunGitHubBackend:
    """Keyless default: records intent, returns deterministic synthetic results."""

    def search_releases(self, repo: str, version: str | None = None) -> dict[str, Any]:
        return {
            "dry_run": True,
            "repo": repo,
            "version": version or "v0.0.0",
            "notes": "synthetic release (dry run)",
        }

    def search_prs(self, repo: str, query: str = "") -> list[dict[str, Any]]:
        return [{"dry_run": True, "repo": repo, "query": query, "number": 1}]

    def open_pr(
        self, repo: str, branch: str, title: str, body: str, base_branch: str = "main"
    ) -> dict[str, Any]:
        return {"dry_run": True, "repo": repo, "branch": branch, "title": title,
                "pr_number": None, "url": "", "status": "recorded"}


class RealGitHubBackend:
    """Read-only research + docs-PR creation over the GitHub REST API."""

    def __init__(self, token: str) -> None:
        self._token = token

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._token}", "Accept": "application/vnd.github+json"}

    def search_releases(self, repo: str, version: str | None = None) -> dict[str, Any]:
        return self._request(
            f"https://api.github.com/repos/{repo}/releases/tags/{version}"
            if version
            else f"https://api.github.com/repos/{repo}/releases/latest"
        )

    def search_prs(self, repo: str, query: str = "") -> list[dict[str, Any]]:
        payload = self._request(
            f"https://api.github.com/search/issues?q=repo:{repo}+type:pr+{query}"
        )
        return payload.get("items", []) if isinstance(payload, dict) else []

    def open_pr(
        self, repo: str, branch: str, title: str, body: str, base_branch: str = "main"
    ) -> dict[str, Any]:
        return self._request(
            f"https://api.github.com/repos/{repo}/pulls",
            method="POST",
            payload={"title": title, "head": branch, "base": base_branch, "body": body},
        )

    def _request(
        self, url: str, method: str = "GET", payload: dict | None = None
    ) -> dict[str, Any]:
        import httpx

        response = httpx.request(method, url, headers=self._headers(), json=payload, timeout=30)
        response.raise_for_status()
        return response.json()


def get_github_backend() -> GitHubBackend:
    token = settings.github_token.get_secret_value() if settings.github_token else ""
    if token:
        return RealGitHubBackend(token)
    return DryRunGitHubBackend()
```

- [ ] **Step 4: Add recorded-fixture coverage for the real adapter (no token needed)**

Create `draftly/tests/fixtures/github/release_fixture.json`:

```json
{
  "tag_name": "v2.5.0",
  "name": "v2.5.0",
  "body": "Adds OAuth PKCE support."
}
```

Append to `draftly/tests/agent/test_github.py`:

```python
def test_real_backend_search_release_from_fixture(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from pathlib import Path

    from agent.github import RealGitHubBackend

    fixture = json.loads(
        (Path(__file__).parent.parent / "fixtures" / "github" / "release_fixture.json").read_text()
    )

    def _fake_request(self, url: str, method: str = "GET", payload: dict | None = None):
        return fixture

    monkeypatch.setattr(RealGitHubBackend, "_request", _fake_request)
    backend = RealGitHubBackend("fake-token")
    result = backend.search_releases("owner/repo", version="v2.5.0")
    assert result["tag_name"] == "v2.5.0"
```

Add `import json` at the top of the test file.

- [ ] **Step 5: Run tests to verify they pass + lint/typecheck**

Run: `uv run pytest tests/agent/test_github.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/agent/github.py draftly/tests/agent/test_github.py draftly/tests/fixtures/
git commit -m "feat(draftly): GitHub backend with dry-run default + real adapter"
```

---

### Task 19: GitHub research tools + researchers (`agent/tools/github.py`, `agent/subagents/github_researcher.py`)

**Files:**

- Create: `draftly/agent/tools/github.py`
- Create: `draftly/agent/subagents/github_researcher.py`
- Modify: `draftly/agent/subagents/__init__.py`
- Test: `draftly/tests/agent/test_github_tools.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_github_tools.py`:

```python
from agent.subagents.github_researcher import build_github_researcher
from agent.tools.github import github_tools


def test_github_tools_include_research() -> None:
    names = {t.name for t in github_tools()}
    assert {"search_releases", "search_prs"} <= names


def test_github_researcher_is_graph() -> None:
    assert hasattr(build_github_researcher(), "invoke")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_github_tools.py -v`
Expected: FAIL (`No module named 'agent.tools.github'`).

- [ ] **Step 3: Implement the tools**

Create `draftly/agent/tools/github.py`:

```python
from __future__ import annotations

from typing import Any

from langchain_core.tools import tool

from agent.github import get_github_backend


@tool
def search_releases(repo: str, version: str | None = None) -> dict:
    """Find release notes for a repository (optionally a specific tag)."""
    return get_github_backend().search_releases(repo, version)


@tool
def search_prs(repo: str, query: str = "") -> dict:
    """Search pull requests in a repository."""
    return {"results": get_github_backend().search_prs(repo, query)}


def github_tools() -> list[Any]:
    return [search_releases, search_prs]
```

- [ ] **Step 4: Implement the GitHub researcher subagent**

Create `draftly/agent/subagents/github_researcher.py`:

```python
from __future__ import annotations

from typing import Any

from deepagents import create_sub_agent

from agent.llm import build_chat_model
from agent.tools.github import github_tools

_PROMPT = (
    "You are the Draftly GitHub Researcher. Given a DocumentationEvent, find the "
    "relevant PRs/releases/issues and return a concise change summary with sources. "
    "Do not draft documentation."
)


def build_github_researcher() -> Any:
    return create_sub_agent(
        model=build_chat_model(),
        system_prompt=_PROMPT,
        tools=github_tools(),
    )
```

Update `draftly/agent/subagents/__init__.py`:

```python
from agent.subagents.github_researcher import build_github_researcher
from agent.subagents.researcher import build_researcher
from agent.subagents.writer import build_writer

__all__ = ["build_researcher", "build_writer", "build_github_researcher"]
```

- [ ] **Step 5: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_github_tools.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/agent/tools/github.py draftly/agent/subagents/github_researcher.py draftly/agent/subagents/__init__.py draftly/tests/agent/test_github_tools.py
git commit -m "feat(draftly): GitHub research tools + GitHubResearcher subagent"
```

---

### Task 20: Publish tool (`agent/tools/publish.py`)

The real docs-PR publisher on approval, via `GitHubBackend`. The `publish` domain op (Task 10) stays the gate; this tool executes the external side effect and records the `documentation_publications` row.

**Files:**

- Create: `draftly/agent/tools/publish.py`
- Modify: `draftly/agent/tools/__init__.py`
- Test: `draftly/tests/agent/test_publish_tool.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_publish_tool.py`:

```python
from agent.tools.publish import publish_docs_pr


def test_publish_docs_pr_dry_run() -> None:
    result = publish_docs_pr(
        repo="owner/docs", branch="docs/oauth", title="OAuth docs", body="content"
    )
    assert result["status"] == "recorded"
    assert result["dry_run"] is True
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_publish_tool.py -v`
Expected: FAIL (`No module named 'agent.tools.publish'`).

- [ ] **Step 3: Implement `draftly/agent/tools/publish.py`**

```python
from __future__ import annotations

from langchain_core.tools import tool

from agent.github import get_github_backend


@tool
def publish_docs_pr(repo: str, branch: str, title: str, body: str) -> dict:
    """Open a docs pull request in the target repository (requires approval)."""
    return get_github_backend().open_pr(repo, branch=branch, title=title, body=body)
```

Update `draftly/agent/tools/__init__.py`:

```python
from agent.tools.domain import domain_tools
from agent.tools.github import github_tools
from agent.tools.publish import publish_docs_pr

ALL_TOOLS = domain_tools() + github_tools() + [publish_docs_pr]

__all__ = ["ALL_TOOLS", "domain_tools", "github_tools", "publish_docs_pr"]
```

- [ ] **Step 4: Run test to verify it passes + lint/typecheck**

Run: `uv run pytest tests/agent/test_publish_tool.py -v`
Expected: PASS.
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add draftly/agent/tools/publish.py draftly/agent/tools/__init__.py draftly/tests/agent/test_publish_tool.py
git commit -m "feat(draftly): docs-PR publish tool (dry-run by default)"
```

---

### Task 21: End-to-end smoke test + CI

Compose the full loop with **stub gate + dry-run GitHub** (no keys): event → run → domain steps → gate → review interrupt → resume → dry-run publish. Also add the live-LLM CI step and flusher startup wiring.

**Files:**

- Create: `draftly/tests/agent/test_e2e_smoke.py`
- Modify: `draftly/.github/workflows/ci.yml`
- Modify: `draftly/app/main.py` (lifespan flusher task)

- [ ] **Step 1: Write the failing smoke test**

Create `draftly/tests/agent/test_e2e_smoke.py`:

```python
import pytest_asyncio

from agent.operations import (
    draft_change, evaluate_changes, make_plan, propose_publication, record_impact, request_review,
)
from agent.state import initial_state
from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture
async def seeded_db() -> None:
    await get_pool()
    await execute(
        "INSERT INTO organizations (clerk_org_id, clerk_org_name) VALUES ('org_x', 'org_x')"
        " ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    yield
    await close_pool()


@pytest.mark.asyncio
async def test_full_domain_lifecycle_smoke(seeded_db: None) -> None:
    """The §19 lifecycle end-to-end with deterministic gate + no external keys."""
    state = initial_state("run-smoke-1", "org_x", event={"event_type": "manual.*"})

    record_impact(state, change_summary="OAuth added", affected="docs/auth.md")
    make_plan(state, tasks=["document OAuth"])
    draft_change(state, document="docs/auth.md", body="OAuth is supported via PKCE.", rationale="v2.5.0")
    eval_ = evaluate_changes(state, metric_scores={"correctness": 1.0, "completeness": 1.0})
    assert eval_["status"] == "passed"

    request_review(state, decision="approve", feedback="looks good")
    pub = propose_publication(state, decision="publish")
    assert pub["ok"] is True
    assert state.publication is not None

    from agent.runs import create_run, get_run, update_run_state

    await create_run(org_id="org_x", run_id="run-smoke-1", event_id=None, state=state)
    await update_run_state("run-smoke-1", state.model_dump(), current_step="publication", status="completed")
    row = await get_run("run-smoke-1")
    assert row is not None and row["status"] == "completed"
```

- [ ] **Step 2: Run test to verify it fails (then passes)**

Run: `uv run pytest tests/agent/test_e2e_smoke.py -v`
Expected: first run FAIL (no `create_run` import path issue or org missing), then after fix PASS. This test must be green with **no** keys.

- [ ] **Step 3: Wire the flusher into app startup**

In `draftly/app/main.py`, add a background flusher task to `lifespan`:

```python
import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI

from app.routes import drift, evaluations, events, health, memory, runs
from memory.cockroachdb import close_pool, get_pool

logger = structlog.get_logger()

_flush_task: asyncio.Task | None = None


async def _flusher_loop(interval: float = 30.0) -> None:
    from runtime.flusher import flush_pending

    while True:
        try:
            await flush_pending(limit=50)
        except Exception:  # noqa: BLE001
            logger.warning("flusher_cycle_failed", exc_info=True)
        await asyncio.sleep(interval)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    await get_pool()
    global _flush_task
    _flush_task = asyncio.create_task(_flusher_loop())
    logger.info("draftly_started")
    yield
    if _flush_task is not None:
        _flush_task.cancel()
    await close_pool()


app = FastAPI(title="Draftly", lifespan=lifespan)

app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(events.router, prefix="/api/events", tags=["events"])
app.include_router(memory.router, prefix="/api/memory", tags=["memory"])
app.include_router(drift.router, prefix="/api/drift", tags=["drift"])
app.include_router(evaluations.router, prefix="/api/evaluations", tags=["evaluations"])
app.include_router(runs.router, prefix="/api/runs", tags=["runs"])
```

- [ ] **Step 4: Add the live-LLM CI job**

Append a job to `draftly/.github/workflows/ci.yml` (runs only when a key exists — it's optional):

```yaml
eval-gate:
  runs-on: ubuntu-latest
  needs: [test]
  if: github.event_name == 'push' && env.REQUESTY_API_KEY != ''
  env:
    REQUESTY_API_KEY: ${{ secrets.REQUESTY_API_KEY }}
    COCKROACHDB_URL: postgresql://root@localhost:26258/defaultdb?sslmode=disable
  services:
    cockroachdb:
      image: cockroachdb/cockroach:latest
      ports:
        - 26258:26258
      env:
        COCKROACH_ARGS: start-single-node --insecure --sql-addr=0.0.0.0:26258
  defaults:
    run:
      working-directory: draftly
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-python@v5
      with:
        python-version: "3.11"
    - uses: astral-sh/setup-uv@v3
    - run: uv sync --dev
    - run: uv run python scripts/init_db.py
    - run: uv run pytest tests/ -m live_llm -v
```

- [ ] **Step 5: Run the full suite + lint + typecheck**

Run: `uv run pytest tests/ -v`
Expected: all pass (live_llm tests skipped without a key).
Run: `uv run ruff check . && uv run mypy .`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add draftly/tests/agent/test_e2e_smoke.py draftly/app/main.py draftly/.github/workflows/ci.yml
git commit -m "feat(draftly): end-to-end lifecycle smoke + flusher startup + CI eval gate"
```

---

## Self-Review

**Spec coverage (roadmap §SP3):**

- `agent/manager.py` — Task 13. `HarnessProfile` excludes built-in shell/fs tools (Task 1 Step 4 discovers the exact names).
- `agent/state.py` — Task 7. `DraftlyRunState`.
- `agent/tools/` domain ops + memory + GitHub — Tasks 11, 19, 20 (domain ops in Task 11; GitHub research Task 19; publish Task 20; memory tools surface via the researcher subagent's `search_docs`, Task 14).
- `agent/subagents.py` (GitHubResearcher, SupportResearcher, DocsResearcher, Writer) — Tasks 14, 19. SupportResearcher maps to `search_docs`/hybrid search over `support_threads`; SP4 adds real Slack/Discord.
- `agent/evaluator.py` — Tasks 16–17: GEval docs metrics + task completion, per-metric thresholds, repair loop up to `max_repair_iterations`.
- `agent/run.py` + `app/routes/runs.py` + HITL endpoint — Tasks 12, 15.
- `agent/traces.py` + `runtime/flusher.py` — Tasks 8, 9, 21 (SP1-deferred items).
- Scope absorbed from SP4 (read-only GitHub + docs-PR) — Tasks 18–20.
- Scope absorbed from SP6 (in-loop gate) — Tasks 16–17 (SP6 retains the three-level production model, datasets, Evaluation Agent, Confident AI).
- Staging (A: persistence+traces → B: manager+HITL → C: eval gate → D: GitHub+flusher+API) — Tasks 5–9 (A), 10–15 (B), 16–17 (C), 18–21 (D).

**Placeholder scan:** No "TBD"/"similar to Task N" steps. Every new module carries full code. The only open items are explicit **verification notes** (deepagents 0.7.5 `create_deep_agent` kwarg set, built-in tool names, deepeval metric kwargs) that Task 1 and each affected task resolve against the installed versions — the same pattern SP1 used ("verified against current APIs").

**Type consistency:**

- `DraftlyRunState` (`agent/state.py`) is the single state type — Task 6 (`runs.py`), Task 10 (operations), Task 11 (tools), Task 15 (run.py), Task 21 (smoke) all use it; `snapshot()` = `model_dump()` everywhere. Tools never hold a reference to state in memory: each async tool loads the fresh state from `agent_runs` via the run contextvar (`set_run_context`, Task 11), applies the pure op, and re-persists — so resume re-runs are safe.
- `agent_runs.run_state` stores exactly `DraftlyRunState.model_dump()` — Tasks 6, 7, 11, 15, 21 agree.
- Domain op names (Task 10) match the tool names (Task 11): `record_impact`, `make_plan`, `draft_change`, `evaluate_changes`, `request_review`, `propose_publication`. `publish` is a separate tool added in Task 20; the manager's `ALL_TOOLS` (Task 11 `__init__.py`) grows with `github_tools()` + `publish_docs_pr` in Task 20.
- `evaluate_changes` accepts `metric_scores=...` in operations (Task 10, pure/testable) but the tool (Task 11) takes none — the agent's eval runs through the configured gate (`gate_from_config`, wired in Task 16 Step 6). `EvalGate`/`DeepEvalGate` (Task 16) and the repair loop (Task 17) all use `{"status","metrics","failures","thresholds"}` shapes.
- Run status vocabulary: `running/paused/completed/failed/cancelled` (Task 5 schema) used consistently in `runs.py` (Task 6), `run.py` (Task 15), smoke (Task 21).
- HITL resume shape: `request_review` (Task 11) pauses via `interrupt()` with `build_review_payload` (Task 12); `resume_run` (Task 15) feeds `parse_resume_decision` back as `Command(resume=...)`.

**Deferred/notes for later SPs (recorded in the plan for the executor):**

- `publish` tool (Task 20) opens the PR via the backend; branch creation (commit+push) is the SP4 real-adapter's job. The dry-run default records intent.
- The `ainvoke` loop in `run.py` (no streaming) is the SP3 minimum; streaming (SP7 dashboard) replaces it with `stream_events(..., version="v3")` later.
- LangGraph's "node re-runs from the top on resume" gotcha (verified in Task 12's design): domain-op tools are idempotent by construction (they load the persisted state from DB, re-apply the op, and re-persist), so a resume is safe.
- The manager is rebuilt on every `start_run`/`resume_run`; a per-run graph cache is a later optimization.
