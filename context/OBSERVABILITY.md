# Draftly Observability Context

## Purpose

Observability allows Draftly developers and coding agents to understand why an
agent produced a particular result. Observability is an input to the ADLC
feedback loop.

## Trace Structure

Two complementary trace layers exist:

1. Production traces: the graph wraps every node with tracing
   (`_wrap_node_with_tracing`, agent/src/agents/graph.py), producing a
   `NodeTrace` per node (AgentTrace/NodeTrace/TraceCollector from
   src/analytics/traces). `collect_trace_node` (graph.py) persists the
   episode and its node traces to CockroachDB (episodes, reflections, and
   agent_trace_nodes tables).

2. DeepEval traces: the LangGraph integration (CallbackHandler) emits a span
   tree (graph → node → LLM/tool spans) for every eval run.

```text
Agent Run
│
├── ingest
│   └── LLM (complexity classification, doc-type selection)
├── memory_retrieve
│   └── Retriever (semantic + episodic + organizational)
├── research
│   ├── LLM
│   └── Tools (web, github)
├── synthesize
│   └── LLM
├── write_docs
│   └── LLM
├── ai_review
│   └── LLM (rubric grading)
├── human_review (interrupt; optional)
├── publish
│   └── Tools (channel replies)
├── collect_trace
└── reflect
    └── LLM
```

## Run IDs

- graph_thread_id (DocumentationState): identifies one workflow run.
  Format per source: `slack-{channel}-{thread_ts}` (slack_runner.py),
  `discord-{channel_id}-{message_id}` (discord_runner.py),
  `github-{repo}-{issue}` (github_runner.py).
- episode_id: created by collect_trace_node when persisting an episode.
- reflection_id: created by reflect_node when persisting a lesson.

## Trace Evidence

When diagnosing failures, inspect: user input, context provided, retrieved
documents, retrieved memory, node decisions, tool calls, tool arguments, tool
results, LLM inputs/outputs, final result, and evaluation scores.

## Observability and DeepEval

DeepEval traces are used as evidence when determining why an evaluation
failed. The coding agent must not rely solely on the final output.

Example:

```text
Metric: DocumentationCorrectness = 0.42

Trace:
research retrieved outdated documentation.
write_docs received outdated context.
write_docs generated an internally consistent but incorrect answer.

Root Cause:
Retrieval/context problem rather than writing problem.
```

## Failure Diagnosis Principle

Always locate the earliest incorrect decision in the trace. Do not modify the
final response generator when the actual failure occurred upstream.

## Production Monitoring

Monitor: failed runs, metric degradation, tool failures, retrieval failures,
latency, token usage, cost, human rejection rate, documentation quality, and
support resolution quality.

## Production → Evaluation

When monitoring identifies meaningful failures:

```text
Production Trace → Failure → Root Cause → Evaluation Case → Regression Test
```

## Observability Principle

Every important agent decision should be explainable through trace evidence.
