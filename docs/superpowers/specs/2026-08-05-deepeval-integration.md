# Spec: DeepEval Build-Loop Integration

> Status: Draft (for implementation plan `../plans/2026-08-05-deepeval-integration.md`)
> Date: 2026-08-05

## 1. Context

Draftly's backend (`agent/`) is a LangGraph pipeline (`build_hybrid_graph()` in
`src/agents/graph.py`) that turns support questions into published
documentation. Today there is no ground-truth eval loop: the only eval artifacts
are rubric-calibration unit tests (`agent/tests/eval/`) and a one-off
`scripts/eval_judge.py`. The coding agent has no source of truth to decide what
to change next.

The user wants DeepEval as the **build-loop ground truth**, not a final
validation step: the coding agent runs evals, reads failures and traces, and
uses them to decide the next app change, then re-runs to confirm.

Framework detection is complete: the app is **LangGraph + LangChain**
(`langgraph>=0.4.0`, `langchain>=1.0.0`, `langchain-openai`,
`langchain-cockroachdb` in `agent/pyproject.toml`). Therefore the **LangGraph
integration** (`deepeval.integrations.langchain.CallbackHandler` passed through
`config={"callbacks": [...]}`) is used. **No `@observe` decorators** — the
integration auto-instruments every graph node, LLM call, and tool call.

## 2. Goal

Make `deepeval test run tests/evals/test_draftly.py` the build-loop gate for the
Draftly agent:

- A committed pytest eval suite under `agent/tests/evals/` that runs the real
  graph end-to-end on generated goldens and scores it with trace-level metrics
  plus one custom documentation-quality metric.
- Goldens synthesized with `deepeval generate --method docs` from the project's
  knowledge base (`context/`, READMEs), ~30–50 entries.
- Results pushed to **Confident AI** (hosted reports + trace history).
- A 5-round iteration loop where the coding agent reads failing scores/reasons,
  makes the smallest app change, and re-runs to confirm improvement without
  regression.
- The `context/` knowledge-base stubs filled in and ADR records created so the
  evals, governance, and observability contracts are documented for future
  agents.

## 3. Architecture

```
deepeval generate --method docs (context/, READMEs)
        │  → tests/evals/.dataset.json  (30–50 goldens)
        ▼
tests/evals/test_draftly.py  (pytest, parametrized over goldens)
        │  ai_app.run_traced_ai_app(golden.input)
        ▼
draftly_app.py  (eval harness)
        │  build_hybrid_graph() with human_review auto-approved
        │  graph.invoke(state, config={"callbacks":[CallbackHandler()]})
        ▼
LangGraph integration traces every node / LLM / tool call → span tree
        ▼
assert_test(golden=golden, metrics=[TaskCompletion, StepEfficiency, GEval])
        │  → score (0–1), pass/fail vs threshold, reason string per case
        ▼
Confident AI  (deepeval login / CONFIDENT_API_KEY → hosted report, deepeval view)
        │
        ▼
Coding-agent iteration loop (5 rounds): lowest metric → smallest app change → re-run
```

Key design points:

- **Eval harness bypasses human-in-the-loop.** `human_review_node` calls
  `interrupt()` (requires a checkpointer) and sends Slack/Discord/email
  notifications. For automated single-turn evals the harness replaces the
  `human_review` node with a stub that returns
  `{"human_decision": "approve", "human_feedback": ""}` before compiling. This
  keeps the pipeline realistic (`... → ai_review → publish → collect_trace →
  reflect`) without external notifications. HITL itself is a manual gate, not an
  LLM-quality concern, and is evaluated separately.
- **Eval runs use `source="cli"` and empty `source_metadata`**, so
  `publish_node` never attempts Slack/GitHub/Discord replies. It does write the
  doc, memory, chunks, and audit rows to CockroachDB (real schema), which is
  required and intentional (traces verify real DB writes).
- **Eval judge model = NVIDIA** (user decision; `NVIDIA_API_KEY` already in
  `agent/.env`). Configured via the DeepEval CLI model providers
  (`deepeval set-local-model` against NVIDIA's OpenAI-compatible endpoint
  `https://integrate.api.nvidia.com/v1`, or the equivalent provider config).
  Strong model like `z-ai/glm-5.2` or `deepseek-ai/deepseek-v4-pro`; exact model
  confirmed at implementation.
- **Metrics** live in a separate `tests/evals/metrics.py`:
  - `TaskCompletionMetric` — did the agent complete the documentation task?
  - `StepEfficiencyMetric` — did it do so without unnecessary steps?
  - `GEval("DocumentationCorrectness")` — custom criteria: accurate, complete,
    clear, grounded, correct doc type/format.
- **Trace output wiring.** The graph's final node returns the state dict, so the
  harness calls `update_current_trace(output=draft_content)` after invoke so
  `GEval`'s `actual_output` is the generated documentation (not a state blob).

## 4. Repo topology

- `draftly-ai` is a parent repo with submodules:
  - `agent` → `github.com/TheGreatBonnie/draftly-ai-agent-backend.git`
  - `frontend` → `github.com/TheGreatBonnie/draftly-ai-agent-frontend.git`
- `context/` and `docs/superpowers/` live in the **parent** repo.
- All DeepEval code, deps, and the eval suite live in the **`agent` submodule**.
- Two commits are produced per completed phase: one in `agent`, then the parent
  submodule pointer bump.

## 5. Requirements

### Functional

| ID | Requirement |
|----|-------------|
| F1 | `deepeval` is a dev dependency of the `agent` repo (`uv add --dev deepeval`). |
| F2 | NVIDIA is the configured evaluation model; `deepeval diagnose` shows it active. |
| F3 | `agent/tests/evals/` contains `draftly_app.py`, `metrics.py`, `test_draftly.py`, `.dataset.json`. |
| F4 | `draftly_app.py` runs `build_hybrid_graph()` end-to-end with `human_review` auto-approved and the LangGraph `CallbackHandler` in `config`. |
| F5 | `metrics.py` defines `TaskCompletionMetric`, `StepEfficiencyMetric`, and `GEval("DocumentationCorrectness")`. |
| F6 | `test_draftly.py` loads `.dataset.json`, parametrizes over goldens, runs the app, and calls `assert_test(golden=golden, metrics=...)`. |
| F7 | Dataset generated with `deepeval generate --method docs` (~30–50 goldens) from `context/` + READMEs. |
| F8 | Eval results push to Confident AI (`deepeval login` and/or `CONFIDENT_API_KEY`). |
| F9 | Five iteration rounds completed; each round: run → read scores/reasons → smallest app change → re-run → summarize. |
| F10 | `context/` stubs (`PROJECT`, `AGENTS`, `WORKFLOW`, `TOOLS`, `EVALUATION`, `OBSERVABILITY`, `GOVERNANCE`) filled; `context/decisions/001–004` ADRs created. **Status: DONE** via `docs/superpowers/plans/2026-08-05-context-knowledge-base.md` (ex-Phase 5 of the integration plan, removed in favor of the standalone plan). |

### Non-functional

| ID | Requirement |
|----|-------------|
| N1 | Existing `agent/tests/eval/` rubric tests and `scripts/eval_judge.py` stay untouched and separate from `tests/evals/`. |
| N2 | Evals run with `deepeval test run tests/evals/test_draftly.py` (not raw `pytest`). |
| N3 | Evals require a reachable CockroachDB (`COCKROACHDB_URL` in `agent/.env`) and real LLM/web-search keys. |
| N4 | Iteration guardrails: never edit metrics, never lower thresholds, never delete failing goldens. |
| N5 | All `tests/evals/` artifacts are committed in `agent`; parent repo picks up the submodule bump. |

## 6. Env / config matrix

| Config | Dev eval | Notes |
|--------|----------|-------|
| `deepeval` eval model | NVIDIA (`set-local-model` / provider config) | OpenAI-compatible endpoint `https://integrate.api.nvidia.com/v1`; model e.g. `z-ai/glm-5.2` or `deepseek-ai/deepseek-v4-pro` |
| `CONFIDENT_API_KEY` | via `deepeval login` (interactive) or env (CI) | required for F8 |
| `COCKROACHDB_URL` | from `agent/.env` | eval writes real rows under `org_id="eval-org"` |
| `NVIDIA_API_KEY` | from `agent/.env` | judge model credentials |
| Graph `source` | `cli` | avoids external publish replies |
| `human_review` node | auto-approve stub | bypasses `interrupt()` + notifications |

## 7. Constraints & notes

- **Integration-first.** LangGraph integration via `CallbackHandler`; do not add
  `@observe` over the same code paths.
- **`interrupt()` cannot run in the harness.** It requires a checkpointer; the
  auto-approve stub is the mandated bypass.
- **Evals are live.** Research node calls `search_web` and real LLMs; runs cost
  money and take time. Use `--num-processes 5` and `--identifier` per round.
- **GEval needs `actual_output`.** `update_current_trace(output=draft_content)`
  in the harness is required, otherwise the metric errors at runtime.
- **Dataset provenance.** Generated goldens are committed (`tests/evals/.dataset.json`),
  visible and editable.
- **`deepeval` dotenv autoload** reads `agent/.env` — keys stay gitignored.
- **Judge model choice.** Exact NVIDIA model confirmed at implementation via
  `deepeval set-local-model --help` (flags differ per provider).

## 8. Out of scope

- Changing the app's prompts or graph topology (changes happen only as
  iterations dictate, scoped to a single round).
- Migrating or replacing the existing rubric tests / `eval_judge.py`.
- Multi-turn / conversational evals (single-turn traced evals only for now).
- CI/CD pipeline wiring (eval suite is runnable locally; CI is a follow-up).
- Production online evals / monitoring.

## 9. Risks

| Risk | Mitigation |
|------|------------|
| NVIDIA judge misconfigured → metric errors | Verify with `deepeval diagnose` before round 1 |
| `GEval` fails on missing `actual_output` | Harness calls `update_current_trace(output=draft_content)` |
| Eval is slow/expensive | `--num-processes 5`, 30–50 goldens, `--identifier` per round |
| Live CockroachDB writes pollute data | Scoped `org_id="eval-org"`; harmless dev rows |
| Failing metric tempts threshold tweaks | Guardrail N4 (never edit metric/threshold/goldens) |
| `human_review` stub accidentally removed → interrupt error | Harness test asserts node is replaced before compile |

## 10. Success criteria

1. `deepeval diagnose` reports the NVIDIA evaluation model active.
2. `deepeval test run tests/evals/test_draftly.py --identifier "iterating-on-documentation-quality-round-1"` completes over the full dataset, prints per-metric scores and per-case `reason` strings, and pushes a hosted report to Confident AI (`deepeval view` opens it).
3. The trace for a run shows node/LLM/tool spans for the real graph (ingest → … → reflect) without `@observe`.
4. Five iteration rounds completed; each round's summary records: failing metric, smallest change made, score movement, no regression on other metrics.
5. `agent/tests/evals/{draftly_app.py,metrics.py,test_draftly.py,.dataset.json}` committed; `context/` stubs filled and `context/decisions/001–004` committed (DONE — via `docs/superpowers/plans/2026-08-05-context-knowledge-base.md`); parent submodule pointers bumped.
