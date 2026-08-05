# DeepEval Build-Loop Integration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `deepeval test run tests/evals/test_draftly.py` the build-loop ground truth for the Draftly agent — a committed pytest eval suite running the real LangGraph pipeline on generated goldens, scoring with trace-level metrics + a custom documentation-quality metric, pushing results to Confident AI, and driving 5 iteration rounds of diagnose → smallest change → re-run.

**Architecture:** LangGraph integration (no `@observe`). The eval harness `tests/evals/draftly_app.py` builds `build_hybrid_graph()`, replaces the `human_review` node with an auto-approve stub (bypasses `interrupt()` + Slack/Discord/email notifications), and invokes the compiled graph with `config={"callbacks": [CallbackHandler()]}` so every node/LLM/tool call becomes an evaluable span. Goldens come from `deepeval generate --method docs`. Metrics live in `tests/evals/metrics.py`: `TaskCompletionMetric`, `StepEfficiencyMetric`, and `GEval("DocumentationCorrectness")`.

**Tech Stack:** Python 3.11, LangGraph ≥0.4, LangChain ≥1.0, `deepeval` (dev dep), NVIDIA evaluation model (OpenAI-compatible endpoint via `USE_LOCAL_MODEL` env vars), Confident AI, CockroachDB (existing), pytest-asyncio.

**Repos involved:**
- `agent/` (submodule → `github.com/TheGreatBonnie/draftly-ai-agent-backend.git`) — **all eval code lives here**: `tests/evals/`, deepeval dev dep, `agent/.env` keys.
- `draftly-ai` (parent) — `context/` fills and `docs/superpowers/` documents; commits only bump the `agent` submodule pointer (and add context files).
- `frontend/` (submodule) — untouched.

> **Env prerequisites (manual, one-time):** CockroachDB reachable via `COCKROACHDB_URL` in `agent/.env`, `NVIDIA_API_KEY` present in `agent/.env`, and a Confident AI account (`deepeval login`). All `set-*`/`generate`/`test run` commands below run from `/Applications/Projects/hackathon/draftly-ai/agent`.

---

## File Structure

| File | Repo | Action | Responsibility |
|------|------|--------|----------------|
| `pyproject.toml` | agent | Modify | Add `deepeval` dev dep; register `evals` pytest marker |
| `tests/evals/conftest.py` | agent | Create | Insert `tests/evals/` on `sys.path` so `metrics`/`draftly_app` imports resolve |
| `tests/evals/test_harness_unit.py` | agent | Create | Fast unit tests for the harness stub + graph compilation (TDD target) |
| `tests/evals/draftly_app.py` | agent | Create | Eval harness: auto-approve stub, `build_eval_graph()`, `run_traced_ai_app()` |
| `tests/evals/metrics.py` | agent | Create | `SINGLE_TURN_TRACE_METRICS` (TaskCompletion, StepEfficiency, GEval) |
| `tests/evals/test_draftly.py` | agent | Create | Parametrized traced eval: run app → `assert_test(golden, metrics)` |
| `tests/evals/.dataset.json` | agent | Create (generated) | 30–50 goldens from `deepeval generate --method docs` |
| `.env` | agent | Modify | `USE_LOCAL_MODEL=1`, `LOCAL_MODEL_BASE_URL`, `LOCAL_MODEL_API_KEY`, `LOCAL_MODEL_NAME` (gitignored) |
| `context/…` fills + `context/decisions/` ADRs | parent | Done | Executed via `docs/superpowers/plans/2026-08-05-context-knowledge-base.md` (was Phase 5 of this plan) |

**Manual (no file):** Confident AI account + `deepeval login`; verify NVIDIA keys.

---

## Phase 0 — Dependencies & evaluation model

### Task 1: Add `deepeval` as a dev dependency

**Files:**
- Modify: `agent/pyproject.toml`
- Modify: `agent/uv.lock`

- [ ] **Step 1: Install deepeval**

Run (from `/Applications/Projects/hackathon/draftly-ai/agent`):
```bash
uv add --dev deepeval
```
Expected: `pyproject.toml` gains `"deepeval>=..."` under `[dependency-groups].dev` and `uv.lock` updates.

- [ ] **Step 2: Verify the import resolves**

```bash
uv run python -c "import deepeval; from deepeval.integrations.langchain import CallbackHandler; from deepeval.tracing import update_current_trace; print('deepeval', deepeval.__version__)"
```
Expected: prints `deepeval <version>` with no `ImportError`.

- [ ] **Step 3: Register the `evals` pytest marker**

Append to the existing `[tool.pytest.ini_options]` block in `pyproject.toml`:
```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
markers = [
    "evals: live DeepEval eval suite; run with `deepeval test run tests/evals/test_draftly.py`",
]
```

- [ ] **Step 4: Verify the marker is accepted**

```bash
uv run pytest tests/test_hybrid_simple.py --collect-only -q
```
Expected: collects 4 tests, no `Unknown pytest.mark` warnings.

- [ ] **Step 5: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add pyproject.toml uv.lock
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "chore: add deepeval dev dependency for build-loop evals"
```

### Task 2: Configure the NVIDIA evaluation model + Confident AI

**Files:**
- Modify: `agent/.env` (gitignored — never commit)

- [ ] **Step 1: Add the NVIDIA OpenAI-compatible model config to `agent/.env`**

Append (use the values already present in the file — do not change existing keys):
```env
# DeepEval evaluation model (NVIDIA, OpenAI-compatible)
USE_LOCAL_MODEL=1
LOCAL_MODEL_BASE_URL=https://integrate.api.nvidia.com/v1
LOCAL_MODEL_API_KEY=<copy the existing NVIDIA_API_KEY value>
LOCAL_MODEL_NAME=z-ai/glm-5.2
```
> The NVIDIA host `https://integrate.api.nvidia.com/v1` serves an OpenAI-compatible API, so DeepEval's **local model** provider (`USE_LOCAL_MODEL=1` + `LOCAL_MODEL_*` env vars, verified against `docs/environment-variables` at deepeval.com) is the correct wiring. Model name: prefer `z-ai/glm-5.2` (already aliased as `GLM_5.2_MODEL` in `src/config.py`); switch to `deepseek-ai/deepseek-v4-pro` if the eval model misbehaves. Confirm the final choice with the user before round 1.

- [ ] **Step 2: Diagnose the config**

```bash
uv run deepeval diagnose
```
Expected: output shows the local model provider enabled with base URL `https://integrate.api.nvidia.com/v1` and no "no provider configured" warnings.

- [ ] **Step 3: Log in to Confident AI**

```bash
uv run deepeval login
```
Expected: browser flow completes; `CONFIDENT_API_KEY` is saved (or the `--api-key` headless form is used if you have a key). Skip if you already see a saved key in `deepeval diagnose`.

- [ ] **Step 4: No commit** (`.env` is gitignored; leave the changes in place).

---

## Phase 1 — Eval suite artifacts (TDD)

### Task 3: Scaffold `tests/evals/`

**Files:**
- Create: `agent/tests/evals/conftest.py`

- [ ] **Step 1: Create the directory shim**

Create `tests/evals/conftest.py`:
```python
"""Make `metrics` and `draftly_app` importable when running the eval suite."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
```

- [ ] **Step 2: Verify collection reaches the directory**

```bash
uv run pytest tests/evals/ --collect-only -q
```
Expected: `no tests ran` (empty dir) with **no** import errors.

- [ ] **Step 3: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add tests/evals/conftest.py
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "chore: scaffold tests/evals for DeepEval build-loop suite"
```

### Task 4: Write the failing harness unit test

**Files:**
- Create: `agent/tests/evals/test_harness_unit.py`

- [ ] **Step 1: Write the failing test**

Create `tests/evals/test_harness_unit.py`:
```python
"""Fast unit tests for the eval harness (no live services)."""

from draftly_app import _auto_approve_human_review, build_eval_graph


def test_auto_approve_human_review_returns_approve():
    result = _auto_approve_human_review(
        {"question": "How do I deploy the API?", "org_id": "eval-org"}
    )
    assert result["human_decision"] == "approve"
    assert result["human_feedback"] == ""


def test_build_eval_graph_compiles():
    graph = build_eval_graph()
    assert graph is not None
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/evals/test_harness_unit.py -v
```
Expected: FAIL — `ModuleNotFoundError: No module named 'draftly_app'`.

### Task 5: Implement the eval harness

**Files:**
- Create: `agent/tests/evals/draftly_app.py`

- [ ] **Step 1: Write the minimal implementation**

Create `tests/evals/draftly_app.py`:
```python
"""Eval harness for the Draftly LangGraph pipeline.

Runs the real graph (build_hybrid_graph) with the human-review node replaced
by an auto-approve stub so `deepeval test run` never hits `interrupt()` or
sends Slack/Discord/email notifications. The LangGraph integration
(CallbackHandler) traces every node, LLM call, and tool call; the harness
then stamps the generated documentation as the trace output so LLM-based
metrics such as GEval can read it.
"""
from __future__ import annotations

from deepeval.integrations.langchain import CallbackHandler
from deepeval.tracing import update_current_trace
from src.agents.graph import build_hybrid_graph
from src.agents.state import DocumentationState


def _auto_approve_human_review(state: DocumentationState) -> dict:
    """Stand-in for human_review_node: approve without interrupt/notifications."""
    return {"human_decision": "approve", "human_feedback": ""}


def build_eval_graph():
    """Build the real graph with human review auto-approved."""
    graph = build_hybrid_graph()
    graph.nodes["human_review"] = _auto_approve_human_review
    return graph.compile()


def _build_eval_state(question: str) -> dict:
    return {
        "org_id": "eval-org",
        "source": "cli",
        "channel_id": "eval-channel",
        "thread_id": "eval-thread",
        "question": question,
        "question_type": "moderate",
        "source_metadata": {},
    }


async def _invoke(graph, state: dict) -> dict:
    result = await graph.ainvoke(
        state, config={"callbacks": [CallbackHandler()]}
    )
    update_current_trace(output=result.get("draft_content", ""))
    return result


def run_traced_ai_app(question: str) -> dict:
    """Run one golden through the traced pipeline. Blocks; used by pytest."""
    import asyncio

    graph = build_eval_graph()
    state = _build_eval_state(question)
    return asyncio.run(_invoke(graph, state))
```

- [ ] **Step 2: Run test to verify it passes**

```bash
uv run pytest tests/evals/test_harness_unit.py -v
```
Expected: PASS (2 passed). The compile step imports the full graph but does not connect to CockroachDB or call any LLM.

- [ ] **Step 3: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add tests/evals/draftly_app.py tests/evals/test_harness_unit.py
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "feat(evals): add traced LangGraph eval harness with auto-approved human review"
```

### Task 6: Create the metrics module and the eval test

**Files:**
- Create: `agent/tests/evals/metrics.py`
- Create: `agent/tests/evals/test_draftly.py`

- [ ] **Step 1: Write `metrics.py`**

Create `tests/evals/metrics.py`:
```python
"""Metric lists for the Draftly eval suite.

Keep metric instances here so eval files stay focused on app execution.
"""
from deepeval.metrics import GEval, StepEfficiencyMetric, TaskCompletionMetric
from deepeval.test_case import LLMTestCaseParams


DOCUMENTATION_CORRECTNESS = GEval(
    name="DocumentationCorrectness",
    criteria=(
        "Determine whether the generated documentation correctly, completely, "
        "and clearly answers the user's question, is grounded in the retrieved "
        "context, and follows the requested documentation type and format."
    ),
    evaluation_params=[LLMTestCaseParams.INPUT, LLMTestCaseParams.ACTUAL_OUTPUT],
    threshold=0.5,
)

SINGLE_TURN_TRACE_METRICS = [
    TaskCompletionMetric(),
    StepEfficiencyMetric(),
    DOCUMENTATION_CORRECTNESS,
]
```

- [ ] **Step 2: Write the eval test**

Create `tests/evals/test_draftly.py`:
```python
from importlib import import_module

import pytest

from deepeval import assert_test
from deepeval.dataset import EvaluationDataset, Golden

from metrics import SINGLE_TURN_TRACE_METRICS


ai_app = import_module("draftly_app")


dataset = EvaluationDataset()
dataset.add_goldens_from_json_file(file_path="tests/evals/.dataset.json")


@pytest.mark.evals
@pytest.mark.parametrize("golden", dataset.goldens)
def test_single_turn_tracing(golden: Golden):
    ai_app.run_traced_ai_app(golden.input)
    assert_test(golden=golden, metrics=SINGLE_TURN_TRACE_METRICS)
```

- [ ] **Step 3: Verify the suite collects (dataset not needed yet)**

```bash
uv run pytest tests/evals/test_draftly.py --collect-only -q
```
Expected: collection error only because `tests/evals/.dataset.json` is missing (an `OSError`/`FileNotFoundError` from `add_goldens_from_json_file`) — that is the next task. If it errors differently, stop and fix imports before proceeding.

- [ ] **Step 4: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add tests/evals/metrics.py tests/evals/test_draftly.py
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "feat(evals): add metrics module and parametrized traced eval test"
```

---

## Phase 2 — Dataset generation

### Task 7: Generate goldens from the knowledge base

**Files:**
- Create: `agent/tests/evals/.dataset.json` (generated)

- [ ] **Step 1: Generate the dataset**

Run (from `/Applications/Projects/hackathon/draftly-ai/agent`):
```bash
uv run deepeval generate \
  --method docs \
  --variation single-turn \
  --documents ../context \
  --documents README.md \
  --num-goldens 40 \
  --scenario "Users asking Draftly to generate documentation from a support question" \
  --task "Generate accurate, complete, well-structured documentation that answers the user's request" \
  --input-format "Natural language support questions about the product's systems, Slack/Discord/GitHub threads, or CLI prompts" \
  --expected-output-format "Well-structured documentation with a clear title, correct doc type, grounded content, and no hallucinated claims" \
  --output-dir ./tests/evals \
  --file-name .dataset
```
Expected: `tests/evals/.dataset.json` created with 30–50 goldens (each with an `input`, and `expected_output` where available). Uses the NVIDIA eval model configured in Task 2.

- [ ] **Step 2: Inspect the dataset**

```bash
uv run python -c "import json; d=json.load(open('tests/evals/.dataset.json')); g=d.get('goldens') or d.get('data') or []; print(len(g)); print(g[0])"
```
Expected: prints a count (≈40) and the first golden's keys (`input`, etc.). If it prints fewer than 30, re-run with `--num-goldens 50`.

- [ ] **Step 3: Push the dataset to Confident AI**

```bash
uv run python -c "
from deepeval.dataset import EvaluationDataset
d = EvaluationDataset()
d.add_goldens_from_json_file(file_path='tests/evals/.dataset.json')
d.push(alias='Draftly Documentation Goldens')
"
```
Expected: no error; dataset visible on Confident AI.

- [ ] **Step 4: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add tests/evals/.dataset.json
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "feat(evals): generate Draftly documentation goldens from knowledge base"
```

---

## Phase 3 — Round 1 eval run

### Task 8: First full eval run + Confident AI report

**Files:** none (run only).

- [ ] **Step 1: Verify CockroachDB is reachable**

```bash
uv run python -c "import asyncio,asyncpg,os; print(asyncio.run(asyncpg.connect(os.environ.get('COCKROACHDB_URL'))))"
```
Expected: prints a connection object (schema already applied from prior work). If it fails, start the local cluster / use the Cloud URL already in `agent/.env`.

- [ ] **Step 2: Run the eval suite**

```bash
uv run deepeval test run tests/evals/test_draftly.py \
  --identifier "iterating-on-documentation-quality-round-1" \
  --ignore-errors \
  --skip-on-missing-params
```
Expected: completes over the whole dataset (this is live — it hits real LLMs, web search, and CockroachDB; allow several minutes). Output shows per-metric aggregate scores (0–1) and per-test pass/fail vs threshold.

- [ ] **Step 3: Open the hosted report**

```bash
uv run deepeval view
```
Expected: browser opens the Confident AI report for round 1 with traces.

- [ ] **Step 4: Record the baseline**

Copy the per-metric scores into the round summary below (keep this file's "Execution status & pivots" section updated as you go). Identify the **lowest-scoring metric** and note which test cases/spans caused it (from the printed `reason` strings and traces).

- [ ] **Step 5: No commit** (run artifacts live in Confident AI; nothing to commit).

---

## Phase 4 — Iteration rounds 2–5

Each round follows the same loop. **Guardrails (never break these):** do NOT edit the metrics, do NOT lower thresholds, do NOT delete failing goldens. Only change app code (prompt, retrieval scoping, tool wiring, parser, instructions), keep it scoped, re-run, and confirm the failing metric improved without regressing the others.

### Task 9: Iteration round 2

**Files:** vary (smallest app change; examples below).

- [ ] **Step 1: Diagnose round 1**

From the round-1 `reason` strings: is the failure in final doc quality (`DocumentationCorrectness`), task completion, or step efficiency? Which node/span is the culprit?

- [ ] **Step 2: Make the smallest change**

Examples (pick exactly one):
- If `DocumentationCorrectness` fails on hallucinated/off-topic content → tighten the `write_docs` prompt in `agent/src/agents/nodes/write.py` (grounding instruction), or scope `research` results in `agent/src/agents/nodes/research.py`.
- If `TaskCompletionMetric` fails → fix the node that errors mid-pipeline (check trace).
- If `StepEfficiencyMetric` fails → remove redundant investigation steps in `agent/src/agents/planners/investigation.py`.

- [ ] **Step 3: Re-run the suite**

```bash
uv run deepeval test run tests/evals/test_draftly.py \
  --identifier "iterating-on-documentation-quality-round-2" \
  --ignore-errors \
  --skip-on-missing-params
```

- [ ] **Step 4: Confirm movement**

Compare round-2 vs round-1 per-metric scores. The previously-failing metric must improve; no other metric may regress beyond noise.

- [ ] **Step 5: Summarize + commit**

Record: what failed, what you changed (exact diff), what moved. Commit:
```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add -A
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "eval(round-2): <one-line summary of the change>"
```

### Task 10: Iteration round 3

**Files:** vary.

- [ ] **Step 1: Diagnose round 2** — repeat the round-2 pattern against the round-2 failures.
- [ ] **Step 2: Make the smallest change** — exactly one scoped app change.
- [ ] **Step 3: Re-run** with `--identifier "iterating-on-documentation-quality-round-3"`.
- [ ] **Step 4: Confirm movement** — failing metric improved, no regression.
- [ ] **Step 5: Summarize + commit** with message `eval(round-3): ...`.

### Task 11: Iteration round 4

**Files:** vary.

- [ ] **Step 1: Diagnose round 3** — repeat against round-3 failures.
- [ ] **Step 2: Make the smallest change** — exactly one scoped app change.
- [ ] **Step 3: Re-run** with `--identifier "iterating-on-documentation-quality-round-4"`.
- [ ] **Step 4: Confirm movement** — failing metric improved, no regression.
- [ ] **Step 5: Summarize + commit** with message `eval(round-4): ...`.

### Task 12: Iteration round 5

**Files:** vary.

- [ ] **Step 1: Diagnose round 4** — repeat against round-4 failures.
- [ ] **Step 2: Make the smallest change** — exactly one scoped app change.
- [ ] **Step 3: Re-run** with `--identifier "iterating-on-documentation-quality-round-5"`.
- [ ] **Step 4: Confirm movement + final report** — record the final per-metric table across all 5 rounds in this plan's "Execution status & pivots" section.
- [ ] **Step 5: Summarize + commit** with message `eval(round-5): ...`.

---

### Context knowledge-base fills (parent repo) — DONE

> **Implemented via the standalone plan** `docs/superpowers/plans/2026-08-05-context-knowledge-base.md` (Tasks 2–13), which fully executed this phase: `context/{PROJECT,AGENTS,WORKFLOW,TOOLS,EVALUATION,OBSERVABILITY,GOVERNANCE}.md` filled and `context/decisions/001–004` ADRs created. Its Task 5 Step 1 corrects this phase's former `discord_tools.py` reference — that module does not exist; the real tools are `web_tools.py`, `slack_tools.py`, `github_tools.py`, `memory_tools.py`. Nothing to run here.

---

## Phase 5 — Verification & handoff

### Task 13: Lint, typecheck, test, and bump the submodule

**Files:**
- Modify: `draftly-ai` (parent) — `agent` submodule pointer

- [ ] **Step 1: Ruff (agent repo)**

```bash
cd /Applications/Projects/hackathon/draftly-ai/agent
uv run ruff check tests/evals/
```
Expected: no errors. (Line length 100; imports sorted — the harness/test files above already comply.)

- [ ] **Step 2: Mypy (agent repo)**

```bash
uv run mypy tests/evals/draftly_app.py
```
Expected: no errors (mypy override list already covers `langchain_*`, `deepeval`-adjacent SDKs; add a `[[tool.mypy.overrides]]` entry for `deepeval.*` if needed).

- [ ] **Step 3: Full unit-test regression (agent repo)**

```bash
uv run pytest tests/ -m "not evals" -q
```
Expected: existing tests pass (the new `test_harness_unit.py` passes; the live `test_draftly.py` is deselected by marker).

- [ ] **Step 4: Bump the `agent` submodule pointer (parent repo)**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add agent
git -C /Applications/Projects/hackathon/draftly-ai commit -m "chore: bump agent submodule (DeepEval build-loop suite + eval iterations)"
```

- [ ] **Step 5: Update the spec's success criteria status**

Mark each criterion in `docs/superpowers/specs/2026-08-05-deepeval-integration.md` §10 as verified or note the failure for follow-up, then commit:
```bash
git -C /Applications/Projects/hackathon/draftly-ai add docs/superpowers/specs/2026-08-05-deepeval-integration.md
git -C /Applications/Projects/hackathon/draftly-ai commit -m "docs: update DeepEval integration spec success criteria"
```

---

## Execution status & pivots (append during execution)

- **Round 1 baseline:** _fill in per-metric scores here after Task 8._

| Round | TaskCompletion | StepEfficiency | DocumentationCorrectness | Change made |
|-------|----------------|----------------|--------------------------|-------------|
| 1 | | | | — (baseline) |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |

---

## Self-Review Notes

- **Spec coverage:** F1 → Task 1; F2 → Task 2; F3 → Tasks 3–6; F4 → Task 5; F5 → Task 6; F6 → Task 6; F7 → Task 7; F8 → Tasks 2 + 7 + 8; F9 → Tasks 8–12; F10 → satisfied via the standalone plan `docs/superpowers/plans/2026-08-05-context-knowledge-base.md` (ex-Phase 5, DONE). N1 → Task 13 (existing `tests/eval/` untouched); N2 → every run uses `deepeval test run`; N3 → Task 8 Step 1 + env matrix; N4 → Task 9 preamble (guardrails repeated each round); N5 → Tasks 5–12 commits + Task 13 pointer bump.
- **Placeholders:** the only placeholders are the `.env`/NVIDIA model choice (`z-ai/glm-5.2` vs `deepseek-ai/deepseek-v4-pro`, confirmed before round 1), and the round-summary table, which is intentionally filled during execution. All code steps contain complete code.
- **Type/name consistency:** `_auto_approve_human_review` / `build_eval_graph` / `run_traced_ai_app` are defined once (Task 5) and used identically in Tasks 4–6. `SINGLE_TURN_TRACE_METRICS` defined in Task 6 and imported by `test_draftly.py` (Task 6). `DocumentationCorrectness` metric name matches the spec and the context `EVALUATION.md` (written by the standalone plan). Marker name `evals` registered in Task 1 and used in Task 6 + Task 13.
- **Known risk (flagged in spec §9):** if `GEval` errors on missing `actual_output`, the harness's `update_current_trace(output=draft_content)` is the first thing to verify; if the NVIDIA model choice underperforms, switch `LOCAL_MODEL_NAME` in `agent/.env` (Task 2) — do not change the metric.
