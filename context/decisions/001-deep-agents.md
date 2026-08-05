# ADR-001: Use a LangGraph StateGraph with Specialized Nodes

## Status

Accepted

## Context

Draftly requires an agent architecture capable of handling complex
documentation engineering tasks. Tasks may involve research, retrieval, tool
use, documentation generation, review, human approval, and persistent memory.
A single monolithic agent would create excessive responsibility and context
complexity.

## Decision

Draftly uses a LangGraph StateGraph (`build_hybrid_graph`,
agent/src/agents/graph.py) with one specialized node per responsibility:
ingest, memory_retrieve, research, synthesize, write_docs, ai_review,
human_review, publish, collect_trace, and reflect.

## Responsibilities

Each node performs a focused responsibility: research (research.py),
synthesize (synthesize.py), documentation writing (write.py), review
(review.py), human approval (human.py), and publication (publish.py). Channel
runners (slack_runner.py, discord_runner.py, github_runner.py) build the
initial state from inbound signals.

## Rationale

A structured graph provides deterministic routing, clear responsibility
boundaries, checkpointer support for human-in-the-loop interrupts, and
per-node tracing for evaluation.

## Consequences

Positive:
- Clear responsibility boundaries.
- Better specialization.
- Easier evaluation (per-node spans).
- Easier debugging.
- Reduced context overload.

Negative:
- More complex execution traces.
- More tool and node interactions.
- Increased latency and cost.
- More complex evaluation.

## Evaluation Impact

DeepEval must evaluate both end-to-end behavior and relevant node spans.

## Related Context

- context/AGENTS.md
- context/WORKFLOW.md
- context/EVALUATION.md
- context/OBSERVABILITY.md
