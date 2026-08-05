# Draftly Project Context

## Project Name
Draftly

## Project Type
Autonomous documentation engineering platform.

## Purpose
Draftly transforms conversations and technical issues from developer support
channels into production-ready documentation. Draftly continuously learns from
support interactions, documentation, agent evaluations, and human feedback to
improve the quality of generated documentation and support responses.

## Problem
Technical teams repeatedly answer the same questions across Slack, Discord,
GitHub issues, and other developer support channels. Important technical
knowledge becomes fragmented across support conversations, GitHub issues,
existing documentation, previous incident discussions, human responses, and
agent-generated documentation. Draftly turns this fragmented support knowledge
into structured, reviewable, and continuously improving documentation.

## Primary Data Sources
Draftly may ingest: Slack, Discord, GitHub issues, existing documentation,
documentation repositories, historical support conversations, human reviewer
feedback, and previous agent runs.

## Core Capabilities
Draftly should be able to:
1. Detect recurring technical questions.
2. Research questions using authoritative sources.
3. Retrieve relevant existing documentation.
4. Identify documentation gaps.
5. Generate documentation drafts.
6. Review generated documentation.
7. Request human approval when required.
8. Publish approved documentation.
9. Respond to support questions using verified knowledge.
10. Store useful knowledge in persistent memory.
11. Evaluate agent behavior using DeepEval.
12. Learn from production failures and evaluation results.

## Primary Objective
Convert developer support knowledge into accurate, useful, reviewable, and
continuously improving documentation.

## Agent Philosophy
Draftly is not expected to be perfect before deployment. Draftly follows an
Agent Development Lifecycle (ADLC): Build → Test → Deploy → Monitor → Learn →
Build. DeepEval is the ground-truth evaluation system for the agent
development feedback loop (see context/ADLC.md and context/EVALUATION.md).

## Non-Goals
Draftly should not:
- Publish high-impact documentation without required approval.
- Treat generated content as authoritative without verification.
- Modify evaluation thresholds merely to make tests pass.
- Delete failing evaluation cases to hide regressions.
- Treat production deployment as the end of development.

## Core Technology Direction
Draftly uses: a LangGraph StateGraph orchestrated pipeline with specialized
nodes (research, synthesize, write, review, human review, publish, reflect),
DeepEval, CockroachDB, vector search, persistent agent memory,
human-in-the-loop review, and production tracing and evaluation.

## Reliability Principle
Every meaningful production failure should become a candidate evaluation case
or regression test. The system should become more reliable through repeated
ADLC cycles.
