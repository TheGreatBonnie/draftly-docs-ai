# Using CockroachDB as the Agentic App Persistent Memory Layer for an Autonomous Documentation Engineering Platform

Your autonomous documentation engineering platform transforms support conversations from **Slack, Discord, GitHub Issues, and the CLI** into production-ready documentation using a **10-node LangGraph workflow**. Unlike traditional Retrieval-Augmented Generation (RAG) systems that only retrieve documents, your platform continuously **learns** from every documentation run. Every interaction, execution trace, generated document, reviewer decision, and reflection becomes part of the system's long-term memory.

In this architecture, **CockroachDB is not merely the operational database**—it is the **persistent cognitive memory layer** for the entire agentic application.

The two CockroachDB capabilities that make this possible are:

- **CockroachDB Distributed Vector Indexing**, which provides scalable semantic retrieval without requiring a separate vector database.
- **CockroachDB Cloud Managed MCP Server**, which gives AI agents secure, audited, SQL-based access to persistent memory through the Model Context Protocol (MCP).

Together, these components enable a continuously improving documentation agent that accumulates organizational knowledge over time.

---

# Overall Architecture

```text
                           Support Platforms
        Slack • Discord • GitHub Issues • CLI • API
                              │
                              ▼
                     Conversation Ingestion
                              │
                              ▼
                 LangGraph Documentation Pipeline
     ┌───────────────────────────────────────────────────────┐
     │                                                       │
     │ 1. Ingest Conversation                                │
     │ 2. Normalize Content                                 │
     │ 3. Intent Classification                             │
     │ 4. Evidence Retrieval                               │
     │ 5. Documentation Generation                         │
     │ 6. Validation                                       │
     │ 7. Review                                           │
     │ 8. Publish                                          │
     │ 9. Reflection                                       │
     └───────────────────────────────────────────────────────┘
                              │
                              ▼
                     Agent Memory Manager
                              │
        ┌─────────────────────┼──────────────────────┐
        │                     │                      │
        ▼                     ▼                      ▼
 Distributed Vector      Semantic Memory       Episodic Memory
     Retrieval                                  Reflection Memory
                                                Workflow Memory
                                                Trace Memory
                              │
                              ▼
                         CockroachDB
                              │
          ┌───────────────────┴────────────────────┐
          │                                        │
          ▼                                        ▼
Distributed Vector Indexing          Cloud Managed MCP Server
          │                                        │
          ▼                                        ▼
 Semantic Search                     Secure Agent Access
 Hybrid Retrieval                    SQL Inspection
 Long-Term Memory                    Observability
```

> The real graph (`agent/src/agents/graph.py`) has 10 traced nodes: ingest,
> memory_retrieve, research, synthesize, write_docs, ai_review, human_review,
> publish, collect_trace, and reflect. The numbered pipeline above is a
> conceptual view, not the node list.

---

# Agentic Memory Design

A key principle of Agentic Memory Design is that **the LLM should never be responsible for remembering information**.

Instead, memory is externalized into a durable system that persists across sessions and executions.

Each component has a distinct responsibility:

| Component                   | Responsibility                                           |
| --------------------------- | -------------------------------------------------------- |
| LangGraph                   | Orchestrates the workflow                                |
| LLM                         | Performs reasoning and document generation               |
| Memory Manager              | Determines what to remember, retrieve, update, or forget |
| CockroachDB                 | Stores and serves persistent memory                      |
| MCP Server                  | Provides secure, structured access to memory             |
| Distributed Vector Indexing | Enables semantic retrieval of relevant knowledge         |

This separation keeps the system scalable, explainable, and resilient.

---

# Persistent Memory Domains

Rather than storing everything in a single table, organize memory into specialized domains.

## Semantic Memory

Semantic memory stores stable product knowledge.

Examples include:

- supported CLI commands
- deployment workflows
- authentication requirements
- configuration options
- known limitations

Unlike conversations, semantic memories evolve slowly and are updated as products change.

---

## Episodic Memory

Every execution of the 10-node LangGraph workflow becomes an episode.

Each episode records:

- originating platform
- support thread summary
- retrieved evidence
- generated documentation
- review outcome
- execution metrics
- publication status

Episodes represent the system's experiences.

---

## Reflection Memory

The final LangGraph node produces reusable lessons.

Example:

> Authentication-related GitHub Issues almost always require CLI examples.

Rather than remaining isolated observations, these reflections become procedural knowledge that influences future documentation.

---

## Workflow Memory

Workflow memory captures successful documentation strategies.

For example:

- preferred evidence ordering
- validation sequences
- reviewer-approved templates
- publishing patterns

This enables the system to improve not only what it knows, but also how it works.

---

## Trace Memory

Every node execution records:

- latency
- retries
- token consumption
- execution state
- errors
- outputs

Trace memory supports debugging, optimization, and autonomous workflow improvement.

---

## Artifact Memory

Every published document becomes part of persistent memory.

Future documentation can reference:

- previous versions
- related guides
- troubleshooting articles
- release notes

---

# Memory Quality

Not every agent observation should become long-term memory.

Persist information when it is:

- Reusable.
- Relevant beyond the current task.
- Reliable.
- Actionable.
- Supported by authoritative evidence.

Avoid storing transient reasoning that has no future value.

---

# Memory and Evaluation

Evaluation failures may identify knowledge gaps or retrieval failures.

Validated failure patterns may become:

- Evaluation cases.
- Regression tests.
- Knowledge entries.

See context/EVALUATION.md for how failure patterns enter the evaluation dataset.

However, evaluation failures must not automatically become authoritative
knowledge without validation (see context/decisions/002-cockroachdb-memory.md).

---

# Distributed Vector Indexing

Traditional RAG architectures introduce a second system dedicated to vector search.

```text
Application Database

↓

ETL Pipeline

↓

Vector Database

↓

Synchronization
```

This architecture creates synchronization delays and operational complexity.

CockroachDB Distributed Vector Indexing eliminates this split by storing structured data and vector embeddings together.

In the Draftly codebase this is provided by `AsyncCockroachDBVectorStore` from
`langchain_cockroachdb` (`src/memory/vector_store.py`), which stores embeddings
in the `embeddings` table alongside their structured metadata (`org_id`,
`content_type`, `content_id`, `workflow_id` — migration 016).

## What Gets Embedded?

Instead of embedding only documentation, embed all knowledge artifacts:

- Slack discussions
- Discord conversations
- GitHub Issues
- GitHub Discussions
- Documentation pages
- Root-cause analyses
- Reflection summaries
- Troubleshooting guides

Each record contains both structured metadata and an embedding.

Example metadata:

```json
{
  "platform": "github",
  "product": "CLI",
  "component": "Authentication",
  "confidence": 0.97,
  "version": "2.5"
}
```

This combination supports hybrid retrieval.

---

# Hybrid Retrieval

When a new support conversation arrives, the Memory Manager does not search every stored embedding.

Instead, retrieval occurs in stages.

### Stage 1 — SQL Filtering

Reduce the search space using structured metadata.

Examples:

- product = CLI
- component = Authentication
- confidence > 0.9
- version >= 2.5

Only relevant candidates proceed.

---

### Stage 2 — Vector Search

Semantic similarity identifies memories that closely resemble the new support issue.

Examples may include:

- previous GitHub Issues
- Slack conversations
- published documentation
- troubleshooting guides
- reflections

---

### Stage 3 — Context Assembly

The highest-ranked memories are assembled into the prompt context.

Rather than injecting hundreds of conversations, the LLM receives only the most relevant information.

---

# Reflection-Driven Learning

The `reflect` node (the final LangGraph node) is responsible for continuous improvement.

Example reflection:

```text
Observation

Deployment timeout issues
frequently require network diagnostics.

Confidence

0.93

Recommendation

Automatically include
network verification steps.
```

This reflection becomes persistent procedural memory.

Future documentation generation retrieves it automatically.

The platform therefore improves itself after every completed run.

---

# Using the Cloud Managed MCP Server

> **Status: Implemented (2026-08-09).** Read-only agent-runtime use cases
> UC-1/2/3/5/8 are wired via the CockroachDB Cloud Managed MCP Server:
> `agent/src/integrations/cockroach_mcp.py` (client, read-only whitelist,
> UC helpers) used by the review, memory, ingest, and reflect nodes.
> See `docs/superpowers/specs/2026-08-09-cockroachdb-cloud-mcp-server.md`.
> Inbound Slack MCP (`src/integrations/slack_mcp.py`) is separate.

While Distributed Vector Indexing enables retrieval, the **Cloud Managed MCP Server enables agents to inspect, analyze, and understand persistent memory**.

The MCP server exposes CockroachDB through the Model Context Protocol, allowing AI agents to issue SQL queries without requiring a custom proxy or bespoke integration.

Because the server is **read-only by default**, agents can safely explore operational and memory data while maintaining strong security guarantees.

---

# Agent-Assisted Memory Inspection

During execution, different LangGraph nodes can use MCP to answer questions such as:

- Has this issue already been documented?
- Which reflections mention authentication?
- How many deployment failures occurred this month?
- Which documentation has the highest reviewer score?
- Which workflow consistently produces accepted documentation?

Instead of relying on approximate retrieval alone, the agent can combine semantic search with precise SQL analysis.

---

# Documentation Validation

Before publishing documentation, the Validation Agent can verify:

- whether similar documentation already exists
- whether conflicting documentation exists
- which version is currently published
- whether newer documentation supersedes the draft

This significantly reduces duplicate or inconsistent documentation.

---

# Operational Intelligence

Because execution traces are stored, MCP also enables operational analysis.

Examples include:

- Which LangGraph node has the highest retry rate?
- Which workflows consume the most tokens?
- Which documentation categories require the most manual review?
- Which product areas generate the most support conversations?

This operational insight feeds future workflow optimization.

---

# End-to-End Memory Lifecycle

The complete lifecycle looks like this:

```text
Support Conversation
        │
        ▼
Conversation Normalization
        │
        ▼
Hybrid Retrieval
(SQL + Vector Search)
        │
        ▼
LangGraph Pipeline
        │
        ▼
Documentation Draft
        │
        ▼
Validation
        │
        ▼
Publication
        │
        ▼
Reflection
        │
        ▼
Store Episode
Store Reflection
Store Trace
Store Artifact
Update Semantic Memory
        │
        ▼
CockroachDB
        │
        ▼
Future Retrieval
```

Every completed workflow expands the platform's knowledge.

---

# Real Implementation

The memory layer is implemented across `agent/src/memory/`:

| Domain                | Module(s)                               | Key tables                                                |
| --------------------- | --------------------------------------- | --------------------------------------------------------- |
| Episodic memory       | `episodic.py`, `episodes.py`            | `episodes`, `support_threads`                             |
| Organizational memory | `organizational.py`, `organizations.py` | `organizations`                                           |
| Reviewer memory       | `reviewer.py`, `reviewers.py`           | `reviewers`, `review_sessions`                            |
| Reflections           | `reflections.py`                        | `reflections`, `memory_links`                             |
| Consolidation         | `consolidation.py`                      | `memory_links`, `agent_memory`                            |
| Procedural memory     | `procedural.py`                         | `agent_memory`                                            |
| Vector store          | `vector_store.py`                       | `embeddings`, `documentation`                             |
| Trace data            | `collect_trace` node                    | `agent_trace_nodes`, `agent_traces`, `evaluation_results` |

The schema lives in `agent/infrastructure/cockroachdb/schema.sql` with
migrations `001–017` in `agent/infrastructure/cockroachdb/migrations/`.

# Best Practices

To maximize the effectiveness of CockroachDB as the agentic memory layer:

1. **Separate memory domains** (semantic, episodic, procedural, trace, artifact, reflection) rather than storing all information in a generic JSON table.
2. **Persist distilled knowledge instead of raw conversations** by extracting facts, summaries, resolutions, and lessons while archiving or expiring raw chat data according to retention policies.
3. **Use hybrid retrieval** by combining SQL filtering with Distributed Vector Indexing to improve retrieval precision and reduce prompt size.
4. **Treat every LangGraph execution as an episode** with complete provenance, including source platform, retrieved evidence, execution metrics, and publication outcome.
5. **Generate reflections after every successful run** so the platform accumulates procedural knowledge instead of repeatedly rediscovering the same documentation patterns.
6. **Store embeddings and operational metadata together** to eliminate synchronization issues between a vector database and the transactional store.
7. **Use the Cloud Managed MCP Server for secure agent access** so agents can inspect schemas, validate documentation, analyze historical runs, and investigate memory using audited, read-only SQL.
8. **Preserve provenance and version history** for every memory, enabling reproducibility, debugging, and confidence scoring.
9. **Consolidate repeated experiences** into higher-level semantic or procedural memories so retrieval focuses on durable knowledge rather than redundant episodes.
10. **Continuously evaluate memory quality** using metrics such as retrieval precision, reflection usefulness, reviewer acceptance rates, documentation reuse, and workflow success.

# Conclusion

In this architecture, CockroachDB becomes the **long-term memory system** for the autonomous documentation engineer. Distributed Vector Indexing provides scalable semantic retrieval while keeping embeddings and operational data transactionally consistent in a single database. The Cloud Managed MCP Server gives AI agents a secure, standardized way to inspect, validate, and reason over that persistent memory through SQL.

Together, these capabilities transform your platform from a pipeline that merely generates documentation into a continuously learning agentic system. Every support conversation enriches semantic knowledge, every LangGraph execution becomes a reusable experience, every published guide strengthens the organizational knowledge base, and every reflection improves future behavior. Over time, the documentation agent evolves into a persistent, self-improving documentation engineer that produces increasingly accurate, consistent, and context-aware documentation with every completed run.
