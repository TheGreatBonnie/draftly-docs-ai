# Draftly Foundation (SP1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the `draftly/` package — config, CockroachDB schema/migrations, seven-domain memory layer, domain-object model, normalized event router, and FastAPI shell — as the foundation for SP2–SP8.

**Architecture:** Greenfield build in `draftly/` (already a uv project scaffold) with a flat module layout (`app/`, `domain/`, `memory/`, `runtime/`, `infrastructure/`). Business logic is pure pydantic domain objects executed by an event router; persistence is CockroachDB via asyncpg. Mature, tested modules are **ported from `agent/`** with mechanical import rewrites — never re-derived. Spec: `../specs/2026-08-10-draftly-foundation-design.md`.

**Tech Stack:** Python 3.11, uv, FastAPI, pydantic v2 + pydantic-settings, asyncpg, structlog, pytest (asyncio mode auto), ruff, mypy, CockroachDB (live integration tests), langchain-cockroachdb + langchain-openai (vector memory only).

**Import-rewrite map (applies to every ported file):**

| `agent/` import | `draftly/` import |
|---|---|
| `from src.config import settings` | `from config import settings` |
| `from src.database import get_pool, fetch_all, fetch_one, execute, fetch_val, transaction, execute_conn, fetch_one_conn` | `from memory.cockroachdb import ...` (same names) |
| `from src.memory.vector_store import store_embedding` | `from memory.vector_store import store_embedding` |
| `from src.memory.chunking import chunk_text` | `from memory.chunking import chunk_text` |
| `from src.memory.reflections import ...` | `from memory.reflections import ...` |
| `from src.memory.consolidation import ...` | `from memory.consolidation import ...` |
| `from src.integrations.llm import call_llm_structured` (consolidation only) | replace with local stub (Task 13) |

All commands run from `draftly/` (the project root for the new package). **Local dev targets CockroachDB Cloud via `draftly/.env`** (`COCKROACHDB_URL`, `sslmode=verify-full`) — `config.py` loads it automatically, so tests hit the cloud cluster when run from `draftly/`. The `cockroachdb_url` default (`postgresql://root@localhost:26257/defaultdb?sslmode=disable`) is only a fallback for a bare environment. **CI overrides with `COCKROACHDB_URL`** (env var beats `.env`, which is absent in CI) pointing at an ephemeral local container.

---

### Task 1: Scaffold and dependencies

**Files:**
- Rewrite: `draftly/pyproject.toml`
- Create: `draftly/.gitignore`
- Generated: `draftly/uv.lock`

- [ ] **Step 1: Write the `pyproject.toml`**

```toml
[project]
name = "draftly"
version = "0.1.0"
description = "Autonomous documentation engineering platform"
readme = "README.md"
requires-python = ">=3.11"
dependencies = [
    "fastapi>=0.115.0",
    "uvicorn[standard]>=0.30.0",
    "pydantic>=2.9.0",
    "pydantic-settings>=2.6.0",
    "asyncpg>=0.30.0",
    "structlog>=24.4.0",
    "python-dotenv>=1.0.0",
    "langchain-cockroachdb>=2.0.0",
    "langchain-openai>=1.3.5",
    "sqlalchemy>=2.0.0",
]

[dependency-groups]
dev = [
    "pytest>=8.3.0",
    "pytest-asyncio>=0.24.0",
    "ruff>=0.8.0",
    "mypy>=1.13.0",
    "httpx>=0.27.0",
    "PyJWT>=2.10.0",
]

[tool.pytest.ini_options]
asyncio_mode = "auto"
pythonpath = ["."]
testpaths = ["tests"]

[tool.ruff]
line-length = 100
target-version = "py311"

[tool.ruff.lint]
select = ["E", "F", "I", "N", "W", "UP", "B", "SIM"]
ignore = ["B008"]

[tool.mypy]
python_version = "3.11"
plugins = ["pydantic.mypy"]
ignore_missing_imports = true
```

- [ ] **Step 2: Create `.gitignore`**

```
.env
__pycache__/
*.pyc
.venv/
.pytest_cache/
.mypy_cache/
.ruff_cache/
```

- [ ] **Step 3: Install deps and generate the lockfile**

Run: `uv lock && uv sync --dev` (from `draftly/`)
Expected: `uv.lock` created, `.venv/` populated.

- [ ] **Step 4: Commit**

```bash
git add draftly/pyproject.toml draftly/.gitignore draftly/uv.lock
git commit -m "chore(draftly): scaffold SP1 dependencies"
```

---

### Task 2: Config module

**Files:**
- Create: `draftly/config.py`
- Create: `draftly/.env.example`
- Test: `draftly/tests/test_config.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/test_config.py`:

```python
import pytest

from config import Settings


def test_defaults() -> None:
    s = Settings()
    assert s.cockroachdb_url.startswith("postgresql://")
    assert s.environment == "development"
    assert s.uvicorn_port == 8000


def test_env_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("UVICORN_PORT", "9999")
    monkeypatch.setenv("ENVIRONMENT", "staging")
    s = Settings()
    assert s.uvicorn_port == 9999
    assert s.environment == "staging"


def test_unknown_env_ignored(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SOME_RANDOM_VAR", "x")
    Settings()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_config.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'config'`

- [ ] **Step 3: Write `draftly/config.py`**

Ported and trimmed from `agent/src/config.py` (drops hill-climbing/graph knobs; keeps SP1 surface + placeholders):

```python
from __future__ import annotations

from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # CockroachDB
    cockroachdb_url: str = "postgresql://root@localhost:26257/defaultdb?sslmode=disable"

    # LLM providers (embedding used by vector memory; chat providers land in SP3+)
    requesty_api_key: str = ""
    requesty_base_url: str = "https://api.requesty.ai/v1"
    llm_model: str = "tensorx/deepseek-v4-flash"
    embedding_model: str = "azure/openai/text-embedding-3-large@francecentral"
    nvidia_api_key: SecretStr = SecretStr("")

    # Slack / Discord / GitHub (integration handlers land in SP4)
    slack_bot_token: SecretStr = SecretStr("")
    slack_signing_secret: SecretStr = SecretStr("")
    slack_app_token: SecretStr = SecretStr("")
    discord_bot_token: SecretStr = SecretStr("")
    discord_public_key: SecretStr = SecretStr("")
    github_token: SecretStr = SecretStr("")
    github_webhook_secret: SecretStr = SecretStr("")
    github_app_id: str = ""
    github_private_key_path: str = "./private-key.pem"
    github_app_slug: str = ""

    # Clerk (auth)
    clerk_publishable_key: str = ""
    clerk_secret_key: SecretStr = SecretStr("")
    clerk_signing_secret: SecretStr = SecretStr("")

    # Security
    secret_key: str = "change-me-in-production"

    # App
    app_url: str = "http://localhost:5173"
    review_dashboard_url: str = "http://localhost:5173"
    uvicorn_host: str = "0.0.0.0"
    uvicorn_port: int = 8000
    environment: Literal["development", "staging", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    # Placeholders for SP3+/SP6 (declared, not yet consumed)
    scheduler_enabled: bool = False
    evaluation_thresholds: dict[str, float] = {}

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


settings = Settings()
```

- [ ] **Step 4: Write `draftly/.env.example`**

```
COCKROACHDB_URL=postgresql://root@localhost:26257/defaultdb?sslmode=disable
REQUESTY_API_KEY=
REQUESTY_BASE_URL=https://api.requesty.ai/v1
LLM_MODEL=tensorx/deepseek-v4-flash
EMBEDDING_MODEL=azure/openai/text-embedding-3-large@francecentral
CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CLERK_SIGNING_SECRET=
SECRET_KEY=change-me-in-production
UVICORN_HOST=0.0.0.0
UVICORN_PORT=8000
ENVIRONMENT=development
LOG_LEVEL=INFO
```

- [ ] **Step 5: Run test to verify it passes**

Run: `uv run pytest tests/test_config.py -v`
Expected: 3 PASSED

- [ ] **Step 6: Commit**

```bash
git add draftly/config.py draftly/.env.example draftly/tests/test_config.py
git commit -m "feat(draftly): settings and .env.example"
```

---

### Task 3: DB pool (`memory/cockroachdb.py`)

**Files:**
- Create: `draftly/memory/__init__.py` (empty)
- Create: `draftly/memory/cockroachdb.py`
- Test: `draftly/tests/test_cockroachdb.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/test_cockroachdb.py` (requires a running CockroachDB on `:26257`):

```python
from memory.cockroachdb import close_pool, fetch_val, get_pool


async def test_pool_roundtrip() -> None:
    await get_pool()
    v = await fetch_val("SELECT 1 AS one")
    assert v == 1
    await close_pool()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_cockroachdb.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'memory.cockroachdb'`

- [ ] **Step 3: Write `draftly/memory/cockroachdb.py`**

Ported from `agent/src/database.py` (identical body; only the import changes):

```python
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, cast

import asyncpg  # type: ignore[import-untyped]
import structlog

from config import settings

logger = structlog.get_logger()

_pool: asyncpg.Pool | None = None


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(
            settings.cockroachdb_url,
            min_size=2,
            max_size=10,
            command_timeout=30,
        )
        logger.info("cockroachdb_pool_created")
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None
        logger.info("cockroachdb_pool_closed")


async def fetch_one(query: str, *args: Any) -> dict[str, Any] | None:
    pool = await get_pool()
    rows = await pool.fetch(query, *args)
    return cast(dict[str, Any] | None, rows[0] if rows else None)


async def fetch_all(query: str, *args: Any) -> list[dict[str, Any]]:
    pool = await get_pool()
    rows = await pool.fetch(query, *args)
    return cast(list[dict[str, Any]], rows)


async def execute(query: str, *args: Any) -> str:
    pool = await get_pool()
    result = await pool.execute(query, *args)
    return cast(str, result)


async def fetch_val(query: str, *args: Any) -> Any | None:
    pool = await get_pool()
    rows = await pool.fetch(query, *args)
    return rows[0][0] if rows else None


@asynccontextmanager
async def transaction(isolation: str = "serializable") -> AsyncIterator[asyncpg.Connection]:
    """Run work on a single pooled connection inside an explicit transaction."""
    pool = await get_pool()
    conn = await pool.acquire()
    try:
        async with conn.transaction(isolation=isolation):
            yield conn
    finally:
        await pool.release(conn)


async def execute_conn(conn: asyncpg.Connection, query: str, *args: Any) -> str:
    result = await conn.execute(query, *args)
    return cast(str, result)


async def fetch_one_conn(
    conn: asyncpg.Connection, query: str, *args: Any
) -> dict[str, Any] | None:
    rows = await conn.fetch(query, *args)
    return cast(dict[str, Any] | None, rows[0] if rows else None)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_cockroachdb.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add draftly/memory/ draftly/tests/test_cockroachdb.py
git commit -m "feat(draftly): asyncpg pool and query helpers"
```

---

### Task 4: Schema (`schema.sql`)

**Files:**
- Create: `draftly/infrastructure/cockroachdb/schema.sql`
- Create: `draftly/infrastructure/cockroachdb/migrations/.gitkeep`
- Create: `draftly/infrastructure/cockroachdb/MIGRATIONS.md`

- [ ] **Step 1: Copy the ported schema**

Copy `agent/infrastructure/cockroachdb/schema.sql` verbatim to
`draftly/infrastructure/cockroachdb/schema.sql`.

- [ ] **Step 2: Append the missing ported tables**

Append to the copied file (these live in `agent/infrastructure/cockroachdb/migrations/010_add_slack_conversations.sql`, `011_add_discord_workflows.sql`, `013_loop_engineering.sql`):

```sql
-- slack_conversations (ported from agent migration 010)
CREATE TABLE IF NOT EXISTS slack_conversations (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    channel_id STRING NOT NULL,
    thread_ts STRING NOT NULL,
    role STRING NOT NULL CHECK (role IN ('user', 'assistant')),
    content STRING NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slack_conversations_lookup
    ON slack_conversations (channel_id, thread_ts, created_at);

CREATE INDEX IF NOT EXISTS idx_slack_conversations_cleanup
    ON slack_conversations (created_at);

-- discord_workflows (ported from agent migration 011)
CREATE TABLE IF NOT EXISTS discord_workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id),
    discord_channel_id STRING NOT NULL,
    discord_message_id STRING NOT NULL,
    discord_thread_id STRING,
    source_message STRING NOT NULL,
    status STRING NOT NULL DEFAULT 'pending',
    workflow_run_id UUID,
    report_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_discord_workflows_org_id ON discord_workflows (org_id);
CREATE INDEX IF NOT EXISTS idx_discord_workflows_status ON discord_workflows (status);

-- agent_traces (ported from agent migration 013)
CREATE TABLE IF NOT EXISTS agent_traces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    workflow_id STRING NOT NULL,
    trace_data JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_traces_org_created ON agent_traces (org_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_traces_workflow ON agent_traces (workflow_id);
```

- [ ] **Step 3: Append the five new tables**

```sql
-- 17. Documentation Events (normalized inbound event stream, SP4 consumers)
CREATE TABLE IF NOT EXISTS documentation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_type STRING NOT NULL,
    source STRING NOT NULL,
    repository STRING,
    actor STRING,
    payload JSONB NOT NULL DEFAULT '{}',
    related_entities JSONB DEFAULT '[]',
    priority INT DEFAULT 5,
    status STRING DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'done', 'failed')),
    dedup_key STRING NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (org_id, dedup_key)
);
CREATE INDEX IF NOT EXISTS idx_doc_events_org_status ON documentation_events (org_id, status);
CREATE INDEX IF NOT EXISTS idx_doc_events_created ON documentation_events (created_at);

-- 18. Drift Records (stub columns; fully used by SP5)
CREATE TABLE IF NOT EXISTS drift_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    document_id UUID REFERENCES documentation(id) ON DELETE CASCADE,
    event_id UUID REFERENCES documentation_events(id) ON DELETE SET NULL,
    severity STRING DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    evidence JSONB DEFAULT '{}',
    status STRING DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_drift_org_status ON drift_records (org_id, status);

-- 19. Evaluation Runs (SP6)
CREATE TABLE IF NOT EXISTS evaluation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    agent_run_id STRING,
    repository_id STRING,
    commit_sha STRING,
    pr_number INT,
    release_version STRING,
    dataset_version STRING,
    score FLOAT,
    status STRING DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'passed', 'failed')),
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_eval_runs_org_created ON evaluation_runs (org_id, created_at);

-- 20. Evaluation Failures (SP6)
CREATE TABLE IF NOT EXISTS evaluation_failures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evaluation_run_id UUID NOT NULL REFERENCES evaluation_runs(id) ON DELETE CASCADE,
    metric STRING NOT NULL,
    score FLOAT,
    threshold FLOAT,
    reason TEXT,
    affected_document UUID REFERENCES documentation(id) ON DELETE SET NULL,
    source_reference STRING,
    resolution STRING,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_eval_failures_run ON evaluation_failures (evaluation_run_id);

-- 21. Scheduled Jobs (SP4)
CREATE TABLE IF NOT EXISTS scheduled_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    job_id STRING NOT NULL,
    cron_spec STRING NOT NULL,
    trigger_type STRING NOT NULL,
    last_run TIMESTAMPTZ,
    status STRING DEFAULT 'active' CHECK (status IN ('active', 'paused', 'disabled')),
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (org_id, job_id)
);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_org_status ON scheduled_jobs (org_id, status);
```

- [ ] **Step 4: Write `MIGRATIONS.md`**

```markdown
# Migrations

`schema.sql` is the canonical, idempotent full schema (all `CREATE TABLE IF NOT EXISTS`).

Future schema deltas go in `migrations/NNN_name.sql` and are applied by the
migration runner (to be added alongside SP4 scheduler work). SP1 ships the full
schema only; no delta files yet.
```

- [ ] **Step 5: Commit**

```bash
git add draftly/infrastructure/cockroachdb/
git commit -m "feat(draftly): CockroachDB schema with ported + new tables"
```

---

### Task 5: Schema apply + `init_db`

**Files:**
- Create: `draftly/infrastructure/cockroachdb/migrate.py`
- Create: `draftly/scripts/init_db.py`
- Test: `draftly/tests/test_schema.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/test_schema.py` (requires live CockroachDB):

```python
from infrastructure.cockroachdb.migrate import apply_schema
from memory.cockroachdb import fetch_val, get_pool

EXPECTED_TABLES = {
    "organizations", "support_threads", "documentation", "embeddings",
    "review_sessions", "agent_workflows", "agent_memory", "agent_memory_versions",
    "audit_logs", "reviewers", "github_installations", "clerk_users",
    "user_organizations", "slack_installations", "slack_conversations",
    "episodes", "reflections", "memory_links", "evaluation_results",
    "agent_trace_nodes", "discord_workflows", "agent_traces",
    "documentation_events", "drift_records", "evaluation_runs",
    "evaluation_failures", "scheduled_jobs",
}


async def test_apply_schema_creates_all_tables() -> None:
    await get_pool()
    await apply_schema()
    count = await fetch_val(
        """
        SELECT COUNT(DISTINCT table_name)
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1::STRING[])
        """,
        list(EXPECTED_TABLES),
    )
    assert int(count) == len(EXPECTED_TABLES)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_schema.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'infrastructure'`

- [ ] **Step 3: Write `draftly/infrastructure/cockroachdb/migrate.py`**

The schema's leading `SET CLUSTER SETTING` line cannot run inside asyncpg's
multi-statement execute (CockroachDB rejects it in a transaction), so it is
split out and run per-statement, best-effort:

```python
from __future__ import annotations

from pathlib import Path

import asyncpg  # type: ignore[import-untyped]
import structlog

from memory.cockroachdb import get_pool

logger = structlog.get_logger()

SCHEMA_DIR = Path(__file__).resolve().parent


async def apply_schema(pool: asyncpg.Pool | None = None) -> None:
    """Apply the idempotent full schema to a cluster.

    The leading ``SET CLUSTER SETTING`` line must run as its own statement:
    CockroachDB rejects it inside a multi-statement transaction. It is also
    best-effort — a restricted cluster must not block the rest of the schema.
    """
    pool = pool or await get_pool()
    schema = (SCHEMA_DIR / "schema.sql").read_text()
    lines = schema.splitlines()
    cluster_settings = [l for l in lines if l.strip().startswith("SET CLUSTER SETTING")]
    remaining = "\n".join(l for l in lines if l not in cluster_settings)
    for statement in cluster_settings:
        try:
            await pool.execute(statement)
        except Exception:
            logger.warning("cluster_setting_skipped", statement=statement)
    await pool.execute(remaining)
```

- [ ] **Step 4: Write `draftly/scripts/init_db.py`**

```python
from __future__ import annotations

import asyncio

from infrastructure.cockroachdb.migrate import apply_schema
from memory.cockroachdb import close_pool, get_pool


async def main() -> None:
    await get_pool()
    await apply_schema()
    print("schema applied")
    await close_pool()


if __name__ == "__main__":
    asyncio.run(main())
```

- [ ] **Step 5: Run test to verify it passes**

Run: `uv run pytest tests/test_schema.py -v`
Expected: PASS

- [ ] **Step 6: Verify CLI**

Run: `uv run python scripts/init_db.py`
Expected: prints `schema applied` (idempotent — running twice is fine)

- [ ] **Step 7: Commit**

```bash
git add draftly/infrastructure/cockroachdb/migrate.py draftly/scripts/ draftly/tests/test_schema.py
git commit -m "feat(draftly): schema apply + init_db CLI"
```

---

### Task 6: Domain object — `DocumentationEvent`

**Files:**
- Create: `draftly/domain/__init__.py` (empty)
- Create: `draftly/domain/events.py`
- Test: `draftly/tests/domain/test_events.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/domain/test_events.py`:

```python
import pytest
from pydantic import ValidationError

from domain.events import DocumentationEvent, EventStatus, EventType


def test_event_roundtrip() -> None:
    e = DocumentationEvent(
        event_type=EventType.GITHUB_PR_OPENED,
        source="github",
        org_id="org_x",
        payload={"entity_id": "42"},
    )
    data = e.model_dump()
    assert DocumentationEvent.model_validate(data) == e


def test_dedup_key_from_entity() -> None:
    e = DocumentationEvent(
        event_type=EventType.SLACK_SUPPORT_QUESTION,
        source="slack",
        org_id="org_x",
        payload={"entity_id": "C123:1.5"},
    )
    assert e.dedup_key == "slack.support_question:slack:C123:1.5"


def test_dedup_key_falls_back_to_id() -> None:
    e = DocumentationEvent(
        event_type=EventType.MANUAL,
        source="cli",
        org_id="org_x",
        payload={"id": "note-7"},
    )
    assert e.dedup_key == "manual.*:cli:note-7"


def test_entityless_events_do_not_collide() -> None:
    e1 = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x")
    e2 = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x")
    assert e1.dedup_key != e2.dedup_key
    assert not e1.dedup_key.endswith(":none")
    assert e1.dedup_key == e1.dedup_key


def test_defaults() -> None:
    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x")
    assert e.status == EventStatus.PENDING
    assert e.priority == 5
    assert e.payload == {}


def test_invalid_priority_rejected() -> None:
    with pytest.raises(ValidationError):
        DocumentationEvent(
            event_type=EventType.MANUAL, source="cli", org_id="org_x", priority=10
        )
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/domain/test_events.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'domain.events'`

- [ ] **Step 3: Write `draftly/domain/events.py`**

```python
from __future__ import annotations

from enum import StrEnum
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, Field


class EventType(StrEnum):
    GITHUB_PR_OPENED = "github.pr.opened"
    GITHUB_PR_MERGED = "github.pr.merged"
    GITHUB_RELEASE_CREATED = "github.release.created"
    GITHUB_ISSUE_CREATED = "github.issue.created"
    SLACK_SUPPORT_QUESTION = "slack.support_question"
    DISCORD_SUPPORT_QUESTION = "discord.support_question"
    SCHEDULED = "scheduled.*"
    MANUAL = "manual.*"


class EventStatus(StrEnum):
    PENDING = "pending"
    PROCESSING = "processing"
    DONE = "done"
    FAILED = "failed"


class DocumentationEvent(BaseModel):
    """Normalized inbound event. All integrations produce one of these."""

    event_type: EventType
    source: str
    org_id: str
    actor: str | None = None
    repository: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    related_entities: list[str] = Field(default_factory=list)
    priority: int = Field(default=5, ge=0, le=9)
    status: EventStatus = EventStatus.PENDING
    _dedup_salt: str | None = None

    @property
    def dedup_key(self) -> str:
        """Stable dedup identity for the event.

        Events keyed by a payload entity (``entity_id`` or ``id``) dedup on that
        entity. Entity-less events (e.g. ``MANUAL``/``SCHEDULED``) fall back to a
        per-instance salt so they are never silently collapsed by ``store_event``.
        """
        entity = self.payload.get("entity_id") or self.payload.get("id")
        if entity is None:
            if self._dedup_salt is None:
                self._dedup_salt = uuid4().hex
            entity = self._dedup_salt
        return f"{self.event_type.value}:{self.source}:{entity}"
```

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/domain/test_events.py -v`
Expected: 4 PASSED

- [ ] **Step 5: Commit**

```bash
git add draftly/domain/ draftly/tests/domain/
git commit -m "feat(draftly): DocumentationEvent domain object"
```

---

### Task 7: Domain objects — impact/plan/change/evaluation/review/publication

**Files:**
- Create: `draftly/domain/impact.py`, `draftly/domain/plan.py`, `draftly/domain/change.py`, `draftly/domain/evaluation.py`, `draftly/domain/review.py`, `draftly/domain/publication.py`
- Test: `draftly/tests/domain/test_objects.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/domain/test_objects.py`:

```python
import pytest
from pydantic import ValidationError

from domain.change import DocumentationChange
from domain.evaluation import DocumentationEvaluation
from domain.impact import DocumentationImpact
from domain.plan import DocumentationPlan
from domain.publication import DocumentationPublication, PublicationStatus
from domain.review import DocumentationReview, ReviewDecision


def test_impact_roundtrip() -> None:
    i = DocumentationImpact(
        event_id="evt_1",
        affected_documents=["doc_1"],
        change_summary="API endpoint renamed",
        severity="medium",
    )
    assert DocumentationImpact.model_validate(i.model_dump()) == i


def test_plan_roundtrip() -> None:
    p = DocumentationPlan(
        event_id="evt_1",
        tasks=["update reference page"],
        affected_pages=["/api/v1/users"],
    )
    assert p.tasks == ["update reference page"]
    assert DocumentationPlan.model_validate(p.model_dump()) == p


def test_change_requires_body() -> None:
    with pytest.raises(ValidationError):
        DocumentationChange(event_id="evt_1", document="doc_1", body="")


def test_evaluation_defaults() -> None:
    ev = DocumentationEvaluation(run_id="run_1", metrics={"accuracy": 0.9})
    assert ev.status == "pending"
    assert ev.scores == {}


def test_review_decision_enum() -> None:
    r = DocumentationReview(evaluation_id="run_1", decision=ReviewDecision.APPROVE)
    assert r.decision == "approve"


def test_publication_status_enum() -> None:
    p = DocumentationPublication(
        review_id="rev_1", target_repo="acme/docs", decision="publish"
    )
    assert p.status == PublicationStatus.QUEUED
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/domain/test_objects.py -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Write the six domain modules**

`draftly/domain/impact.py`:

```python
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

Severity = Literal["low", "medium", "high", "critical"]


class DocumentationImpact(BaseModel):
    """What changed and which documents are affected."""

    event_id: str
    affected_documents: list[str] = Field(default_factory=list)
    change_summary: str
    severity: Severity = "medium"
    evidence: list[dict[str, Any]] = Field(default_factory=list)
```

`draftly/domain/plan.py`:

```python
from __future__ import annotations

from pydantic import BaseModel, Field


class DocumentationPlan(BaseModel):
    """Work items to reconcile documentation with a change."""

    event_id: str
    tasks: list[str] = Field(default_factory=list)
    affected_pages: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
    strategy: str = "patch"
```

`draftly/domain/change.py`:

```python
from __future__ import annotations

from pydantic import BaseModel, Field


class DocumentationChange(BaseModel):
    """A concrete documentation edit."""

    event_id: str
    document: str
    body: str
    rationale: str = ""
    sources: list[str] = Field(default_factory=list)
```

`draftly/domain/evaluation.py`:

```python
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

EvaluationStatus = Literal["pending", "running", "passed", "failed"]


class DocumentationEvaluation(BaseModel):
    """Result of measuring a documentation change against a rubric."""

    run_id: str
    metrics: dict[str, float] = Field(default_factory=dict)
    scores: dict[str, float] = Field(default_factory=dict)
    thresholds: dict[str, float] = Field(default_factory=dict)
    failures: list[str] = Field(default_factory=list)
    status: EvaluationStatus = "pending"
```

`draftly/domain/review.py`:

```python
from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel


class ReviewDecision(StrEnum):
    APPROVE = "approve"
    REVISE = "revise"
    REJECT = "reject"


class DocumentationReview(BaseModel):
    """Human/agent decision on an evaluation."""

    evaluation_id: str
    decision: ReviewDecision
    feedback: str = ""
```

`draftly/domain/publication.py`:

```python
from __future__ import annotations

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field


class PublicationStatus(StrEnum):
    QUEUED = "queued"
    PR_OPENED = "pr_opened"
    MERGED = "merged"
    FAILED = "failed"


class DocumentationPublication(BaseModel):
    """How a reviewed change reaches the docs repository."""

    review_id: str
    target_repo: str
    decision: Literal["publish", "draft", "skip"]
    pr_number: int | None = None
    url: str = ""
    status: PublicationStatus = PublicationStatus.QUEUED
    notes: list[str] = Field(default_factory=list)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/domain/test_objects.py -v`
Expected: 6 PASSED

- [ ] **Step 5: Commit**

```bash
git add draftly/domain/ draftly/tests/domain/
git commit -m "feat(draftly): domain objects for the documentation pipeline"
```

---

### Task 8: Event router + normalizers

**Files:**
- Create: `draftly/runtime/__init__.py` (empty)
- Create: `draftly/runtime/normalizers.py`
- Create: `draftly/runtime/events.py`
- Test: `draftly/tests/runtime/test_normalizers.py`, `draftly/tests/runtime/test_event_router.py`

- [ ] **Step 1: Write the failing tests**

`draftly/tests/runtime/test_normalizers.py`:

```python
import pytest

from domain.events import EventType
from runtime.normalizers import (
    normalize_github_webhook,
    normalize_slack_message,
)


def test_github_pr_opened() -> None:
    payload = {
        "action": "opened",
        "pull_request": {"number": 42, "title": "Rename /users", "user": {"login": "ada"}},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_PR_OPENED
    assert e.repository == "acme/api"
    assert e.actor == "ada"
    assert e.dedup_key == "github.pr.opened:github:42"


def test_github_pr_merged() -> None:
    payload = {
        "action": "closed",
        "pull_request": {"number": 7, "merged": True, "user": {"login": "grace"}},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_PR_MERGED


def test_github_release_created() -> None:
    payload = {
        "action": "created",
        "release": {"tag_name": "v1.2.0"},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_RELEASE_CREATED


def test_github_issue_created() -> None:
    payload = {
        "action": "opened",
        "issue": {"number": 99},
        "repository": {"full_name": "acme/api"},
    }
    e = normalize_github_webhook("org_x", payload)
    assert e.event_type == EventType.GITHUB_ISSUE_CREATED


def test_unsupported_payload_rejected() -> None:
    with pytest.raises(ValueError):
        normalize_github_webhook("org_x", {"action": "ping"})


def test_slack_message() -> None:
    e = normalize_slack_message("org_x", "C123", "1.5", "How do I paginate?", user="U1")
    assert e.event_type == EventType.SLACK_SUPPORT_QUESTION
    assert e.payload["channel_id"] == "C123"
    assert e.dedup_key == "slack.support_question:slack:C123:1.5"
```

`draftly/tests/runtime/test_event_router.py` (live DB):

```python
from domain.events import DocumentationEvent, EventType
from memory.cockroachdb import fetch_all
from runtime.events import EventRouter, router as global_router, store_event


async def test_handler_priority_and_dedup() -> None:
    order: list[str] = []

    async def low(e: DocumentationEvent) -> None:
        order.append("low")

    async def high(e: DocumentationEvent) -> None:
        order.append("high")

    r = EventRouter()
    r.register_handler("manual.*", low, priority=10)
    r.register_handler("manual.*", high, priority=1)

    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x",
                           payload={"entity_id": "task-1"})
    await r.route(e, store=False)
    assert order == ["high", "low"]


async def test_store_event_dedups() -> None:
    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x",
                           payload={"entity_id": "task-9"})
    assert await store_event(e) is True
    assert await store_event(e) is False

    rows = await fetch_all(
        "SELECT dedup_key FROM documentation_events WHERE org_id = $1 AND event_type = $2",
        "org_x", "manual.*",
    )
    keys = [r["dedup_key"] for r in rows]
    assert keys.count("manual.*:cli:task-9") == 1


async def test_global_router_route_persists() -> None:
    e = DocumentationEvent(event_type=EventType.MANUAL, source="cli", org_id="org_x",
                           payload={"entity_id": "task-10"})
    await global_router.route(e)
    rows = await fetch_all(
        "SELECT 1 AS one FROM documentation_events WHERE org_id = $1 AND dedup_key = $2",
        "org_x", "manual.*:cli:task-10",
    )
    assert len(rows) == 1
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/runtime/ -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Write `draftly/runtime/normalizers.py`**

```python
from __future__ import annotations

from domain.events import DocumentationEvent, EventType


def normalize_github_webhook(org_id: str, payload: dict) -> DocumentationEvent:
    """Convert a GitHub webhook payload into a DocumentationEvent."""
    action = payload.get("action", "")
    repository = payload.get("repository", {}).get("full_name", "")

    if payload.get("pull_request"):
        pr = payload["pull_request"]
        actor = pr.get("user", {}).get("login")
        if action == "closed" and pr.get("merged"):
            event_type = EventType.GITHUB_PR_MERGED
        else:
            event_type = EventType.GITHUB_PR_OPENED
        entity = str(pr.get("number"))
        return DocumentationEvent(
            event_type=event_type, source="github", org_id=org_id,
            repository=repository, actor=actor,
            payload={"entity_id": entity, "title": pr.get("title", "")},
        )

    if payload.get("release"):
        actor = payload.get("sender", {}).get("login")
        entity = payload["release"].get("tag_name", "")
        return DocumentationEvent(
            event_type=EventType.GITHUB_RELEASE_CREATED, source="github",
            org_id=org_id, repository=repository, actor=actor,
            payload={"entity_id": entity},
        )

    if payload.get("issue"):
        actor = payload.get("sender", {}).get("login")
        entity = str(payload["issue"].get("number"))
        return DocumentationEvent(
            event_type=EventType.GITHUB_ISSUE_CREATED, source="github",
            org_id=org_id, repository=repository, actor=actor,
            payload={"entity_id": entity},
        )

    raise ValueError("unsupported github webhook payload")


def normalize_slack_message(
    org_id: str, channel_id: str, thread_ts: str, text: str, user: str | None = None
) -> DocumentationEvent:
    return DocumentationEvent(
        event_type=EventType.SLACK_SUPPORT_QUESTION, source="slack", org_id=org_id,
        actor=user,
        payload={
            "entity_id": f"{channel_id}:{thread_ts}",
            "channel_id": channel_id,
            "thread_ts": thread_ts,
            "text": text,
        },
    )
```

- [ ] **Step 4: Write `draftly/runtime/events.py`**

```python
from __future__ import annotations

import json
from collections.abc import Awaitable, Callable

from domain.events import DocumentationEvent
from memory.cockroachdb import fetch_one

EventHandler = Callable[[DocumentationEvent], Awaitable[None]]


class EventRouter:
    """Registers per-type handlers; lower priority int runs first."""

    def __init__(self) -> None:
        self._handlers: dict[str, list[tuple[int, EventHandler]]] = {}

    def register_handler(
        self, event_type: str, handler: EventHandler, priority: int = 5
    ) -> None:
        self._handlers.setdefault(event_type, []).append((priority, handler))
        self._handlers[event_type].sort(key=lambda item: item[0])

    def handlers_for(self, event_type: str) -> list[EventHandler]:
        return [handler for _, handler in self._handlers.get(event_type, [])]

    async def route(self, event: DocumentationEvent, *, store: bool = True) -> None:
        if store:
            await store_event(event)
        for handler in self.handlers_for(event.event_type.value):
            await handler(event)


router = EventRouter()


async def store_event(event: DocumentationEvent) -> bool:
    """Persist the event; returns False when a duplicate (dedup_key already stored).

    Uses ``INSERT ... ON CONFLICT DO NOTHING`` so concurrent handlers can never
    double-insert under the ``UNIQUE (org_id, dedup_key)`` constraint.
    """
    row = await fetch_one(
        """
        INSERT INTO documentation_events
            (org_id, event_type, source, repository, actor, payload,
             related_entities, priority, status, dedup_key)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (org_id, dedup_key) DO NOTHING
        RETURNING id
        """,
        event.org_id,
        event.event_type.value,
        event.source,
        event.repository,
        event.actor,
        json.dumps(event.payload),
        json.dumps(event.related_entities),
        event.priority,
        event.status.value,
        event.dedup_key,
    )
    return row is not None
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `uv run pytest tests/runtime/ -v`
Expected: 9 PASSED

- [ ] **Step 6: Commit**

```bash
git add draftly/runtime/ draftly/tests/runtime/
git commit -m "feat(draftly): event router with normalization and dedup"
```

**Test-infra note (implemented + reviewed):** the 3 router tests run against the live cluster, so `draftly/tests/runtime/conftest.py` provides an `isolated_db` fixture — NOT `autouse=True` — that: (1) opens the pool (the module-global pool in `memory/cockroachdb` breaks across pytest-asyncio function-scoped loops, so each DB test closes it); (2) idempotently seeds `organizations` with `org_x` (the `documentation_events.org_id` FK requires it); (3) defensively sweeps `documentation_events` rows for `org_id='org_x' AND event_type='manual.*'` at setup AND teardown (decoupled from specific dedup keys; teardown cleanup keeps partial runs from leaking rows, setup sweep recovers from crashed runs so the `test_store_event_dedups` first-insert-True assertion stays repeatable). `test_event_router.py` opts in via `pytestmark = pytest.mark.usefixtures("isolated_db")`; the pure-unit `test_normalizers.py` never touches the DB.

---

### Task 9: Memory — `vector_store.py` + `chunking.py`

**Files:**
- Create: `draftly/memory/vector_store.py` (port)
- Create: `draftly/memory/chunking.py` (port)
- Test: `draftly/tests/memory/test_chunking.py`, `draftly/tests/memory/test_vector_store.py`

- [ ] **Step 1: Write the failing tests**

`draftly/tests/memory/test_chunking.py`:

```python
from memory.chunking import chunk_text


def test_chunk_text_splits_long_text() -> None:
    chunks = chunk_text("one\n\ntwo\n\ntwo" * 100)
    assert len(chunks) > 1
    assert len(set(chunks)) == len(chunks)
```

(NOTE: the ported `chunk_text` does NOT dedupe — it splits and drops empty chunks. The original plan input `"one\n\ntwo\n\ntwo"` produces a single chunk under `chunk_size=1000`; the corrected input produces multiple unique chunks.)

`draftly/tests/memory/test_vector_store.py` (live DB; requires `REQUESTY_API_KEY` or will assert only structural behavior):

```python
import pytest

from memory.vector_store import _normalize_url


def test_normalize_url() -> None:
    assert _normalize_url("postgresql://root@h:26257/d?sslmode=disable").startswith(
        "cockroachdb://"
    )
    assert _normalize_url("cockroachdb://x") == "cockroachdb://x"


@pytest.mark.skipif(
    not __import__("config").settings.requesty_api_key,
    reason="REQUESTY_API_KEY required for embedding calls",
)
async def test_hybrid_search_needs_schema() -> None:
    from memory.cockroachdb import close_pool, get_pool
    from memory.vector_store import hybrid_search

    await get_pool()
    try:
        results = await hybrid_search("org_x", "paginate results", k=5)
        assert isinstance(results, list)
    finally:
        await close_pool()
```

(NOTE: the live-DB test wraps `get_pool()` in `try/finally: await close_pool()` per the established convention — the module-global asyncpg pool otherwise breaks across pytest-asyncio function-scoped loops. The hybrid test runs a real embedding call whenever `REQUESTY_API_KEY` is set.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/memory/test_chunking.py tests/memory/test_vector_store.py -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Port `draftly/memory/chunking.py` from `agent/src/memory/chunking.py`**

Copy the file, then apply the import rewrite map (only `from src.memory.vector_store import store_embedding` → `from memory.vector_store import store_embedding`).

(DEPENDENCY: the port imports `langchain_text_splitters`; add `langchain-text-splitters>=0.3.0` to `draftly/pyproject.toml` (agent declares it) and regenerate `uv.lock` via `uv lock` / `uv sync`.)

- [ ] **Step 4: Port `draftly/memory/vector_store.py` from `agent/src/memory/vector_store.py`**

Copy the file, then apply the import rewrite map (only `from src.config import settings` → `from config import settings`; the in-function `from src.database import fetch_all` / `execute` → `from memory.cockroachdb import ...`). Keep the `_normalize_url`, `get_vector_store`, `embed_text`, `store_embedding`, `search_similar`, `hybrid_search`, `delete_embedding`, `delete_embeddings_for_content` functions unchanged.

- [ ] **Step 5: Run tests to verify they pass**

Run: `uv run pytest tests/memory/test_chunking.py tests/memory/test_vector_store.py -v`
Expected: chunking PASS; `_normalize_url` PASS; hybrid test SKIPPED unless `REQUESTY_API_KEY` set.

- [ ] **Step 6: Commit**

```bash
git add draftly/memory/ draftly/tests/memory/
git commit -m "feat(draftly): port vector memory (vector_store, chunking)"
```

---

### Task 10: Memory — organizational + users

**Files:**
- Create: `draftly/memory/organizational.py` (port)
- Create: `draftly/memory/users.py` (port)
- Test: `draftly/tests/memory/test_memory_domains.py`

- [ ] **Step 1: Write the failing tests**

`draftly/tests/memory/test_memory_domains.py` (live DB) — requires the shared `draftly/tests/memory/conftest.py` fixture:

`draftly/tests/memory/conftest.py`:

```python
from __future__ import annotations

from collections.abc import AsyncIterator

import pytest_asyncio

from memory.cockroachdb import close_pool, execute, get_pool


@pytest_asyncio.fixture
async def memory_db() -> AsyncIterator[None]:
    """Fresh pool + org_x seed for live-DB memory tests.

    ``memory.cockroachdb`` caches a module-global pool; pytest-asyncio runs
    each test on a fresh function-scoped loop, so every DB test must close the
    pool it opened. ``agent_memory``/``user_organizations`` FK into
    ``organizations(clerk_org_id)``, so the org is seeded idempotently.
    """
    await get_pool()
    await execute(
        """
        INSERT INTO organizations (clerk_org_id, clerk_org_name)
        VALUES ($1, $1)
        ON CONFLICT (clerk_org_id) DO NOTHING
        """,
        "org_x",
    )
    yield
    await close_pool()
```

`draftly/tests/memory/test_memory_domains.py`:

```python
import pytest

from memory.cockroachdb import fetch_one
from memory.organizational import search_memory, store_memory
from memory.users import add_user_to_org, create_clerk_user

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_organizational_memory_roundtrip() -> None:
    memory_id = await store_memory(
        org_id="org_x",
        memory_type="organizational",
        key="api.pagination.default",
        value={"limit": 25},
        source="test",
    )
    assert memory_id is not None

    results = await search_memory(
        org_id="org_x", memory_type="organizational", key_pattern="pagination"
    )
    assert any(r["id"] == memory_id for r in results)
    assert any(json.loads(r["value"]) == {"limit": 25} for r in results)


async def test_clerk_user_roundtrip() -> None:
    user_id = await create_clerk_user("clerk_user_123", email="a@b.co", name="Ada")
    fetched = await fetch_one(
        "SELECT id::text AS id, email, name FROM clerk_users WHERE clerk_user_id = $1",
        "clerk_user_123",
    )
    assert fetched is not None
    assert fetched["id"] == user_id
    assert fetched["email"] == "a@b.co"
    assert fetched["name"] == "Ada"


async def test_add_user_to_org() -> None:
    user_id = await create_clerk_user("clerk_user_456", email="c@d.co", name="Bob")
    link_id = await add_user_to_org("clerk_user_456", "org_x", role="org:member")
    assert link_id is not None
    row = await fetch_one(
        "SELECT user_id::text AS user_id, org_id FROM user_organizations WHERE id = $1",
        link_id,
    )
    assert row is not None
    assert row["user_id"] == user_id
    assert row["org_id"] == "org_x"
```

(NOTES: ① `agent/src/memory/users.py` has NO `get_user_by_clerk_id` — the plan's original import was invented. Verify the clerk-user roundtrip via `fetch_one` on `clerk_users`, as above. ② `search_memory` takes `key_pattern`, not `query`. ③ The shared `memory_db` fixture owns pool lifecycle + `org_x` seeding for ALL tests/memory live-DB tests (Task 11 uses it too); asyncpg returns JSONB as `str`, so assert via `json.loads(r["value"])`. ④ `store_memory` uses `ON CONFLICT (org_id, key) DO UPDATE` and `create_clerk_user`/`add_user_to_org` are upsert-style, so re-runs are idempotent. ⑤ A second `tests/*/conftest.py` makes mypy report `Duplicate module named "conftest"` — resolved by `exclude = ["^tests/.*/conftest\\.py$"]` under `[tool.mypy]` in pyproject.toml.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/memory/test_memory_domains.py -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Port `draftly/memory/organizational.py` from `agent/src/memory/organizational.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep `store_memory`, `search_memory`, `update_memory_access`, `store_audit_log` unchanged.

- [ ] **Step 4: Port `draftly/memory/users.py` from `agent/src/memory/users.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep `create_clerk_user` and `get_user_by_clerk_id` unchanged (and any other helpers the file defines).

- [ ] **Step 5: Run tests to verify they pass**

Run: `uv run pytest tests/memory/test_memory_domains.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add draftly/memory/organizational.py draftly/memory/users.py draftly/tests/memory/
git commit -m "feat(draftly): port organizational + users memory domains"
```

---

### Task 11: Memory — episodes + reflections

**Files:**
- Create: `draftly/memory/episodes.py` (port)
- Create: `draftly/memory/reflections.py` (port)
- Test: `draftly/tests/memory/test_episodes_reflections.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/memory/test_episodes_reflections.py` (live DB) — uses the shared `memory_db` fixture from `draftly/tests/memory/conftest.py`:

```python
import pytest

from memory.episodes import store_episode
from memory.reflections import store_reflection

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_episode_and_reflection_roundtrip() -> None:
    episode_id = await store_episode(
        org_id="org_x",
        workflow_id="wf-test",
        source="slack",
        input_summary="User asked about pagination",
        outcome="resolved",
    )
    assert episode_id is not None

    reflection_id = await store_reflection(
        org_id="org_x",
        lesson="Paginate all list endpoints at 25 by default",
        episode_id=episode_id,
        confidence=0.9,
    )
    assert reflection_id is not None
```

(NOTES: the agent signatures require `workflow_id` on `store_episode` and `confidence` on `store_reflection` — the plan's original snippet omitted them. Re-runs are idempotent because `store_episode`/`store_reflection` are plain INSERTs keyed by DB-generated UUIDs.)

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/memory/test_episodes_reflections.py -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Port `draftly/memory/episodes.py` from `agent/src/memory/episodes.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep `store_episode` (and any other helpers) unchanged. If the file's signature differs from the test above (e.g., it requires more arguments), adapt the **test** to the real signature — the port must stay faithful to `agent/`.

- [ ] **Step 4: Port `draftly/memory/reflections.py` from `agent/src/memory/reflections.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep `store_reflection` (and any other helpers) unchanged. If the signature differs from the test above, adapt the **test** to the real signature.

- [ ] **Step 5: Run test to verify it passes**

Run: `uv run pytest tests/memory/test_episodes_reflections.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add draftly/memory/episodes.py draftly/memory/reflections.py draftly/tests/memory/
git commit -m "feat(draftly): port episodic + reflection memory domains"
```

---

### Task 12: Memory — reviewers + procedural

**Files:**
- Create: `draftly/memory/reviewers.py` (port)
- Create: `draftly/memory/procedural.py` (port)
- Test: `draftly/tests/memory/test_reviewers_procedural.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/memory/test_reviewers_procedural.py` (live DB) — uses the shared `memory_db` fixture:

```python
import pytest

from memory.procedural import create_workflow, get_workflow
from memory.reviewers import create_reviewer, get_reviewers_by_org

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_reviewer_roundtrip() -> None:
    reviewer = await create_reviewer(
        org_id="org_x", name="Grace", email="grace@acme.co"
    )
    reviewer_id = reviewer["id"]
    assert reviewer_id is not None
    reviewers = await get_reviewers_by_org("org_x")
    assert any(r["id"] == reviewer_id for r in reviewers)


async def test_workflow_roundtrip() -> None:
    run_id = await create_workflow(
        org_id="org_x", thread_id="thread-test", graph_state={}, current_node="start"
    )
    assert run_id is not None
    run = await get_workflow(run_id)
    assert run is not None
    assert run["id"] == run_id
```

(NOTES: the agent API is `create_reviewer` returning a serialized dict + `get_reviewers_by_org` (NOT `get_reviewers_for_org`), and `create_workflow(org_id, thread_id, graph_state, current_node="ingest")`/`get_workflow` (NOT `create_workflow_run`/`get_workflow_run`). The plan's original snippet invented those names — corrected above. `create_workflow` inserts into `agent_workflows` with status 'running'; re-runs accumulate UUID-keyed rows.)

(COMMITTED AS `ab4585f` — ACCEPTED schema-driven test adaptations: ① `agent_workflows.thread_id` is a UUID FK to `support_threads(id)` (schema.sql:108), so the test seeds a `support_threads` row idempotently via `INSERT ... ON CONFLICT (org_id, channel_id, thread_id) DO NOTHING` (schema.sql:33) and passes the real UUID. ② `reviewers` has a partial unique index `(org_id, email) WHERE email IS NOT NULL` (schema.sql:190), so the test uses a per-run unique email `grace+{uuid4().hex[:8]}@acme.co`. REVIEW CARRY-FORWARD: tests accumulate `reviewers` + `agent_workflows` rows per run in the shared dev DB (no teardown; `memory_db` fixture does no cleanup). Follow-up: per-test scoped teardown (delete returned reviewer/workflow ids in `finally`) or fixture-level cleanup once more domain tests land. Untested (inherited coverage debt, ports byte-identical so low risk): `update_reviewer`/`delete_reviewer`/`get_active_reviewer_ids`/`get_reviewer_by_clerk_user`/`update_workflow`/`get_workflows_by_status`.)

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/memory/test_reviewers_procedural.py -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Port `draftly/memory/reviewers.py` from `agent/src/memory/reviewers.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep all functions unchanged. If the signatures differ from the test above, adapt the **test** to the real signatures.

- [ ] **Step 4: Port `draftly/memory/procedural.py` from `agent/src/memory/procedural.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep all functions unchanged. If signatures differ, adapt the **test** to the real signatures.

- [ ] **Step 5: Run test to verify it passes**

Run: `uv run pytest tests/memory/test_reviewers_procedural.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add draftly/memory/reviewers.py draftly/memory/procedural.py draftly/tests/memory/
git commit -m "feat(draftly): port reviewer + procedural memory domains"
```

---

### Task 13: Memory — organizations + consolidation

**Files:**
- Create: `draftly/memory/organizations.py` (port)
- Create: `draftly/memory/consolidation.py` (port + LLM stub)
- Test: `draftly/tests/memory/test_organizations_consolidation.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/memory/test_organizations_consolidation.py` (live DB) — uses the shared `memory_db` fixture:

```python
import pytest

from memory.cockroachdb import fetch_one
from memory.consolidation import consolidate
from memory.organizations import get_or_create_org_by_clerk

pytestmark = pytest.mark.usefixtures("memory_db")


async def test_organization_roundtrip() -> None:
    org_id = await get_or_create_org_by_clerk("clerk_org_xyz", "Acme")
    assert org_id == "clerk_org_xyz"
    row = await fetch_one(
        "SELECT clerk_org_id FROM organizations WHERE clerk_org_id = $1",
        "clerk_org_xyz",
    )
    assert row is not None


async def test_consolidation_no_episodes() -> None:
    count = await consolidate(org_id="org_x")
    assert count == 0
```

(NOTES: the agent API is `get_or_create_org_by_clerk(clerk_org_id, name)` returning `clerk_org_id` — the plan's original `create_organization`/`get_organization_by_clerk_id` were INVENTED, as was `consolidate_org_memory`/`DEFAULT_SUMMARIZER`; the real entry point is `consolidate(org_id)`. `get_or_create_org_by_clerk` is idempotent (lookup by clerk_org_id, then by clerk_org_name, then INSERT with a `UniqueViolationError` retry — `clerk_org_id` is UNIQUE in schema.sql:10). COMMITTED `68f7421` + `491d014`: `test_consolidation_no_episodes` runs `consolidate` against a DEDICATED idempotently-seeded org `org_no_episodes` (not `org_x`) so the "zero episodes" path is decoupled from shared-dev-DB episode state — `org_x` may hold episodes whose reflections make `NOT EXISTS` yield an empty batch, silently masking the stub. With zero episodes `_batch_episodes` yields nothing and the LLM stub is never called → returns 0.)

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/memory/test_organizations_consolidation.py -v`
Expected: FAIL with `ModuleNotFoundError`

- [ ] **Step 3: Port `draftly/memory/organizations.py` from `agent/src/memory/organizations.py`**

Copy the file, apply the import rewrite map (`src.database` → `memory.cockroachdb`). Keep ALL functions unchanged: `link_workflow_to_document`, `get_org_by_github`, `store_github_installation`, `remove_github_installation`, `get_or_create_org_by_clerk`, `list_github_installations`, `store_github_workflow`, `get_github_workflow_by_issue`, `update_github_workflow_status`, `get_org_by_slack`, `store_slack_workflow`, `update_slack_workflow_status`, `list_slack_installations`, `link_slack_installation`, `get_org_by_discord`, `store_discord_workflow`, `update_discord_workflow_status`, `is_discord_message_processed`. Note local `from src.database import execute` inside `remove_github_installation`/`update_github_workflow_status`/`update_slack_workflow_status`/`link_slack_installation` must also be rewritten to `memory.cockroachdb`.

- [ ] **Step 4: Port `draftly/memory/consolidation.py` from `agent/src/memory/consolidation.py` with an LLM stub**

Copy the file and apply the import rewrite map:
- `from src.config import settings` → `from config import settings`
- `from src.database import fetch_all, transaction` → `from memory.cockroachdb import fetch_all, transaction`
- `from src.memory.reflections import ...` → `from memory.reflections import ...`

The `from src.integrations.llm import call_llm_structured` import must be replaced (SP1 ships no LLM layer) — replace it with a module-level stub, keeping the rest of `consolidate(org_id)` byte-faithful:

```python
async def call_llm_structured(*args: object, **kwargs: object) -> tuple[None, str]:
    raise NotImplementedError("LLM structured calls arrive in SP3")
```

Keep the `consolidate(org_id)` signature and body unchanged. NOTE: it reads `settings.consolidation_batch_size` and `settings.llm_model` (llm_model already exists in draftly config).

- [ ] **Step 5: Add `consolidation_*` settings to `draftly/config.py`**

(CARRY-FORWARD fix ② from the Task 5 review.) Mirror `agent/src/config.py:119-122`:

```python
    # Memory consolidation
    consolidation_enabled: bool = False
    consolidation_interval_hours: int = 6
    consolidation_batch_size: int = 20
```

- [ ] **Step 6: Run test to verify it passes**

Run: `uv run pytest tests/memory/test_organizations_consolidation.py -v`
Expected: PASS. Run twice to confirm repeatability.

- [ ] **Step 7: Commit**

```bash
git add draftly/memory/organizations.py draftly/memory/consolidation.py draftly/config.py draftly/tests/memory/
git commit -m "feat(draftly): port organizations + consolidation memory domains"
```

---

### Task 14: FastAPI shell — app factory, lifespan, auth, health

**Files:**
- Create: `draftly/app/__init__.py` (empty)
- Create: `draftly/app/auth.py` (port)
- Create: `draftly/app/main.py`
- Test: `draftly/tests/api/test_health.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/api/test_health.py`:

```python
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def test_health(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/api/test_health.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app'`

- [ ] **Step 3: Port `draftly/app/auth.py` from `agent/src/api/auth.py`**

Copy the file, apply the import rewrite map (`from src.config import settings` → `from config import settings`). Keep `ClerkAuthError`, `get_verified_token`, `require_admin_role`, `require_reviewer_role` unchanged.

(CARRY-FORWARD fix ③ from the Task 5 review: `app/auth.py` is the first runtime consumer of PyJWT. Move `PyJWT>=2.10.0` from the `dev` dependency group to `project.dependencies` as `PyJWT[crypto]>=2.10.0` in `draftly/pyproject.toml` — the `[crypto]` extra pulls in `cryptography`, required for `jwt.PyJWKClient` RS256 verification — then run `uv lock`.)

- [ ] **Step 4: Write `draftly/app/main.py`**

SP1 shell — no flusher/traces/hill-climber yet:

```python
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI

from app.routes import drift, events, evaluations, health, memory
from memory.cockroachdb import close_pool, get_pool

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    await get_pool()
    logger.info("draftly_started")
    yield
    await close_pool()


app = FastAPI(title="Draftly", lifespan=lifespan)

app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(events.router, prefix="/api/events", tags=["events"])
app.include_router(memory.router, prefix="/api/memory", tags=["memory"])
app.include_router(drift.router, prefix="/api/drift", tags=["drift"])
app.include_router(evaluations.router, prefix="/api/evaluations", tags=["evaluations"])
```

- [ ] **Step 5: Create the route modules (stubs + health)**

`draftly/app/routes/__init__.py` — empty.

`draftly/app/routes/health.py`:

```python
from __future__ import annotations

from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}
```

`draftly/app/routes/events.py`:

```python
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_verified_token
from domain.events import DocumentationEvent, EventType
from memory.cockroachdb import fetch_all
from runtime.events import store_event

router = APIRouter()


@router.get("")
async def list_events(
    org_id: str = "", limit: int = 50,
    token: dict = Depends(get_verified_token),
) -> dict:
    org = token.get("org_id") or org_id
    rows = await fetch_all(
        """
        SELECT id::text, dedup_key, event_type, source, repository, actor, priority, status, created_at
        FROM documentation_events
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        """,
        org,
        limit,
    )
    return {"events": rows}


@router.post("/ingest")
async def ingest_event(
    event: DocumentationEvent, token: dict = Depends(get_verified_token)
) -> dict:
    await store_event(event)
    return {"dedup_key": event.dedup_key}
```

`draftly/app/routes/memory.py` (ported from `agent/src/api/routes/memory.py` — copy the module, rewrite imports `from src.database import ...` → `from memory.cockroachdb import ...`, `from src.api.auth import get_verified_token` → `from app.auth import get_verified_token`, and the local `from src.memory.vector_store import search_similar` inside `search_memory` → `from memory.vector_store import search_similar`).

`draftly/app/routes/drift.py`:

```python
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_verified_token

router = APIRouter()


@router.get("")
async def list_drift(token: dict = Depends(get_verified_token)) -> dict:
    return {"records": []}
```

`draftly/app/routes/evaluations.py`:

```python
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_verified_token

router = APIRouter()


@router.get("")
async def list_evaluations(token: dict = Depends(get_verified_token)) -> dict:
    return {"runs": []}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `uv run pytest tests/api/test_health.py -v`
Expected: PASS

- [ ] **Step 7: Verify the server boots**

Run: `uv run uvicorn app.main:app --port 8001` in one terminal, then `curl -s http://localhost:8001/api/health` in another.
Expected: `{"status":"ok"}`

- [ ] **Step 8: Commit**

```bash
git add draftly/app/ draftly/tests/api/ draftly/pyproject.toml draftly/uv.lock
git commit -m "feat(draftly): FastAPI shell with auth, health, events, memory, stubs"
```

(COMMITTED `96178c7` + fix `017e951`. REVIEW CARRY-FORWARD: ① FastAPI 0.141+ `dump_json` fast-path CANNOT serialize `asyncpg.Record` → `GET /api/events` and `GET /api/memory/versions` returned 500 on real rows; fixed with `[dict(row) for row in rows]` in both routes. ② `limit` is now `Query(50, ge=1, le=500)` (was unbounded → 500 on negative). ③ `POST /api/events/ingest` for an unknown org mapped to 400 (`asyncpg.ForeignKeyViolationError`) instead of 500. ④ `org_id` query-param fallback (`token.get("org_id") or org_id`) lets a token-holder read any org — remove when real auth lands (SP4). ⑤ lifespan `get_pool()` unguarded — unreachable DB fails the app at boot; add log-and-degrade later. ⑥ malformed `clerk_publishable_key` → `binascii.Error` → 500 (inherited); `_jwks_client` cached forever once built. ⑦ StarletteDeprecationWarning (httpx→httpx2) surfaces under TestClient; harmless. All fixes verified live: ingest 200 + dedup_key listed, drift/eval/memstats 200, bad limit 422, unknown org 400.)

---

### Task 15: API tests for events, memory, drift, evaluations

**Files:**
- Test: `draftly/tests/api/test_api_routes.py`

- [ ] **Step 1: Write the failing test**

`draftly/tests/api/test_api_routes.py` (dependency-overrides auth; live DB for events/memory):

```python
import pytest

from fastapi.testclient import TestClient

from app.auth import get_verified_token
from app.main import app
from domain.events import DocumentationEvent, EventType

MOCK_TOKEN = {
    "user_id": "u1",
    "org_id": "org_x",
    "org_role": "admin",
    "raw": {},
}


@pytest.fixture(autouse=True)
def patch_auth() -> None:
    app.dependency_overrides[get_verified_token] = lambda: MOCK_TOKEN
    yield
    app.dependency_overrides.pop(get_verified_token, None)


def test_events_ingest_and_list() -> None:
    with TestClient(app) as client:
        event = DocumentationEvent(
            event_type=EventType.MANUAL,
            source="cli",
            org_id="org_x",
            payload={"entity_id": "task-5"},
        )
        resp = client.post("/api/events/ingest", json=event.model_dump())
        assert resp.status_code == 200

        listing = client.get("/api/events")
        assert listing.status_code == 200
        keys = [e["dedup_key"] for e in listing.json()["events"]]
        assert "manual.*:cli:task-5" in keys


def test_drift_and_evaluation_stubs() -> None:
    with TestClient(app) as client:
        assert client.get("/api/drift").json() == {"records": []}
        assert client.get("/api/evaluations").json() == {"runs": []}
```

(NOTES: the plan's original `unittest.mock.patch("app.routes.events.get_verified_token")` approach CANNOT work — FastAPI captures the dependency callable at route-definition time (`Depends(get_verified_token)`), so later module-level patching is a no-op and every authed route returns 401. Use `app.dependency_overrides[get_verified_token]` instead, as above. `store_event` returns `bool` and persists `dedup_key` (see Task 14 `list_events` SELECT, which now includes `dedup_key`).)

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/api/test_api_routes.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app.routes'` (Task 15 runs after Task 14 lands) — or, if run post-Task-14, FAIL on the events ingest (e.g. the row is missing from the listing) — confirm the auth override is being honored (no 401).

- [ ] **Step 3: Run test to verify it passes**

Run: `uv run pytest tests/api/test_api_routes.py -v`
Expected: PASS (run twice — ingest of the same `entity_id` is idempotent via `ON CONFLICT (org_id, dedup_key) DO NOTHING`, so re-runs still list the event).

- [ ] **Step 4: Commit**

```bash
git add draftly/tests/api/test_api_routes.py
git commit -m "test(draftly): API route coverage for events, drift, evaluations"
```
```

---

### Task 16: CI workflow + final verification

**Files:**
- Create: `draftly/.github/workflows/ci.yml`

- [ ] **Step 1: Write `draftly/.github/workflows/ci.yml`**

Mirrors `agent/.github/workflows/ci.yml`:

```yaml
name: Draftly CI

on:
  push:
    branches: [main, develop, master]
  pull_request:
    branches: [main, develop, master]

jobs:
  lint:
    runs-on: ubuntu-latest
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
      - run: uv run ruff check .

  typecheck:
    runs-on: ubuntu-latest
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
      - run: uv run mypy .

  test:
    runs-on: ubuntu-latest
    needs: [lint, typecheck]
    defaults:
      run:
        working-directory: draftly
    services:
      cockroachdb:
        image: cockroachdb/cockroach:latest
        ports:
          - 26258:26258
        env:
          COCKROACH_ARGS: start-single-node --insecure --sql-addr=0.0.0.0:26258
        options: >-
          --health-cmd "curl -f http://localhost:8080/health?ready=1"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 10
    env:
      COCKROACHDB_URL: postgresql://root@localhost:26258/defaultdb?sslmode=disable
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - uses: astral-sh/setup-uv@v3
      - run: uv sync --dev
      - run: uv run python scripts/init_db.py
      - run: uv run pytest tests/ -v
```

- [ ] **Step 2: Run the full local gate**

Run (from `draftly/`):
1. `uv run ruff check .`
2. `uv run mypy .`
3. `uv run pytest tests/ -v`
Expected: all green (any mypy errors in ported modules are fixed by adding `# type: ignore` on the offending lines, matching agent/ conventions).

- [ ] **Step 3: Fix any ported-module lint/type errors**

For ruff: prefer local imports kept from the source. For mypy: add targeted `# type: ignore[code]` comments on the offending lines, mirroring `agent/`. Re-run the gate until clean.

- [ ] **Step 4: Commit**

```bash
git add draftly/.github/workflows/ci.yml
git commit -m "ci(draftly): lint, typecheck, and live-CockroachDB test pipeline"
```

(COMMITTED `67d3374`. VALIDATED against the real `cockroachdb/cockroach:latest` image (v26.2.5) in the exact service-container configuration — `curl` IS present in the image, the curl health check reaches `:8080`, `COCKROACH_ARGS` is honored, `defaultdb` auto-created, `--sql-addr=0.0.0.0:26258` passes; full pipeline green from a no-`.env` state (43 passed, 1 skipped paid-embedding; ruff + mypy clean; `uv lock --check` clean). FOLLOW-UPS (non-blocking): pin the cockroach image (`:latest-v26.2` or a tag), add `concurrency` group, `timeout-minutes`, and `permissions: contents: read`.)

---

## Self-Review

**Spec coverage:** F1 (Task 16 gate), F2 (Task 5), F3 (Tasks 6–7), F4 (Task 8), F5 (Tasks 14–15), F6 (Tasks 9–13), F7 (Task 16). N1 (Tasks 9–13 keep agent contracts; import-rewrite map fixed at top), N2 (no harness/DeepEval code; consolidation LLM stubbed), N3 (no flusher/telemetry/scheduler scaffolding; `scheduler_enabled` and `evaluation_thresholds` declared-but-unconsumed), N4 (all ported tables carry `org_id ... ON DELETE CASCADE`; schema copied from agent). Success criteria map to Tasks 5, 7, 8, 14, 16.

**Placeholder scan:** No "TBD"/"similar to Task N" steps; every new file carries full code; every port names the exact `agent/` source path and the exact rewrite.

**Type consistency:** `DocumentationEvent` uses `event_type: EventType`, `org_id: str`, `payload`, `dedup_key` consistently across Tasks 6, 8, 14, 15. `store_event` is the single persistence entry (Task 8) reused by routes (Task 14) and tests (Task 8, 15). `EventRouter.route(store=...)` matches Task 8 tests.

## Review Carry-Forward Notes

Seed-shape decisions taken in review, to keep in mind in later stages:

- **Entity-less dedup (Task 6):** `DocumentationEvent.dedup_key` falls back to a cached per-instance salt for events without a payload `entity_id`/`id`, so distinct `MANUAL`/`SCHEDULED` events are never collapsed by `store_event`'s `UNIQUE (org_id, dedup_key)`. If SP4's scheduler wants explicit dedup of repeated scheduled runs, the scheduler must supply a deterministic `entity_id` (e.g. a job/run id).
- **`occurred_at` dropped (Task 6):** the model records no occurrence timestamp; `documentation_events.created_at` (DB default) is the only time. If a later stage needs source-occurrence time, add a column + normalizer mapping at that point.
- **String IDs vs UUID FKs (Task 7, SP5/SP6):** domain `*_id` fields (`event_id`, `run_id`, `evaluation_id`, `review_id`) are `str`, but `drift_records.event_id`, `evaluation_failures.evaluation_run_id`, `review_sessions.id` are UUID columns. Before SP5/SP6 serializers write these, define the exact column mapping per field (e.g. `run_id` → `evaluation_runs.agent_run_id` vs `.id`) and convert to `uuid.UUID` at the boundary.
- **Severity vocabulary (Task 7, SP5):** `domain.impact.Severity` is `low/medium/high/critical`; `drift_records.severity CHECK` is `info/warning/critical`. Align one side when SP5 lands.
- **`DocumentationPublication.decision` (Task 7):** inline `Literal["publish","draft","skip"]`; consider promoting to a named StrEnum before serializers reuse it.
- **Task 8 `store_event`:** implement with `INSERT ... ON CONFLICT (org_id, dedup_key) DO NOTHING` (concurrent-safe dedup) rather than the SELECT-then-INSERT shown in the task body — the `UNIQUE` constraint backs it.
- **`EventRouter.route` dispatch semantic (Task 8):** dispatch is UNCONDITIONAL — dedup guards persistence only. A redelivered webhook (same `dedup_key`) returns `False` from `store_event` but still runs handlers, enabling at-least-once processing with idempotent handlers (retry after a partial handler crash). Handlers must therefore be idempotent; a handler exception aborts remaining handlers and propagates (event stays `pending`; a future retry/queue layer is SP4 scope). Do not change to skip-dispatch-on-dup without revisiting the retry semantics.
- **Live-DB test pattern (Task 8):** copy the `isolated_db` fixture approach (non-autouse, per-test pool close, org seed, event_type-scoped sweep at setup+teardown) for later live-DB test modules (Tasks 14–15).
- **`reset_vector_store()` (Task 9, schedule for Tasks 12–13):** `get_vector_store()` caches loop-bound module globals (`_engine`/`_vector_store`). Tests close the asyncpg pool but not the vector store; a later function-scoped test on a fresh loop will hit "engine bound to a different loop". Add `reset_vector_store()` (mirroring `close_pool`) and call it in vector-store test teardown when Tasks 12–13 start reusing it.
- **Paid embedding calls in tests (Task 9):** `test_hybrid_search_needs_schema` runs a real embedding call whenever `REQUESTY_API_KEY` is set (CI and dev machines pay per run, and it hard-fails — not skips — if the DB is unreachable while the key is set). If cost becomes a concern, amend the plan with a second gate (e.g. `DRAFTLY_RUN_PAID_TESTS`); the committed skipif is the current contract.
- **`create_clerk_user` check-then-act (Task 10):** SELECT-then-INSERT inherited verbatim from agent; two concurrent creates for the same new `clerk_user_id` can race (one fails on `UNIQUE(clerk_user_id)`). When the "faithful port" constraint is lifted, replace with `ON CONFLICT (clerk_user_id) DO UPDATE ... RETURNING id`. `store_memory` is already atomic (`INSERT ... ON CONFLICT (org_id, key) DO UPDATE`).
- **`store_memory` key scope quirk (Task 10/11):** uniqueness is `(org_id, key)` — re-storing the same key under a different `memory_type` keeps the original `memory_type`. Inherited from agent; remember when Task 11 layers episodic/procedural keys on the same org.
- **Task 12 test adaptations (committed `ab4585f`):** `agent_workflows.thread_id` is a UUID FK → the test seeds `support_threads` via `ON CONFLICT (org_id, channel_id, thread_id) DO NOTHING`; `reviewers` has a partial unique index `(org_id, email) WHERE email IS NOT NULL` → per-run unique email `grace+{uuid4 hex8}`. FOLLOW-UP: these tests accumulate `reviewers`/`agent_workflows` rows per run (no teardown; `memory_db` does no cleanup) — add per-test teardown (delete returned reviewer/workflow ids) or fixture cleanup once more domain tests land.
- **Task 13 config (`config.py`):** must add `consolidation_enabled`/`consolidation_interval_hours`/`consolidation_batch_size` (mirror agent `config.py:119-122`); `consolidation.py` reads `consolidation_batch_size` and `llm_model` (already present). The LLM import becomes a raising stub until SP3. Port constraint note: `store_discord_workflow` inserts `discord_workflows.workflow_run_id` which lacks `ON DELETE CASCADE` — agent-faithful (see note ④), revisit at SP4.
