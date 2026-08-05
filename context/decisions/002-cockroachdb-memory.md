# ADR-002: Use CockroachDB as Persistent Agent Memory

## Status

Accepted

## Context

Draftly requires persistent memory across independent agent executions. The
system needs to retain useful support knowledge, documentation knowledge,
issue context, evaluation history, human feedback, and agent run information.

## Decision

CockroachDB is the persistent memory layer. The schema lives in
agent/infrastructure/cockroachdb/schema.sql with migrations in
agent/infrastructure/cockroachdb/migrations (001–017).

## Memory Requirements

The memory system supports durable persistence, structured records, semantic
retrieval, historical context, metadata filtering, and version-aware
retrieval.

## Memory Modules

- Episodic memory: agent/src/memory/episodic.py, episodes.py.
- Organizational memory: agent/src/memory/organizational.py.
- Reviewer memory: agent/src/memory/reviewer.py, reviewers.py.
- Reflections: agent/src/memory/reflections.py.
- Consolidation: agent/src/memory/consolidation.py.
- Procedural memory: agent/src/memory/procedural.py.
- Vector store: agent/src/memory/vector_store.py (embeddings via
  langchain-cockroachdb).

Key tables: organizations, support_threads, documentation, embeddings,
review_sessions, agent_memory, audit_logs, reviewers, episodes, reflections,
memory_links, evaluation_results, agent_trace_nodes.

## Memory Principle

Memory is treated as a knowledge system rather than a raw log. Only validated
and reusable knowledge becomes long-term memory.

## Evaluation Relationship

DeepEval failures may identify knowledge gaps or retrieval failures. Validated
failure patterns may become evaluation cases, regression tests, or knowledge
entries.

## Consequences

Positive:
- Durable memory.
- Structured data.
- Vector search capabilities.
- Strong relationship between structured and semantic data.

Negative:
- Additional memory design complexity.
- Retrieval quality becomes an important evaluation dimension.
