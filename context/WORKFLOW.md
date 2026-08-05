# Draftly Workflow Context

## Primary Workflow

Draftly converts support conversations into documentation through a fixed
LangGraph StateGraph (build_hybrid_graph, agent/src/agents/graph.py):

```text
ingest
  ↓
memory_retrieve
  ↓
research
  ↓
synthesize
  ↓
write_docs
  ↓
ai_review
  ↓  route_by_rubric (agent/src/agents/graph.py)
human_review ──(approve/reject/revise, resumed via resume_review)──┐
publish ───────────────────────────────────────────────────────────┤
  ↓                                                                 │
collect_trace                                                      │
  ↓                                                                 │
reflect                                                            │
  ↓                                                                 │
done ──────────────────────────────────────────────────────────────┘
```

Note: the graph's edge decision (graph.py:168) routes on human_decision:
empty → human_review, otherwise → publish.

## Step 1: Ingest

`ingest_node_hybrid` receives information from Slack, Discord, GitHub, or CLI,
normalizes it into a common DocumentationState, classifies complexity, selects
a documentation type and research skill, creates a support thread, and
initializes the workflow.

## Step 2: Memory Retrieval

`memory_retrieve_node` retrieves relevant support conversations, existing
documentation, GitHub issues, historical knowledge, and persistent memory from
CockroachDB. Retrieval is scoped to the org and task; unrelated context is not
injected.

## Step 3: Research

`research_node_hybrid` identifies authoritative information (web + GitHub),
resolves conflicts between sources, and flags outdated material.

## Step 4: Synthesize

`synthesize_node` combines research, retrieved memory, and reviewer feedback
history into a knowledge package.

## Step 5: Documentation Generation

`write_docs_node` creates a draft based on the verified knowledge package,
following the selected documentation type and project standards.

## Step 6: Review

`ai_review_node_hybrid` evaluates correctness, completeness, source
consistency, and documentation quality against the active rubric, and extracts
a confidence score.

## Step 7: Human Approval

When the rubric route requires it, `human_review_node` interrupts the graph and
notifies reviewers. Approval is captured via `resume_review`
(agent/src/agents/runners/resume.py), which resumes the checkpointed graph
with an approve, reject, or revise decision.

## Step 8: Publication

`publish_node` persists approved documentation, stores memory, indexes chunks,
and replies to the originating channel with the published URL. Only approved
content may be published.

## Step 9: Support Response

After knowledge has been verified and published, Draftly may use the approved
knowledge to respond to relevant support questions (via the channel runners:
slack_runner.py, discord_runner.py, github_runner.py).

## Step 10: Memory

Useful information is persisted in CockroachDB (episodic, organizational,
reviewer memory; documentation; audit logs) for future runs.

## Step 11: Evaluation

Agent runs are evaluated using DeepEval (`deepeval test run
tests/evals/test_draftly.py`). Evaluation failures feed back into the ADLC
loop. See context/EVALUATION.md.

## Workflow Principle

The workflow is a fixed graph with clear node responsibilities. Each node
respects agent responsibilities, tool permissions, governance rules,
evaluation requirements, and completion conditions.
