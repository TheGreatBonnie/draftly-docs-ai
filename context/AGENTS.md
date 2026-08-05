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
