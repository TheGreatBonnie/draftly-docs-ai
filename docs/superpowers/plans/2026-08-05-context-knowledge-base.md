# Context Knowledge-Base Fill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill the seven `context/*.md` stubs and create the four `context/decisions/*.md` ADRs so the knowledge base accurately describes the real Draftly agent, verified against the actual code.

**Architecture:** This plan extracts **Phase 5 (Tasks 13–15) of `2026-08-05-deepeval-integration.md`** into its own standalone plan. It is a content-authoring plan: every file is written by transcribing the matching template section from `example/context-folder-architecture.md` (the *source schema*) and then adapting every concept to the **real** code (the *fact table* in Task 1). A mandatory cross-file integrity check (Task 13) greps the finished files for stale or contradicted terms before commit.

**Tech Stack:** Markdown, `rg`/`grep` for verification. No new dependencies. Operates in the `draftly-ai` parent repo (the `agent/` submodule is read-only from this plan's perspective — it is only *cited*, never modified).

---

## Scope, Repos & Dependencies

**Repos involved:**
- `draftly-ai` (parent) — all 11 files created/modified here: `context/PROJECT.md`, `context/AGENTS.md`, `context/WORKFLOW.md`, `context/TOOLS.md`, `context/EVALUATION.md`, `context/OBSERVABILITY.md`, `context/GOVERNANCE.md`, `context/decisions/{001,002,003,004}-*.md`.
- `agent/` (submodule) — **read-only source of facts** (`src/agents/...`, `src/memory/...`, `tests/evals/...`, `infrastructure/cockroachdb/...`). Never committed from this plan.
- `frontend/` (submodule) — untouched.

**Dependency on the DeepEval plan:** this plan's EVALUATION/AGENTS/OBSERVABILITY content references `tests/evals/metrics.py` names and `tests/evals/draftly_app.py` symbols, so it must run **after Tasks 5–6 of `2026-08-05-deepeval-integration.md`** (harness + metrics exist). It does **not** depend on the eval runs (Phases 3–4) — it can run in parallel with them.

**Current state (verified):** `AGENTS.md` is 0 bytes; `PROJECT.md`, `WORKFLOW.md`, `TOOLS.md`, `EVALUATION.md`, `OBSERVABILITY.md`, `GOVERNANCE.md` are stubs; `context/decisions/` does not exist. The already-real `context/{ADLC,ARCHITECTURE,MEMORY,PRD,FEATURES,DESIGN,SCHEMA,LOOP_ENGINEERING,RULES,BRANCHING,GIT_SUBMODULES}.md` are **untouched** but must be *consistent with* the new files.

**Terminology guardrails (never break):** the template says "LangChain Deep Agents", "subagents", lowercase filenames (`project.md`), and conceptual names (Researcher/Writer/Reviewer/Support Responder). The real code is a **LangGraph StateGraph** with node functions `research_node_hybrid`, `write_docs_node`, `synthesize_node`, `ai_review_node_hybrid`, `human_review_node`, `publish_node`, `reflect_node`. **Do not** write "Deep Agent", "subagent", "LangChain Deep Agents", or `discord_tools.py` anywhere. Also **do not** mention `@observe` (the integration uses `CallbackHandler`).

---

## File Structure

| File | Repo | Action | Responsibility |
|------|------|--------|----------------|
| `context/PROJECT.md` | parent | Rewrite (stub) | Identity doc — §1 of example, adapted |
| `context/AGENTS.md` | parent | Rewrite (empty) | Agent topology + responsibilities — §3, adapted |
| `context/WORKFLOW.md` | parent | Rewrite (stub) | Real graph edge topology — §4, adapted |
| `context/TOOLS.md` | parent | Rewrite (stub) | Real tool inventory — §5, adapted |
| `context/EVALUATION.md` | parent | Rewrite (stub) | DeepEval suite details — §8, adapted |
| `context/OBSERVABILITY.md` | parent | Rewrite (stub) | Trace structure + run IDs — §9, adapted |
| `context/GOVERNANCE.md` | parent | Rewrite (stub) | HITL + publish + audit + eval governance — §10, adapted |
| `context/decisions/001-deep-agents.md` | parent | Create | ADR: LangGraph StateGraph architecture — §11 |
| `context/decisions/002-cockroachdb-memory.md` | parent | Create | ADR: CockroachDB memory — §12 |
| `context/decisions/003-deepeval-ground-truth.md` | parent | Create | ADR: DeepEval ground truth — §13 |
| `context/decisions/004-human-in-the-loop.md` | parent | Create | ADR: HITL approval — §14 |

**Manual (no file):** none.

---

## Phase 0 — Research & fact table

### Task 1: Build the template→code fact table

**Files:** none (research only). Output is the fact table embedded in this task, which the executor re-reads during each write task.

- [ ] **Step 1: Read the template sections**

Read `example/context-folder-architecture.md` in full. The sections used are:
- §1 → PROJECT.md; §3 → AGENTS.md; §4 → WORKFLOW.md; §5 → TOOLS.md; §8 → EVALUATION.md; §9 → OBSERVABILITY.md; §10 → GOVERNANCE.md; §11–14 → ADRs 001–004.
- §2 (ARCHITECTURE), §6 (MEMORY), §7 (ADLC) already exist as real `context/` files — read them for consistency, do not rewrite them.

- [ ] **Step 2: Verify the fact table against the code**

Spot-check each anchor below before writing (all were verified at plan time; re-run any single command if in doubt):

| Template concept (§) | Real code anchor | Verification command |
|---|---|---|
| Main agent (§3) | `build_hybrid_graph()` `agent/src/agents/graph.py:116`; `DocumentationState` `agent/src/agents/state.py:6` | `rg -n "def build_hybrid_graph" agent/src/agents/graph.py` |
| Researcher (§3, §4) | `research_node_hybrid` `agent/src/agents/nodes/research.py:10` | `rg -n "def research_node_hybrid" agent/src/agents/nodes/research.py` |
| Documentation Writer (§3, §4) | `synthesize_node` `agent/src/agents/nodes/synthesize.py:48`; `write_docs_node` `agent/src/agents/nodes/write.py:38` | `rg -n "def (synthesize|write_docs)_node" agent/src/agents/nodes/*.py` |
| Reviewer (§3, §4) | `ai_review_node_hybrid` `agent/src/agents/nodes/review.py:78` | `rg -n "def ai_review_node_hybrid" agent/src/agents/nodes/review.py` |
| Support Responder (§3) | `run_slack_pipeline` `agent/src/agents/runners/slack_runner.py:79`; `run_discord_pipeline` `agent/src/agents/runners/discord_runner.py:78`; `run_github_pipeline` `agent/src/agents/runners/github_runner.py:101` | `rg -n "def run_" agent/src/agents/runners/*.py` |
| Human approval (§7, §10) | `human_review_node` `agent/src/agents/nodes/human.py:89`; `notify_reviewers` `agent/src/agents/nodes/human.py:13`; resume `agent/src/agents/runners/resume.py:17` | `rg -n "def human_review_node|def notify_reviewers" agent/src/agents/nodes/human.py` |
| Workflow edges (§4) | `graph.py:141-173` (`ingest`→`memory_retrieve`→`research`→`synthesize`→`write_docs`→`ai_review`→`route_by_rubric`→{`human_review`\|`publish`}→`collect_trace`→`reflect`); `route_by_rubric` `graph.py:179`; edge decision on `human_decision` `graph.py:168` | `sed -n '116,180p' agent/src/agents/graph.py` |
| Tools (§5) | `search_web` `agent/src/agents/tools/web_tools.py:8`; `search_slack_messages` `agent/src/agents/tools/slack_tools.py:12`; `search_github_issues` `agent/src/agents/tools/github_tools.py:12`; `get_github_issue` `agent/src/agents/tools/github_tools.py:38`; memory tools `agent/src/agents/tools/memory_tools.py:12-47` (`search_semantic_memory`, `search_episodic_memory`, `search_organizational_memory`, `get_reviewer_context`) | `rg -n "^async def |^def " agent/src/agents/tools/*.py` |
| Memory (§6, ADR-002) | `src/memory/` modules: `episodic.py`, `organizational.py`, `reviewer.py`, `episodes.py`, `reflections.py`, `consolidation.py`, `procedural.py`, `vector_store.py`; tables `organizations` `infrastructure/cockroachdb/schema.sql:8`, `support_threads:20`, `documentation:41`, `embeddings:62`, `review_sessions:86`, `agent_memory:122`, `audit_logs:140`, `reviewers:157`, `episodes:274`, `reflections:294`, `memory_links:308`, `evaluation_results:330`, `agent_trace_nodes:343`; migrations `001`–`017` | `ls agent/infrastructure/cockroachdb/migrations` |
| Trace plumbing (§9) | `AgentTrace`, `NodeTrace`, `TraceCollector` imported `graph.py:18` (from `src.analytics.traces`); `_wrap_node_with_tracing` `graph.py:79`; `collect_trace_node` `graph.py:31`; `set_trace_collector` `graph.py:26`; `_node_traces` `state.py:70` | `rg -n "TraceCollector|_wrap_node_with_tracing|collect_trace_node" agent/src/agents/graph.py` |
| Run IDs (§9) | `graph_thread_id` `state.py:57`; formats `slack-{channel}-{thread_ts}` `slack_runner.py:26`, `discord-{channel_id}-{message_id}` `discord_runner.py:25`, `github-{repo}-{issue}` `github_runner.py:29`; `episode_id` `state.py:74`; `reflection_id` `state.py:75` | `rg -n "graph_thread_id =" agent/src/agents/runners/*.py` |
| Eval suite (§8) | `tests/evals/metrics.py` (`TaskCompletionMetric()`, `StepEfficiencyMetric()`, `GEval(name="DocumentationCorrectness", ...threshold=0.5)`); `tests/evals/draftly_app.py` (`run_traced_ai_app`, `CallbackHandler`, auto-approve stub); dataset `tests/evals/.dataset.json`; run cmd `deepeval test run tests/evals/test_draftly.py` | `rg -n "TaskCompletionMetric|DocumentationCorrectness|CallbackHandler" agent/tests/evals/*.py` |
| Auditability (§10) | `store_audit_log` (writes `audit_logs` table); `review_sessions` table records approval; publish gating on `human_decision` `graph.py:168` | `rg -n "audit_logs|review_sessions" agent/src/agents/nodes/publish.py agent/src/agents/nodes/human.py` |
| Agent skills (§3, ADR-001) | `get_skill_for_question` `agent/src/agents/skills/__init__.py:152`; `select_documentation_type` `__init__.py:173`; `get_all_skills` `__init__.py:194` | `rg -n "def get_skill_for_question|def select_documentation_type" agent/src/agents/skills/__init__.py` |

- [ ] **Step 3: Record findings, no commit**

Note any anchor that has drifted in `context/`'s "Execution status & pivots" section (end of this file) and adjust the write tasks accordingly. There is no code change — nothing to commit.

---

## Phase 1 — System identity: PROJECT, AGENTS, WORKFLOW, TOOLS

### Task 2: Fill `context/PROJECT.md`

**Files:**
- Modify: `context/PROJECT.md` (currently a stub)

- [ ] **Step 1: Read the template + existing real files**

Read `example/context-folder-architecture.md` §1 and `context/PRD.md` and `context/ADLC.md` (do not copy PRD/ADLC verbatim — PROJECT is the identity summary of them).

- [ ] **Step 2: Write the file**

Rewrite `context/PROJECT.md` with heading `# Draftly Project Context` and exactly these sections (template §1 structure, adapted facts):

```markdown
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
```

> Keep the UPPERCASE filename `PROJECT.md`. Do not use the template's "LangChain Deep Agents" phrasing.

- [ ] **Step 3: Verify**

Run: `wc -l context/PROJECT.md` — expected ≥ 80 lines. Run: `rg -n "Deep Agent|subagent|LangChain" context/PROJECT.md` — expected no matches.

### Task 3: Fill `context/AGENTS.md`

**Files:**
- Modify: `context/AGENTS.md` (currently 0 bytes)

- [ ] **Step 1: Write the file**

Rewrite `context/AGENTS.md` with heading `# Draftly Agent Context`, using the template §3 section structure but mapping every agent to the **real** node/runners, and align each "Evaluation Focus" with the metric names in `agent/tests/evals/metrics.py`:

```markdown
# Draftly Agent Context

## Agent Architecture

Draftly uses a LangGraph StateGraph pipeline (`build_hybrid_graph` in
agent/src/agents/graph.py) with one specialized node per responsibility. The
graph is a deterministic workflow: ingest → memory_retrieve → research →
synthesize → write_docs → ai_review → human_review|publish → collect_trace →
reflect. A human-in-the-loop interrupt node is invoked when the reviewer's
rubric route requires approval.

## Ingest Node

### Responsibility
`ingest_node_hybrid` (agent/src/agents/nodes/ingest.py): normalize an inbound
support signal from Slack, Discord, GitHub, or CLI into a DocumentationState,
classify complexity (simple/moderate/complex), select the documentation type
and research skill, create a support thread, and initialize workflow state.

### Evaluation Focus
- Correct source/thread classification.
- Correct complexity and documentation-type selection.

## Memory Retrieval Node

### Responsibility
`memory_retrieve_node` (agent/src/agents/nodes/memory.py): retrieve relevant
existing documentation, similar threads, and persistent organizational,
episodic, and reviewer memory from CockroachDB, scoped to the org and question.

### Evaluation Focus
- Retrieval relevance and completeness.
- Context scoping (no unrelated injection).

## Research Node

### Responsibility
`research_node_hybrid` (agent/src/agents/nodes/research.py): search the web
and GitHub for authoritative information, resolve conflicting sources, detect
outdated material, and produce research context for downstream nodes.

### Must Not
- Publish documentation.
- Send final support responses.
- Modify evaluation criteria.

### Evaluation Focus
- Retrieval relevance and source quality.
- Research completeness and source attribution.

## Synthesize Node

### Responsibility
`synthesize_node` (agent/src/agents/nodes/synthesize.py): combine research,
retrieved memory, and reviewer feedback history into a coherent knowledge
package for the writer.

### Evaluation Focus
- Context accuracy and completeness.

## Documentation Writer Node

### Responsibility
`write_docs_node` (agent/src/agents/nodes/write.py): generate
production-quality documentation from the synthesized knowledge package.

### Must Not
- Invent unsupported technical behavior.
- Override authoritative sources.
- Publish directly unless explicitly authorized.

### Evaluation Focus
- Correctness, completeness, relevance, clarity, instruction following, and
  hallucination resistance (DocumentationCorrectness metric).

## Reviewer Node

### Responsibility
`ai_review_node_hybrid` (agent/src/agents/nodes/review.py): evaluate the
draft against the active rubric, compare claims against sources, identify
unsupported statements and missing steps, extract confidence, and route to
human review or publish.

### Evaluation Focus
- Review correctness, error detection, source consistency, and documentation
  quality.

## Human Reviewer (Human-in-the-Loop)

### Responsibility
`human_review_node` (agent/src/agents/nodes/human.py) with `notify_reviewers`:
when the rubric route requires approval, interrupt the graph and notify
reviewers (per org preferences). Approval is resumed via
`resume_review` (agent/src/agents/runners/resume.py) with an approve, reject,
or revise decision.

### Evaluation Focus
- Human approval rate and quality of human feedback (captured for future
  evaluation cases).

## Publish Node

### Responsibility
`publish_node` (agent/src/agents/nodes/publish.py): persist approved
documentation, store memory (organizational and reviewer), index chunks, and
reply to the originating channel (GitHub, Slack, or Discord) with the
published URL.

### Must Not
- Publish content that has not been approved.

## Reflect Node

### Responsibility
`reflect_node` (agent/src/agents/nodes/reflect.py): persist a reflection
(episode → reflection link) after each completed run to improve future runs.

## Agent Delegation Principle

Each node has a clearly defined responsibility and a fixed place in the graph.
Delegation is structural (dedicated nodes), not LLM-chosen. Keep node scope
narrow to limit latency, cost, failure surface, and context complexity.

## Agent Evaluation

Agent behavior is evaluated through DeepEval using trace-level metrics
(TaskCompletionMetric, StepEfficiencyMetric) and the custom
DocumentationCorrectness metric. Evaluation covers both end-to-end behavior
and individual node spans. See context/EVALUATION.md.
```

- [ ] **Step 2: Verify**

Run: `rg -n "research_node_hybrid|write_docs_node|synthesize_node|ai_review_node_hybrid|human_review_node|publish_node|reflect_node|TaskCompletionMetric|DocumentationCorrectness" context/AGENTS.md` — expected ≥ 12 matches. Run: `rg -n "Deep Agent|subagent" context/AGENTS.md` — expected no matches.

### Task 4: Fill `context/WORKFLOW.md`

**Files:**
- Modify: `context/WORKFLOW.md` (currently a stub)

- [ ] **Step 1: Write the file**

Rewrite `context/WORKFLOW.md` with heading `# Draftly Workflow Context`, template §4 structure, but the **real** edge topology from `agent/src/agents/graph.py:141-173`:

```markdown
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
```

- [ ] **Step 2: Verify**

Run: `rg -n "ingest|memory_retrieve|research|synthesize|write_docs|ai_review|route_by_rubric|human_review|publish|collect_trace|reflect" context/WORKFLOW.md` — expected ≥ 12 matches. Run: `rg -n "Deep Agent|subagent" context/WORKFLOW.md` — expected no matches.

### Task 5: Fill `context/TOOLS.md`

**Files:**
- Modify: `context/TOOLS.md` (currently a stub)

> **Correction from the DeepEval plan:** the original plan (Task 13 Step 4) referenced `agent/src/agents/tools/discord_tools.py`, which **does not exist**. The real tool modules are `web_tools.py`, `slack_tools.py`, `github_tools.py`, `memory_tools.py`. Discord *replies* are implemented in `publish.py:_reply_to_discord` (a node behavior, not a tool). Document the real inventory below.

- [ ] **Step 1: Write the file**

Rewrite `context/TOOLS.md` with heading `# Draftly Tools Context`, template §5 structure, using the real tool functions:

```markdown
# Draftly Tools Context

## Tool Philosophy

Tools provide Draftly with controlled access to external systems. Tools
should have clear responsibilities, explicit inputs, predictable outputs,
permission boundaries, error handling, and observable execution. Tool modules
live in agent/src/agents/tools/. Discord replies are implemented in the
publish node (agent/src/agents/nodes/publish.py:_reply_to_discord), not as a
standalone tool module.

## Web Tools (agent/src/agents/tools/web_tools.py)

### search_web

Purpose: Find authoritative web information for research.
Inputs: query, optional max_results.
Outputs: ranked search results with titles, URLs, and snippets.

## Slack Tools (agent/src/agents/tools/slack_tools.py)

### search_slack_messages

Purpose: Find relevant developer support discussions.
Inputs: query, optional channel, limit.
Outputs: matching messages with context.
Permission: read-only.

Note: replying to a Slack thread happens in publish_node (_reply_to_slack,
agent/src/agents/nodes/publish.py:67) and the Slack runner
(agent/src/agents/runners/slack_runner.py).

## GitHub Tools (agent/src/agents/tools/github_tools.py)

### search_github_issues

Purpose: Find relevant technical issues.
Inputs: query, optional org, limit.
Outputs: matching issues with titles, descriptions, and metadata.

### get_github_issue

Purpose: Retrieve full issue context.
Inputs: owner, repo, issue_number.
Outputs: complete issue body and metadata.

## Memory Tools (agent/src/agents/tools/memory_tools.py)

### search_semantic_memory

Purpose: Search memory using vector similarity.
Inputs: org_id, query, k.
Outputs: semantically relevant memory snippets.

### search_episodic_memory

Purpose: Retrieve relevant past episodes.
Inputs: org_id, query, k.
Outputs: matching episode summaries.

### search_organizational_memory

Purpose: Retrieve organizational knowledge by key.
Inputs: org_id, key.
Outputs: stored organizational memory value.

### get_reviewer_context

Purpose: Retrieve reviewer preferences/context for an org.
Inputs: org_id.
Outputs: reviewer context summary.

## Documentation Tools

Documentation create/update/publish behavior is implemented in the graph
nodes, not exposed as agent tools: drafts are generated by write_docs_node;
publishing is done by publish_node after human approval.

## Tool Evaluation

Tool usage is evaluated when tool behavior materially affects agent outcomes.
Important evaluation dimensions: correct tool selection, correct arguments,
correct sequencing, correct interpretation of results, and appropriate failure
handling. DeepEval traces expose tool-call spans for diagnosing tool-related
failures.

## Tool Safety

Agents/nodes must not use tools outside their permissions. Publishing and
external communication tools (publish node, channel runners) have stricter
permissions than read-only research tools.
```

- [ ] **Step 2: Verify**

Run: `rg -n "search_web|search_slack_messages|search_github_issues|get_github_issue|search_semantic_memory|get_reviewer_context" context/TOOLS.md` — expected ≥ 6 matches. Run: `rg -n "discord_tools" context/TOOLS.md` — expected no matches.

### Task 6: Commit Phase 1

- [ ] **Step 1: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add context/PROJECT.md context/AGENTS.md context/WORKFLOW.md context/TOOLS.md
git -C /Applications/Projects/hackathon/draftly-ai commit -m "docs(context): fill project, agents, workflow, tools knowledge-base files"
```

---

## Phase 2 — Reliability context: EVALUATION, OBSERVABILITY, GOVERNANCE

### Task 7: Fill `context/EVALUATION.md`

**Files:**
- Modify: `context/EVALUATION.md` (currently a stub)

- [ ] **Step 1: Write the file**

Rewrite `context/EVALUATION.md` with heading `# Draftly Evaluation Context`, template §8 structure, **grounded in the real suite** (must exist first — depends on Tasks 5–6 of the DeepEval plan):

```markdown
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
```

- [ ] **Step 2: Verify**

Run: `rg -n "TaskCompletionMetric|StepEfficiencyMetric|DocumentationCorrectness|CallbackHandler|deepeval test run|0.5" context/EVALUATION.md` — expected ≥ 6 matches. Run: `rg -n "subagent|@observe" context/EVALUATION.md` — expected no matches.

### Task 8: Fill `context/OBSERVABILITY.md`

**Files:**
- Modify: `context/OBSERVABILITY.md` (currently a stub)

- [ ] **Step 1: Write the file**

Rewrite `context/OBSERVABILITY.md` with heading `# Draftly Observability Context`, template §9 structure, mapped to the real trace plumbing in `agent/src/agents/graph.py`:

```markdown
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
```

- [ ] **Step 2: Verify**

Run: `rg -n "_wrap_node_with_tracing|NodeTrace|TraceCollector|collect_trace_node|graph_thread_id|episode_id|reflection_id" context/OBSERVABILITY.md` — expected ≥ 6 matches.

### Task 9: Fill `context/GOVERNANCE.md`

**Files:**
- Modify: `context/GOVERNANCE.md` (currently a stub)

- [ ] **Step 1: Write the file**

Rewrite `context/GOVERNANCE.md` with heading `# Draftly Governance Context`, template §10 structure, mapped to `human_review_node` and `publish_node`:

```markdown
# Draftly Governance Context

## Purpose

Governance defines what Draftly may do autonomously and which actions require
human approval. Governance applies throughout the ADLC.

## Tool Permissions

### Read-only

Examples: search_web, search_slack_messages, search_github_issues,
get_github_issue, memory tools (search_semantic_memory, search_episodic_memory,
search_organizational_memory, get_reviewer_context). These have lower risk.

### Write

Examples: create documentation draft (write_docs_node), update documentation,
reply to a support channel. These require stricter controls.

### High-impact

Examples: publish documentation, send external channel replies. These require
human approval via the graph's human-review route.

## Human-in-the-Loop

`human_review_node` (agent/src/agents/nodes/human.py) interrupts the graph and
notifies reviewers when the rubric route requires approval (graph edge
decision, agent/src/agents/graph.py:168). Human review is used when: the
action has significant external impact, the agent has insufficient confidence,
sources conflict, documentation affects critical behavior, or governance
policy requires approval. Reviewers resume the run via `resume_review`
(agent/src/agents/runners/resume.py) with approve, reject, or revise.

## Publishing Rule

Draftly must distinguish between: Generate → Review → Approve → Publish.
`publish_node` (agent/src/agents/nodes/publish.py) persists approved
documentation, stores memory, indexes chunks, and replies to the originating
channel. Generation does not imply publication authority.

## Support Response Rule

Draftly may automatically respond only when the response uses authoritative
information, satisfies confidence requirements, does not violate governance
policy, and does not require human approval.

## Auditability

Important actions are written to the audit_logs table (store_audit_log), and
approval flows are recorded in review_sessions. Audit records make it possible
to determine: agent version, node, input, context, tools used, result, human
approval, and publication status.

## Evaluation Governance

Evaluation integrity is protected. The coding agent must not manipulate
evaluation criteria, lower thresholds, delete failing goldens, or disable
metrics to achieve better scores. Evaluation changes require explicit
justification. See context/decisions/003-deepeval-ground-truth.md.

## Data Governance

Draftly must limit access to support conversations and other sources
according to applicable permissions. Sensitive or unnecessary data must not be
included in agent context.

## Governance Principle

Autonomy must be proportional to confidence and impact. The higher the impact
of an action, the stronger the required verification and approval.
```

- [ ] **Step 2: Verify**

Run: `rg -n "human_review_node|publish_node|resume_review|audit_logs|review_sessions|graph.py:168" context/GOVERNANCE.md` — expected ≥ 6 matches.

### Task 10: Commit Phase 2

- [ ] **Step 1: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add context/EVALUATION.md context/OBSERVABILITY.md context/GOVERNANCE.md
git -C /Applications/Projects/hackathon/draftly-ai commit -m "docs(context): fill evaluation, observability, governance knowledge-base files"
```

---

## Phase 3 — Architecture Decision Records

### Task 11: Create `context/decisions/001-deep-agents.md` and `002-cockroachdb-memory.md`

**Files:**
- Create: `context/decisions/001-deep-agents.md`
- Create: `context/decisions/002-cockroachdb-memory.md`

> **Correction from the template:** the example ADR-001 is titled "Use LangChain Deep Agents and Subagents". The real architecture is a **LangGraph StateGraph** with dedicated nodes — retitle accordingly and do not use "Deep Agent"/"subagent" terminology.

- [ ] **Step 1: Create the `decisions/` directory**

```bash
mkdir -p /Applications/Projects/hackathon/draftly-ai/context/decisions
```

- [ ] **Step 2: Write ADR-001**

Create `context/decisions/001-deep-agents.md`:

```markdown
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
```

- [ ] **Step 3: Write ADR-002**

Create `context/decisions/002-cockroachdb-memory.md`:

```markdown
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
```

- [ ] **Step 4: Verify**

Run: `ls /Applications/Projects/hackathon/draftly-ai/context/decisions/` — expected exactly the two files. Run: `rg -n "Deep Agent|subagent|LangChain Deep" /Applications/Projects/hackathon/draftly-ai/context/decisions/001-deep-agents.md` — expected no matches.

### Task 12: Create `context/decisions/003-deepeval-ground-truth.md` and `004-human-in-the-loop.md`

**Files:**
- Create: `context/decisions/003-deepeval-ground-truth.md`
- Create: `context/decisions/004-human-in-the-loop.md`

- [ ] **Step 1: Write ADR-003**

Create `context/decisions/003-deepeval-ground-truth.md`:

```markdown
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
```

- [ ] **Step 2: Write ADR-004**

Create `context/decisions/004-human-in-the-loop.md`:

```markdown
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
```

- [ ] **Step 3: Verify**

Run: `ls /Applications/Projects/hackathon/draftly-ai/context/decisions/` — expected exactly four files. Run: `rg -n "subagent|@observe" /Applications/Projects/hackathon/draftly-ai/context/decisions/` — expected no matches.

### Task 13: Commit Phase 3

- [ ] **Step 1: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add context/decisions/
git -C /Applications/Projects/hackathon/draftly-ai commit -m "docs(context): add ADRs for LangGraph nodes, CockroachDB memory, DeepEval ground truth, HITL"
```

---

## Phase 4 — Cross-file integrity & handoff

### Task 14: Cross-file integrity check

**Files:** none (verification only).

- [ ] **Step 1: Confirm the decisions directory is complete**

```bash
ls /Applications/Projects/hackathon/draftly-ai/context/decisions/
```
Expected: exactly `001-deep-agents.md`, `002-cockroachdb-memory.md`, `003-deepeval-ground-truth.md`, `004-human-in-the-loop.md`.

- [ ] **Step 2: Confirm no stale terms across all 11 files**

```bash
rg -n "Deep Agent|subagent|LangChain Deep|discord_tools|project\.md" /Applications/Projects/hackathon/draftly-ai/context/PROJECT.md /Applications/Projects/hackathon/draftly-ai/context/AGENTS.md /Applications/Projects/hackathon/draftly-ai/context/WORKFLOW.md /Applications/Projects/hackathon/draftly-ai/context/TOOLS.md /Applications/Projects/hackathon/draftly-ai/context/EVALUATION.md /Applications/Projects/hackathon/draftly-ai/context/OBSERVABILITY.md /Applications/Projects/hackathon/draftly-ai/context/GOVERNANCE.md /Applications/Projects/hackathon/draftly-ai/context/decisions/
```
Expected: no matches.

- [ ] **Step 3: Confirm the workflow matches the real graph edges**

```bash
rg -n "ingest|memory_retrieve|research|synthesize|write_docs|ai_review|route_by_rubric|human_review|publish|collect_trace|reflect" /Applications/Projects/hackathon/draftly-ai/context/WORKFLOW.md | wc -l
```
Expected: ≥ 11 lines, and the node names exactly match `agent/src/agents/graph.py:141-173` (re-check with `sed -n '116,180p' agent/src/agents/graph.py` if in doubt).

- [ ] **Step 4: Confirm metric names match the real suite**

```bash
rg -n "TaskCompletionMetric|StepEfficiencyMetric|DocumentationCorrectness" /Applications/Projects/hackathon/draftly-ai/context/EVALUATION.md /Applications/Projects/hackathon/draftly-ai/context/AGENTS.md
```
Expected: matches, identical spelling to `agent/tests/evals/metrics.py`.

- [ ] **Step 5: Confirm no contradiction with the already-real context files**

```bash
rg -n "Deep Agent|subagent|discord_tools" /Applications/Projects/hackathon/draftly-ai/context/ADLC.md /Applications/Projects/hackathon/draftly-ai/context/ARCHITECTURE.md /Applications/Projects/hackathon/draftly-ai/context/MEMORY.md
```
Expected: existing real files may use "LangChain Deep Agents" phrasing — if so, they are **not** modified by this plan (out of scope) but any *new* files must not repeat it. If a contradiction with a new file is found, fix the **new** file, not the real one.

- [ ] **Step 6: Fix any drift, then commit**

If any check above failed, fix the offending new file, then:
```bash
git -C /Applications/Projects/hackathon/draftly-ai add context/
git -C /Applications/Projects/hackathon/draftly-ai commit -m "docs(context): fix knowledge-base consistency issues"
```
If all checks passed with no changes: nothing to commit.

### Task 15: Link the plans

**Files:**
- Modify: `docs/superpowers/plans/2026-08-05-deepeval-integration.md`

- [ ] **Step 1: Cross-reference in the DeepEval plan**

The old "Phase 5 — Context knowledge-base fills" section in `docs/superpowers/plans/2026-08-05-deepeval-integration.md` has been removed and replaced by a "### Context knowledge-base fills (parent repo) — DONE" subsection under "Phase 5 — Verification & handoff" (the DeepEval plan is now 13 tasks; its ex-Task 16 became Task 13). Verify that subsection reads:
> **Implemented via the standalone plan** `docs/superpowers/plans/2026-08-05-context-knowledge-base.md` (Tasks 2–13), which fully executed this phase: `context/{PROJECT,AGENTS,WORKFLOW,TOOLS,EVALUATION,OBSERVABILITY,GOVERNANCE}.md` filled and `context/decisions/001–004` ADRs created. Its Task 5 Step 1 corrects this phase's former `discord_tools.py` reference — that module does not exist; the real tools are `web_tools.py`, `slack_tools.py`, `github_tools.py`, `memory_tools.py`. Nothing to run here.

- [ ] **Step 2: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai add docs/superpowers/plans/2026-08-05-deepeval-integration.md
git -C /Applications/Projects/hackathon/draftly-ai commit -m "docs: link DeepEval integration plan to standalone context knowledge-base plan"
```

---

## Execution status & pivots (append during execution)

- **State at plan time (verified):** `AGENTS.md` 0 bytes; `PROJECT/WORKFLOW/TOOLS/EVALUATION/OBSERVABILITY/GOVERNANCE.md` stubs; `decisions/` absent. `discord_tools.py` does not exist (original DeepEval plan Task 13 Step 4 was wrong; corrected here in Task 5).
- **Anchors drifted during execution:** _fill in any file:line corrections here._

| Task | Status | Notes |
|------|--------|-------|
| 1 Research & fact table | | |
| 2 PROJECT.md | | |
| 3 AGENTS.md | | |
| 4 WORKFLOW.md | | |
| 5 TOOLS.md | | |
| 6 Commit P1 | | |
| 7 EVALUATION.md | | |
| 8 OBSERVABILITY.md | | |
| 9 GOVERNANCE.md | | |
| 10 Commit P2 | | |
| 11 ADR-001+002 | | |
| 12 ADR-003+004 | | |
| 13 Commit P3 | | |
| 14 Integrity check | | |
| 15 Link plans | | |

---

## Self-Review Notes

- **Plan coverage:** This plan extracts DeepEval-plan Phase 5 into a standalone executable plan. DeepEval Tasks 13→here Tasks 2–6 (PROJECT/AGENTS/WORKFLOW/TOOLS + commit), 14→here Tasks 7–10, 15→here Tasks 11–13. New tasks added: 1 (fact table — the missing "research pass"), 14 (cross-file integrity — the missing consistency gate), 15 (plan cross-link).
- **Corrections to the parent plan:** Task 5 Step 1 documents that `agent/src/agents/tools/discord_tools.py` does not exist and lists the real modules; ADR-001 is retitled away from "LangChain Deep Agents"/"subagents" to the real LangGraph StateGraph architecture.
- **Placeholders:** none. Every write task contains the full file content to produce (markdown is the "code"); every verification step has an exact command and expected output.
- **Type/name consistency:** node names (`research_node_hybrid`, `write_docs_node`, `synthesize_node`, `ai_review_node_hybrid`, `human_review_node`, `publish_node`, `reflect_node`), runners (`slack_runner.py`, `discord_runner.py`, `github_runner.py`, `resume.py`), metric names (`TaskCompletionMetric`, `StepEfficiencyMetric`, `DocumentationCorrectness`, threshold 0.5), trace symbols (`_wrap_node_with_tracing`, `NodeTrace`, `TraceCollector`, `collect_trace_node`), and state fields (`graph_thread_id`, `episode_id`, `reflection_id`, `human_decision`) match the real code anchors in Task 1 and are used identically across all write tasks.
- **Constraints honored:** UPPERCASE filenames kept; `@observe` never recommended (CallbackHandler used); real files (`ADLC/ARCHITECTURE/MEMORY/PRD/FEATURES/DESIGN/SCHEMA/LOOP_ENGINEERING/RULES/BRANCHING/GIT_SUBMODULES.md`) untouched; the `agent/` submodule is read-only in this plan.
- **Known risk:** the already-real context files (e.g. ARCHITECTURE.md, ADLC.md) may themselves contain "LangChain Deep Agents"/"subagent" phrasing from earlier authoring. Task 14 Step 5 explicitly forbids editing them here; if their phrasing conflicts with new files, that is a follow-up task outside this plan's scope.
