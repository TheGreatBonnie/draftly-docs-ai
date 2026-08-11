# Enhanced Draftly — Phase 0 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the `draftly/` platform package — configuration, domain object model, fresh CockroachDB schema + migrations, event router with GitHub/Slack normalizers, memory pool + vector store, Clerk-authenticated FastAPI shell, LLM factory, a Deep-Agents smoke agent, and the seeded RelayOps v0.1 repo.

**Architecture:** Greenfield build in `draftly/` per the approved spec `docs/superpowers/specs/2026-08-10-enhanced-draftly-platform-design.md`. Imports are **flat from the `draftly/` project root** (`from domain.events import ...`, `from app.main import app`) — the same convention as the legacy `agent/` submodule (`from src...`). The spec's `draftly.app.main` reference is cosmetic; uvicorn runs `uv run uvicorn app.main:app` from inside `draftly/`. Tests run against a live CockroachDB when `COCKROACHDB_URL`/`DRAFTLY_DATABASE_URL` is set; otherwise live-DB tests are skipped.

**Tech Stack:** Python 3.11, uv, FastAPI, asyncpg, pydantic v2, structlog, langchain-core/openai, langchain-cockroachdb (CSPANN vector store, 3072-dim), deepagents>=0.6.8, PyJWT (Clerk HS256), pytest/pytest-asyncio, ruff, mypy.

**Working directory:** all commands run from `/Applications/Projects/hackathon/draftly-ai/draftly` unless stated. Commits go to the root repo (draftly/ is a plain directory of the superproject): `git -C /Applications/Projects/hackathon/draftly-ai add draftly/...`.

**Note on existing files:** `draftly/` may contain files from earlier work. Tasks that create a file **overwrite its full contents** as shown. Ignore current contents; the code in each task is authoritative.

---

## Task 1: Package skeleton, pyproject, and settings

**Files:**

- Create: `draftly/pyproject.toml` (overwrite)
- Create: `draftly/config.py` (overwrite)
- Create: `draftly/.env.example`
- Create: `draftly/tests/test_config.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/test_config.py`:

```python
from config import Settings


def test_settings_defaults() -> None:
    settings = Settings(
        _env_file=None,
        cockroachdb_url="postgresql://root@localhost:26257/defaultdb?sslmode=disable",
        requesty_api_key="key-123",
    )
    assert settings.cockroachdb_url.startswith("postgresql://")
    assert settings.requesty_api_key == "key-123"
    assert settings.requesty_base_url == "https://api.requesty.ai/v1"
    assert settings.llm_model == "tensorx/deepseek-v4-flash"
    assert settings.embedding_model == "azure/openai/text-embedding-3-large@francecentral"
    assert settings.eval_pass_threshold == 0.9
    assert settings.eval_max_repair_iterations == 3
    assert settings.log_level == "info"


def test_settings_reads_env() -> None:
    settings = Settings(
        _env_file=None,
        requesty_api_key="from-env",
        llm_model="custom/model",
    )
    assert settings.requesty_api_key == "from-env"
    assert settings.llm_model == "custom/model"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_config.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'config'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/pyproject.toml` (overwrite existing):

```toml
[build-system]
requires = ["setuptools>=75.0.0"]
build-backend = "setuptools.build_meta"

[project]
name = "draftly"
version = "0.1.0"
description = "Autonomous documentation engineering platform"
readme = "README.md"
requires-python = ">=3.11"
dependencies = [
    "fastapi>=0.115.0",
    "uvicorn>=0.30.0",
    "httpx>=0.27.0",
    "pydantic>=2.9.0",
    "pydantic-settings>=2.5.0",
    "python-dotenv>=1.0.0",
    "asyncpg>=0.30.0",
    "structlog>=24.0.0",
    "pyjwt>=2.8.0",
    "langchain>=1.0.0",
    "langchain-core>=1.0.0",
    "langchain-openai>=1.3.5",
    "langchain-cockroachdb>=0.3.0",
    "sqlalchemy>=2.0.0",
    "deepagents>=0.6.8",
]

[project.optional-dependencies]
dev = [
    "pytest>=8.0.0",
    "pytest-asyncio>=0.24.0",
    "ruff>=0.6.0",
    "mypy>=1.11.0",
]

[tool.ruff]
target-version = "py311"
line-length = 100

[tool.ruff.lint]
select = ["E", "F", "I", "N", "W", "UP"]

[tool.mypy]
python_version = "3.11"
warn_return_any = true
warn_unused_configs = true
disallow_untyped_defs = true

[[tool.mypy.overrides]]
module = ["asyncpg.*", "langchain_cockroachdb.*", "langchain_openai.*", "sqlalchemy.*", "deepagents.*", "pytest_asyncio.*"]
ignore_missing_imports = true

[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
pythonpath = ["."]
```

Create `draftly/config.py` (overwrite existing):

```python
from __future__ import annotations

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    log_level: str = "info"
    app_url: str = "http://localhost:8000"

    cockroachdb_url: str = ""
    requesty_api_key: str = ""
    requesty_base_url: str = "https://api.requesty.ai/v1"
    llm_model: str = "tensorx/deepseek-v4-flash"
    embedding_model: str = "azure/openai/text-embedding-3-large@francecentral"
    llm_timeout: int = 60
    llm_max_retries: int = 2

    clerk_publishable_key: str = ""
    clerk_signing_secret: str = "change-me"

    github_webhook_secret: str = ""
    github_token: SecretStr = SecretStr("")
    github_docs_repo: str = ""

    slack_signing_secret: SecretStr = SecretStr("")
    slack_bot_token: SecretStr = SecretStr("")

    eval_pass_threshold: float = 0.9
    eval_max_repair_iterations: int = 3
    event_capture_enabled: bool = True


settings = Settings()
```

Create `draftly/.env.example`:

```
COCKROACHDB_URL=postgresql://root@localhost:26257/defaultdb?sslmode=disable
REQUESTY_API_KEY=
REQUESTY_BASE_URL=https://api.requesty.ai/v1
LLM_MODEL=tensorx/deepseek-v4-flash
EMBEDDING_MODEL=azure/openai/text-embedding-3-large@francecentral
CLERK_PUBLISHABLE_KEY=
CLERK_SIGNING_SECRET=
GITHUB_WEBHOOK_SECRET=
GITHUB_TOKEN=
GITHUB_DOCS_REPO=
SLACK_SIGNING_SECRET=
SLACK_BOT_TOKEN=
APP_URL=http://localhost:8000
EVAL_PASS_THRESHOLD=0.9
EVAL_MAX_REPAIR_ITERATIONS=3
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv sync --dev && uv run pytest tests/test_config.py -v`
Expected: PASS (2 passed)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/pyproject.toml draftly/config.py draftly/.env.example draftly/tests/test_config.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): package skeleton, settings, and config tests"
```

---

## Task 2: Domain model — DocumentationEvent

**Files:**

- Create: `draftly/domain/__init__.py`
- Create: `draftly/domain/events.py`
- Create: `draftly/tests/domain/test_events.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/domain/test_events.py`:

```python
import uuid

import pytest
from pydantic import ValidationError

from domain.events import DocumentationEvent, EventStatus, EventType


def test_event_round_trip() -> None:
    event = DocumentationEvent(
        type=EventType.PR_OPENED,
        source="github",
        repository="acme/relayops",
        actor="alice",
        entity_id="12",
        payload={"pull_request": {"number": 12}},
        related_entities=["docs-needed"],
        priority=8,
    )
    data = event.model_dump_json()
    restored = DocumentationEvent.model_validate_json(data)
    assert restored == event
    assert restored.type == EventType.PR_OPENED
    assert restored.status == EventStatus.RECEIVED


def test_dedup_key() -> None:
    event = DocumentationEvent(
        type=EventType.SLACK_SUPPORT_QUESTION,
        source="slack",
        entity_id="C123:1700000000.000001",
    )
    assert event.dedup_key == "slack:slack.support_question:C123:1700000000.000001"


def test_priority_validation() -> None:
    with pytest.raises(ValidationError):
        DocumentationEvent(type=EventType.PR_OPENED, source="github", entity_id="1", priority=99)


def test_extra_fields_rejected() -> None:
    with pytest.raises(ValidationError):
        DocumentationEvent(type=EventType.PR_OPENED, source="github", entity_id="1", bogus=True)


def test_event_type_values() -> None:
    assert EventType.RELEASE_CREATED.value == "github.release.created"
    assert EventType.SCHEDULED_DOCUMENTATION_AUDIT.value == "scheduled.documentation_audit"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/domain/test_events.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'domain'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/domain/__init__.py`:

```python
"""Pure pydantic business objects — the vocabulary every Draftly layer speaks."""
```

Create `draftly/domain/events.py`:

```python
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field, model_validator


class EventType(StrEnum):
    PR_OPENED = "github.pr.opened"
    PR_MERGED = "github.pr.merged"
    RELEASE_CREATED = "github.release.created"
    ISSUE_CREATED = "github.issue.created"
    SLACK_SUPPORT_QUESTION = "slack.support_question"
    DISCORD_SUPPORT_QUESTION = "discord.support_question"
    SCHEDULED_DOCUMENTATION_AUDIT = "scheduled.documentation_audit"
    SCHEDULED_DEEPEVAL_EVALUATION = "scheduled.deepeval_evaluation"
    SCHEDULED_SUPPORT_MINING = "scheduled.support_mining"
    MANUAL_DOCUMENTATION_REVIEW = "manual.documentation_review"


class EventStatus(StrEnum):
    RECEIVED = "received"
    PROCESSED = "processed"
    FAILED = "failed"
    SKIPPED = "skipped"


class DocumentationEvent(BaseModel):
    model_config = {"extra": "forbid"}

    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    type: EventType
    source: str
    repository: str | None = None
    actor: str | None = None
    entity_id: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    payload: dict[str, Any] = Field(default_factory=dict)
    related_entities: list[str] = Field(default_factory=list)
    priority: int = 5
    status: EventStatus = EventStatus.RECEIVED

    @property
    def dedup_key(self) -> str:
        return f"{self.source}:{self.type.value}:{self.entity_id}"

    @model_validator(mode="after")
    def _validate_priority(self) -> DocumentationEvent:
        if not 1 <= self.priority <= 10:
            raise ValueError("priority must be between 1 and 10")
        return self
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/domain/test_events.py -v`
Expected: PASS (5 passed)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/domain
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): DocumentationEvent domain model"
```

---

## Task 3: Domain model — impact, plan, change, evaluation, review, publication

**Files:**

- Create: `draftly/domain/impact.py`
- Create: `draftly/domain/plan.py`
- Create: `draftly/domain/change.py`
- Create: `draftly/domain/evaluation.py`
- Create: `draftly/domain/review.py`
- Create: `draftly/domain/publication.py`
- Create: `draftly/tests/domain/test_objects.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/domain/test_objects.py`:

```python
import uuid

import pytest
from pydantic import ValidationError

from domain.change import ChangeStatus, DocumentationChange
from domain.evaluation import DocumentationEvaluation, EvaluationFailure, EvalStatus, MetricResult, Severity
from domain.impact import DocumentationImpact, ImpactSeverity
from domain.plan import DocumentationPlan
from domain.publication import DocumentationPublication, PublicationStatus
from domain.review import DocumentationReview, ReviewDecision


def test_impact_round_trip() -> None:
    impact = DocumentationImpact(
        event_id=uuid.uuid4(),
        change_summary="Retry policies added to workflows",
        severity=ImpactSeverity.HIGH,
        affected_documents=["docs/workflows.md", "docs/configuration.md"],
        evidence=["PR #12 changed src/relayops/workflows.py"],
    )
    restored = DocumentationImpact.model_validate_json(impact.model_dump_json())
    assert restored == impact
    assert restored.severity == ImpactSeverity.HIGH


def test_plan_round_trip() -> None:
    plan = DocumentationPlan(
        event_id=uuid.uuid4(),
        strategy="Document retry configuration and failure behavior",
        tasks=["Update workflows.md", "Add retry example to configuration.md"],
        affected_pages=["docs/workflows.md"],
        evidence=["PR #12", "Release v0.2.0"],
    )
    assert DocumentationPlan.model_validate_json(plan.model_dump_json()) == plan


def test_change_defaults_and_validation() -> None:
    change = DocumentationChange(
        event_id=uuid.uuid4(),
        document="docs/workflows.md",
        body="# Workflows\n\nRetries are configured with `max_attempts`.",
        rationale="PR #12 introduced retry policies",
        sources=["PR #12"],
    )
    assert change.status == ChangeStatus.DRAFT
    with pytest.raises(ValidationError):
        DocumentationChange(event_id=uuid.uuid4(), document="", body="x")


def test_evaluation_failure_and_run() -> None:
    failure = EvaluationFailure(
        metric="documentation_accuracy",
        score=0.71,
        threshold=0.9,
        severity=Severity.HIGH,
        reason="OAuth example uses deprecated parameter",
        evidence=["PR #421 changed auth API"],
        affected_files=["docs/authentication.md"],
        suggested_action="Update OAuth example and migration instructions",
    )
    evaluation = DocumentationEvaluation(
        run_id=uuid.uuid4(),
        event_id=uuid.uuid4(),
        metrics=[MetricResult(name="documentation_accuracy", score=0.71, threshold=0.9)],
        failures=[failure],
        status=EvalStatus.FAILED,
    )
    restored = DocumentationEvaluation.model_validate_json(evaluation.model_dump_json())
    assert restored.failures[0].affected_files == ["docs/authentication.md"]
    assert restored.status == EvalStatus.FAILED
    assert not failure.resolved


def test_review_and_publication() -> None:
    review = DocumentationReview(
        evaluation_id=uuid.uuid4(),
        decision=ReviewDecision.APPROVE,
        reviewer="bob",
    )
    publication = DocumentationPublication(
        review_id=review.id,
        target_repo="acme/relayops-docs",
        pr_number=18,
        url="https://github.com/acme/relayops-docs/pull/18",
        status=PublicationStatus.OPENED,
    )
    assert DocumentationReview.model_validate_json(review.model_dump_json()) == review
    assert DocumentationPublication.model_validate_json(publication.model_dump_json()) == publication
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/domain/test_objects.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'domain.impact'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/domain/impact.py`:

```python
from __future__ import annotations

import uuid
from enum import StrEnum

from pydantic import BaseModel, Field


class ImpactSeverity(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class DocumentationImpact(BaseModel):
    event_id: uuid.UUID
    change_summary: str
    severity: ImpactSeverity
    affected_documents: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
```

Create `draftly/domain/plan.py`:

```python
from __future__ import annotations

import uuid

from pydantic import BaseModel, Field


class DocumentationPlan(BaseModel):
    event_id: uuid.UUID
    strategy: str
    tasks: list[str] = Field(default_factory=list)
    affected_pages: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
```

Create `draftly/domain/change.py`:

```python
from __future__ import annotations

import uuid
from enum import StrEnum

from pydantic import BaseModel, Field, field_validator


class ChangeStatus(StrEnum):
    DRAFT = "draft"
    NEEDS_REVIEW = "needs_review"
    APPROVED = "approved"
    PUBLISHED = "published"


class DocumentationChange(BaseModel):
    event_id: uuid.UUID
    document: str
    body: str
    rationale: str = ""
    sources: list[str] = Field(default_factory=list)
    status: ChangeStatus = ChangeStatus.DRAFT

    @field_validator("document")
    @classmethod
    def _document_not_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("document must not be empty")
        return value
```

Create `draftly/domain/evaluation.py`:

```python
from __future__ import annotations

import uuid
from enum import StrEnum

from pydantic import BaseModel, Field


class Severity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class EvalStatus(StrEnum):
    RUNNING = "running"
    PASSED = "passed"
    FAILED = "failed"


class MetricResult(BaseModel):
    name: str
    score: float
    threshold: float
    reason: str | None = None


class EvaluationFailure(BaseModel):
    metric: str
    score: float
    threshold: float
    severity: Severity = Severity.MEDIUM
    reason: str = ""
    evidence: list[str] = Field(default_factory=list)
    affected_files: list[str] = Field(default_factory=list)
    suggested_action: str | None = None
    resolved: bool = False


class DocumentationEvaluation(BaseModel):
    run_id: uuid.UUID
    event_id: uuid.UUID
    metrics: list[MetricResult] = Field(default_factory=list)
    failures: list[EvaluationFailure] = Field(default_factory=list)
    status: EvalStatus = EvalStatus.RUNNING
```

Create `draftly/domain/review.py`:

```python
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import StrEnum

from pydantic import BaseModel, Field


class ReviewDecision(StrEnum):
    APPROVE = "approve"
    REVISE = "revise"
    REJECT = "reject"


class DocumentationReview(BaseModel):
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    evaluation_id: uuid.UUID
    decision: ReviewDecision
    feedback: str | None = None
    reviewer: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
```

Create `draftly/domain/publication.py`:

```python
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import StrEnum

from pydantic import BaseModel, Field


class PublicationStatus(StrEnum):
    DRAFT = "draft"
    PENDING = "pending"
    OPENED = "opened"
    MERGED = "merged"
    FAILED = "failed"


class DocumentationPublication(BaseModel):
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    review_id: uuid.UUID
    target_repo: str
    pr_number: int | None = None
    url: str | None = None
    status: PublicationStatus = PublicationStatus.PENDING
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/domain/ -v`
Expected: PASS (10 passed total across both domain test files)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/domain
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): domain operation object models"
```

---

## Task 4: CockroachDB schema, migrations, and init script

**Files:**

- Create: `draftly/infrastructure/cockroachdb/schema.sql`
- Create: `draftly/infrastructure/cockroachdb/migrations/001_add_event_priority_index.sql`
- Create: `draftly/memory/__init__.py`
- Create: `draftly/memory/cockroachdb.py`
- Create: `draftly/scripts/__init__.py`
- Create: `draftly/scripts/init_db.py`
- Create: `draftly/tests/test_schema.py`
- Create: `draftly/tests/conftest.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/conftest.py`:

```python
from __future__ import annotations

import os

import pytest
import pytest_asyncio

from config import settings


def db_url() -> str:
    return os.getenv("DRAFTLY_DATABASE_URL") or os.getenv("COCKROACHDB_URL") or ""


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "live_db: requires a live CockroachDB")


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    if db_url():
        return
    skip = pytest.mark.skip(reason="live CockroachDB not configured (set COCKROACHDB_URL)")
    for item in items:
        if "live_db" in item.keywords:
            item.add_marker(skip)


@pytest_asyncio.fixture(scope="session")
async def db_ready() -> str:
    url = db_url()
    if not url:
        pytest.skip("live CockroachDB not configured")
    settings.cockroachdb_url = url
    from scripts.init_db import init_db

    await init_db(url)
    return url
```

Create `draftly/tests/test_schema.py`:

```python
import pytest

from memory.cockroachdb import fetch_all


@pytest.mark.live_db
async def test_schema_applies_and_tables_exist(db_ready: str) -> None:
    rows = await fetch_all(
        "SELECT table_name FROM information_schema.tables "
        "WHERE table_schema = 'public' ORDER BY table_name"
    )
    names = {row["table_name"] for row in rows}
    expected = {
        "documentation_events",
        "evaluation_runs",
        "evaluation_failures",
        "drift_records",
        "documentation_impact_analyses",
        "documentation_plans",
        "documentation_changes",
        "documentation_pages",
        "documentation_versions",
        "documentation_decisions",
        "memory_domains",
        "memory_entries",
        "memory_links",
        "embeddings",
        "human_reviews",
        "publication_records",
        "documentation_scores",
        "scheduled_jobs",
        "job_runs",
        "agent_runs",
        "organizations",
        "clerk_users",
        "user_organizations",
        "github_installations",
        "slack_installations",
        "reviewers",
        "schema_migrations",
    }
    assert expected <= names


@pytest.mark.live_db
async def test_migrations_recorded(db_ready: str) -> None:
    rows = await fetch_all("SELECT id, name FROM schema_migrations ORDER BY id")
    assert rows == [{"id": 1, "name": "001_add_event_priority_index.sql"}]


@pytest.mark.live_db
async def test_init_is_idempotent(db_ready: str) -> None:
    from scripts.init_db import init_db

    await init_db(db_ready)
    rows = await fetch_all("SELECT id FROM schema_migrations ORDER BY id")
    assert [row["id"] for row in rows] == [1]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_schema.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'memory.cockroachdb'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/infrastructure/cockroachdb/schema.sql`:

```sql
-- Draftly platform schema (Phase 0 foundation)
-- CockroachDB dialect: STRING, TIMESTAMPTZ, JSONB, UUID, VECTOR.
SET CLUSTER SETTING feature.vector_index.enabled = true;

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_org_id STRING NOT NULL UNIQUE,
    name STRING NOT NULL,
    slack_workspace_id STRING,
    discord_guild_id STRING,
    discord_trigger_channels JSONB DEFAULT '[]'::JSONB,
    github_org STRING,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documentation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    type STRING NOT NULL,
    source STRING NOT NULL,
    repository STRING,
    actor STRING,
    entity_id STRING NOT NULL,
    dedup_key STRING NOT NULL UNIQUE,
    priority INT8 NOT NULL DEFAULT 5,
    status STRING NOT NULL DEFAULT 'received',
    payload JSONB NOT NULL DEFAULT '{}'::JSONB,
    related_entities JSONB NOT NULL DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ,
    INDEX idx_events_org_created (org_id, created_at DESC),
    INDEX idx_events_type (type)
);

CREATE TABLE IF NOT EXISTS agent_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_id UUID REFERENCES documentation_events(id) ON DELETE SET NULL,
    thread_id STRING,
    status STRING NOT NULL DEFAULT 'running',
    checkpoint JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documentation_impact_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES documentation_events(id) ON DELETE CASCADE,
    change_summary STRING NOT NULL,
    severity STRING NOT NULL,
    affected_documents JSONB NOT NULL DEFAULT '[]'::JSONB,
    evidence JSONB NOT NULL DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documentation_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES documentation_events(id) ON DELETE CASCADE,
    strategy STRING NOT NULL,
    tasks JSONB NOT NULL DEFAULT '[]'::JSONB,
    affected_pages JSONB NOT NULL DEFAULT '[]'::JSONB,
    evidence JSONB NOT NULL DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documentation_changes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES documentation_events(id) ON DELETE CASCADE,
    document STRING NOT NULL,
    body STRING NOT NULL,
    rationale STRING NOT NULL DEFAULT '',
    sources JSONB NOT NULL DEFAULT '[]'::JSONB,
    status STRING NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drift_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    event_id UUID REFERENCES documentation_events(id) ON DELETE SET NULL,
    document STRING NOT NULL,
    severity STRING NOT NULL DEFAULT 'medium',
    evidence JSONB NOT NULL DEFAULT '[]'::JSONB,
    status STRING NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS evaluation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    agent_run_id UUID REFERENCES agent_runs(id) ON DELETE SET NULL,
    event_id UUID REFERENCES documentation_events(id) ON DELETE SET NULL,
    repository STRING,
    commit_sha STRING,
    pr_number INT8,
    release_version STRING,
    dataset_version STRING,
    score DECIMAL(5,4),
    status STRING NOT NULL DEFAULT 'running',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evaluation_failures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    evaluation_run_id UUID NOT NULL REFERENCES evaluation_runs(id) ON DELETE CASCADE,
    metric STRING NOT NULL,
    score DECIMAL(5,4) NOT NULL,
    threshold DECIMAL(5,4) NOT NULL,
    severity STRING NOT NULL DEFAULT 'medium',
    reason STRING NOT NULL DEFAULT '',
    evidence JSONB NOT NULL DEFAULT '[]'::JSONB,
    affected_document STRING,
    source_reference STRING,
    resolution STRING,
    resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS documentation_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    repository STRING NOT NULL,
    path STRING NOT NULL,
    title STRING NOT NULL DEFAULT '',
    status STRING NOT NULL DEFAULT 'current',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (org_id, repository, path)
);

CREATE TABLE IF NOT EXISTS documentation_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    page_id UUID NOT NULL REFERENCES documentation_pages(id) ON DELETE CASCADE,
    body STRING NOT NULL,
    change_id UUID REFERENCES documentation_changes(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documentation_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    repository STRING NOT NULL,
    title STRING NOT NULL,
    body STRING NOT NULL,
    source_references JSONB NOT NULL DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memory_domains (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    name STRING NOT NULL,
    description STRING NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (org_id, name)
);

CREATE TABLE IF NOT EXISTS memory_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    domain STRING NOT NULL,
    content STRING NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memory_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    from_entry_id UUID NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE,
    to_entry_id UUID NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE,
    relation STRING NOT NULL DEFAULT 'related',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (org_id, from_entry_id, to_entry_id, relation)
);

CREATE TABLE IF NOT EXISTS embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content STRING NOT NULL,
    embedding VECTOR(3072),
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    org_id STRING NOT NULL,
    content_type STRING,
    content_id STRING,
    workflow_id STRING,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    INDEX idx_embeddings_org (org_id),
    INDEX idx_embeddings_org_type (org_id, content_type),
    INDEX idx_embeddings_content_id (content_id)
);

CREATE VECTOR INDEX IF NOT EXISTS idx_embeddings_cspann ON embeddings (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS human_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    evaluation_id UUID REFERENCES evaluation_runs(id) ON DELETE SET NULL,
    decision STRING,
    feedback STRING,
    reviewer STRING,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_at TIMESTAMPTZ
);

-- Pending reviews have decision IS NULL (set by create_review); the HITL
-- decision endpoint fills it. Hence nullable above.

CREATE TABLE IF NOT EXISTS publication_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    review_id UUID REFERENCES human_reviews(id) ON DELETE SET NULL,
    target_repo STRING NOT NULL,
    pr_number INT8,
    url STRING,
    status STRING NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documentation_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    repository STRING NOT NULL,
    version STRING,
    score DECIMAL(5,4) NOT NULL,
    evaluation_run_id UUID REFERENCES evaluation_runs(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scheduled_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    job_type STRING NOT NULL,
    cron_spec STRING NOT NULL,
    enabled BOOL NOT NULL DEFAULT true,
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    job_id UUID REFERENCES scheduled_jobs(id) ON DELETE CASCADE,
    status STRING NOT NULL DEFAULT 'running',
    result JSONB,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

-- Settings & team domain: the org/integrations/membership tables the frontend
-- settings page depends on (GitHub/Slack cards, Discord status + trigger
-- channels, org switcher, team roles, reviewer registry). Shapes mirror the
-- committed foundation exactly, so existing clusters need no deltas.

CREATE TABLE IF NOT EXISTS clerk_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_user_id STRING NOT NULL UNIQUE,
    email STRING NOT NULL DEFAULT '',
    name STRING NOT NULL DEFAULT 'Unknown',
    avatar_url STRING NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES clerk_users(id) ON DELETE CASCADE,
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    role STRING NOT NULL DEFAULT 'org:member',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, org_id)
);

CREATE INDEX IF NOT EXISTS idx_user_org_user ON user_organizations(user_id);
CREATE INDEX IF NOT EXISTS idx_user_org_org ON user_organizations(org_id);

CREATE TABLE IF NOT EXISTS github_installations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    installation_id INT NOT NULL UNIQUE,
    github_org STRING NOT NULL,
    repositories JSONB DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_installations_org ON github_installations(org_id);
CREATE INDEX IF NOT EXISTS idx_installations_github_org ON github_installations(github_org);

CREATE TABLE IF NOT EXISTS slack_installations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING,
    team_id STRING NOT NULL,
    team_name STRING,
    bot_user_id STRING,
    bot_token STRING NOT NULL,
    bot_scopes STRING,
    user_id STRING NOT NULL,
    user_token STRING,
    user_scopes STRING,
    token_type STRING,
    installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (team_id)
);

CREATE INDEX IF NOT EXISTS idx_slack_installations_org ON slack_installations(org_id);
CREATE INDEX IF NOT EXISTS idx_slack_installations_team ON slack_installations(team_id);

-- Reviewer registry ("Team Roles"): org members with the reviewer role who may
-- register as documentation reviewers. Distinct from human_reviews, which
-- tracks per-evaluation review sessions.
CREATE TABLE IF NOT EXISTS reviewers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id STRING NOT NULL REFERENCES organizations(clerk_org_id) ON DELETE CASCADE,
    name STRING NOT NULL,
    email STRING,
    slack_user_id STRING,
    discord_user_id STRING,
    clerk_user_id STRING,
    notify_slack BOOL DEFAULT true,
    notify_discord BOOL DEFAULT false,
    notify_email BOOL DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reviewers_org ON reviewers(org_id);
CREATE INDEX IF NOT EXISTS idx_reviewers_active ON reviewers(is_active);
CREATE INDEX IF NOT EXISTS idx_reviewers_clerk_user ON reviewers(clerk_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviewers_email_org ON reviewers(org_id, email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviewers_slack_org ON reviewers(org_id, slack_user_id) WHERE slack_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviewers_discord_org ON reviewers(org_id, discord_user_id) WHERE discord_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviewers_clerk_user_org ON reviewers(org_id, clerk_user_id) WHERE clerk_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS schema_migrations (
    id INT8 PRIMARY KEY,
    name STRING NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Existing-cluster deltas (idempotent): the committed foundation already
-- created organizations, documentation_events, evaluation_runs, and
-- evaluation_failures with slightly different shapes.
-- CREATE TABLE IF NOT EXISTS never alters existing tables, so these inline
-- ALTERs (same pattern as the embeddings column promotion below) reconcile
-- them to the shapes above. Fresh clusters are unaffected (columns already
-- exist from the CREATE TABLEs; DROP COLUMN IF EXISTS is a no-op).
ALTER TABLE organizations DROP COLUMN IF EXISTS clerk_org_name;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS name STRING NOT NULL DEFAULT '';
ALTER TABLE documentation_events DROP COLUMN IF EXISTS event_type;
ALTER TABLE documentation_events ADD COLUMN IF NOT EXISTS type STRING NOT NULL DEFAULT '';
ALTER TABLE documentation_events ADD COLUMN IF NOT EXISTS entity_id STRING NOT NULL DEFAULT '';
ALTER TABLE documentation_events DROP COLUMN IF EXISTS status;
ALTER TABLE documentation_events ADD COLUMN IF NOT EXISTS status STRING NOT NULL DEFAULT 'received';
ALTER TABLE evaluation_runs ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES documentation_events(id) ON DELETE SET NULL;
ALTER TABLE evaluation_failures DROP COLUMN IF EXISTS affected_document;
ALTER TABLE evaluation_failures ADD COLUMN IF NOT EXISTS org_id STRING NOT NULL DEFAULT '' REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;
ALTER TABLE evaluation_failures ADD COLUMN IF NOT EXISTS severity STRING NOT NULL DEFAULT 'medium';
ALTER TABLE evaluation_failures ADD COLUMN IF NOT EXISTS evidence JSONB NOT NULL DEFAULT '[]'::JSONB;
ALTER TABLE evaluation_failures ADD COLUMN IF NOT EXISTS affected_document STRING;
```

Note: `evaluation_failures.affected_document` is dropped and re-added as STRING because the old table typed it `UUID REFERENCES documentation(id)` while the platform writes file paths; the table is empty at this stage so the drop is safe. `organizations.name` replaces the old `clerk_org_name` (the platform reads `name`). `documentation_events` gains `type`/`entity_id` and drops the old `event_type` column plus the restrictive `status` CHECK (`pending/processing/done/failed`) — the platform's `EventStatus` (`received/processed/failed/skipped`, default `received`) would violate it. Dropped columns carry transient metadata only; no dependent tables or FKs reference them.

The settings & team tables above (`clerk_users`, `user_organizations`, `github_installations`, `slack_installations`, `reviewers`) and the `organizations` integration columns (`slack_workspace_id`, `discord_guild_id`, `discord_trigger_channels`, `github_org`) require **no ALTER deltas**: the committed foundation already created them with these exact shapes, so `CREATE TABLE IF NOT EXISTS` no-ops and `ADD COLUMN IF NOT EXISTS` is unnecessary. They exist here so fresh clusters get the same layout the frontend settings page (`frontend/app/(app)/settings/page.tsx`) expects — GitHub/Slack install cards, Discord status + trigger channels, org switcher, team roles, and reviewer registration. `slack_installations.org_id` stays nullable (no FK) because Slack OAuth completes before org linking.

Create `draftly/infrastructure/cockroachdb/migrations/001_add_event_priority_index.sql`:

```sql
CREATE INDEX IF NOT EXISTS idx_events_priority_created ON documentation_events (priority, created_at DESC);
```

Create `draftly/memory/__init__.py`:

```python
"""Persistent memory layer backed by CockroachDB."""
```

Create `draftly/memory/cockroachdb.py`:

```python
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, cast
from urllib.parse import urlparse, urlunparse

import asyncpg  # type: ignore[import-untyped]
import structlog

from config import settings

logger = structlog.get_logger()

_pool: asyncpg.Pool | None = None

DEFAULT_DATABASE = "draftly"


def database_url(url: str, database: str = DEFAULT_DATABASE) -> str:
    """Swap the database name in a connection URL (idempotent)."""
    parts = urlparse(url)
    return urlunparse(parts._replace(path=f"/{database}"))


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(
            database_url(settings.cockroachdb_url),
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
async def transaction(
    isolation: str = "serializable",
) -> AsyncIterator[asyncpg.Connection]:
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
```

Create `draftly/scripts/__init__.py`:

```python
"""Operational scripts (database init, seeding)."""
```

Create `draftly/scripts/init_db.py`:

```python
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

import asyncpg  # type: ignore[import-untyped]
import structlog

from memory.cockroachdb import DEFAULT_DATABASE, database_url

logger = structlog.get_logger()

INFRA_DIR = Path(__file__).resolve().parents[1] / "infrastructure" / "cockroachdb"
SCHEMA_PATH = INFRA_DIR / "schema.sql"
MIGRATIONS_DIR = INFRA_DIR / "migrations"


async def init_db(url: str) -> None:
    admin = await asyncpg.connect(url)
    try:
        await admin.execute(f'CREATE DATABASE IF NOT EXISTS "{DEFAULT_DATABASE}"')
    finally:
        await admin.close()

    conn = await asyncpg.connect(database_url(url))
    try:
        await conn.execute(SCHEMA_PATH.read_text())
        applied = {row[0] for row in await conn.fetch("SELECT id FROM schema_migrations")}
        for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            migration_id = int(path.stem.split("_")[0])
            if migration_id in applied:
                continue
            sql = path.read_text()
            async with conn.transaction():
                await conn.execute(sql)
                await conn.execute(
                    "INSERT INTO schema_migrations (id, name) VALUES ($1, $2)",
                    migration_id,
                    path.name,
                )
            logger.info("migration_applied", name=path.name)
    finally:
        await conn.close()


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else os.getenv("COCKROACHDB_URL", "")
    if not url:
        sys.exit("usage: python -m scripts.init_db <cockroachdb-url>")
    asyncio.run(init_db(url))
```

Create `draftly/runtime/__init__.py`:

```python
"""Runtime glue: event router, run state, HITL."""
```

- [ ] **Step 4: Run tests to verify they pass**

With a live cluster (set `COCKROACHDB_URL` in the environment, e.g. `postgresql://root@localhost:26257/defaultdb?sslmode=disable`):

Run: `uv run pytest tests/test_schema.py -v`
Expected: PASS (3 passed). Without a cluster, the 3 tests are skipped — do not skip this check; verify against the live cluster used for development.

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/infrastructure draftly/memory draftly/scripts draftly/runtime draftly/tests/conftest.py draftly/tests/test_schema.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): CockroachDB schema, migrations, init script, pool"
```

---

## Task 5: Event router with GitHub/Slack normalizers

**Files:**

- Create: `draftly/runtime/events.py`
- Create: `draftly/runtime/normalizers.py`
- Create: `draftly/tests/runtime/__init__.py`
- Create: `draftly/tests/runtime/test_event_router.py`
- Create: `draftly/tests/runtime/test_normalizers.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/runtime/test_normalizers.py`:

```python
from domain.events import EventType
from runtime.normalizers import normalize_github_webhook, normalize_slack_message

PR_OPENED_PAYLOAD = {
    "action": "opened",
    "pull_request": {
        "number": 12,
        "merged": False,
        "user": {"login": "alice"},
        "labels": [{"name": "docs-needed"}, {"name": "public-api"}],
    },
    "repository": {"full_name": "acme/relayops"},
}


def test_github_pr_opened() -> None:
    event = normalize_github_webhook(PR_OPENED_PAYLOAD, "pull_request")
    assert event is not None
    assert event.type == EventType.PR_OPENED
    assert event.source == "github"
    assert event.repository == "acme/relayops"
    assert event.actor == "alice"
    assert event.entity_id == "12"
    assert event.related_entities == ["docs-needed", "public-api"]


def test_github_pr_merged() -> None:
    payload = {
        **PR_OPENED_PAYLOAD,
        "action": "closed",
        "pull_request": {**PR_OPENED_PAYLOAD["pull_request"], "merged": True},
    }
    event = normalize_github_webhook(payload, "pull_request")
    assert event is not None
    assert event.type == EventType.PR_MERGED
    assert event.priority == 8


def test_github_unsupported_action_returns_none() -> None:
    payload = {**PR_OPENED_PAYLOAD, "action": "edited"}
    assert normalize_github_webhook(payload, "pull_request") is None
    assert normalize_github_webhook({}, "release") is None


def test_slack_support_message() -> None:
    event = normalize_slack_message(
        {"text": "How do I configure retries?", "channel": "C123", "ts": "1700000000.000001"}
    )
    assert event is not None
    assert event.type == EventType.SLACK_SUPPORT_QUESTION
    assert event.entity_id == "C123:1700000000.000001"


def test_slack_bot_message_returns_none() -> None:
    assert normalize_slack_message({"text": "hi", "subtype": "bot_message"}) is None
    assert normalize_slack_message({"text": "  "}) is None
```

Create `draftly/tests/runtime/test_event_router.py`:

```python
import json

import pytest

from domain.events import DocumentationEvent, EventType
from memory.cockroachdb import close_pool, execute, fetch_all
from runtime import events


async def test_handlers_run_in_priority_order() -> None:
    calls: list[str] = []

    async def low(event: DocumentationEvent) -> None:
        calls.append("low")

    async def high(event: DocumentationEvent) -> None:
        calls.append("high")

    events.register_handler(EventType.PR_OPENED.value, low, priority=10)
    events.register_handler(EventType.PR_OPENED.value, high, priority=0)

    event = DocumentationEvent(type=EventType.PR_OPENED, source="github", entity_id="1")
    await events.route(event)
    assert calls == ["high", "low"]
    events._handlers.clear()


async def test_route_ignores_unregistered_types() -> None:
    event = DocumentationEvent(type=EventType.PR_OPENED, source="github", entity_id="1")
    await events.route(event)  # no registered handlers -> no error


@pytest.mark.live_db
async def test_store_event_persists_with_dedup(db_ready: str) -> None:
    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ('org_test', 'Test Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    await execute("DELETE FROM documentation_events WHERE source = 'schema-test'")
    event = DocumentationEvent(
        type=EventType.RELEASE_CREATED,
        source="schema-test",
        repository="acme/relayops",
        entity_id="v0.2.0",
        payload={"tag_name": "v0.2.0"},
    )
    assert await events.store_event(event, "org_test") is True
    assert await events.store_event(event, "org_test") is False
    rows = await fetch_all(
        "SELECT type, entity_id, payload FROM documentation_events WHERE source = 'schema-test'"
    )
    assert len(rows) == 1
    assert rows[0]["type"] == "github.release.created"
    assert json.loads(rows[0]["payload"])["tag_name"] == "v0.2.0"
    await close_pool()
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/runtime/ -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'runtime'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/runtime/events.py`:

```python
from __future__ import annotations

import json
from collections.abc import Awaitable, Callable

import asyncpg  # type: ignore[import-untyped]
import structlog

from domain.events import DocumentationEvent
from memory.cockroachdb import execute

logger = structlog.get_logger()

Handler = Callable[[DocumentationEvent], Awaitable[None]]

_handlers: dict[str, list[tuple[int, Handler]]] = {}


def register_handler(event_type: str, handler: Handler, priority: int = 0) -> None:
    _handlers.setdefault(event_type, []).append((priority, handler))
    _handlers[event_type].sort(key=lambda item: item[0])


async def route(event: DocumentationEvent) -> None:
    for _, handler in _handlers.get(event.type.value, []):
        await handler(event)


async def store_event(event: DocumentationEvent, org_id: str) -> bool:
    """Persist an event; returns False when the dedup key already exists."""
    try:
        await execute(
            "INSERT INTO documentation_events "
            "(org_id, type, source, repository, actor, entity_id, dedup_key, priority, "
            " status, payload, related_entities) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
            org_id,
            event.type.value,
            event.source,
            event.repository,
            event.actor,
            event.entity_id,
            event.dedup_key,
            event.priority,
            event.status.value,
            json.dumps(event.payload),
            json.dumps(event.related_entities),
        )
        return True
    except asyncpg.UniqueViolationError:
        logger.info("event_duplicate", dedup_key=event.dedup_key)
        return False
```

Create `draftly/runtime/normalizers.py`:

```python
from __future__ import annotations

from typing import Any

from domain.events import DocumentationEvent, EventType


def _labels(payload: dict[str, Any]) -> list[str]:
    pr = payload.get("pull_request", {})
    return [label.get("name", "") for label in pr.get("labels", []) if label.get("name")]


def normalize_github_webhook(payload: dict[str, Any], event_type: str) -> DocumentationEvent | None:
    if event_type != "pull_request":
        return None
    pr = payload.get("pull_request", {})
    action = payload.get("action")
    if action == "opened":
        etype = EventType.PR_OPENED
    elif action == "closed" and bool(pr.get("merged")):
        etype = EventType.PR_MERGED
    else:
        return None
    repo = payload.get("repository", {})
    return DocumentationEvent(
        type=etype,
        source="github",
        repository=repo.get("full_name"),
        actor=(pr.get("user") or {}).get("login"),
        entity_id=str(pr.get("number")),
        payload=payload,
        related_entities=_labels(payload),
        priority=8 if etype == EventType.PR_MERGED else 5,
    )


def normalize_slack_message(payload: dict[str, Any]) -> DocumentationEvent | None:
    text = payload.get("text", "")
    if not text.strip() or payload.get("subtype") == "bot_message":
        return None
    channel = payload.get("channel")
    return DocumentationEvent(
        type=EventType.SLACK_SUPPORT_QUESTION,
        source="slack",
        entity_id=f"{channel}:{payload.get('ts', '')}",
        payload=payload,
    )
```

Create `draftly/tests/runtime/__init__.py` (empty file).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/runtime/ -v`
Expected: PASS (8 passed — 5 normalizer + 3 router incl. live-DB persistence test)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/runtime draftly/tests/runtime
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): event router with GitHub/Slack normalizers"
```

---

## Task 6: Memory vector store (CSPANN, 3072-dim)

**Files:**

- Create: `draftly/memory/vector_store.py`
- Create: `draftly/tests/memory/__init__.py`
- Create: `draftly/tests/memory/test_vector_store.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/memory/test_vector_store.py`:

```python
import pytest
from langchain_core.embeddings import Embeddings

from memory import vector_store


class StubEmbeddings(Embeddings):
    def embed_documents(self, texts: list[str]) -> list[list[float]]:  # type: ignore[override]
        return [self.embed_query(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        vec = [0.0] * 3072
        vec[0] = 1.0 if "retry" in text else 0.5
        vec[1] = 1.0 if "oauth" in text else 0.5
        return vec


@pytest.mark.live_db
async def test_store_and_search_similar(db_ready: str) -> None:
    from memory.cockroachdb import close_pool

    store = await vector_store.get_vector_store(embeddings=StubEmbeddings())
    await vector_store.store_embedding(
        org_id="org_test",
        content_type="documentation",
        content_id="docs/workflows.md",
        content_text="retry policies with max_attempts and exponential backoff",
    )
    await vector_store.store_embedding(
        org_id="org_test",
        content_type="documentation",
        content_id="docs/authentication.md",
        content_text="oauth configuration with redirect uri",
    )
    results = await vector_store.search_similar("org_test", "retry configuration", k=2)
    assert results[0]["content_id"] == "docs/workflows.md"
    await close_pool()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/memory/test_vector_store.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'memory.vector_store'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/memory/vector_store.py`:

```python
from __future__ import annotations

import json
import uuid
from typing import cast

import structlog
from langchain_cockroachdb import (  # type: ignore[import-untyped]
    AsyncCockroachDBVectorStore,
    CockroachDBEngine,
    CSPANNIndex,
    DistanceStrategy,
)
from langchain_core.embeddings import Embeddings
from langchain_openai import OpenAIEmbeddings
from sqlalchemy import text

from config import settings
from memory.cockroachdb import database_url

logger = structlog.get_logger()

_engine: CockroachDBEngine | None = None
_vector_store: AsyncCockroachDBVectorStore | None = None


def _normalize_url(url: str) -> str:
    if url.startswith("postgresql://"):
        return "cockroachdb://" + url[len("postgresql://") :]
    if url.startswith("postgres://"):
        return "cockroachdb://" + url[len("postgres://") :]
    return url


def _default_embeddings() -> OpenAIEmbeddings:
    return OpenAIEmbeddings(  # type: ignore[call-arg]
        openai_api_key=settings.requesty_api_key,
        openai_api_base=settings.requesty_base_url,
        model=settings.embedding_model,
    )


async def get_vector_store(embeddings: Embeddings | None = None) -> AsyncCockroachDBVectorStore:
    global _engine, _vector_store
    if _vector_store is not None:
        return _vector_store

    _engine = CockroachDBEngine.from_connection_string(
        _normalize_url(database_url(settings.cockroachdb_url))
    )
    await _engine.ainit_vectorstore_table(table_name="embeddings", vector_dimension=3072)

    emb = embeddings or _default_embeddings()
    _vector_store = AsyncCockroachDBVectorStore(
        engine=_engine,
        embeddings=emb,
        collection_name="embeddings",
        distance_strategy=DistanceStrategy.COSINE,
        namespace_column=None,
    )
    try:
        await _vector_store.aapply_vector_index(
            CSPANNIndex(distance_strategy=DistanceStrategy.COSINE)
        )
        logger.info("cspann_index_created")
    except Exception:
        logger.debug("cspann_index_already_exists")
    return _vector_store


async def embed_text(text: str) -> list[float]:
    store = await get_vector_store()
    return cast(list[float], await store.embeddings.aembed_query(text))


async def store_embedding(
    org_id: str,
    content_type: str,
    content_id: str,
    content_text: str,
    metadata: dict | None = None,
) -> str:
    store = await get_vector_store()
    if _engine is None:
        raise RuntimeError("vector store engine not initialized")

    doc_id = str(uuid.uuid4())
    embedding = await store.embeddings.aembed_query(content_text)
    full_metadata = {
        "org_id": org_id,
        "content_type": content_type,
        "content_id": content_id,
        **(metadata or {}),
    }
    async with _engine.engine.begin() as conn:
        await conn.execute(
            text(
                "INSERT INTO public.embeddings "
                "(id, content, embedding, metadata, org_id, content_type, content_id) "
                "VALUES (:id, :content, :embedding, CAST(:metadata AS jsonb), "
                ":org_id, :content_type, :content_id)"
            ),
            {
                "id": doc_id,
                "content": content_text,
                "embedding": json.dumps(embedding),
                "metadata": json.dumps(full_metadata),
                "org_id": org_id,
                "content_type": content_type,
                "content_id": content_id,
            },
        )
    logger.info("embedding_stored", id=doc_id, content_type=content_type)
    return doc_id


async def search_similar(
    org_id: str,
    query_text: str,
    content_type: str | None = None,
    k: int = 10,
) -> list[dict]:
    store = await get_vector_store()

    filter_dict: dict = {"org_id": org_id}
    if content_type:
        filter_dict["content_type"] = content_type

    results = await store.asimilarity_search_with_score(
        query_text,
        k=k,
        filter=filter_dict,
    )
    return [
        {
            "content": doc.page_content,
            "content_id": (doc.metadata or {}).get("content_id"),
            "content_type": (doc.metadata or {}).get("content_type"),
            "score": score,
        }
        for doc, score in results
    ]
```

Create `draftly/tests/memory/__init__.py` (empty file).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/memory/test_vector_store.py -v`
Expected: PASS (1 passed, live-DB). Note: the C-SPANN index build may log a warning about being already present — fine.

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/memory/vector_store.py draftly/tests/memory
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): CSPANN vector store with hybrid search"
```

---

## Task 7: Clerk JWT auth

**Files:**

- Create: `draftly/app/__init__.py`
- Create: `draftly/app/auth.py`
- Create: `draftly/tests/app/__init__.py`
- Create: `draftly/tests/app/test_auth.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/app/test_auth.py`:

```python
import jwt
import pytest
from fastapi import HTTPException

from app.auth import decode_token, get_org_id
from config import settings

SECRET = "test-signing-secret"


@pytest.fixture(autouse=True)
def _use_test_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "clerk_signing_secret", SECRET)


def _token(org_id: str = "org_test") -> str:
    return jwt.encode({"org_id": org_id, "sub": "user_1"}, SECRET, algorithm="HS256")


def test_decode_token() -> None:
    claims = decode_token(_token())
    assert claims["org_id"] == "org_test"
    assert claims["sub"] == "user_1"


async def test_get_org_id_valid_token() -> None:
    org_id = await get_org_id(authorization=f"Bearer {_token()}")
    assert org_id == "org_test"


async def test_get_org_id_missing_header() -> None:
    with pytest.raises(HTTPException) as exc:
        await get_org_id(authorization=None)
    assert exc.value.status_code == 401


async def test_get_org_id_invalid_token() -> None:
    with pytest.raises(HTTPException) as exc:
        await get_org_id(authorization="Bearer not-a-jwt")
    assert exc.value.status_code == 401


async def test_get_org_id_missing_org_claim() -> None:
    token = jwt.encode({"sub": "user_1"}, SECRET, algorithm="HS256")
    with pytest.raises(HTTPException) as exc:
        await get_org_id(authorization=f"Bearer {token}")
    assert exc.value.status_code == 401
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/app/test_auth.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/app/__init__.py`:

```python
"""FastAPI application shell."""
```

Create `draftly/app/auth.py`:

```python
from __future__ import annotations

import jwt
from fastapi import Header, HTTPException

from config import settings

ALGORITHM = "HS256"


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.clerk_signing_secret, algorithms=[ALGORITHM])


async def get_org_id(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="missing bearer token")
    token = authorization.removeprefix("Bearer ")
    try:
        claims = decode_token(token)
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="invalid token") from exc
    org_id = claims.get("org_id")
    if not org_id:
        raise HTTPException(status_code=401, detail="token missing org_id")
    return str(org_id)
```

Create `draftly/tests/app/__init__.py` (empty file).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/app/test_auth.py -v`
Expected: PASS (5 passed)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/app/auth.py draftly/app/__init__.py draftly/tests/app
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): Clerk JWT auth dependency"
```

---

## Task 8: FastAPI shell with health and events routes

**Files:**

- Create: `draftly/app/main.py`
- Create: `draftly/app/routes/__init__.py`
- Create: `draftly/app/routes/health.py`
- Create: `draftly/app/routes/events.py`
- Create: `draftly/main.py` (overwrite)
- Create: `draftly/tests/app/test_api.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/app/test_api.py`:

```python
import httpx
import jwt
import pytest

SECRET = "test-signing-secret"


def _token() -> str:
    return jwt.encode({"org_id": "org_test", "sub": "user_1"}, SECRET, algorithm="HS256")


def test_health_route() -> None:
    from app.main import create_app

    app = create_app()
    with httpx.Client(transport=httpx.ASGITransport(app=app)) as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.live_db
async def test_events_ingest_and_list(
    db_ready: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.main import create_app
    from config import settings
    from memory.cockroachdb import close_pool, execute

    monkeypatch.setattr(settings, "clerk_signing_secret", SECRET)
    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ('org_test', 'Test Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    await execute("DELETE FROM documentation_events WHERE source = 'api-test'")

    payload = {
        "type": "github.release.created",
        "source": "api-test",
        "repository": "acme/relayops",
        "entity_id": "v0.2.0",
        "payload": {"tag_name": "v0.2.0"},
    }
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app()), base_url="http://test"
    ) as client:
        headers = {"Authorization": f"Bearer {_token()}"}
        ingest = await client.post("/api/events/ingest", json=payload, headers=headers)
        assert ingest.status_code == 200
        assert ingest.json()["deduplicated"] is False

        ingest_again = await client.post("/api/events/ingest", json=payload, headers=headers)
        assert ingest_again.json()["deduplicated"] is True

        listing = await client.get("/api/events", headers=headers)
        assert listing.status_code == 200
        events = listing.json()["events"]
        assert any(e["source"] == "api-test" for e in events)
    await close_pool()
```

Note: auth here goes through the **real** `get_org_id` dependency (FastAPI binds `Depends(get_org_id)` at router import time, so monkeypatching `app.auth.get_org_id` would have no effect — do not try it). The token's `org_id` claim and the monkeypatched `clerk_signing_secret` make the real dependency return `org_test`.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/app/test_api.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.main'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/app/routes/__init__.py`:

```python
"""API route modules."""
```

Create `draftly/app/routes/health.py`:

```python
from __future__ import annotations

from fastapi import APIRouter

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}
```

Create `draftly/app/routes/events.py`:

```python
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_org_id
from domain.events import DocumentationEvent
from memory.cockroachdb import fetch_all
from runtime import events as event_router

router = APIRouter(prefix="/api/events", tags=["events"])


@router.get("")
async def list_events(org_id: str = Depends(get_org_id), limit: int = 50) -> dict:
    rows = await fetch_all(
        "SELECT id, type, source, repository, actor, entity_id, priority, status, created_at "
        "FROM documentation_events WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2",
        org_id,
        limit,
    )
    return {"events": rows}


@router.post("/ingest")
async def ingest_event(event: DocumentationEvent, org_id: str = Depends(get_org_id)) -> dict:
    stored = await event_router.store_event(event, org_id)
    if stored:
        await event_router.route(event)
    return {"deduplicated": not stored, "event_id": str(event.id)}
```

Create `draftly/app/main.py`:

```python
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI

from app.routes import events, health

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    from memory import cockroachdb

    await cockroachdb.get_pool()
    logger.info("draftly_started")
    yield
    await cockroachdb.close_pool()


def create_app() -> FastAPI:
    app = FastAPI(title="Draftly", version="0.1.0", lifespan=lifespan)
    app.include_router(health.router)
    app.include_router(events.router)
    return app


app = create_app()
```

Overwrite `draftly/main.py`:

```python
from app.main import app

__all__ = ["app"]
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/app/ -v`
Expected: PASS (7 passed — 5 auth + 1 health + 1 live-DB ingest; the ingest test passes against a live cluster)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/app draftly/main.py draftly/tests/app/test_api.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): FastAPI shell with health and event routes"
```

---

## Task 9: LLM model factory (Requesty)

**Files:**

- Create: `draftly/integrations/__init__.py`
- Create: `draftly/integrations/llm.py`
- Create: `draftly/tests/integrations/__init__.py`
- Create: `draftly/tests/integrations/test_llm.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/integrations/test_llm.py`:

```python
from integrations import llm


def test_get_chat_model_uses_requesty(monkeypatch) -> None:
    from config import settings

    monkeypatch.setattr(settings, "requesty_api_key", "key-xyz")
    monkeypatch.setattr(settings, "requesty_base_url", "https://api.requesty.ai/v1")
    monkeypatch.setattr(settings, "llm_model", "tensorx/deepseek-v4-flash")

    model = llm.get_chat_model()
    assert model.model_name == "tensorx/deepseek-v4-flash"
    assert model.openai_api_base == "https://api.requesty.ai/v1"
    assert model.openai_api_key == "key-xyz"


def test_get_chat_model_custom_model(monkeypatch) -> None:
    model = llm.get_chat_model(model="custom/model-1")
    assert model.model_name == "custom/model-1"


def test_get_embeddings_uses_requesty(monkeypatch) -> None:
    from config import settings

    monkeypatch.setattr(settings, "requesty_api_key", "key-xyz")
    monkeypatch.setattr(settings, "requesty_base_url", "https://api.requesty.ai/v1")
    monkeypatch.setattr(settings, "embedding_model", "azure/openai/text-embedding-3-large@francecentral")

    embeddings = llm.get_embeddings()
    assert embeddings.model == "azure/openai/text-embedding-3-large@francecentral"
    assert embeddings.openai_api_base == "https://api.requesty.ai/v1"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/integrations/test_llm.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'integrations'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/integrations/__init__.py`:

```python
"""External service adapters: LLM providers, GitHub, Slack, Discord, DeepEval."""
```

Create `draftly/integrations/llm.py`:

```python
from __future__ import annotations

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_openai import ChatOpenAI, OpenAIEmbeddings

from config import settings


def get_chat_model(model: str | None = None) -> BaseChatModel:
    return ChatOpenAI(
        model=model or settings.llm_model,
        api_key=settings.requesty_api_key,
        base_url=settings.requesty_base_url,
        timeout=settings.llm_timeout,
        max_retries=settings.llm_max_retries,
    )


def get_embeddings() -> OpenAIEmbeddings:
    return OpenAIEmbeddings(  # type: ignore[call-arg]
        openai_api_key=settings.requesty_api_key,
        openai_api_base=settings.requesty_base_url,
        model=settings.embedding_model,
    )
```

Create `draftly/tests/integrations/__init__.py` (empty file).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/integrations/test_llm.py -v`
Expected: PASS (3 passed)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/integrations draftly/tests/integrations
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): Requesty LLM and embedding factories"
```

---

## Task 10: Deep Agents smoke agent (Documentation Engineering Manager)

**Files:**

- Create: `draftly/agent/__init__.py`
- Create: `draftly/agent/manager.py`
- Create: `draftly/tests/agent/__init__.py`
- Create: `draftly/tests/agent/test_manager.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_manager.py`:

```python
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage

from agent.manager import MANAGER_SYSTEM_PROMPT, build_manager


def test_build_manager_invokes_with_fake_model() -> None:
    fake = GenericFakeChatModel(
        messages=iter([AIMessage(content="Documentation impact recorded for PR #12.")])
    )
    agent = build_manager(model=fake)
    result = agent.invoke(
        {"messages": [HumanMessage(content="A GitHub PR just opened.")]}
    )
    texts = [m.content for m in result["messages"] if isinstance(m.content, str)]
    assert any("Documentation impact recorded" in t for t in texts)


def test_manager_system_prompt_set() -> None:
    assert "Documentation Engineering Manager" in MANAGER_SYSTEM_PROMPT
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_manager.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'agent'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/agent/__init__.py`:

```python
"""Deep-Agents harness: the Documentation Engineering Manager and subagents."""
```

Create `draftly/agent/manager.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledDeepAgent  # type: ignore[import-untyped]
from langchain_core.language_models.chat_models import BaseChatModel

from integrations.llm import get_chat_model

MANAGER_SYSTEM_PROMPT = (
    "You are the Documentation Engineering Manager for Draftly. "
    "You observe documentation events, plan documentation work, delegate to subagents, "
    "and drive changes through evaluation and human review before publication."
)


def build_manager(model: BaseChatModel | None = None) -> CompiledDeepAgent:
    """Build the Deep-Agents Documentation Engineering Manager."""
    return create_deep_agent(
        model=model or get_chat_model(),
        system_prompt=MANAGER_SYSTEM_PROMPT,
    )
```

Create `draftly/tests/agent/__init__.py` (empty file).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/agent/test_manager.py -v`
Expected: PASS (2 passed). If the installed `deepagents` version requires a `tools` argument or rejects `GenericFakeChatModel`, update `build_manager` to pass `tools=[]` and adjust the fake model wiring accordingly, then re-run — the smoke test must pass with **no network or API keys**.

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/agent draftly/tests/agent
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): Deep Agents Documentation Engineering Manager"
```

---

## Task 11: Seed the RelayOps v0.1 repository

**Files:**

- Create: `draftly/scripts/seed_relayops.py`
- Create: `draftly/tests/test_seed_relayops.py`

RelayOps is created as the sibling directory `/Applications/Projects/hackathon/draftly-ai/../relayops` (own git repo).

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/test_seed_relayops.py`:

```python
from pathlib import Path

import pytest

from scripts.seed_relayops import FILES, RELAYOPS_DIR


def test_relayops_files_defined() -> None:
    assert "src/relayops/cli.py" in FILES
    assert "docs/getting-started.md" in FILES
    assert "simulation/roadmap.md" in FILES


def test_seed_creates_repo(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from scripts.seed_relayops import seed

    monkeypatch.setattr("scripts.seed_relayops.RELAYOPS_DIR", tmp_path)
    seed()
    assert (tmp_path / "docs" / "workflows.md").exists()
    assert (tmp_path / "src" / "relayops" / "cli.py").exists()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_seed_relayops.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'scripts.seed_relayops'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/scripts/seed_relayops.py`:

````python
from __future__ import annotations

import subprocess
from pathlib import Path

RELAYOPS_DIR = Path(__file__).resolve().parents[3] / "relayops"

FILES: dict[str, str] = {
    "pyproject.toml": """[project]
name = "relayops"
version = "0.1.0"
description = "Developer platform for event-driven workflows"
requires-python = ">=3.11"
""",
    "README.md": """# RelayOps

Developer platform for building, deploying, and monitoring event-driven workflows.
""",
    ".gitignore": """__pycache__/
.venv/
*.egg-info/
""",
    "src/relayops/__init__.py": """__version__ = "0.1.0"
""",
    "src/relayops/auth.py": """from __future__ import annotations

import os


def api_key_from_env() -> str:
    key = os.getenv("RELAYOPS_API_KEY", "")
    if not key:
        raise ValueError("RELAYOPS_API_KEY is required")
    return key
""",
    "src/relayops/workflows.py": """from __future__ import annotations

from dataclasses import dataclass


@dataclass
class Workflow:
    name: str
    steps: list[str]


def create_workflow(name: str, steps: list[str]) -> Workflow:
    return Workflow(name=name, steps=steps)


def deploy_workflow(workflow: Workflow) -> str:
    return f"{workflow.name} deployed"
""",
    "src/relayops/client.py": """from __future__ import annotations

import os
import urllib.request


class Client:
    def __init__(self, base_url: str | None = None) -> None:
        self.base_url = base_url or os.getenv("RELAYOPS_API_URL", "https://api.relayops.dev")
        self.api_key = os.getenv("RELAYOPS_API_KEY", "")

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.api_key}"}

    def request(self, method: str, path: str) -> dict:
        req = urllib.request.Request(
            f"{self.base_url}{path}", method=method, headers=self._headers()
        )
        with urllib.request.urlopen(req) as response:  # noqa: S310
            return dict(response.read())
""",
    "src/relayops/cli.py": """from __future__ import annotations

import argparse
import sys

from relayops.workflows import create_workflow, deploy_workflow


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="relayops")
    sub = parser.add_subparsers(dest="command", required=True)

    wf = sub.add_parser("workflow")
    wf_sub = wf.add_subparsers(dest="action", required=True)

    create = wf_sub.add_parser("create")
    create.add_argument("name")
    create.add_argument("--step", action="append", default=[])

    deploy = wf_sub.add_parser("deploy")
    deploy.add_argument("name")

    logs = wf_sub.add_parser("logs")
    logs.add_argument("name")

    args = parser.parse_args(argv)

    if args.command == "workflow" and args.action == "create":
        wf = create_workflow(args.name, args.step)
        print(f"created {wf.name}")
        return 0
    if args.command == "workflow" and args.action == "deploy":
        wf = create_workflow(args.name, [])
        print(deploy_workflow(wf))
        return 0
    if args.command == "workflow" and args.action == "logs":
        print(f"no logs for {args.name}")
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
""",
    "src/relayops/webhooks.py": """from __future__ import annotations

import json


def validate_payload(raw: bytes) -> dict:
    return json.loads(raw)
""",
    "tests/test_auth.py": """import pytest

from relayops.auth import api_key_from_env


def test_api_key_from_env(monkeypatch):
    monkeypatch.setenv("RELAYOPS_API_KEY", "key-1")
    assert api_key_from_env() == "key-1"


def test_api_key_missing(monkeypatch):
    monkeypatch.delenv("RELAYOPS_API_KEY", raising=False)
    with pytest.raises(ValueError):
        api_key_from_env()
""",
    "tests/test_workflows.py": """from relayops.workflows import create_workflow, deploy_workflow


def test_create_workflow():
    wf = create_workflow("webhook-1", ["validate", "transform"])
    assert wf.name == "webhook-1"
    assert wf.steps == ["validate", "transform"]


def test_deploy_workflow():
    assert deploy_workflow(create_workflow("webhook-1", [])) == "webhook-1 deployed"
""",
    "tests/test_cli.py": """from relayops.cli import main


def test_workflow_create(capsys):
    assert main(["workflow", "create", "webhook-1", "--step", "validate"]) == 0
    assert "created webhook-1" in capsys.readouterr().out
""",
    "docs/index.md": """# RelayOps Documentation

Welcome to RelayOps, the developer platform for event-driven workflows.
""",
    "docs/getting-started.md": """# Getting Started

1. Install: `pip install relayops`
2. Set `RELAYOPS_API_KEY` to your API key.
3. Create your first workflow: `relayops workflow create webhook-1 --step validate`
4. Deploy: `relayops workflow deploy webhook-1`
5. View logs: `relayops workflow logs webhook-1`
""",
    "docs/authentication.md": """# Authentication

RelayOps uses API keys.

```bash
export RELAYOPS_API_KEY=your-api-key

""",
"docs/workflows.md": """# Workflows

A workflow is a sequence of steps.

```bash
relayops workflow create webhook-1 --step validate --step transform
relayops workflow deploy webhook-1
relayops workflow logs webhook-1
```

""",
"docs/cli.md": """# CLI Reference

```bash
relayops workflow create <name> [--step STEP]
relayops workflow deploy <name>
relayops workflow logs <name>
```

""",
"docs/api-reference.md": """# API Reference

- `POST /v1/workflows` — create a workflow
- `GET /v1/workflows/{id}` — get a workflow
- `POST /v1/workflows/{id}/deploy` — deploy a workflow
  """,
  "docs/troubleshooting.md": """# Troubleshooting

- `Invalid API key` — check `RELAYOPS_API_KEY`.
- `Workflow not found` — check the workflow name.
  """,
  "docs/faq.md": """# FAQ

**Q: What is a workflow?**
A: An ordered set of steps that process an event.
""",
"simulation/roadmap.md": """# RelayOps Product Timeline

## v0.1.0

Initial workflow engine.

## Planned

- v0.2.0: Workflow retry policies (max_attempts, backoff, strategy)
- v0.3.0: Access-token authentication (RELAYOPS_TOKEN)
- v0.4.0: Workflow secrets
- v0.5.0: Environments
- v0.6.0: Scheduled workflows
- v0.7.0: OAuth
- v0.8.0: Workflow versioning
  """,
  }

def \_write(path: Path, content: str) -> None:
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(content)

def seed() -> None:
for rel, content in FILES.items():
\_write(RELAYOPS_DIR / rel, content)
subprocess.run(["git", "init", "-q", "-b", "main"], cwd=RELAYOPS_DIR, check=True)
subprocess.run(["git", "add", "-A"], cwd=RELAYOPS_DIR, check=True)
subprocess.run(
[
"git",
"-c",
"user.name=RelayOps",
"-c",
"user.email=dev@relayops.dev",
"commit",
"-q",
"-m",
"feat: relayops v0.1.0 initial workflow engine",
],
cwd=RELAYOPS_DIR,
check=True,
)
subprocess.run(["git", "tag", "v0.1.0"], cwd=RELAYOPS_DIR, check=True)

if **name** == "**main**":
seed()
print(f"RelayOps seeded at {RELAYOPS_DIR}")

````

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_seed_relayops.py -v`
Expected: PASS (2 passed; the tmp_path test creates a throwaway repo — no side effects)

Then seed the real repo:

Run: `uv run python -m scripts.seed_relayops && git -C ../relayops log --oneline -1 && git -C ../relayops tag`
Expected: `feat: relayops v0.1.0 initial workflow engine` and `v0.1.0`

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/scripts/seed_relayops.py draftly/tests/test_seed_relayops.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): RelayOps v0.1 seed script"
```

---

## Task 12: CI workflow

**Files:**

- Create: `draftly/.github/workflows/ci.yml`

- [ ] **Step 1: Write the workflow**

Create `draftly/.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [master, main]
  pull_request:
    branches: [master, main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - uses: astral-sh/setup-uv@v3
      - run: uv sync --dev
        working-directory: draftly
      - run: uv run ruff check .
        working-directory: draftly

  typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - uses: astral-sh/setup-uv@v3
      - run: uv sync --dev
        working-directory: draftly
      - run: uv run mypy .
        working-directory: draftly

  test:
    runs-on: ubuntu-latest
    needs: [lint, typecheck]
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
        working-directory: draftly
      - run: uv run pytest tests/ -v
        working-directory: draftly
```

- [ ] **Step 2: Verify the workflow file parses**

Run: `python -c "import yaml; yaml.safe_load(open('/Applications/Projects/hackathon/draftly-ai/draftly/.github/workflows/ci.yml'))" 2>/dev/null || uv run python -c "import yaml, pathlib; yaml.safe_load(pathlib.Path('draftly/.github/workflows/ci.yml').read_text())"`
Expected: no output / no error

- [ ] **Step 3: Run the full local suite (unit + live-DB)**

Run: `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v`
Expected: ruff clean, mypy clean, all tests pass (or live-DB ones skip without a cluster)

- [ ] **Step 4: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/.github/workflows/ci.yml
git -C /Applications/Projects/hackathon/draftly-ai commit -m "ci(draftly): lint, typecheck, live-CockroachDB test pipeline"
```

---

## Task 13: Phase 0 verification pass

**Files:** none (verification only)

- [ ] **Step 1: Full suite + quality gates**

Run: `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v`
Expected: all green (ruff 0 errors; mypy no errors; pytest all passed, live-DB tests included against the dev cluster)

- [ ] **Step 2: Fresh-cluster verification**

Run: `uv run python -m scripts.init_db "postgresql://root@localhost:26257/defaultdb?sslmode=disable"`
Expected: exits 0; `schema_migrations` contains `001_add_event_priority_index.sql`; re-running exits 0 with no migration reapplied (idempotent)

- [ ] **Step 3: App smoke**

Run: `uv run uvicorn app.main:app --port 8000` in one terminal; then:

```bash
curl -s http://localhost:8000/api/health
```

Expected: `{"status":"ok"}`

- [ ] **Step 4: Domain + event verification**

Run: `uv run python -c "
from domain.events import DocumentationEvent, EventType
from runtime.normalizers import normalize_github_webhook
e = normalize_github_webhook({'action': 'opened', 'pull_request': {'number': 1, 'labels': []}, 'repository': {'full_name': 'acme/relayops'}}, 'pull_request')
assert e is not None and e.type == EventType.PR_OPENED
print('event normalization ok:', e.dedup_key)
"`
Expected: `event normalization ok: github:github.pr.opened:1`

- [ ] **Step 5: Final commit if anything changed**

```bash
git -C /Applications/Projects/hackathon/draftly-ai status --short
```

If clean, no commit needed. If files changed, stage and commit them with a descriptive message.

---

## Out of scope (later plans)

- Phase 1: local-git ingestion, GitHub Intelligence subagent, impact analysis, DeepEval GEval loop, HITL, Publisher (docs PR).
- Phase 2: scheduler jobs, drift detection, Evaluation Agent, memory domains + consolidation, CI DeepEval gate.
- Phases 3–5: remaining RelayOps scenarios, frontend dashboard, production hardening.
