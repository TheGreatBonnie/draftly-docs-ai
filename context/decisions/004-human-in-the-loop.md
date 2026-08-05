# ADR-004: Human-in-the-Loop for High-Impact Actions

## Status

Accepted

## Context

Draftly is autonomous but generated documentation and support responses can
have external impact. Fully autonomous publication creates unnecessary risk.

## Decision

Draftly uses human-in-the-loop approval for high-impact actions. The
`human_review_node` (agent/src/agents/nodes/human.py) interrupts the graph
(using the LangGraph checkpointer) and notifies reviewers; approval is resumed
via `resume_review` (agent/src/agents/runners/resume.py) with an approve,
reject, or revise decision recorded in the review_sessions table.

## Approval Flow

```text
Agent
 ↓
Generate (write_docs_node)
 ↓
Review (ai_review_node_hybrid)
 ↓
Human Approval (human_review_node / resume_review)
 ↓
Publish (publish_node)
```

The graph routes on the human_decision field (agent/src/agents/graph.py:168):
empty → human_review, otherwise → publish.

## Human Review Should Focus On

Factual accuracy, source authority, completeness, product/version correctness,
potential impact, and policy compliance.

## Feedback

Human feedback is captured as an input to future evaluation. Examples:
incorrect source, missing information, incorrect technical assumption, poor
documentation structure, and unsupported claim.

## Evaluation Relationship

Human feedback may create new goldens, evaluation cases, regression tests, or
agent instructions. The eval harness replaces human review with an
auto-approve stub (agent/tests/evals/draftly_app.py) so `deepeval test run`
does not require interactive approval.

## Consequences

Positive:
- Safer autonomous operation.
- Better quality control.
- Human feedback becomes learning data.

Negative:
- Slower publication.
- Additional operational overhead.
