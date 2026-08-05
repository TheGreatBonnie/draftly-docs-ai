# ADR-003: Use DeepEval as the Agent Development Ground Truth

## Status

Accepted

## Context

Traditional testing cannot exhaustively validate Draftly because agent inputs
and outputs are non-deterministic. A final validation step is insufficient for
continuously improving agent behavior.

## Decision

DeepEval is the ground-truth evaluation system for Draftly's agent development
feedback loop. DeepEval is integrated into the Build stage rather than being
treated as a final validation step. The suite lives in agent/tests/evals/
(test_draftly.py, metrics.py, draftly_app.py, .dataset.json).

## Development Loop

```text
Build
 ↓
deepeval test run tests/evals/test_draftly.py
 ↓
Inspect Metrics (TaskCompletion, StepEfficiency, DocumentationCorrectness)
 ↓
Inspect Reasons
 ↓
Inspect Traces (DeepEval spans + NodeTrace production traces)
 ↓
Identify Root Cause
 ↓
Modify Application
 ↓
Re-run DeepEval
```

## Coding Agent Responsibility

The coding agent must: run the evaluation suite; read metric scores; read
reason strings; identify failing test cases; inspect relevant traces/spans;
identify the likely root cause; make the smallest appropriate application
change; re-run evaluations; confirm improvement; and confirm no unacceptable
regressions.

## Prohibited Behavior

The coding agent must not: lower thresholds to hide failures; delete failing
goldens; disable metrics; modify expected behavior solely to improve scores;
or remove regression tests without justification.

## Framework Integration

The agent runs on LangGraph/LangChain, so the DeepEval LangGraph integration
is used via a CallbackHandler (config={"callbacks": [CallbackHandler()]}) in
agent/tests/evals/draftly_app.py. Manual `@observe` instrumentation is not
used on paths covered by the framework integration.

## Consequences

DeepEval becomes part of Draftly's engineering feedback loop. Evaluation
failures become actionable engineering signals. Production failures can become
permanent regression tests.
