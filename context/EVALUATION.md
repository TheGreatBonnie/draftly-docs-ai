# Draftly Evaluation Context

## Purpose

DeepEval is Draftly's primary agent-quality evaluation framework. Evaluation
is part of the development loop rather than a final validation step. This file
documents the concrete suite; the philosophy and lifecycle are documented in
context/ADLC.md and context/decisions/003-deepeval-ground-truth.md.

## Evaluation Architecture

```text
Draftly Agent
  ↓
DeepEval LangGraph integration (CallbackHandler)
  ↓
Trace
  ↓
Test Case
  ↓
Metrics (TaskCompletion, StepEfficiency, DocumentationCorrectness)
  ↓
Score + Reason
  ↓
Diagnosis
  ↓
Application Change
  ↓
Re-evaluation
```

## Framework Integration

The agent runs on LangGraph/LangChain, so the DeepEval **LangGraph
integration** is used: a `CallbackHandler` is passed via
`config={"callbacks": [CallbackHandler()]}` when invoking the graph. Do not
add `@observe` to code paths already instrumented by the framework
integration. See agent/tests/evals/draftly_app.py.

## Dataset

The evaluation dataset is generated from the knowledge base and committed as
agent/tests/evals/.dataset.json (30–50 goldens). Each golden has an `input`
(and `expected_output` where available). It is regenerated with
`deepeval generate --method docs`.

## Goldens

Goldens represent expected behavior and focus on correctness, relevance,
completeness, faithfulness, and expected actions — not superficial wording.

## Metrics

Defined in agent/tests/evals/metrics.py:

- TaskCompletionMetric — whether the pipeline reached a final output.
- StepEfficiencyMetric — efficiency of the traced steps.
- DocumentationCorrectness — a GEval-based LLM judge (threshold 0.5) scoring
  whether the generated documentation correctly, completely, and clearly
  answers the question, is grounded in retrieved context, and follows the
  requested documentation type and format.

## Thresholds

Thresholds represent minimum acceptable behavior. The DocumentationCorrectness
threshold is 0.5. Thresholds must not be lowered to make an evaluation pass; a
threshold change is an evaluation policy change requiring explicit
justification.

## Failure Analysis

When an evaluation fails, inspect: test case, metric, score, reason, trace,
relevant span, input context, retrieved context, tool calls, and final output.
Classify failures by root-cause category (prompt, context assembly,
retrieval, memory, tool, node, model, parser, governance, evaluation).

## Regression Policy

Every confirmed production failure is evaluated for inclusion in the
regression dataset.

## Evaluation Rule

The agent must improve application behavior rather than manipulate evaluation
criteria.

## Evaluation Command

```bash
deepeval test run tests/evals/test_draftly.py --identifier "iterating-on-documentation-quality-round-N" --ignore-errors --skip-on-missing-params
```

## Iteration Record

Each iteration records: round number, failure, metric, previous score, root
cause, application change, new score, regression status. See the round table
in docs/superpowers/plans/2026-08-05-deepeval-integration.md.
