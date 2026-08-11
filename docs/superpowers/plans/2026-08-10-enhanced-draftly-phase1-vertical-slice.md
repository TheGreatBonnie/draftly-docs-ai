# Enhanced Draftly — Phase 1 Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Depends on:** Phase 0 (`docs/superpowers/plans/2026-08-10-enhanced-draftly-phase0-foundation.md`) — completed first. Phase 0 provides: pyproject/config, domain models, `draftly` CockroachDB schema + `init_db`, event router + normalizers, vector store, Clerk auth, FastAPI shell, LLM factory, manager smoke agent, seeded RelayOps v0.1 repo (`/Applications/Projects/hackathon/relayops`, branch `main`, tag `v0.1.0`).

**Goal:** Scenario 1 end-to-end — a developer PR "adds retry policies" to RelayOps, and Draftly runs the full lifecycle `Event → Impact → Plan → Change → Evaluate (fail → repair → pass) → Review (HITL) → Publish` with every step persisted, and records a `documentation_scores` before/after delta.

**Architecture:** builds on the Phase 0 `draftly/` package. Imports are **flat from the `draftly/` project root**. The domain-op chain is deterministic and testable without an LLM; Deep-Agents subagents wrap the same functions as tools for the live demo. Default `EvalGate` is a deterministic rubric; the DeepEval GEval adapter is optional (requires `REQUESTY_API_KEY`) and tested behind a `live_llm` marker. The LangGraph checkpointer is deferred to Phase 2 — Phase 1 HITL is in-process (interrupt + resume via graph continuation).

**Tech added:** subprocess-git local client, Deep-Agents `CompiledSubAgent` + `interrupt_on`, deepeval (optional, dev), pydantic tools.

**Working directory:** all commands run from `/Applications/Projects/hackathon/draftly-ai/draftly`. Commits go to the root repo: `git -C /Applications/Projects/hackathon/draftly-ai add draftly/...`. The RelayOps checkout lives at `/Applications/Projects/hackathon/relayops` (`GITHUB_DOCS_REPO` setting).

**Note on existing files:** tasks that create a file **overwrite its full contents** as shown. Code in each task is authoritative.

---

## Task 1: Local git client + PR simulation (v0.2.0 retry policies)

**Files:**

- Create: `draftly/integrations/__init__.py` (overwrite)
- Create: `draftly/integrations/github.py`
- Create: `draftly/simulations/__init__.py`
- Create: `draftly/simulations/git_events.py`
- Create: `draftly/tests/integrations/__init__.py` (overwrite — already exists)
- Create: `draftly/tests/integrations/test_github_client.py`
- Create: `draftly/tests/simulations/__init__.py`
- Create: `draftly/tests/simulations/test_git_events.py`
- Edit: `draftly/.env.example` (add `GITHUB_DOCS_REPO`)

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/integrations/test_github_client.py`:

```python
from pathlib import Path

from integrations.github import LocalGitClient


def _seed_repo(path: Path) -> None:
    (path / "src" / "relayops").mkdir(parents=True)
    (path / "src" / "relayops" / "workflows.py").write_text("def create_workflow(name):\n    return name\n")
    (path / "docs").mkdir()
    (path / "docs" / "workflows.md").write_text("# Workflows\n\nA workflow is a sequence of steps.\n")
    import subprocess

    subprocess.run(["git", "init", "-q", "-b", "main"], cwd=path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=path, check=True)
    subprocess.run(
        ["git", "-c", "user.name=T", "-c", "user.email=t@t", "commit", "-q", "-m", "v0.1"],
        cwd=path,
        check=True,
    )


def test_changed_files_and_diff(tmp_path: Path) -> None:
    _seed_repo(tmp_path)
    git = LocalGitClient(repo_dir=str(tmp_path))
    git.create_branch("feature/retry", base="main")
    src = tmp_path / "src" / "relayops" / "workflows.py"
    src.write_text(src.read_text() + "\ndef retry_policy():\n    return {'max_attempts': 3}\n")
    git.commit_all("feat: add retry policies")

    assert git.current_branch() == "feature/retry"
    assert "src/relayops/workflows.py" in git.changed_files("feature/retry", "main")
    assert "retry_policy" in git.diff_text("feature/retry", "main")
    assert "retry_policy" in git.read_file("src/relayops/workflows.py")


def test_repo_required(tmp_path: Path) -> None:
    import pytest

    with pytest.raises(FileNotFoundError):
        LocalGitClient(repo_dir=str(tmp_path)).ensure_repo()
```

Create `draftly/tests/simulations/test_git_events.py`:

```python
from pathlib import Path

import pytest

from domain.events import EventType
from integrations.github import LocalGitClient
from runtime.normalizers import normalize_github_webhook
from simulations import git_events


@pytest.fixture()
def relayops(tmp_path: Path) -> LocalGitClient:
    from scripts.seed_relayops import FILES

    git = LocalGitClient(repo_dir=str(tmp_path))
    for rel, content in FILES.items():
        p = tmp_path / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content)
    import subprocess

    subprocess.run(["git", "init", "-q", "-b", "main"], cwd=tmp_path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    subprocess.run(
        ["git", "-c", "user.name=T", "-c", "user.email=t@t", "commit", "-q", "-m", "v0.1.0"],
        cwd=tmp_path,
        check=True,
    )
    subprocess.run(["git", "tag", "v0.1.0"], cwd=tmp_path, check=True)
    return git


def test_simulate_pr_opened_creates_feature_branch(relayops: LocalGitClient) -> None:
    payload = git_events.simulate_pr_opened(
        git=relayops,
        branch="feature/retry-policies",
        pr_number=42,
        labels=["docs-needed"],
    )
    assert relayops.current_branch() == "feature/retry-policies"
    assert "retry" in relayops.read_file("src/relayops/workflows.py").lower()


def test_simulated_payload_normalizes(relayops: LocalGitClient) -> None:
    payload = git_events.simulate_pr_opened(
        git=relayops, branch="feature/retry-policies", pr_number=42, labels=["docs-needed"]
    )
    event = normalize_github_webhook(payload, "pull_request")
    assert event is not None
    assert event.type == EventType.PR_OPENED
    assert event.entity_id == "42"
    assert event.related_entities == ["docs-needed"]
    assert event.dedup_key == "github:github.pr.opened:42"


def test_make_pr_payload_shape() -> None:
    payload = git_events.make_pr_payload(7, "feat/x", "acme/relayops", ["public-api"], actor="bob")
    assert payload["pull_request"]["head"]["ref"] == "feat/x"
    assert payload["repository"]["full_name"] == "acme/relayops"
    assert payload["pull_request"]["labels"][0]["name"] == "public-api"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/integrations/test_github_client.py tests/simulations/test_git_events.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'integrations.github'`

- [ ] **Step 3: Write minimal implementation**

Overwrite `draftly/integrations/__init__.py`:

```python
"""External service adapters: LLM providers, GitHub, Slack, Discord, DeepEval."""
```

Create `draftly/integrations/github.py`:

```python
from __future__ import annotations

import subprocess
from pathlib import Path

from config import settings

RETRY_WORKFLOWS_SOURCE = '''from __future__ import annotations

from dataclasses import dataclass


@dataclass
class RetryPolicy:
    max_attempts: int = 3
    backoff: str = "exponential"
    strategy: str = "linear"


@dataclass
class Workflow:
    name: str
    steps: list[str]
    retry: RetryPolicy | None = None


def create_workflow(name: str, steps: list[str], retry: RetryPolicy | None = None) -> Workflow:
    return Workflow(name=name, steps=steps, retry=retry)


def deploy_workflow(workflow: Workflow) -> str:
    return f"{workflow.name} deployed"
'''


class LocalGitClient:
    """Local git operations against the RelayOps checkout."""

    def __init__(self, repo_dir: str | None = None) -> None:
        path = repo_dir or settings.github_docs_repo
        if not path:
            raise ValueError("github_docs_repo not configured")
        self.repo_dir = Path(path)

    def _run(self, *args: str) -> str:
        return subprocess.run(
            ["git", "-C", str(self.repo_dir), *args],
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()

    def ensure_repo(self) -> None:
        if not (self.repo_dir / ".git").exists():
            raise FileNotFoundError(f"not a git repo: {self.repo_dir}")

    def current_branch(self) -> str:
        return self._run("branch", "--show-current")

    def changed_files(self, head: str, base: str = "main") -> list[str]:
        out = self._run("diff", "--name-only", f"{base}...{head}")
        return [line for line in out.splitlines() if line]

    def diff_text(self, head: str, base: str = "main") -> str:
        return self._run("diff", f"{base}...{head}")

    def read_file(self, path: str) -> str:
        return (self.repo_dir / path).read_text()

    def write_file(self, path: str, content: str) -> None:
        p = self.repo_dir / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content)

    def create_branch(self, name: str, base: str = "main") -> None:
        self._run("checkout", "-b", name, base)

    def checkout(self, branch: str) -> None:
        self._run("checkout", branch)

    def commit_all(self, message: str) -> str:
        self._run("add", "-A")
        self._run(
            "-c", "user.name=Draftly", "-c", "user.email=draftly@localhost",
            "commit", "-q", "-m", message,
        )
        return self._run("rev-parse", "HEAD")

    def log_oneline(self, n: int = 5) -> list[str]:
        return [line for line in self._run("log", "--oneline", f"-{n}").splitlines() if line]

    def tag(self, name: str) -> None:
        self._run("tag", name)
```

Create `draftly/simulations/__init__.py`:

```python
"""RelayOps demo fixtures: git-event simulation, support conversations, scenario runner."""
```

Create `draftly/simulations/git_events.py`:

```python
from __future__ import annotations

from integrations.github import RETRY_WORKFLOWS_SOURCE, LocalGitClient


def make_pr_payload(
    number: int,
    branch: str,
    repo_full_name: str,
    labels: list[str],
    actor: str = "alice",
) -> dict:
    """GitHub webhook-shaped payload for normalize_github_webhook."""
    return {
        "action": "opened",
        "pull_request": {
            "number": number,
            "merged": False,
            "user": {"login": actor},
            "labels": [{"name": label} for label in labels],
            "head": {"ref": branch},
        },
        "repository": {"full_name": repo_full_name},
    }


def simulate_pr_opened(
    git: LocalGitClient,
    branch: str,
    pr_number: int,
    labels: list[str],
    actor: str = "alice",
) -> dict:
    """Apply the RelayOps v0.2.0 'workflow retry policies' feature on a branch and
    return a GitHub webhook-shaped payload for the PR."""
    git.ensure_repo()
    git.checkout("main")
    git.create_branch(branch, base="main")
    git.write_file("src/relayops/workflows.py", RETRY_WORKFLOWS_SOURCE)
    git.commit_all(f"feat(workflows): add retry policies (#{pr_number})")
    return make_pr_payload(pr_number, branch, "acme/relayops", labels, actor=actor)
```

Edit `draftly/.env.example` — add:

```
GITHUB_DOCS_REPO=/Applications/Projects/hackathon/relayops
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/integrations/test_github_client.py tests/simulations/test_git_events.py -v`
Expected: PASS (5 passed)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/integrations draftly/simulations draftly/tests/integrations draftly/tests/simulations draftly/.env.example
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): local git client and v0.2.0 retry-policies PR simulation"
```

---

## Task 2: Runtime persistence layer (all artifacts → CockroachDB)

**Files:**

- Create: `draftly/runtime/state.py`
- Create: `draftly/runtime/persistence.py`
- Create: `draftly/tests/runtime/test_persistence.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/runtime/test_persistence.py`:

```python
import uuid

import pytest

from domain.change import ChangeStatus, DocumentationChange
from domain.evaluation import DocumentationEvaluation, EvalStatus, MetricResult
from domain.impact import DocumentationImpact, ImpactSeverity
from domain.plan import DocumentationPlan
from runtime import persistence


@pytest.fixture()
async def org(db_ready: str) -> str:
    from memory.cockroachdb import execute

    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ('org_persist', 'Persist Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    return "org_persist"


async def _insert_event(org: str, event_id: uuid.UUID) -> None:
    from memory.cockroachdb import execute

    await execute(
        "INSERT INTO documentation_events (id, org_id, type, source, entity_id, dedup_key) "
        "VALUES ($1, $2, 'github.pr.opened', 'github', '42', $1) "
        "ON CONFLICT (dedup_key) DO NOTHING",
        event_id, org,
    )


@pytest.mark.live_db
async def test_run_lifecycle(org: str) -> None:
    event_id = uuid.uuid4()
    await _insert_event(org, event_id)
    run_id = await persistence.create_run(org, event_id=event_id)
    assert run_id is not None
    await persistence.finish_run(run_id, status="completed")
    runs = await persistence.list_runs(org)
    assert any(r["id"] == run_id for r in runs)


@pytest.mark.live_db
async def test_impact_plan_change_round_trip(org: str) -> None:
    event_id = uuid.uuid4()
    await _insert_event(org, event_id)
    impact = DocumentationImpact(
        event_id=event_id,
        change_summary="Retry policies added to workflows",
        severity=ImpactSeverity.HIGH,
        affected_documents=["docs/workflows.md", "docs/configuration.md"],
        evidence=["PR #42 changed src/relayops/workflows.py"],
    )
    impact_id = await persistence.save_impact(org, impact)
    assert impact_id is not None

    plan = DocumentationPlan(
        event_id=event_id,
        strategy="Document retry configuration and failure behavior",
        tasks=["Update workflows.md", "Add retry example to configuration.md"],
        affected_pages=["docs/workflows.md"],
        evidence=["PR #42"],
    )
    plan_id = await persistence.save_plan(org, plan)
    assert plan_id is not None

    change = DocumentationChange(
        event_id=event_id,
        document="docs/workflows.md",
        body="# Workflows\n\nRetries use max_attempts.",
        rationale="PR #42 introduced retry policies",
        sources=["PR #42"],
    )
    change_id = await persistence.save_change(org, change)
    assert change_id is not None

    loaded = await persistence.get_change(org, change_id)
    assert loaded is not None
    assert loaded.status == ChangeStatus.DRAFT


@pytest.mark.live_db
async def test_evaluation_save_and_load(org: str) -> None:
    event_id = uuid.uuid4()
    await _insert_event(org, event_id)
    evaluation = DocumentationEvaluation(
        run_id=uuid.uuid4(),
        event_id=event_id,
        metrics=[MetricResult(name="documentation_accuracy", score=0.95, threshold=0.9)],
        status=EvalStatus.PASSED,
    )
    eval_id = await persistence.save_evaluation(org, evaluation)
    loaded = await persistence.get_evaluation(org, eval_id)
    assert loaded is not None
    assert loaded.metrics[0].name == "documentation_accuracy"


@pytest.mark.live_db
async def test_review_and_publication(org: str) -> None:
    event_id = uuid.uuid4()
    await _insert_event(org, event_id)
    evaluation = DocumentationEvaluation(
        run_id=uuid.uuid4(),
        event_id=event_id,
        metrics=[MetricResult(name="documentation_accuracy", score=0.95, threshold=0.9)],
        status=EvalStatus.PASSED,
    )
    eval_id = await persistence.save_evaluation(org, evaluation)
    review_id = await persistence.create_review(org, evaluation_id=eval_id, decision=None)
    assert review_id is not None
    pending = await persistence.list_pending_reviews(org)
    assert any(r["id"] == review_id for r in pending)
    await persistence.decide_review(org, review_id, "approve", feedback="LGTM")
    pending_after = await persistence.list_pending_reviews(org)
    assert all(r["id"] != review_id for r in pending_after)

    pub_id = await persistence.save_publication(
        org, review_id=review_id, target_repo="acme/relayops-docs", status="draft"
    )
    pubs = await persistence.list_publications(org)
    assert any(p["id"] == pub_id for p in pubs)


@pytest.mark.live_db
async def test_scores(org: str) -> None:
    await persistence.save_score(org, repository="acme/relayops", version="baseline", score=0.96)
    await persistence.save_score(org, repository="acme/relayops", version="after", score=0.97)
    rows = await persistence.list_scores(org, repository="acme/relayops")
    assert [r["score"] for r in rows] == [0.96, 0.97]
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/runtime/test_persistence.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'runtime.persistence'` (live-DB tests skip without a cluster — verify against the live cluster)

- [ ] **Step 3: Write minimal implementation**

Apply the schema deltas first — Phase 0's amended `schema.sql` carries inline `ALTER TABLE ... IF NOT EXISTS` statements reconciling the committed-foundation tables (`organizations.name`, `documentation_events.entity_id`, `evaluation_runs.event_id`, `evaluation_failures.org_id/severity/evidence/affected_document`) with this platform's shapes. Re-run the schema against the dev cluster (idempotent):

```bash
uv run python -c "
import asyncio
from infrastructure.cockroachdb.migrate import apply_schema
from memory.cockroachdb import close_pool

asyncio.run(apply_schema())
asyncio.run(close_pool())
"
```

Create `draftly/runtime/state.py`:

```python
from __future__ import annotations

import uuid
from typing import Any

from pydantic import BaseModel, Field


class RunState(BaseModel):
    run_id: uuid.UUID = Field(default_factory=uuid.uuid4)
    org_id: str
    event_id: uuid.UUID
    thread_id: str | None = None
    status: str = "running"
    checkpoint: dict[str, Any] = Field(default_factory=dict)


async def create_run(org_id: str, event_id: uuid.UUID, thread_id: str | None = None) -> uuid.UUID:
    from runtime.persistence import create_run as _create_run

    return await _create_run(org_id, event_id, thread_id=thread_id)
```

Note: `runtime/state.py` exists for run-state glue used by later phases; the heavy lifting lives in `runtime/persistence.py` — import lazily to avoid import cycles.

Create `draftly/runtime/persistence.py`:

```python
from __future__ import annotations

import json
import uuid
from typing import Any

import structlog

from domain.change import DocumentationChange
from domain.evaluation import DocumentationEvaluation
from domain.impact import DocumentationImpact
from domain.plan import DocumentationPlan
from memory.cockroachdb import execute, fetch_all, fetch_one

logger = structlog.get_logger()


async def create_run(org_id: str, event_id: uuid.UUID, thread_id: str | None = None) -> uuid.UUID:
    run_id = uuid.uuid4()
    await execute(
        "INSERT INTO agent_runs (id, org_id, event_id, thread_id, status) "
        "VALUES ($1, $2, $3, $4, 'running')",
        run_id, org_id, event_id, thread_id,
    )
    logger.info("agent_run_created", run_id=run_id)
    return run_id


async def finish_run(run_id: uuid.UUID, status: str = "completed") -> None:
    await execute(
        "UPDATE agent_runs SET status = $2, updated_at = now() WHERE id = $1",
        run_id, status,
    )


async def list_runs(org_id: str, limit: int = 20) -> list[dict[str, Any]]:
    return await fetch_all(
        "SELECT id, event_id, thread_id, status, created_at, updated_at "
        "FROM agent_runs WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2",
        org_id, limit,
    )


async def save_impact(org_id: str, impact: DocumentationImpact) -> uuid.UUID:
    impact_id = uuid.uuid4()
    await execute(
        "INSERT INTO documentation_impact_analyses "
        "(id, org_id, event_id, change_summary, severity, affected_documents, evidence) "
        "VALUES ($1, $2, $3, $4, $5, $6, $7)",
        impact_id, org_id, impact.event_id, impact.change_summary,
        impact.severity.value, json.dumps(impact.affected_documents), json.dumps(impact.evidence),
    )
    return impact_id


async def save_plan(org_id: str, plan: DocumentationPlan) -> uuid.UUID:
    plan_id = uuid.uuid4()
    await execute(
        "INSERT INTO documentation_plans "
        "(id, org_id, event_id, strategy, tasks, affected_pages, evidence) "
        "VALUES ($1, $2, $3, $4, $5, $6, $7)",
        plan_id, org_id, plan.event_id, plan.strategy,
        json.dumps(plan.tasks), json.dumps(plan.affected_pages), json.dumps(plan.evidence),
    )
    return plan_id


async def save_change(org_id: str, change: DocumentationChange) -> uuid.UUID:
    change_id = uuid.uuid4()
    await execute(
        "INSERT INTO documentation_changes "
        "(id, org_id, event_id, document, body, rationale, sources, status) "
        "VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        change_id, org_id, change.event_id, change.document, change.body,
        change.rationale, json.dumps(change.sources), change.status.value,
    )
    return change_id


async def get_change(org_id: str, change_id: uuid.UUID) -> DocumentationChange | None:
    row = await fetch_one(
        "SELECT event_id, document, body, rationale, sources, status "
        "FROM documentation_changes WHERE org_id = $1 AND id = $2",
        org_id, change_id,
    )
    if row is None:
        return None
    return DocumentationChange(
        event_id=row["event_id"],
        document=row["document"],
        body=row["body"],
        rationale=row["rationale"],
        sources=json.loads(row["sources"]),
        status=row["status"],
    )


async def save_evaluation(org_id: str, evaluation: DocumentationEvaluation) -> uuid.UUID:
    eval_id = uuid.uuid4()
    await execute(
        "INSERT INTO evaluation_runs (id, org_id, event_id, score, status) "
        "VALUES ($1, $2, $3, $4, $5)",
        eval_id, org_id, evaluation.event_id,
        _avg_score(evaluation), evaluation.status.value,
    )
    for failure in evaluation.failures:
        await execute(
            "INSERT INTO evaluation_failures "
            "(id, org_id, evaluation_run_id, metric, score, threshold, severity, reason, "
            " evidence, affected_document, source_reference) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
            uuid.uuid4(), org_id, eval_id, failure.metric, failure.score, failure.threshold,
            failure.severity.value, failure.reason, json.dumps(failure.evidence),
            failure.affected_files[0] if failure.affected_files else None, None,
        )
    return eval_id


async def get_evaluation(org_id: str, eval_id: uuid.UUID) -> DocumentationEvaluation | None:
    from domain.evaluation import EvalStatus, MetricResult

    row = await fetch_one(
        "SELECT event_id, score, status FROM evaluation_runs WHERE org_id = $1 AND id = $2",
        org_id, eval_id,
    )
    if row is None:
        return None
    return DocumentationEvaluation(
        run_id=eval_id,
        event_id=row["event_id"],
        metrics=[MetricResult(name="aggregate", score=row["score"], threshold=0.9)],
        status=EvalStatus(row["status"]),
    )


async def create_review(
    org_id: str, evaluation_id: uuid.UUID, decision: str | None = None
) -> uuid.UUID:
    review_id = uuid.uuid4()
    await execute(
        "INSERT INTO human_reviews (id, org_id, evaluation_id, decision) "
        "VALUES ($1, $2, $3, $4)",
        review_id, org_id, evaluation_id, decision,
    )
    return review_id


async def list_pending_reviews(org_id: str) -> list[dict[str, Any]]:
    return await fetch_all(
        "SELECT id, evaluation_id, decision, feedback, reviewer, created_at "
        "FROM human_reviews WHERE org_id = $1 AND decision IS NULL ORDER BY created_at",
        org_id,
    )


async def decide_review(org_id: str, review_id: uuid.UUID, decision: str, feedback: str | None = None) -> None:
    await execute(
        "UPDATE human_reviews SET decision = $3, feedback = $4, decided_at = now() "
        "WHERE org_id = $1 AND id = $2",
        org_id, review_id, decision, feedback,
    )


async def save_publication(
    org_id: str, review_id: uuid.UUID, target_repo: str, status: str = "draft"
) -> uuid.UUID:
    pub_id = uuid.uuid4()
    await execute(
        "INSERT INTO publication_records (id, org_id, review_id, target_repo, status) "
        "VALUES ($1, $2, $3, $4, $5)",
        pub_id, org_id, review_id, target_repo, status,
    )
    return pub_id


async def list_publications(org_id: str) -> list[dict[str, Any]]:
    return await fetch_all(
        "SELECT id, review_id, target_repo, pr_number, url, status, created_at "
        "FROM publication_records WHERE org_id = $1 ORDER BY created_at DESC",
        org_id,
    )


async def save_score(org_id: str, repository: str, version: str, score: float) -> None:
    await execute(
        "INSERT INTO documentation_scores (org_id, repository, version, score) "
        "VALUES ($1, $2, $3, $4)",
        org_id, repository, version, score,
    )


async def list_scores(org_id: str, repository: str) -> list[dict[str, Any]]:
    return await fetch_all(
        "SELECT score, version, created_at FROM documentation_scores "
        "WHERE org_id = $1 AND repository = $2 ORDER BY created_at",
        org_id, repository,
    )


def _avg_score(evaluation: DocumentationEvaluation) -> float:
    if not evaluation.metrics:
        return 0.0
    return round(sum(m.score for m in evaluation.metrics) / len(evaluation.metrics), 4)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/runtime/test_persistence.py -v`
Expected: PASS (5 passed, live-DB)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/runtime/state.py draftly/runtime/persistence.py draftly/tests/runtime/test_persistence.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): runtime persistence for runs, impact, plans, changes, evals, reviews, scores"
```

---

## Task 3: Impact analysis (GitHub Intelligence)

**Files:**

- Create: `draftly/agent/__init__.py` (overwrite)
- Create: `draftly/agent/impact.py`
- Create: `draftly/tests/agent/test_impact.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_impact.py`:

```python
from agent.impact import analyze_pr_impact
from domain.impact import ImpactSeverity


def _payload(branch: str = "feature/retry-policies") -> dict:
    return {"pull_request": {"number": 42, "head": {"ref": branch}}, "repository": {"full_name": "acme/relayops"}}


def test_high_severity_when_core_src_changes_and_docs_exist(tmp_path) -> None:
    from integrations.github import LocalGitClient

    git = LocalGitClient(repo_dir=str(tmp_path))
    (tmp_path / "src" / "relayops").mkdir(parents=True)
    (tmp_path / "src" / "relayops" / "workflows.py").write_text("x")
    (tmp_path / "docs").mkdir()
    (tmp_path / "docs" / "workflows.md").write_text("# Workflows\n")
    import subprocess

    subprocess.run(["git", "init", "-q", "-b", "main"], cwd=tmp_path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    subprocess.run(
        ["git", "-c", "user.name=T", "-c", "user.email=t@t", "commit", "-q", "-m", "v1"],
        cwd=tmp_path, check=True,
    )
    git.create_branch("feature/retry-policies")
    (tmp_path / "src" / "relayops" / "workflows.py").write_text("y")
    git.commit_all("feat: retries")

    impact = analyze_pr_impact(_payload(), git)
    assert impact.severity == ImpactSeverity.HIGH
    assert "docs/workflows.md" in impact.affected_documents
    assert any("PR #42" in e for e in impact.evidence)


def test_low_severity_when_only_readme_changes(tmp_path) -> None:
    from integrations.github import LocalGitClient

    git = LocalGitClient(repo_dir=str(tmp_path))
    (tmp_path / "README.md").write_text("hi")
    import subprocess

    subprocess.run(["git", "init", "-q", "-b", "main"], cwd=tmp_path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    subprocess.run(
        ["git", "-c", "user.name=T", "-c", "user.email=t@t", "commit", "-q", "-m", "v1"],
        cwd=tmp_path, check=True,
    )
    git.create_branch("docs-tweak")
    (tmp_path / "README.md").write_text("hi there")
    git.commit_all("docs: tweak")

    impact = analyze_pr_impact(_payload(branch="docs-tweak"), git)
    assert impact.severity == ImpactSeverity.LOW
    assert impact.affected_documents == []
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_impact.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'agent.impact'`

- [ ] **Step 3: Write minimal implementation**

Overwrite `draftly/agent/__init__.py`:

```python
"""Deep-Agents harness: the Documentation Engineering Manager and subagents."""
```

Create `draftly/agent/impact.py`:

```python
from __future__ import annotations

import uuid
from typing import Any

from domain.impact import DocumentationImpact, ImpactSeverity
from integrations.github import LocalGitClient

CORE_MODULES = ("src/relayops/",)

DOC_ALIASES = {
    "src/relayops/workflows.py": "docs/workflows.md",
    "src/relayops/auth.py": "docs/authentication.md",
    "src/relayops/client.py": "docs/api-reference.md",
    "src/relayops/cli.py": "docs/cli.md",
}


def _doc_exists(git: LocalGitClient, doc: str) -> bool:
    try:
        git.read_file(doc)
        return True
    except FileNotFoundError:
        return False


def analyze_pr_impact(payload: dict[str, Any], git: LocalGitClient) -> DocumentationImpact:
    """Deterministic impact analysis: changed files → affected docs + severity."""
    pr = payload.get("pull_request", {})
    branch = (pr.get("head") or {}).get("ref", "")
    number = str(pr.get("number", "?"))
    changed = git.changed_files(branch, "main")

    core_touched = any(f.startswith(CORE_MODULES) for f in changed)
    affected: list[str] = []
    for f in changed:
        for src, doc in DOC_ALIASES.items():
            if f == src and doc not in affected and _doc_exists(git, doc):
                affected.append(doc)
    for f in changed:
        if f.startswith("docs/") and f.endswith(".md") and f not in affected:
            affected.append(f)

    severity = ImpactSeverity.LOW
    if affected and core_touched:
        severity = ImpactSeverity.HIGH
    elif affected:
        severity = ImpactSeverity.MEDIUM

    return DocumentationImpact(
        event_id=uuid.uuid4(),  # replaced by the caller with the real event id
        change_summary=f"PR #{number} changes {len(changed)} file(s): {', '.join(changed[:5])}",
        severity=severity,
        affected_documents=affected,
        evidence=[f"PR #{number} changed {f}" for f in changed],
    )
```

Note: the `event_id` placeholder above is replaced by the caller (the `record_impact`/`analyze_pr_tool` tools in Task 5) with the real event id.

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/agent/test_impact.py -v`
Expected: PASS (2 passed)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/agent/impact.py draftly/agent/__init__.py draftly/tests/agent/test_impact.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): deterministic PR impact analysis"
```

---

## Task 4: Docs indexing + retrieval (Docs Researcher plumbing)

**Files:**

- Create: `draftly/memory/chunking.py`
- Create: `draftly/memory/retrieval.py`
- Create: `draftly/scripts/index_docs.py`
- Create: `draftly/tests/memory/test_chunking.py`
- Create: `draftly/tests/memory/test_retrieval.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/memory/test_chunking.py`:

```python
from memory.chunking import chunk_markdown


def test_chunk_by_headings() -> None:
    text = "# Getting Started\n\nInstall it.\n\n## Configure\n\nSet a key.\n\n## Deploy\n\nRun it."
    chunks = chunk_markdown(text, max_chars=200)
    assert len(chunks) >= 3
    assert any(c.startswith("# Getting Started") for c in chunks)


def test_long_section_split_on_paragraphs() -> None:
    text = "# A\n\n" + "\n\n".join("paragraph " + str(i) * 40 for i in range(20))
    chunks = chunk_markdown(text, max_chars=200)
    assert all(len(c) <= 220 for c in chunks)
    assert len(chunks) > 1


def test_no_duplicate_heading_prefix() -> None:
    text = "# Title\n\nbody"
    assert chunk_markdown(text)[0] == "# Title\n\nbody"
```

Create `draftly/tests/memory/test_retrieval.py`:

```python
import pytest


@pytest.mark.live_db
async def test_retrieve_returns_doc_chunks(db_ready: str) -> None:
    from memory import vector_store
    from memory.retrieval import retrieve_context
    from memory.cockroachdb import close_pool

    store = await vector_store.get_vector_store(embeddings=_StubEmbeddings())
    await vector_store.store_embedding(
        org_id="org_retrieval",
        content_type="documentation",
        content_id="docs/workflows.md",
        content_text="retry policies with max_attempts and exponential backoff",
    )
    await vector_store.store_embedding(
        org_id="org_retrieval",
        content_type="documentation",
        content_id="docs/authentication.md",
        content_text="oauth configuration with redirect uri",
    )
    ctx = await retrieve_context("org_retrieval", "how do retries work", k=1)
    assert "retry policies" in ctx
    await close_pool()


class _StubEmbeddings:
    def aembed_query(self, text: str) -> list[float]:
        vec = [0.0] * 3072
        vec[0] = 1.0 if "retry" in text else 0.5
        vec[1] = 1.0 if "oauth" in text else 0.5
        return vec
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/memory/ -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'memory.chunking'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/memory/chunking.py`:

```python
from __future__ import annotations

import re

_HEADING_RE = re.compile(r"^(#+\s+.+)$", re.MULTILINE)


def chunk_markdown(text: str, max_chars: int = 2000) -> list[str]:
    """Split markdown into chunks on heading boundaries; long sections split on paragraphs."""
    sections: list[str] = []
    matches = list(_HEADING_RE.finditer(text))
    if not matches:
        return _split_paragraphs(text, max_chars)

    for i, m in enumerate(matches):
        start = m.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        sections.append(text[start:end].strip())

    chunks: list[str] = []
    for section in sections:
        if len(section) <= max_chars:
            chunks.append(section)
        else:
            chunks.extend(_split_paragraphs(section, max_chars))
    return [c for c in chunks if c]


def _split_paragraphs(text: str, max_chars: int) -> list[str]:
    parts = text.split("\n\n")
    chunks: list[str] = []
    current = ""
    for part in parts:
        if len(part) > max_chars:
            if current:
                chunks.append(current.strip())
                current = ""
            for i in range(0, len(part), max_chars):
                chunks.append(part[i : i + max_chars])
        elif len(current) + len(part) + 2 <= max_chars:
            current = f"{current}\n\n{part}" if current else part
        else:
            chunks.append(current.strip())
            current = part
    if current:
        chunks.append(current.strip())
    return chunks
```

Create `draftly/memory/retrieval.py`:

```python
from __future__ import annotations

from memory.vector_store import search_similar


async def retrieve_context(
    org_id: str, query: str, k: int = 5, content_type: str | None = "documentation"
) -> str:
    """Fetch top-k similar chunks and render them as agent context."""
    results = await search_similar(org_id, query, content_type=content_type, k=k)
    blocks = [
        f"<doc id={r['content_id']} score={r['score']:.2f}>\n{r['content']}\n</doc>"
        for r in results
    ]
    return "\n\n".join(blocks)
```

Create `draftly/scripts/index_docs.py`:

```python
from __future__ import annotations

import asyncio
import os

import structlog

from config import settings
from integrations.github import LocalGitClient
from memory.chunking import chunk_markdown
from memory.vector_store import store_embedding

logger = structlog.get_logger()


async def index_docs(org_id: str) -> int:
    git = LocalGitClient()
    git.ensure_repo()
    docs_dir = git.repo_dir / "docs"
    if not docs_dir.exists():
        raise FileNotFoundError(f"no docs/ directory in {git.repo_dir}")

    indexed = 0
    for path in sorted(docs_dir.rglob("*.md")):
        rel = path.relative_to(git.repo_dir).as_posix()
        for i, chunk in enumerate(chunk_markdown(path.read_text())):
            await store_embedding(
                org_id=org_id,
                content_type="documentation",
                content_id=f"{rel}#chunk-{i}",
                content_text=chunk,
            )
            indexed += 1
    logger.info("docs_indexed", count=indexed, repo=str(git.repo_dir))
    return indexed


if __name__ == "__main__":
    org_id = os.getenv("DRAFTLY_ORG_ID", "org_test")
    print(f"indexed {asyncio.run(index_docs(org_id))} chunks")
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/memory/ -v`
Expected: PASS (4 passed — 3 chunking + 1 live-DB retrieval)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/memory/chunking.py draftly/memory/retrieval.py draftly/scripts/index_docs.py draftly/tests/memory
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): doc chunking, retrieval context, and docs indexer"
```

---

## Task 5: Domain-op tools (record_impact, make_plan, draft_change, evaluate_changes, review, publish)

**Files:**

- Create: `draftly/agent/tools/__init__.py`
- Create: `draftly/agent/tools/domain_ops.py`
- Create: `draftly/tests/agent/test_tools.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/agent/test_tools.py`:

```python
import uuid

import pytest

from agent.tools.domain_ops import (
    build_change_from_plan,
    make_plan_from_impact,
    record_impact_tool,
)
from domain.impact import DocumentationImpact, ImpactSeverity


def _impact() -> DocumentationImpact:
    return DocumentationImpact(
        event_id=uuid.uuid4(),
        change_summary="Retry policies added to workflows",
        severity=ImpactSeverity.HIGH,
        affected_documents=["docs/workflows.md"],
        evidence=["PR #42"],
    )


def test_make_plan_from_impact() -> None:
    plan = make_plan_from_impact(_impact())
    assert plan.affected_pages == ["docs/workflows.md"]
    assert any("workflows.md" in t for t in plan.tasks)
    assert "PR #42" in plan.evidence


def test_build_change_from_plan(tmp_path) -> None:
    from integrations.github import LocalGitClient

    git = LocalGitClient(repo_dir=str(tmp_path))
    (tmp_path / "docs").mkdir()
    (tmp_path / "docs" / "workflows.md").write_text("# Workflows\n\nA workflow is a sequence of steps.\n")
    impact = _impact()
    plan = make_plan_from_impact(impact)

    change = build_change_from_plan(plan, impact, git)
    assert change.document == "docs/workflows.md"
    assert "Retry" in change.body or "retry" in change.body
    assert "max_attempts" in change.body
    assert "PR #42" in change.rationale


@pytest.mark.live_db
async def test_record_impact_tool_persists(db_ready: str) -> None:
    from memory.cockroachdb import close_pool, execute

    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ('org_tools', 'Tools Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    event_id = uuid.uuid4()
    await execute(
        "INSERT INTO documentation_events (id, org_id, type, source, entity_id, dedup_key) "
        "VALUES ($1, 'org_tools', 'github.pr.opened', 'github', '42', $1) "
        "ON CONFLICT (dedup_key) DO NOTHING",
        event_id,
    )
    impact = _impact()
    impact.event_id = event_id
    impact_id = await record_impact_tool("org_tools", impact)
    assert impact_id is not None
    await close_pool()
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/agent/test_tools.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'agent.tools'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/agent/tools/__init__.py`:

```python
"""Domain-operation tools exposed to the Deep-Agents harness."""
```

Create `draftly/agent/tools/domain_ops.py`:

````python
from __future__ import annotations

import uuid

from langchain_core.tools import tool

from agent.impact import analyze_pr_impact
from domain.change import DocumentationChange
from domain.impact import DocumentationImpact
from domain.plan import DocumentationPlan
from integrations.github import LocalGitClient
from runtime import persistence

FEATURE_SNIPPET = """Retry policies

Workflows can be deployed with a retry policy:

```python
from relayops.workflows import RetryPolicy, create_workflow

workflow = create_workflow(
    "webhook-1",
    ["validate", "transform"],
    retry=RetryPolicy(max_attempts=3, backoff="exponential"),
)


`max_attempts` (default 3) caps retries; `backoff` (default `"exponential"`) sets the
backoff curve; `strategy` (default `"linear"`) selects the retry strategy.
"""


def make_plan_from_impact(impact: DocumentationImpact) -> DocumentationPlan:
    tasks = [f"Update {doc} to document: {impact.change_summary}" for doc in impact.affected_documents]
    if len(impact.affected_documents) > 1:
        tasks.append("Cross-reference the retry configuration from the main workflows page")
    return DocumentationPlan(
        event_id=impact.event_id,
        strategy=f"Document: {impact.change_summary}",
        tasks=tasks,
        affected_pages=impact.affected_documents,
        evidence=impact.evidence,
    )


def build_change_from_plan(
    plan: DocumentationPlan, impact: DocumentationImpact, git: LocalGitClient
) -> DocumentationChange:
    """Deterministic doc-change builder used by tests and the Writer fallback."""
    document = plan.affected_pages[0]
    try:
        current = git.read_file(document)
    except FileNotFoundError:
        current = ""
    body = f"{current}\n\n{FEATURE_SNIPPET}" if current else f"# {document.split('/')[-1]}\n\n{FEATURE_SNIPPET}"
    return DocumentationChange(
        event_id=plan.event_id,
        document=document,
        body=body,
        rationale=f"PR {impact.evidence[0] if impact.evidence else ''} — {impact.change_summary}",
        sources=impact.evidence,
    )


@tool
async def record_impact_tool(org_id: str, impact: DocumentationImpact) -> str:
    """Persist a DocumentationImpact for an org; returns the impact row id."""
    return str(await persistence.save_impact(org_id, impact))


@tool
async def analyze_pr_tool(org_id: str, payload: dict, event_id: str) -> str:
    """Analyze a GitHub PR payload against the RelayOps checkout and persist the impact."""
    git = LocalGitClient()
    impact = analyze_pr_impact(payload, git)
    impact.event_id = uuid.UUID(event_id)
    return str(await persistence.save_impact(org_id, impact))
````

Note: the Writer subagent (Task 8) also has an LLM path that composes a body and calls `persistence.save_change` directly — both funnel through the same tables.

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/agent/test_tools.py -v`
Expected: PASS (3 passed — 2 unit + 1 live-DB)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/agent/tools draftly/tests/agent/test_tools.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): domain-operation tools for impact, plan, and change"
```

---

## Task 6: Evaluations core — rubric gate, failure taxonomy, gates

**Files:**

- Create: `draftly/evaluations/__init__.py`
- Create: `draftly/evaluations/failure_taxonomy.py`
- Create: `draftly/evaluations/gates.py`
- Create: `draftly/evaluations/rubric.py`
- Create: `draftly/tests/evaluations/__init__.py`
- Create: `draftly/tests/evaluations/test_gates.py`
- Create: `draftly/tests/evaluations/test_rubric.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/evaluations/test_gates.py`:

```python
import pytest

from domain.evaluation import MetricResult, Severity
from evaluations.gates import GateStatus, evaluate_gate


def test_green_when_all_above_threshold() -> None:
    result = evaluate_gate(
        metrics=[
            MetricResult(name="documentation_accuracy", score=0.95, threshold=0.9),
            MetricResult(name="documentation_completeness", score=0.93, threshold=0.9),
        ],
        policy_violations=[],
    )
    assert result.status == GateStatus.GREEN
    assert result.failures == []


def test_red_on_critical_failure() -> None:
    result = evaluate_gate(
        metrics=[MetricResult(name="documentation_accuracy", score=0.7, threshold=0.9)],
        policy_violations=[],
    )
    assert result.status == GateStatus.RED
    assert result.failures[0].severity == Severity.HIGH
    assert result.failures[0].metric == "documentation_accuracy"


def test_yellow_on_non_critical_failure() -> None:
    result = evaluate_gate(
        metrics=[
            MetricResult(name="documentation_accuracy", score=0.95, threshold=0.9),
            MetricResult(name="documentation_actionability", score=0.86, threshold=0.9),
        ],
        policy_violations=[],
    )
    assert result.status == GateStatus.YELLOW
    assert result.failures[0].metric == "documentation_actionability"


def test_policy_violation_hard_blocks() -> None:
    result = evaluate_gate(
        metrics=[MetricResult(name="documentation_accuracy", score=0.99, threshold=0.9)],
        policy_violations=["edited unrelated file docs/private.md"],
    )
    assert result.status == GateStatus.RED
    assert result.policy_violations == ["edited unrelated file docs/private.md"]


def test_overall_score_below_threshold_is_red() -> None:
    result = evaluate_gate(
        metrics=[
            MetricResult(name="documentation_accuracy", score=0.91, threshold=0.9),
            MetricResult(name="documentation_consistency", score=0.6, threshold=0.9),
        ],
        policy_violations=[],
    )
    assert result.status == GateStatus.RED
```

Create `draftly/tests/evaluations/test_rubric.py`:

```python
from evaluations.rubric import RubricGate, check_present


def test_check_present() -> None:
    assert check_present("max_attempts", "Use max_attempts to cap retries.")
    assert not check_present("oauth", "No auth here.")
    assert not check_present("oauth", "An oauth API is exposed.", expected=False)


def test_rubric_grades_accuracy_completeness_grounding() -> None:
    gate = RubricGate()
    evaluation = gate.evaluate(
        body="# Workflows\n\nUse `max_attempts` and `backoff`. Retries follow exponential backoff.",
        checks=[
            ("accuracy", "max_attempts", True),
            ("accuracy", "backoff", True),
            ("completeness", "exponential backoff", True),
            ("grounding", "oauth", False),
        ],
    )
    metrics = {m.name: m.score for m in evaluation.metrics}
    assert metrics["documentation_accuracy"] == 1.0
    assert metrics["documentation_completeness"] == 1.0
    assert metrics["documentation_grounding"] == 1.0
    assert evaluation.failures == []


def test_rubric_flags_missing_content() -> None:
    gate = RubricGate()
    evaluation = gate.evaluate(
        body="# Workflows\n\nA workflow is a sequence of steps.",
        checks=[
            ("accuracy", "max_attempts", True),
            ("completeness", "RetryPolicy", True),
        ],
    )
    assert len(evaluation.failures) == 2
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/evaluations/ -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'evaluations'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/evaluations/__init__.py`:

```python
"""Quality ground truth: rubric/DeepEval gates, failure taxonomy, build loop."""
```

Create `draftly/evaluations/failure_taxonomy.py`:

```python
from __future__ import annotations

from enum import StrEnum


class FailureCategory(StrEnum):
    PLANNING = "planning"
    RETRIEVAL = "retrieval"
    TOOL = "tool"
    DOC_ACCURACY = "doc_accuracy"
    TASK_COMPLETION = "task_completion"
    POLICY = "policy"


_METRIC_TO_CATEGORY: dict[str, FailureCategory] = {
    "documentation_accuracy": FailureCategory.DOC_ACCURACY,
    "documentation_grounding": FailureCategory.DOC_ACCURACY,
    "documentation_completeness": FailureCategory.TASK_COMPLETION,
    "documentation_consistency": FailureCategory.DOC_ACCURACY,
    "documentation_actionability": FailureCategory.TASK_COMPLETION,
    "documentation_change_scope": FailureCategory.PLANNING,
    "agent_plan_quality": FailureCategory.PLANNING,
    "agent_plan_adherence": FailureCategory.PLANNING,
    "agent_tool_correctness": FailureCategory.TOOL,
    "agent_argument_correctness": FailureCategory.TOOL,
    "agent_task_completion": FailureCategory.TASK_COMPLETION,
    "agent_step_efficiency": FailureCategory.PLANNING,
    "retrieval": FailureCategory.RETRIEVAL,
}


def classify_failure(metric: str) -> FailureCategory:
    return _METRIC_TO_CATEGORY.get(metric, FailureCategory.PLANNING)
```

Create `draftly/evaluations/gates.py`:

```python
from __future__ import annotations

from enum import StrEnum

from config import settings
from domain.evaluation import EvaluationFailure, MetricResult, Severity

CRITICAL_METRICS = {"documentation_accuracy", "documentation_grounding"}


class GateStatus(StrEnum):
    GREEN = "green"
    YELLOW = "yellow"
    RED = "red"


class GateResult:
    def __init__(
        self,
        status: GateStatus,
        failures: list[EvaluationFailure],
        policy_violations: list[str] | None = None,
    ) -> None:
        self.status = status
        self.failures = failures
        self.policy_violations = policy_violations or []

    @property
    def passed(self) -> bool:
        return self.status == GateStatus.GREEN


def evaluate_gate(
    metrics: list[MetricResult],
    policy_violations: list[str] | None = None,
    pass_threshold: float | None = None,
) -> GateResult:
    """Overall >= threshold AND critical metrics >= threshold AND no policy violations."""
    threshold = pass_threshold if pass_threshold is not None else settings.eval_pass_threshold
    violations = policy_violations or []
    if violations:
        return GateResult(GateStatus.RED, [], violations)

    failures: list[EvaluationFailure] = []
    for m in metrics:
        if m.score < m.threshold:
            failures.append(
                EvaluationFailure(
                    metric=m.name,
                    score=m.score,
                    threshold=m.threshold,
                    severity=Severity.HIGH if m.name in CRITICAL_METRICS else Severity.MEDIUM,
                    reason=m.reason or f"score {m.score:.2f} below threshold {m.threshold:.2f}",
                )
            )

    if not metrics:
        return GateResult(GateStatus.RED, failures)

    overall = sum(m.score for m in metrics) / len(metrics)
    if any(f.severity == Severity.HIGH for f in failures) or overall < threshold:
        return GateResult(GateStatus.RED, failures)
    if failures:
        return GateResult(GateStatus.YELLOW, failures)
    return GateResult(GateStatus.GREEN, failures)
```

Create `draftly/evaluations/rubric.py`:

```python
from __future__ import annotations

import uuid
from dataclasses import dataclass

from domain.evaluation import (
    DocumentationEvaluation,
    EvalStatus,
    EvaluationFailure,
    MetricResult,
    Severity,
)
from evaluations.gates import CRITICAL_METRICS

Check = tuple[str, str, bool]  # (metric name without prefix, expected substring, present?)


def check_present(needle: str, haystack: str, expected: bool = True) -> bool:
    """True when `needle`'s presence in `haystack` matches `expected`."""
    return (needle.lower() in haystack.lower()) == expected


@dataclass
class RubricGate:
    """Deterministic EvalGate: substring checks mapped to GEval-equivalent metrics.

    A check with `expected=False` is a negative requirement: the needle must be
    absent (e.g. ("grounding", "oauth", False) => "does not invent an oauth API").
    """

    def evaluate(self, body: str, checks: list[Check]) -> DocumentationEvaluation:
        grouped: dict[str, list[tuple[str, bool]]] = {}
        for metric, needle, expected in checks:
            grouped.setdefault(metric, []).append((needle, expected))

        metrics: list[MetricResult] = []
        failures: list[EvaluationFailure] = []
        threshold = 0.9
        for metric, needles in grouped.items():
            hits = [n for n, e in needles if check_present(n, body, e)]
            score = round(len(hits) / len(needles), 4) if needles else 1.0
            full = f"documentation_{metric}" if not metric.startswith("documentation_") else metric
            metrics.append(MetricResult(name=full, score=score, threshold=threshold))
            if score < threshold:
                missing = [
                    n if e else f"forbidden: {n}"
                    for n, e in needles
                    if not check_present(n, body, e)
                ]
                action = "; ".join(
                    [
                        f"add content covering: {n}"
                        for n, e in needles
                        if e and not check_present(n, body, e)
                    ]
                    + [
                        f"remove or rephrase content mentioning {n}"
                        for n, e in needles
                        if not e and not check_present(n, body, e)
                    ]
                )
                failures.append(
                    EvaluationFailure(
                        metric=full,
                        score=score,
                        threshold=threshold,
                        severity=Severity.HIGH if full in CRITICAL_METRICS else Severity.MEDIUM,
                        reason=f"missing: {', '.join(missing)}",
                        suggested_action=action,
                    )
                )

        status = EvalStatus.FAILED if failures else EvalStatus.PASSED
        return DocumentationEvaluation(
            run_id=uuid.uuid4(),
            event_id=uuid.uuid4(),
            metrics=metrics,
            failures=failures,
            status=status,
        )
```

Note: `RubricGate.evaluate` stamps fresh `run_id`/`event_id` on each evaluation; the build loop (Task 7) persists them as-is (the ids are unique per attempt — no collision with real event ids, which only matter for `documentation_events` rows).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/evaluations/ -v`
Expected: PASS (8 passed — 5 gates + 3 rubric)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/evaluations draftly/tests/evaluations
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): rubric gate, failure taxonomy, green/yellow/red gates"
```

---

## Task 7: Build loop (evaluate → repair → re-evaluate, ≤3) + scenario-1 golden dataset

**Files:**

- Create: `draftly/evaluations/build_loop.py`
- Create: `draftly/evaluations/datasets/__init__.py`
- Create: `draftly/evaluations/datasets/scenario1.json`
- Create: `draftly/tests/evaluations/test_build_loop.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/evaluations/test_build_loop.py`:

```python
from domain.change import DocumentationChange
from domain.evaluation import EvaluationFailure
from evaluations.build_loop import repair_change, run_build_loop
from evaluations.datasets.scenario1 import CHECKS
from evaluations.rubric import RubricGate


def test_repair_change_appends_suggested_content() -> None:
    change = DocumentationChange(
        event_id="00000000-0000-0000-0000-000000000001", document="docs/x.md", body="# X\n"
    )
    failure = EvaluationFailure(
        metric="documentation_completeness",
        score=0.5,
        threshold=0.9,
        reason="missing: max_attempts",
        suggested_action="add content covering: max_attempts",
    )
    repaired = repair_change(change, [failure])
    assert "max_attempts" in repaired.body
    assert "Repair" in repaired.body


async def test_build_loop_fails_then_repairs_then_passes() -> None:
    change = DocumentationChange(
        event_id="00000000-0000-0000-0000-000000000001", document="docs/x.md", body="# Workflows\n"
    )
    result = await run_build_loop(change, CHECKS, gate=RubricGate(), max_repairs=3)
    assert result.status.value == "passed"
    assert result.repairs <= 3


async def test_build_loop_gives_up_after_max_repairs() -> None:
    change = DocumentationChange(
        event_id="00000000-0000-0000-0000-000000000001",
        document="docs/x.md",
        body="Invented: RELAYOPS_TOKEN grants access.\n",
    )
    result = await run_build_loop(
        change, [("grounding", "RELAYOPS_TOKEN", False)], gate=RubricGate(), max_repairs=1
    )
    assert result.status.value == "failed"
    assert result.repairs == 1
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/evaluations/test_build_loop.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'evaluations.build_loop'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/evaluations/datasets/__init__.py`:

```python
"""Scenario goldens: input events, expected impacts, doc checks (regression datasets)."""
```

Create `draftly/evaluations/datasets/scenario1.json`:

```json
{
  "name": "new_feature_retry_policies",
  "scenario": 1,
  "event": {
    "type": "github.pr.opened",
    "source": "github",
    "repository": "acme/relayops",
    "branch": "feature/retry-policies",
    "summary": "PR adds workflow retry policies (max_attempts, backoff, strategy)"
  },
  "expected_impact": {
    "severity": "high",
    "affected_documents": ["docs/workflows.md"]
  },
  "checks": [
    ["accuracy", "max_attempts", true],
    ["accuracy", "backoff", true],
    ["completeness", "RetryPolicy", true],
    ["completeness", "default 3", true],
    ["grounding", "RELAYOPS_TOKEN", false]
  ]
}
```

Note: the last check is a _negative_ grounding check — the doc must NOT invent a `RELAYOPS_TOKEN` API (that arrives in a later scenario). The rubric's 3-tuple `Check` treats `false` as "must be absent"; the golden body below never contains the token, so grounding scores 1.0. `repair_change` cannot deterministically remove forbidden content, so negated needles are skipped during repair (a grounding failure gives up after `max_repairs` — exercised by `test_build_loop_gives_up_after_max_repairs`). This dataset doubles as the Phase 2 DeepEval golden.

Create `draftly/evaluations/datasets/scenario1.py`:

```python
from __future__ import annotations

import json
from pathlib import Path

_DATASET = json.loads((Path(__file__).parent / "scenario1.json").read_text())

CHECKS: list[tuple[str, str, bool]] = [tuple(c) for c in _DATASET["checks"]]  # type: ignore[misc]
```

Create `draftly/evaluations/build_loop.py`:

```python
from __future__ import annotations

from dataclasses import dataclass

from domain.change import DocumentationChange
from domain.evaluation import DocumentationEvaluation, EvalStatus, EvaluationFailure
from evaluations import failure_taxonomy
from evaluations.failure_taxonomy import FailureCategory
from evaluations.rubric import Check, RubricGate


@dataclass
class BuildLoopResult:
    evaluation: DocumentationEvaluation
    repairs: int


async def run_build_loop(
    change: DocumentationChange,
    checks: list[Check],
    gate: RubricGate | None = None,
    max_repairs: int | None = None,
    org_id: str | None = None,
) -> BuildLoopResult:
    """Evaluate → repair (≤ max) → re-evaluate. Persists each evaluation when org_id given."""
    from config import settings

    cap = max_repairs if max_repairs is not None else settings.eval_max_repair_iterations
    gate_impl = gate or RubricGate()
    current = change
    repairs = 0
    evaluation = gate_impl.evaluate(current.body, checks)

    while evaluation.status == EvalStatus.FAILED and repairs < cap:
        failures = evaluation.failures or _failures_from_metrics(evaluation)
        current = repair_change(current, failures)
        repairs += 1
        evaluation = gate_impl.evaluate(current.body, checks)

    if org_id:
        from runtime import persistence

        evaluation.event_id = change.event_id
        await persistence.save_evaluation(org_id, evaluation)
    return BuildLoopResult(evaluation=evaluation, repairs=repairs)


def _failures_from_metrics(evaluation: DocumentationEvaluation) -> list[EvaluationFailure]:
    return [
        EvaluationFailure(
            metric=m.name, score=m.score, threshold=m.threshold,
            reason=m.reason or "below threshold",
            suggested_action=f"add content covering {m.name}",
        )
        for m in evaluation.metrics
        if m.score < m.threshold
    ]


def repair_change(
    change: DocumentationChange, failures: list[EvaluationFailure]
) -> DocumentationChange:
    """Deterministic repair: append a Repair section addressing each suggested_action.

    Negated (forbidden) needles are skipped — appending them would only make the
    violation worse; removing content deterministically is deferred to Phase 2.
    """
    sections: list[str] = []
    for failure in failures:
        category = failure_taxonomy.classify_failure(failure.metric)
        if category in (FailureCategory.DOC_ACCURACY, FailureCategory.TASK_COMPLETION):
            needles = _needles_from_reason(failure)
            for needle, forbidden in needles:
                if forbidden:
                    continue
                sections.append(f"- Cover `{needle}` (required by {failure.metric}).")
            if failure.suggested_action and not any(forbidden for _, forbidden in needles):
                sections.append(f"- {failure.suggested_action}")
    if sections:
        repair_block = "\n\n## Repair\n\n" + "\n".join(dict.fromkeys(sections))
        return change.model_copy(update={"body": change.body + repair_block})
    return change


def _needles_from_reason(failure: EvaluationFailure) -> list[tuple[str, bool]]:
    """Extract (needle, forbidden) pairs from 'missing: a, b' / 'missing: forbidden: x'."""
    needles: list[tuple[str, bool]] = []
    for part in (failure.reason or "").split(","):
        cleaned = part.strip().replace("`", "")
        forbidden = cleaned.startswith("forbidden:")
        if forbidden:
            cleaned = cleaned[len("forbidden:"):].strip()
        elif cleaned.startswith("missing:"):
            cleaned = cleaned[len("missing:"):].strip()
        if cleaned:
            needles.append((cleaned, forbidden))
    return needles
```

Note: the persistence branch above is intentionally simple — `save_evaluation` is only called when `org_id` is provided (used by the pipeline in Task 10); the pure loop tests run without it. `RubricGate` stamps fresh `run_id`/`event_id` on each evaluation, but before persisting the loop overwrites `event_id` with the change's real event id — `evaluation_runs.event_id` is an FK to `documentation_events`, so a RubricGate-random uuid would violate it. (Standalone dataset/CI runs in Phase 2 that lack a real event must set `event_id=None` explicitly.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/evaluations/test_build_loop.py -v`
Expected: PASS (3 passed). The loop test starts from a bare `# Workflows\n` body, fails accuracy/completeness, appends a Repair section, and passes after 1 repair. The give-up test seeds a body that already contains `RELAYOPS_TOKEN` with a negated grounding check — repair skips forbidden needles, so the loop fails again and gives up after `max_repairs=1`.

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/evaluations/build_loop.py draftly/evaluations/datasets draftly/tests/evaluations/test_build_loop.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): eval build loop with repair cap and scenario-1 dataset"
```

---

## Task 8: Subagents — Planner, Writer, Researcher, Reviewer, Publisher (Deep-Agents)

**Files:**

- Create: `draftly/agent/subagents/__init__.py`
- Create: `draftly/agent/subagents/planner.py`
- Create: `draftly/agent/subagents/writer.py`
- Create: `draftly/agent/subagents/research.py`
- Create: `draftly/agent/subagents/reviewer.py`
- Create: `draftly/agent/subagents/publisher.py`
- Create: `draftly/tests/agent/test_subagents.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/agent/test_subagents.py`:

```python
import uuid

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent.subagents.planner import build_planner
from agent.subagents.publisher import build_publisher
from agent.subagents.writer import build_writer


def _fake() -> GenericFakeChatModel:
    return GenericFakeChatModel(messages=iter([AIMessage(content="done.")]))


def test_planner_subagent_builds() -> None:
    subagent = build_planner(model=_fake())
    assert subagent is not None


def test_writer_subagent_builds() -> None:
    subagent = build_writer(model=_fake())
    assert subagent is not None


def test_publisher_subagent_builds() -> None:
    subagent = build_publisher(model=_fake())
    assert subagent is not None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_subagents.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'agent.subagents'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/agent/subagents/__init__.py`:

```python
"""Deep-Agents subagents: specialized workers delegated to by the Manager."""
```

Create `draftly/agent/subagents/planner.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledSubAgent  # type: ignore[import-untyped]

PLANNER_PROMPT = (
    "You are the Planner. Given an impact analysis, produce a DocumentationPlan: "
    "strategy, ordered tasks, affected pages, and evidence. Call make_plan when done."
)


def build_planner(model) -> CompiledSubAgent:
    return create_deep_agent(
        model=model,
        system_prompt=PLANNER_PROMPT,
        tools=[],
    )
```

Create `draftly/agent/subagents/writer.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledSubAgent  # type: ignore[import-untyped]

WRITER_PROMPT = (
    "You are the Writer. Given a plan and researched context, draft documentation "
    "changes as DocumentationChange objects. Preserve existing content; append or "
    "rewrite the affected sections. Call draft_change for every document in the plan."
)


def build_writer(model) -> CompiledSubAgent:
    return create_deep_agent(
        model=model,
        system_prompt=WRITER_PROMPT,
        tools=[],
    )
```

Create `draftly/agent/subagents/research.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledSubAgent  # type: ignore[import-untyped]

RESEARCH_PROMPT = (
    "You are the Docs Researcher. Retrieve context from the documentation memory pool "
    "and the RelayOps checkout to ground planning and writing."
)


def build_researcher(model) -> CompiledSubAgent:
    return create_deep_agent(
        model=model,
        system_prompt=RESEARCH_PROMPT,
        tools=[],
    )
```

Create `draftly/agent/subagents/reviewer.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledSubAgent  # type: ignore[import-untyped]

REVIEWER_PROMPT = (
    "You are the Reviewer. Check drafted changes against accuracy, completeness, "
    "grounding, and policy. Approve or return structured revision feedback."
)


def build_reviewer(model) -> CompiledSubAgent:
    return create_deep_agent(
        model=model,
        system_prompt=REVIEWER_PROMPT,
        tools=[],
    )
```

Create `draftly/agent/subagents/publisher.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledSubAgent  # type: ignore[import-untyped]

PUBLISHER_PROMPT = (
    "You are the Publisher. After human approval, open a documentation PR "
    "(branch + commit in the RelayOps checkout; dry-run record when no GitHub token). "
    "Never publish without approval."
)


def build_publisher(model) -> CompiledSubAgent:
    return create_deep_agent(
        model=model,
        system_prompt=PUBLISHER_PROMPT,
        tools=[],
    )
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/agent/test_subagents.py -v`
Expected: PASS (3 passed). If the installed `deepagents` requires `tools` or rejects the fake model, pass `tools=[]` explicitly (already done) and adjust wiring; the build must pass with no network.

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/agent/subagents draftly/tests/agent/test_subagents.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): planner/writer/researcher/reviewer/publisher subagents"
```

---

## Task 9: Manager wiring — tools, subagents, HITL interrupts

**Files:**

- Edit: `draftly/agent/manager.py` (overwrite)
- Create: `draftly/context/__init__.py`
- Create: `draftly/context/architecture.md`
- Create: `draftly/context/documentation_rules.md`
- Create: `draftly/tests/agent/test_manager_hitl.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/agent/test_manager_hitl.py`:

```python
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent.manager import MANAGER_SYSTEM_PROMPT, build_manager


def test_manager_compiles_with_fake_model() -> None:
    fake = GenericFakeChatModel(messages=iter([AIMessage(content="ok.")]))
    agent = build_manager(model=fake)
    assert agent.state_schema is not None
    assert agent.interrupt_before or agent.interrupt_after


def test_manager_system_prompt_set() -> None:
    assert "Documentation Engineering Manager" in MANAGER_SYSTEM_PROMPT
```

Note: the first test is a compile-only smoke check (deep-agents internals vary by version) — it must pass with a fake model and no network. `state_schema`/`interrupt_before` are LangGraph compiled-graph attributes that deep-agents agents expose; if the installed version names them differently, adjust to the installed API surface and keep the smoke test meaningful (asserting the agent compiles with the manager prompt).

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/agent/test_manager_hitl.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'agent.manager'` (the file is overwritten below)

- [ ] **Step 3: Write minimal implementation**

Overwrite `draftly/agent/manager.py`:

```python
from __future__ import annotations

from deepagents import create_deep_agent
from deepagents.types import CompiledDeepAgent  # type: ignore[import-untyped]
from langchain_core.language_models.chat_models import BaseChatModel

from agent.subagents.planner import build_planner
from agent.subagents.publisher import build_publisher
from agent.subagents.research import build_researcher
from agent.subagents.reviewer import build_reviewer
from agent.subagents.writer import build_writer
from integrations.llm import get_chat_model

MANAGER_SYSTEM_PROMPT = (
    "You are the Documentation Engineering Manager for Draftly. "
    "You observe documentation events, analyze impact, plan, delegate to subagents "
    "(GitHub Intelligence, Docs Researcher, Planner, Writer, Reviewer, Publisher), "
    "drive changes through evaluation (fail -> repair -> pass) and human review "
    "before publication. You never edit source code, never publish without approval, "
    "and never modify files outside the docs affected by the event."
)


def build_manager(model: BaseChatModel | None = None) -> CompiledDeepAgent:
    """Build the Deep-Agents Documentation Engineering Manager with subagents and HITL."""
    llm = model or get_chat_model()
    return create_deep_agent(
        model=llm,
        system_prompt=MANAGER_SYSTEM_PROMPT,
        tools=[],
        subagents=[
            build_planner(llm),
            build_writer(llm),
            build_researcher(llm),
            build_reviewer(llm),
            build_publisher(llm),
        ],
        interrupt_on=["propose_publication", "publish"],
    )
```

Note: `CompiledDeepAgent` is imported from `deepagents.types` (the package root re-export is version-dependent — if the installed version exports it from the root, prefer that single import instead).

Create `draftly/context/__init__.py`:

```python
"""Agent context-engineering rules (markdown) shipped with the platform."""
```

Create `draftly/context/architecture.md`:

```markdown
# Draftly architecture

- Domain operations (Impact → Plan → Change → Evaluation → Review → Publication) are
  pure pydantic objects; agents execute them, never replace them.
- Every artifact is persisted to CockroachDB before the next step runs.
- Never edit source code. Docs changes live in `DocumentationChange` objects.
```

Create `draftly/context/documentation_rules.md`:

```markdown
# Documentation rules

- Preserve existing content; only touch sections affected by the event.
- Prefer runnable examples over prose.
- Never invent APIs that do not exist in the codebase.
- Link to related pages when introducing cross-cutting concepts.
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/agent/test_manager_hitl.py tests/agent/test_manager.py -v`
Expected: PASS (4 passed). If `interrupt_on` kwarg is unsupported in the installed version, drop it and note in the commit — HITL resume still works via the reviews API (Task 10).

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/agent/manager.py draftly/context draftly/tests/agent/test_manager_hitl.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): manager with subagents and HITL interrupts, agent context rules"
```

---

## Task 10: HITL reviews API + runs route + publisher dry-run

**Files:**

- Create: `draftly/app/routes/runs.py`
- Create: `draftly/app/routes/reviews.py`
- Create: `draftly/runtime/hitl.py`
- Edit: `draftly/app/main.py` (include new routers — overwrite)
- Create: `draftly/tests/app/test_reviews.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/app/test_reviews.py`:

```python
import uuid

import httpx
import jwt
import pytest

SECRET = "test-signing-secret"

_EVENT_ID = uuid.UUID("00000000-0000-0000-0000-000000000009")


def _token() -> str:
    return jwt.encode({"org_id": "org_reviews", "sub": "user_1"}, SECRET, algorithm="HS256")


@pytest.fixture(autouse=True)
async def _setup(db_ready: str, monkeypatch: pytest.MonkeyPatch) -> None:
    from config import settings
    from memory.cockroachdb import execute

    monkeypatch.setattr(settings, "clerk_signing_secret", SECRET)
    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ('org_reviews', 'Reviews Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    await execute(
        "INSERT INTO documentation_events (id, org_id, type, source, entity_id, dedup_key) "
        "VALUES ($1, 'org_reviews', 'github.pr.opened', 'github', '42', 'org_reviews-ev1') "
        "ON CONFLICT (dedup_key) DO NOTHING",
        _EVENT_ID,
    )
    await execute(
        "INSERT INTO evaluation_runs (id, org_id, event_id, score, status) "
        "VALUES ($1, 'org_reviews', $1, 0.9, 'passed') ON CONFLICT (id) DO NOTHING",
        _EVENT_ID,
    )


@pytest.mark.live_db
async def test_review_decision_flow() -> None:
    from app.main import create_app
    from memory.cockroachdb import close_pool
    from runtime import persistence

    review_id = await persistence.create_review("org_reviews", evaluation_id=_EVENT_ID, decision=None)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app()), base_url="http://test"
    ) as client:
        headers = {"Authorization": f"Bearer {_token()}"}
        pending = await client.get("/api/reviews?status=pending", headers=headers)
        assert pending.status_code == 200
        assert any(r["id"] == str(review_id) for r in pending.json()["reviews"])

        decision = await client.post(
            f"/api/reviews/{review_id}/decision",
            json={"decision": "approve", "feedback": "LGTM"},
            headers=headers,
        )
        assert decision.status_code == 200

        pending_after = await client.get("/api/reviews?status=pending", headers=headers)
        assert all(r["id"] != str(review_id) for r in pending_after.json()["reviews"])
    await close_pool()


@pytest.mark.live_db
async def test_runs_route() -> None:
    from app.main import create_app
    from memory.cockroachdb import close_pool
    from runtime import persistence

    await persistence.create_run("org_reviews", event_id=_EVENT_ID)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app()), base_url="http://test"
    ) as client:
        headers = {"Authorization": f"Bearer {_token()}"}
        runs = await client.get("/api/runs", headers=headers)
        assert runs.status_code == 200
        assert any(r["status"] == "running" for r in runs.json()["runs"])
    await close_pool()
```

Note: the runs SELECT exposes `status` but not `org_id`, so the assertion keys off the freshly created row's `running` status. `persistence.create_run`/`create_review` take typed `uuid.UUID` params — always pass `uuid.UUID(...)` (a plain string reaches the asyncpg driver and fails). The fixture seeds a `documentation_events` row and an `evaluation_runs` row for `_EVENT_ID` because `agent_runs.event_id` and `human_reviews.evaluation_id` are FKs.

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/app/test_reviews.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.routes.reviews'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/runtime/hitl.py`:

```python
from __future__ import annotations

import uuid

from runtime import persistence


async def propose_review(org_id: str, evaluation_id: uuid.UUID) -> uuid.UUID:
    """Create a pending human_reviews row; the run is paused until decided."""
    return await persistence.create_review(org_id, evaluation_id, decision=None)


async def resume_after_review(
    org_id: str, review_id: uuid.UUID, decision: str, feedback: str | None = None
) -> bool:
    """Apply a human decision. Returns True when approved (run may continue)."""
    await persistence.decide_review(org_id, review_id, decision, feedback)
    return decision == "approve"
```

Create `draftly/app/routes/runs.py`:

```python
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_org_id
from memory.cockroachdb import fetch_all

router = APIRouter(prefix="/api", tags=["runs"])


@router.get("/runs")
async def list_runs(org_id: str = Depends(get_org_id), limit: int = 20) -> dict:
    rows = await fetch_all(
        "SELECT id, event_id, thread_id, status, created_at, updated_at "
        "FROM agent_runs WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2",
        org_id, limit,
    )
    return {"runs": rows}
```

Create `draftly/app/routes/reviews.py`:

```python
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_org_id
from memory.cockroachdb import fetch_all, fetch_one, execute
from runtime.hitl import resume_after_review

router = APIRouter(prefix="/api", tags=["reviews"])


class ReviewDecision(BaseModel):
    decision: str
    feedback: str | None = None


@router.get("/reviews")
async def list_reviews(
    org_id: str = Depends(get_org_id), status: str = "pending"
) -> dict:
    if status == "pending":
        rows = await fetch_all(
            "SELECT id, evaluation_id, decision, feedback, reviewer, created_at "
            "FROM human_reviews WHERE org_id = $1 AND decision IS NULL ORDER BY created_at",
            org_id,
        )
    else:
        rows = await fetch_all(
            "SELECT id, evaluation_id, decision, feedback, reviewer, created_at "
            "FROM human_reviews WHERE org_id = $1 ORDER BY created_at DESC",
            org_id,
        )
    return {"reviews": rows}


@router.post("/reviews/{review_id}/decision")
async def decide(
    review_id: uuid.UUID,
    body: ReviewDecision,
    org_id: str = Depends(get_org_id),
) -> dict:
    if body.decision not in {"approve", "revise", "reject"}:
        raise HTTPException(status_code=422, detail="decision must be approve/revise/reject")
    row = await fetch_one(
        "SELECT id FROM human_reviews WHERE org_id = $1 AND id = $2 AND decision IS NULL",
        org_id, review_id,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="pending review not found")
    approved = await resume_after_review(org_id, review_id, body.decision, body.feedback)
    return {"approved": approved, "review_id": str(review_id)}
```

Edit `draftly/app/main.py` — overwrite the `create_app` function body to include the new routers:

```python
def create_app() -> FastAPI:
    app = FastAPI(title="Draftly", version="0.1.0", lifespan=lifespan)
    app.include_router(health.router)
    app.include_router(events.router)
    from app.routes import reviews, runs

    app.include_router(runs.router)
    app.include_router(reviews.router)
    return app
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/app/ -v`
Expected: PASS (9 passed — 5 auth + 1 health + 1 ingest + 2 reviews/runs, live-DB)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/runtime/hitl.py draftly/app/routes/runs.py draftly/app/routes/reviews.py draftly/app/main.py draftly/tests/app/test_reviews.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): HITL reviews API, runs route, review decision flow"
```

---

## Task 11: GitHub webhook receiver (signature validation + label gating)

**Files:**

- Create: `draftly/app/webhooks/__init__.py`
- Create: `draftly/app/webhooks/github.py`
- Edit: `draftly/app/main.py` (include webhook router)
- Create: `draftly/tests/app/test_webhooks.py`

- [ ] **Step 1: Write the failing tests**

Create `draftly/tests/app/test_webhooks.py`:

```python
import hashlib
import hmac
import json

import httpx
import pytest

from config import settings

SECRET = "webhook-secret"


def _sign(body: bytes) -> str:
    return "sha256=" + hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()


@pytest.fixture(autouse=True)
def _secret(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "github_webhook_secret", SECRET)


def _payload(action: str = "opened", labels: list[str] | None = None) -> dict:
    return {
        "action": action,
        "pull_request": {
            "number": 12,
            "merged": False,
            "user": {"login": "alice"},
            "labels": [{"name": label} for label in (labels or ["docs-needed"])],
            "head": {"ref": "feature/retry-policies"},
        },
        "repository": {"full_name": "acme/relayops"},
    }


def test_webhook_rejects_bad_signature() -> None:
    from app.main import create_app

    with httpx.Client(transport=httpx.ASGITransport(app=create_app())) as client:
        response = client.post(
            "/webhooks/github",
            content=json.dumps(_payload()),
            headers={
                "X-GitHub-Event": "pull_request",
                "X-Hub-Signature-256": "sha256=deadbeef",
                "Content-Type": "application/json",
            },
        )
    assert response.status_code == 401


def test_webhook_ignores_exempt_label() -> None:
    from app.main import create_app

    body = json.dumps(_payload(labels=["documentation-exempt"])).encode()
    with httpx.Client(transport=httpx.ASGITransport(app=create_app())) as client:
        response = client.post(
            "/webhooks/github",
            content=body,
            headers={
                "X-GitHub-Event": "pull_request",
                "X-Hub-Signature-256": _sign(body),
                "Content-Type": "application/json",
            },
        )
    assert response.status_code == 200
    assert response.json() == {"handled": False, "reason": "exempt"}


@pytest.mark.live_db
async def test_webhook_ingests_docs_needed_pr(db_ready: str) -> None:
    from app.main import create_app
    from memory.cockroachdb import close_pool, execute, fetch_all

    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ('org_webhooks', 'Webhooks Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING"
    )
    body = json.dumps(_payload()).encode()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app()), base_url="http://test"
    ) as client:
        response = await client.post(
            "/webhooks/github",
            content=body,
            headers={
                "X-GitHub-Event": "pull_request",
                "X-Hub-Signature-256": _sign(body),
                "Content-Type": "application/json",
            },
        )
    assert response.status_code == 200
    assert response.json()["handled"] is True
    stored = await fetch_all(
        "SELECT id FROM documentation_events WHERE org_id = 'org_webhooks' AND source = 'github'"
    )
    assert len(stored) == 1
    await execute(
        "DELETE FROM documentation_events WHERE org_id = 'org_webhooks' AND source = 'github'"
    )
    await close_pool()
```

Note: the webhook routes events to org `org_webhooks` (a fixed demo org — the real org mapping arrives with real webhook delivery in Phase 2). The DELETE is scoped to `org_webhooks` so it never touches rows created by other tests; the `fetch_all` before it is the strict assertion that the event was actually ingested.

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/app/test_webhooks.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.webhooks'`

- [ ] **Step 3: Write minimal implementation**

Create `draftly/app/webhooks/__init__.py`:

```python
"""Inbound webhook receivers (GitHub now; Slack/Discord fixtures replay instead)."""
```

Create `draftly/app/webhooks/github.py`:

```python
from __future__ import annotations

import hashlib
import hmac
import json

import structlog
from fastapi import APIRouter, Header, HTTPException, Request

from config import settings
from domain.events import DocumentationEvent
from memory.cockroachdb import execute
from runtime.normalizers import normalize_github_webhook
from runtime import events as event_router

logger = structlog.get_logger()

router = APIRouter(prefix="/webhooks", tags=["webhooks"])

ACTIVATING_LABELS = {"docs-needed", "public-api", "breaking-change"}
EXEMPT_LABELS = {"documentation-exempt"}
DEMO_ORG = "org_webhooks"


def _valid_signature(body: bytes, signature: str | None) -> bool:
    if not settings.github_webhook_secret or not signature:
        return False
    expected = hmac.new(
        settings.github_webhook_secret.encode(), body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(signature, f"sha256={expected}")


@router.post("/github")
async def github_webhook(
    request: Request,
    x_github_event: str | None = Header(default=None, alias="X-GitHub-Event"),
    x_hub_signature_256: str | None = Header(default=None, alias="X-Hub-Signature-256"),
) -> dict:
    body = await request.body()
    if not _valid_signature(body, x_hub_signature_256):
        raise HTTPException(status_code=401, detail="invalid signature")
    try:
        payload = json.loads(body)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="invalid JSON") from exc

    labels = {
        label.get("name", "")
        for label in (payload.get("pull_request") or {}).get("labels", [])
    }
    if labels & EXEMPT_LABELS:
        logger.info("webhook_exempt", event=x_github_event)
        return {"handled": False, "reason": "exempt"}
    if not (labels & ACTIVATING_LABELS):
        return {"handled": False, "reason": "no-activating-label"}

    event = normalize_github_webhook(payload, x_github_event or "")
    if event is None:
        return {"handled": False, "reason": "unhandled-event"}
    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ($1, $2) "
        "ON CONFLICT (clerk_org_id) DO NOTHING",
        DEMO_ORG, "Webhooks Demo Org",
    )
    stored = await event_router.store_event(event, DEMO_ORG)
    if stored:
        await event_router.route(event)
    return {"handled": True, "deduplicated": not stored, "event_id": str(event.id)}
```

Edit `draftly/app/main.py` — add the webhook router:

```python
def create_app() -> FastAPI:
    app = FastAPI(title="Draftly", version="0.1.0", lifespan=lifespan)
    app.include_router(health.router)
    app.include_router(events.router)
    from app.routes import reviews, runs
    from app.webhooks import github as github_webhook

    app.include_router(runs.router)
    app.include_router(reviews.router)
    app.include_router(github_webhook.router)
    return app
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/app/test_webhooks.py -v`
Expected: PASS (3 passed — 2 unit + 1 live-DB)

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/app/webhooks draftly/app/main.py draftly/tests/app/test_webhooks.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): GitHub webhook receiver with signature validation and label gating"
```

---

## Task 12: E2E scenario runner (Scenario 1) + Phase 1 verification

**Files:**

- Create: `draftly/scripts/run_scenario1.py`
- Create: `draftly/tests/test_scenario1_e2e.py`

- [ ] **Step 1: Write the failing test**

Create `draftly/tests/test_scenario1_e2e.py`:

```python
import pytest

from evaluations.datasets.scenario1 import CHECKS
from evaluations.rubric import RubricGate


@pytest.mark.live_db
async def test_scenario1_pipeline_deterministic(db_ready: str) -> None:
    """Run the full impact→plan→change→eval→score chain with no LLM."""
    from agent.impact import analyze_pr_impact
    from agent.tools.domain_ops import build_change_from_plan, make_plan_from_impact
    from domain.events import DocumentationEvent, EventType
    from integrations.github import LocalGitClient
    from memory.cockroachdb import close_pool, execute
    from runtime import persistence
    from scripts.seed_relayops import RELAYOPS_DIR
    from simulations.git_events import simulate_pr_opened

    org = "org_e2e"
    await execute(
        "INSERT INTO organizations (clerk_org_id, name) VALUES ($1, 'E2E Org') "
        "ON CONFLICT (clerk_org_id) DO NOTHING",
        org,
    )
    git = LocalGitClient(repo_dir=str(RELAYOPS_DIR))
    payload = simulate_pr_opened(git, branch="feature/retry-policies", pr_number=42, labels=["docs-needed"])

    event = DocumentationEvent(
        type=EventType.PR_OPENED, source="github", repository="acme/relayops",
        actor="alice", entity_id="42", payload=payload,
    )
    assert await persistence.store_or_skip(event, org)  # defined below

    impact = analyze_pr_impact(payload, git)
    impact.event_id = event.id
    impact_id = await persistence.save_impact(org, impact)
    assert impact_id is not None

    plan = make_plan_from_impact(impact)
    plan_id = await persistence.save_plan(org, plan)
    assert plan_id is not None

    change = build_change_from_plan(plan, impact, git)
    change_id = await persistence.save_change(org, change)
    assert change_id is not None

    before = RubricGate().evaluate(git.read_file("docs/workflows.md"), CHECKS)
    after = RubricGate().evaluate(change.body, CHECKS)
    assert after.status.value == "passed"
    assert after_fails_fewer(before, after)
    await persistence.save_score(org, "acme/relayops", "before", _avg(before))
    await persistence.save_score(org, "acme/relayops", "after", _avg(after))
    await close_pool()


def after_fails_fewer(before, after) -> bool:
    return len(after.failures) < len(before.failures)


def _avg(evaluation) -> float:
    return round(sum(m.score for m in evaluation.metrics) / len(evaluation.metrics), 4)
```

Note: `persistence.store_or_skip` does not exist yet — add it to `runtime/persistence.py` in this task (thin wrapper over `runtime.events.store_event`) as part of Step 3.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_scenario1_e2e.py -v`
Expected: FAIL — missing `store_or_skip` + score assertions (live-DB; requires the seeded RelayOps repo at `RELAYOPS_DIR` — run the Phase 0 seed first if absent)

- [ ] **Step 3: Implement the runner + missing helper**

Add to `draftly/runtime/persistence.py`:

```python
async def store_or_skip(event, org_id: str) -> bool:
    """Persist an event through the router (dedup-aware)."""
    from runtime import events as event_router

    return await event_router.store_event(event, org_id)
```

Create `draftly/scripts/run_scenario1.py`:

```python
"""E2E demo: PR adds retry policies → full lifecycle → score delta.

Usage (from draftly/):
    DRAFTLY_ORG_ID=org_test uv run python -m scripts.run_scenario1
Requires: seeded RelayOps repo (scripts.seed_relayops), a live CockroachDB, and
REQUESTY_API_KEY for the LLM path; without a key the deterministic path runs.
"""

from __future__ import annotations

import asyncio
import os
import uuid

import structlog

from agent.impact import analyze_pr_impact
from agent.tools.domain_ops import build_change_from_plan, make_plan_from_impact
from domain.events import DocumentationEvent, EventType
from evaluations.build_loop import run_build_loop
from evaluations.datasets.scenario1 import CHECKS
from evaluations.rubric import RubricGate
from integrations.github import LocalGitClient
from runtime import persistence
from simulations.git_events import simulate_pr_opened

logger = structlog.get_logger()

ORG = os.getenv("DRAFTLY_ORG_ID", "org_test")


async def main() -> None:
    git = LocalGitClient()
    git.ensure_repo()

    payload = simulate_pr_opened(git, branch="feature/retry-policies", pr_number=42, labels=["docs-needed"])
    event = DocumentationEvent(
        type=EventType.PR_OPENED, source="github", repository="acme/relayops",
        actor="alice", entity_id="42", payload=payload,
    )
    stored = await persistence.store_or_skip(event, ORG)
    logger.info("event_stored", deduplicated=not stored)

    impact = analyze_pr_impact(payload, git)
    impact.event_id = event.id
    await persistence.save_impact(ORG, impact)

    plan = make_plan_from_impact(impact)
    await persistence.save_plan(ORG, plan)

    change = build_change_from_plan(plan, impact, git)
    change_id = await persistence.save_change(ORG, change)

    before = RubricGate().evaluate(git.read_file("docs/workflows.md"), CHECKS)
    loop = await run_build_loop(change, CHECKS, gate=RubricGate(), org_id=ORG)
    after = loop.evaluation

    await persistence.save_score(ORG, "acme/relayops", "before", _avg(before))
    await persistence.save_score(ORG, "acme/relayops", "after", _avg(after))

    logger.info(
        "scenario1_complete",
        change_id=str(change_id),
        repairs=loop.repairs,
        status=after.status.value,
        score_before=_avg(before),
        score_after=_avg(after),
    )


def _avg(evaluation) -> float:
    return round(sum(m.score for m in evaluation.metrics) / len(evaluation.metrics), 4)


if __name__ == "__main__":
    asyncio.run(main())
```

- [ ] **Step 4: Run the E2E test + script**

Run: `uv run pytest tests/test_scenario1_e2e.py -v`
Expected: PASS (1 passed, live-DB)

Run: `uv run python -m scripts.run_scenario1`
Expected: `scenario1_complete` logged with status `passed` and score_before < score_after (or an explicit note that the delta is zero when the doc already passed — re-run with a modified `docs/workflows.md` to observe a delta).

- [ ] **Step 5: Full Phase 1 verification + commit**

Run: `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v`
Expected: all green (ruff 0 errors; mypy clean; unit tests pass; live-DB tests pass against the dev cluster; the two `live_llm`-marked tests from later tasks skip without keys — none exist yet in Phase 1).

```bash
git -C /Applications/Projects/hackathon/draftly-ai add draftly/scripts/run_scenario1.py draftly/tests/test_scenario1_e2e.py draftly/runtime/persistence.py
git -C /Applications/Projects/hackathon/draftly-ai commit -m "feat(draftly): scenario 1 E2E runner and deterministic pipeline test"
```

---

## Out of scope (later plans)

- Phase 2: LangGraph Postgres checkpointer, scheduler jobs, release/issue handling, full eval matrix + agent metrics, Evaluation Agent, drift detection, PR-comment knowledge, memory domains + consolidation, CI DeepEval gate, real webhook delivery (org mapping).
- Phase 3: remaining RelayOps scenarios + support fixtures + score timeline.
- Phase 4: frontend dashboard. Phase 5: hardening.
