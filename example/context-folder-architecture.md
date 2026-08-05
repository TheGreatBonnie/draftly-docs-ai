Absolutely. Given your **Draftly + LangChain Deep Agents/subagents + CockroachDB memory + DeepEval ADLC** architecture, I’d make `context/` a **machine-readable engineering knowledge base** rather than generic documentation.

Below is a coherent sample for every file, designed so the coding agent can use these files as context while implementing and improving Draftly.

I recommend this structure:

```text
context/
├── project.md
├── architecture.md
├── agents.md
├── workflow.md
├── tools.md
├── memory.md
├── adlc.md
├── evaluation.md
├── observability.md
├── governance.md
└── decisions/
    ├── 001-deep-agents.md
    ├── 002-cockroachdb-memory.md
    ├── 003-deepeval-ground-truth.md
    └── 004-human-in-the-loop.md
```

The key relationship is:

```text
                    context/
                       │
          ┌────────────┴────────────┐
          │                         │
     System Context           Reliability Context
          │                         │
          ↓                         ↓
  project / architecture      ADLC / evaluation
  agents / workflow           observability
  tools / memory              governance
          │                         │
          └────────────┬────────────┘
                       ↓
                 Draftly Agent
                       │
                       ↓
                  DeepEval
                       │
             ┌─────────┴─────────┐
             ↓                   ↓
          Metrics              Traces
             │                   │
             └─────────┬─────────┘
                       ↓
                 Failure reason
                       ↓
                  Code change
                       ↓
                    Re-run
```

---

# 1. `context/project.md`

This should be the **highest-level identity document**.

```markdown
# Draftly Project Context

## Project Name

Draftly

## Project Type

Autonomous documentation engineering platform.

## Purpose

Draftly transforms conversations and technical issues from developer
support channels into production-ready documentation.

Draftly continuously learns from support interactions, documentation,
agent evaluations, and human feedback to improve the quality of generated
documentation and support responses.

## Problem

Technical teams repeatedly answer the same questions across Slack,
Discord, GitHub issues, and other developer support channels.

Important technical knowledge becomes fragmented across:

- Support conversations
- GitHub issues
- Existing documentation
- Previous incident discussions
- Human responses
- Agent-generated documentation

Draftly turns this fragmented support knowledge into structured,
reviewable, and continuously improving documentation.

## Primary Data Sources

Draftly may ingest:

- Slack
- Discord
- GitHub issues
- Existing documentation
- Documentation repositories
- Historical support conversations
- Human reviewer feedback
- Previous agent runs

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

Convert developer support knowledge into accurate, useful,
reviewable, and continuously improving documentation.

## Agent Philosophy

Draftly is not expected to be perfect before deployment.

Draftly follows an Agent Development Lifecycle (ADLC):

Build → Test → Deploy → Monitor → Learn → Build

DeepEval is the ground-truth evaluation system for the agent development
feedback loop.

## Non-Goals

Draftly should not:

- Publish high-impact documentation without required approval.
- Treat generated content as authoritative without verification.
- Modify evaluation thresholds merely to make tests pass.
- Delete failing evaluation cases to hide regressions.
- Treat production deployment as the end of development.

## Core Technology Direction

Draftly uses:

- LangChain Deep Agents
- Specialized subagents
- DeepEval
- CockroachDB
- Vector search
- Persistent agent memory
- Human-in-the-loop review
- Production tracing and evaluation

## Reliability Principle

Every meaningful production failure should become a candidate
evaluation case or regression test.

The system should become more reliable through repeated ADLC cycles.
```

---

# 2. `context/architecture.md`

This explains **how the system is built**.

````markdown
# Draftly Architecture Context

## Architectural Model

Draftly is an agentic documentation engineering system composed of:

- Ingestion
- Context and retrieval
- Deep Agent orchestration
- Specialized subagents
- Tool layer
- Persistent memory
- Evaluation
- Observability
- Human-in-the-loop governance
- Publishing

## High-Level Architecture

```text
Slack ───────┐
Discord ─────┼──→ Ingestion
GitHub ──────┘
                    │
                    ↓
             Context Assembly
                    │
                    ↓
             Draftly Deep Agent
                    │
          ┌─────────┼──────────┐
          ↓         ↓          ↓
     Researcher   Writer    Reviewer
          │         │          │
          └─────────┼──────────┘
                    ↓
                 Tools
                    │
          ┌─────────┼─────────┐
          ↓         ↓         ↓
       Search     GitHub   Documentation
                    │
                    ↓
             CockroachDB Memory
                    │
                    ↓
                 DeepEval
                    │
              ┌─────┴─────┐
              ↓           ↓
           Metrics      Traces
              │           │
              └─────┬─────┘
                    ↓
             ADLC Feedback
                    │
                    ↓
               Agent Changes
```
````

## Agent Architecture

Draftly uses a primary Deep Agent that coordinates specialized
subagents.

The main agent should delegate specialized tasks rather than performing
every operation itself.

## Subagents

Primary subagents:

- Researcher
- Documentation Writer
- Reviewer
- Support Responder

Additional specialized agents may be introduced when a clear
responsibility boundary exists.

## Memory Architecture

CockroachDB is the persistent memory layer.

Memory may include:

- Support knowledge
- Documentation knowledge
- Historical issues
- Previous agent runs
- Evaluation cases
- Human feedback
- Approved knowledge

## Evaluation Architecture

DeepEval is integrated into the agent execution layer.

If Draftly uses a supported framework, the native DeepEval framework
integration must be preferred over manual tracing.

For LangChain-based execution, use the DeepEval LangChain integration.

Do not add `@observe` to code paths already instrumented by the
framework integration.

Manual instrumentation is only appropriate when:

- No supported framework integration exists.
- The code is plain Python.
- Manual tracing is explicitly required.

## Evaluation Flow

```text
Agent Run
   ↓
Framework Integration
   ↓
DeepEval Trace
   ↓
Metrics
   ↓
Scores + Reasons
   ↓
Failure Diagnosis
   ↓
Application Change
```

## Architectural Principle

The architecture must allow agent behavior to be:

1. Observable.
2. Evaluated.
3. Diagnosed.
4. Changed.
5. Re-evaluated.

````

---

# 3. `context/agents.md`

This should define the **agent topology and responsibilities**.

```markdown
# Draftly Agent Context

## Agent Architecture

Draftly uses a primary Deep Agent with specialized subagents.

The primary agent is responsible for understanding the task,
maintaining overall context, deciding when delegation is required,
and coordinating the execution of the workflow.

Specialized subagents perform focused tasks.

## Main Agent

### Responsibility

The main Draftly agent coordinates documentation engineering tasks.

It should:

- Understand incoming support problems.
- Determine whether documentation work is required.
- Assemble relevant context.
- Delegate specialized work.
- Maintain task state.
- Review subagent results.
- Request human approval when required.
- Produce the final action.

The main agent should not perform specialized work when delegation
provides a clearer responsibility boundary.

---

## Researcher

### Purpose

Find authoritative information needed to understand a technical issue.

### Responsibilities

- Search existing documentation.
- Search GitHub issues.
- Search support conversations.
- Identify authoritative sources.
- Detect conflicting information.
- Identify outdated information.
- Produce research context for downstream agents.

### Must Not

- Publish documentation.
- Send final support responses.
- Modify evaluation criteria.

### Evaluation Focus

- Retrieval relevance.
- Source quality.
- Research completeness.
- Source attribution.
- Context accuracy.

---

## Documentation Writer

### Purpose

Generate production-quality documentation from verified research.

### Responsibilities

- Transform research into documentation.
- Follow project documentation standards.
- Preserve technical accuracy.
- Include relevant examples.
- Avoid unsupported claims.
- Clearly identify missing information.

### Must Not

- Invent unsupported technical behavior.
- Override authoritative sources.
- Publish directly unless explicitly authorized.

### Evaluation Focus

- Correctness.
- Completeness.
- Relevance.
- Clarity.
- Instruction following.
- Hallucination resistance.

---

## Reviewer

### Purpose

Evaluate generated documentation before publication.

### Responsibilities

- Check factual accuracy.
- Check completeness.
- Compare claims against sources.
- Identify unsupported statements.
- Identify missing steps.
- Determine whether human review is required.

### Evaluation Focus

- Review correctness.
- Error detection.
- Source consistency.
- Documentation quality.

---

## Support Responder

### Purpose

Respond to developer support questions using verified knowledge.

### Responsibilities

- Understand the user's issue.
- Retrieve authoritative context.
- Use approved documentation.
- Provide concise and technically accurate responses.
- Escalate when confidence is insufficient.

### Must Not

- Present speculation as fact.
- Invent solutions.
- Bypass required human approval.

### Evaluation Focus

- Answer correctness.
- Relevance.
- Faithfulness.
- Resolution quality.

---

## Agent Delegation Principle

Delegation should be used when a task requires specialized reasoning,
context, or tool access.

Every subagent should have a clearly defined responsibility.

Avoid unnecessary subagent calls because they increase:

- Latency.
- Cost.
- Failure surface.
- Context complexity.

## Agent Evaluation

Agent behavior must be evaluated through DeepEval.

Evaluation should consider both:

- End-to-end agent behavior.
- Individual agent/subagent spans.
````

---

# 4. `context/workflow.md`

This describes **how a task flows through Draftly**.

````markdown
# Draftly Workflow Context

## Primary Workflow

Draftly converts support conversations into documentation through the
following conceptual workflow:

```text
Support Signal
      ↓
Ingestion
      ↓
Problem Detection
      ↓
Context Retrieval
      ↓
Research
      ↓
Documentation Generation
      ↓
Review
      ↓
Human Approval
      ↓
Publication
      ↓
Support Response
      ↓
Memory + Evaluation
```
````

## Step 1: Ingestion

Draftly receives information from:

- Slack
- Discord
- GitHub
- Documentation repositories

The system should normalize incoming data into a common internal
representation.

## Step 2: Problem Detection

The agent determines:

- What problem is being discussed?
- Is it a recurring issue?
- Does existing documentation answer it?
- Is documentation missing or outdated?
- Is additional research required?

## Step 3: Context Retrieval

Draftly retrieves:

- Relevant support conversations.
- Existing documentation.
- GitHub issues.
- Historical knowledge.
- Persistent memory.
- Relevant source material.

Retrieval should be scoped to the task.

Avoid unnecessarily injecting unrelated context into the agent.

## Step 4: Research

The Researcher subagent identifies authoritative information and
resolves conflicts between sources.

## Step 5: Documentation Generation

The Documentation Writer creates a draft based on verified research.

## Step 6: Review

The Reviewer evaluates:

- Correctness.
- Completeness.
- Source consistency.
- Documentation quality.

## Step 7: Human Approval

Human approval is required for actions designated as high impact.

Examples:

- Publishing new documentation.
- Major documentation changes.
- Sensitive support responses.

## Step 8: Publication

Only approved content may be published.

## Step 9: Support Response

After knowledge has been verified, Draftly may use the approved knowledge
to respond to relevant support questions.

## Step 10: Memory

Useful information should be persisted in CockroachDB for future runs.

## Step 11: Evaluation

Agent runs are evaluated using DeepEval.

Evaluation failures feed back into the ADLC loop.

## Workflow Principle

The workflow is conceptual rather than a rigid deterministic graph.

The Deep Agent may decide how to accomplish a task while respecting:

- Agent responsibilities.
- Tool permissions.
- Governance rules.
- Evaluation requirements.
- Completion conditions.

````

---

# 5. `context/tools.md`

This defines **what the agent can do**.

```markdown
# Draftly Tools Context

## Tool Philosophy

Tools provide Draftly with controlled access to external systems.

Tools should have:

- Clear responsibilities.
- Explicit inputs.
- Predictable outputs.
- Permission boundaries.
- Error handling.
- Observable execution.

## GitHub Tools

### Search Issues

Purpose:
Find relevant technical issues.

Inputs:

- Query
- Repository
- Optional labels

Outputs:

- Matching issues
- Titles
- Descriptions
- Metadata

### Read Issue

Purpose:
Retrieve full issue context.

### Documentation PR

Purpose:
Create or update documentation changes.

Permission:
Human approval may be required before merge.

---

## Slack Tools

### Search Conversations

Purpose:
Find relevant developer support discussions.

### Read Thread

Purpose:
Retrieve complete conversation context.

### Reply

Purpose:
Respond to a support thread.

Permission:
Only permitted when the response satisfies the applicable
governance policy.

---

## Discord Tools

### Search Messages

Find relevant support conversations.

### Read Conversation

Retrieve surrounding context.

### Reply

Respond to a support conversation.

---

## Documentation Tools

### Search Documentation

Find existing documentation.

### Read Documentation

Retrieve complete documentation context.

### Create Draft

Create a documentation draft without publishing.

### Update Documentation

Modify documentation subject to governance rules.

---

## Memory Tools

### Store Memory

Persist useful information.

### Retrieve Memory

Retrieve relevant historical knowledge.

### Semantic Search

Search memory using vector similarity.

---

## Tool Evaluation

Tool usage should be evaluated when tool behavior materially affects
agent outcomes.

Important evaluation dimensions:

- Correct tool selection.
- Correct tool arguments.
- Correct sequencing.
- Correct interpretation of results.
- Appropriate failure handling.

DeepEval traces should be used to inspect tool-call spans when diagnosing
tool-related failures.

## Tool Safety

Agents must not use tools outside their permissions.

Publishing and external communication tools should have stricter
permissions than read-only research tools.
````

---

# 6. `context/memory.md`

This one is especially important for your CockroachDB architecture.

````markdown
# Draftly Memory Context

## Purpose

Draftly uses persistent memory to retain useful knowledge across
agent runs.

CockroachDB is the persistent memory layer.

## Memory Categories

### Support Memory

Stores useful knowledge extracted from support interactions.

Examples:

- Recurring questions.
- Known problems.
- Known solutions.
- Product/version context.

### Documentation Memory

Stores:

- Documentation knowledge.
- Documentation versions.
- Previous generated drafts.
- Approved documentation.
- Documentation changes.

### Issue Memory

Stores useful GitHub issue context.

### Agent Run Memory

Stores relevant information about previous agent executions.

Examples:

- Task.
- Context retrieved.
- Actions taken.
- Result.
- Important failures.

### Evaluation Memory

Stores useful evaluation knowledge.

Examples:

- Failing cases.
- Regression cases.
- Historical scores.
- Root causes.
- Successful fixes.

### Human Feedback Memory

Stores reviewer feedback that can improve future agent behavior.

## Memory Lifecycle

```text
Agent Run
    ↓
Useful Knowledge
    ↓
Validation
    ↓
Persist
    ↓
CockroachDB
    ↓
Future Retrieval
```
````

## Memory Quality

Not every agent observation should become long-term memory.

Persist information when it is:

- Reusable.
- Relevant beyond the current task.
- Reliable.
- Actionable.
- Supported by authoritative evidence.

Avoid storing transient reasoning that has no future value.

## Memory and Evaluation

Evaluation failures may generate useful persistent knowledge.

Example:

```text
DeepEval Failure
      ↓
Root Cause
      ↓
Validated Knowledge
      ↓
Memory
```

However, evaluation failures must not automatically become authoritative
knowledge without validation.

## Retrieval Principle

Memory should be retrieved selectively.

The agent should not load all historical memory for every task.

Retrieval should prioritize:

- Semantic relevance.
- Recency.
- Authority.
- Product/version compatibility.
- Task relevance.

````

---

# 7. `context/adlc.md`

This is the **lifecycle policy**.

```markdown
# Draftly Agent Development Lifecycle

## Purpose

Draftly follows the Agent Development Lifecycle (ADLC):

Build → Test → Deploy → Monitor → Learn → Build

The lifecycle exists because agent behavior is non-deterministic and
production behavior cannot be completely predicted through pre-release
testing.

## DeepEval Ground Truth

DeepEval is the ground-truth evaluation system for Draftly's agent
development feedback loop.

DeepEval is not merely a final validation step.

The coding agent must use DeepEval results to determine what application
behavior should be improved next.

## Build

Build includes changes to:

- Prompts.
- Agent instructions.
- Subagent behavior.
- Retrieval.
- Context assembly.
- Tool wiring.
- Parsers.
- Memory retrieval.
- Application logic.

Tracing must remain available during development.

## Test

The coding agent runs the DeepEval suite.

The agent must inspect:

- Metric scores.
- Pass/fail results.
- Reason strings.
- Failing test cases.
- Relevant spans.
- Relevant traces.

## Diagnose

The coding agent must determine:

1. What behavior failed?
2. Which metric detected it?
3. Which test case exposed it?
4. Which span or component contributed to the failure?
5. What is the likely root cause?
6. What is the smallest application change likely to fix it?

## Modify

The coding agent should modify the application rather than the
evaluation whenever the evaluation correctly represents intended
behavior.

Preferred changes are small and scoped.

## Verify

After modifying the application:

1. Re-run the same evaluation suite.
2. Compare before and after scores.
3. Confirm the target metric improved.
4. Confirm other important metrics did not regress.

## Production Feedback

Production failures should become:

- New evaluation cases.
- Regression tests.
- Investigation records.
- Potential memory entries after validation.

## Prohibited Optimization

The coding agent must not:

- Lower thresholds to make tests pass.
- Delete failing goldens.
- Modify expected behavior solely to match incorrect agent behavior.
- Disable metrics because they expose failures.
- Remove regression cases without justification.

## Iteration

Default iteration count is five rounds unless otherwise specified.

Each round follows:

```text
Run Eval
   ↓
Read Scores
   ↓
Read Reasons
   ↓
Inspect Traces
   ↓
Diagnose
   ↓
Change Application
   ↓
Run Eval Again
   ↓
Compare
````

## Completion

An iteration is successful when the intended failure improves without
causing unacceptable regressions.

The goal is not to achieve perfect scores by manipulating evaluation.

The goal is to improve Draftly's actual behavior.

````

---

# 8. `context/evaluation.md`

This is the most important DeepEval-specific file.

```markdown
# Draftly Evaluation Context

## Purpose

DeepEval is Draftly's primary agent-quality evaluation framework.

Evaluation is part of the development loop rather than a final
validation step.

## Evaluation Architecture

```text
Draftly Agent
      ↓
DeepEval Framework Integration
      ↓
Trace
      ↓
Test Case
      ↓
Metrics
      ↓
Score + Reason
      ↓
Diagnosis
      ↓
Application Change
      ↓
Re-evaluation
````

## Framework Integration

Before adding manual tracing, inspect:

- pyproject.toml
- requirements.txt
- Python imports

Determine which supported agent framework Draftly uses.

If Draftly uses LangChain, use the DeepEval LangChain integration.

Do not add `@observe` to code paths already instrumented by the
framework integration.

Manual `@observe` is only permitted when:

- No suitable framework integration exists.
- The code is plain Python.
- Manual tracing is explicitly required.

## Evaluation Cases

Evaluation cases should represent meaningful Draftly behavior.

Examples:

- Generate accurate documentation.
- Retrieve authoritative information.
- Answer technical questions.
- Detect insufficient context.
- Avoid hallucinating technical details.
- Correctly use tools.
- Handle conflicting sources.
- Respect documentation scope.
- Escalate when confidence is insufficient.

## Dataset

The evaluation dataset should contain realistic examples derived from:

- Representative support questions.
- Existing documentation.
- Historical failures.
- Human review feedback.
- Production failures.
- Regression cases.

## Goldens

Goldens represent expected behavior.

A golden should not encode superficial wording preferences unless wording
is genuinely part of the product requirement.

Goldens should focus on:

- Correctness.
- Relevance.
- Completeness.
- Faithfulness.
- Expected actions.

## Metrics

Metrics should be selected based on the behavior being evaluated.

Potential categories:

### Answer Quality

- Correctness.
- Relevance.
- Completeness.

### RAG Quality

- Contextual relevance.
- Contextual completeness.
- Faithfulness.

### Agent Quality

- Task completion.
- Tool correctness.
- Reasoning quality.
- Workflow correctness.

### Documentation Quality

- Technical accuracy.
- Completeness.
- Source consistency.
- Instruction following.

## Thresholds

Thresholds represent minimum acceptable behavior.

Thresholds must not be lowered simply to make an evaluation pass.

A threshold change requires explicit justification and should be treated
as an evaluation policy change.

## Failure Analysis

When an evaluation fails, inspect:

1. Test case.
2. Metric.
3. Score.
4. Reason.
5. Trace.
6. Relevant span.
7. Input context.
8. Retrieved context.
9. Tool calls.
10. Final output.

## Root Cause Categories

Classify failures where possible:

- Prompt issue.
- Context assembly issue.
- Retrieval issue.
- Memory issue.
- Tool issue.
- Agent delegation issue.
- Subagent issue.
- Model issue.
- Parser issue.
- Governance issue.
- Evaluation issue.

## Regression Policy

Every confirmed production failure should be evaluated for inclusion
in the regression dataset.

## Evaluation Rule

The agent must improve application behavior rather than manipulate
evaluation criteria.

## Evaluation Command

The standard evaluation command is:

```bash
deepeval test run tests/evals/test_<app>.py
```

The exact test path should match the repository.

## Iteration Record

Each iteration should record:

- Round number.
- Failure.
- Metric.
- Previous score.
- Root cause.
- Application change.
- New score.
- Regression status.

Example:

```text
Round: 2

Failure:
Researcher retrieved outdated OAuth documentation.

Metric:
Contextual Relevancy

Before:
0.58

Root Cause:
Retrieval was not scoped to the current product version.

Change:
Added version-aware retrieval filtering.

After:
0.87

Regression:
No significant regressions detected.
```

````

---

# 9. `context/observability.md`

This explains how traces are used as **diagnostic evidence**.

```markdown
# Draftly Observability Context

## Purpose

Observability allows Draftly developers and coding agents to understand
why an agent produced a particular result.

Observability is an input to the ADLC feedback loop.

## Trace Structure

A Draftly trace may contain:

```text
Agent Run
│
├── Main Agent
│   ├── LLM
│   ├── Researcher
│   │   ├── LLM
│   │   ├── Retriever
│   │   └── Tool
│   │
│   ├── Documentation Writer
│   │   └── LLM
│   │
│   └── Reviewer
│       └── LLM
│
└── Final Response
````

## Trace Evidence

When diagnosing failures, inspect:

- User input.
- Context provided to the agent.
- Retrieved documents.
- Retrieved memory.
- Agent decisions.
- Subagent calls.
- Tool calls.
- Tool arguments.
- Tool results.
- LLM inputs.
- LLM outputs.
- Final result.
- Evaluation scores.

## Observability and DeepEval

DeepEval traces should be used as evidence when determining why an
evaluation failed.

The coding agent should not rely solely on the final output.

Example:

```text
Metric:
Faithfulness = 0.42

Trace:
Researcher retrieved outdated documentation.

Writer received outdated context.

Writer generated an internally consistent but incorrect answer.

Root Cause:
Retrieval/context problem rather than writing problem.
```

## Failure Diagnosis Principle

Always locate the earliest incorrect decision in the trace.

Do not automatically modify the final response generator when the
actual failure occurred upstream.

## Production Monitoring

Monitor:

- Failed runs.
- Metric degradation.
- Tool failures.
- Retrieval failures.
- Latency.
- Token usage.
- Cost.
- Human rejection rate.
- Documentation quality.
- Support resolution quality.

## Production → Evaluation

When monitoring identifies meaningful failures:

```text
Production Trace
      ↓
Failure
      ↓
Root Cause
      ↓
Evaluation Case
      ↓
Regression Test
```

## Observability Principle

Every important agent decision should be explainable through trace
evidence.

````

---

# 10. `context/governance.md`

This defines boundaries around the autonomous agent.

```markdown
# Draftly Governance Context

## Purpose

Governance defines what Draftly may do autonomously and which actions
require human approval.

Governance applies throughout the ADLC.

## Tool Permissions

Tools should be categorized as:

### Read-only

Examples:

- Search GitHub.
- Read GitHub issue.
- Search Slack.
- Search Discord.
- Search documentation.
- Retrieve memory.

These generally have lower risk.

### Write

Examples:

- Create documentation draft.
- Modify documentation.
- Create GitHub PR.
- Send support response.

These require stricter controls.

### High-impact

Examples:

- Publish documentation.
- Merge changes.
- Send sensitive external communication.
- Modify authoritative knowledge.

These may require human approval.

## Human-in-the-Loop

Human review should be used when:

- The action has significant external impact.
- The agent has insufficient confidence.
- Sources conflict.
- Documentation affects critical behavior.
- Governance policy requires approval.

## Publishing Rule

Draftly must distinguish between:

```text
Generate
   ↓
Review
   ↓
Approve
   ↓
Publish
````

Generation does not imply publication authority.

## Support Response Rule

Draftly may automatically respond only when the response:

- Uses authoritative information.
- Satisfies confidence requirements.
- Does not violate governance policy.
- Does not require human approval.

## Auditability

Important actions should be traceable.

Audit records should make it possible to determine:

- Agent version.
- Agent/subagent.
- Input.
- Context.
- Tools used.
- Result.
- Human approval.
- Publication status.

## Evaluation Governance

Evaluation integrity must be protected.

The coding agent must not manipulate evaluation criteria to achieve
better scores.

Evaluation changes require explicit justification.

## Data Governance

Draftly must limit access to support conversations and other sources
according to applicable permissions.

Sensitive or unnecessary data should not be included in agent context.

## Governance Principle

Autonomy must be proportional to confidence and impact.

The higher the impact of an action, the stronger the required
verification and approval.

````

---

# 11. `context/decisions/001-deep-agents.md`

This is your first architecture decision record.

```markdown
# ADR-001: Use LangChain Deep Agents and Subagents

## Status

Accepted

## Context

Draftly requires an agent architecture capable of handling complex
documentation engineering tasks.

Tasks may involve:

- Research.
- Retrieval.
- Tool use.
- Documentation generation.
- Review.
- Human approval.
- Persistent memory.

A single monolithic agent would create excessive responsibility and
context complexity.

## Decision

Draftly uses LangChain Deep Agents as the primary agent architecture
with specialized subagents.

## Responsibilities

The primary agent coordinates tasks.

Specialized subagents perform focused responsibilities such as:

- Research.
- Documentation writing.
- Review.
- Support response.

## Rationale

Deep Agents provide:

- Delegation.
- Structured agent execution.
- Tool use.
- Context management.
- Specialized subagent workflows.

## Consequences

Positive:

- Clear responsibility boundaries.
- Better specialization.
- Easier evaluation.
- Easier debugging.
- Reduced context overload.

Negative:

- More complex execution traces.
- More tool and agent interactions.
- Increased latency and cost.
- More complex evaluation.

## Evaluation Impact

DeepEval must evaluate both:

1. End-to-end behavior.
2. Relevant agent/subagent spans.

## Related Context

- context/agents.md
- context/workflow.md
- context/evaluation.md
- context/observability.md
````

---

# 12. `context/decisions/002-cockroachdb-memory.md`

```markdown
# ADR-002: Use CockroachDB as Persistent Agent Memory

## Status

Accepted

## Context

Draftly requires persistent memory across independent agent executions.

The system needs to retain useful:

- Support knowledge.
- Documentation knowledge.
- Issue context.
- Evaluation history.
- Human feedback.
- Agent run information.

## Decision

CockroachDB is used as the persistent memory layer.

## Memory Requirements

The memory system should support:

- Durable persistence.
- Structured records.
- Semantic retrieval.
- Historical context.
- Metadata filtering.
- Version-aware retrieval.

## Memory Principle

Memory should be treated as a knowledge system rather than a raw log.

Only validated and reusable knowledge should become long-term memory.

## Evaluation Relationship

DeepEval failures may identify knowledge gaps or retrieval failures.

Validated failure patterns may become:

- Evaluation cases.
- Regression tests.
- Knowledge entries.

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

---

# 13. `context/decisions/003-deepeval-ground-truth.md`

This is the decision that captures your new requirement.

````markdown
# ADR-003: Use DeepEval as the Agent Development Ground Truth

## Status

Accepted

## Context

Traditional testing cannot exhaustively validate Draftly because agent
inputs and outputs are non-deterministic.

A final validation step is insufficient for continuously improving
agent behavior.

## Decision

DeepEval is the ground-truth evaluation system for Draftly's agent
development feedback loop.

DeepEval is integrated into the Build stage rather than being treated
as a final validation step.

## Development Loop

```text
Build
 ↓
DeepEval
 ↓
Inspect Metrics
 ↓
Inspect Reasons
 ↓
Inspect Traces
 ↓
Identify Root Cause
 ↓
Modify Application
 ↓
DeepEval
```
````

## Coding Agent Responsibility

The coding agent must:

1. Run the evaluation suite.
2. Read metric scores.
3. Read reason strings.
4. Identify failing test cases.
5. Inspect relevant traces/spans.
6. Identify the likely root cause.
7. Make the smallest appropriate application change.
8. Re-run evaluations.
9. Confirm improvement.
10. Confirm no unacceptable regressions.

## Prohibited Behavior

The coding agent must not:

- Lower thresholds to hide failures.
- Delete failing goldens.
- Disable metrics.
- Modify expected behavior solely to improve scores.
- Remove regression tests without justification.

## Framework Integration

The coding agent must detect the application's framework before
adding tracing.

If a supported DeepEval framework integration exists, it must be used.

Manual `@observe` instrumentation is a fallback only.

## Consequences

DeepEval becomes part of Draftly's engineering feedback loop.

Evaluation failures become actionable engineering signals.

Production failures can become permanent regression tests.

````

---

# 14. `context/decisions/004-human-in-the-loop.md`

```markdown
# ADR-004: Human-in-the-Loop for High-Impact Actions

## Status

Accepted

## Context

Draftly is autonomous but generated documentation and support responses
can have external impact.

Fully autonomous publication creates unnecessary risk.

## Decision

Draftly uses human-in-the-loop approval for high-impact actions.

## Approval Flow

```text
Agent
 ↓
Generate
 ↓
Review
 ↓
Human Approval
 ↓
Publish
````

## Human Review Should Focus On

- Factual accuracy.
- Source authority.
- Completeness.
- Product/version correctness.
- Potential impact.
- Policy compliance.

## Feedback

Human feedback should be captured as an input to future evaluation.

Examples:

- Incorrect source.
- Missing information.
- Incorrect technical assumption.
- Poor documentation structure.
- Unsupported claim.

## Evaluation Relationship

Human feedback may create new:

- Goldens.
- Evaluation cases.
- Regression tests.
- Agent instructions.

## Consequences

Positive:

- Safer autonomous operation.
- Better quality control.
- Human feedback becomes learning data.

Negative:

- Slower publication.
- Additional operational overhead.

````

---

# 15. The resulting repository

With these files, your Draftly project could eventually look like:

```text
draftly/
│
├── app/
│   ├── agents/
│   ├── tools/
│   ├── memory/
│   └── ...
│
├── context/
│   ├── project.md
│   ├── architecture.md
│   ├── agents.md
│   ├── workflow.md
│   ├── tools.md
│   ├── memory.md
│   │
│   ├── adlc.md
│   ├── evaluation.md
│   ├── observability.md
│   ├── governance.md
│   │
│   └── decisions/
│       ├── 001-deep-agents.md
│       ├── 002-cockroachdb-memory.md
│       ├── 003-deepeval-ground-truth.md
│       └── 004-human-in-the-loop.md
│
├── tests/
│   └── evals/
│       ├── test_draftly.py
│       ├── datasets/
│       ├── metrics/
│       └── fixtures/
│
└── ...
````

## The most important separation

I would keep this distinction very strict:

```text
context/
       │
       │ "What should the agent know?"
       ↓
Draftly Self-Model
```

versus:

```text
tests/evals/
       │
       │ "What evidence proves it?"
       ↓
DeepEval Ground Truth
```

And then:

```text
                    context/
                       │
                       ↓
                  Draftly Agent
                       │
                       ↓
                 tests/evals/
                       │
                       ↓
                    DeepEval
                       │
              ┌────────┴────────┐
              ↓                 ↓
           Metrics            Traces
              │                 │
              └────────┬────────┘
                       ↓
                 Failure reason
                       ↓
                 Coding Agent
                       ↓
                 Code change
                       ↓
                    DeepEval
                       ↺
```

That gives you a very strong architecture for the **ADLC Build Loop**: `context/` tells the coding agent **what Draftly is supposed to be**, while DeepEval tells it **how the current implementation is actually behaving**. The coding agent then uses those two sources together to decide what to change.

For the actual implementation, I'd follow DeepEval's framework-integration-first approach: since Draftly is built around LangChain Deep Agents, use the native [DeepEval LangChain integration](https://www.deepeval.com/integrations/frameworks/langchain) rather than adding `@observe` manually. The [DeepEval Vibe Coding workflow](https://www.deepeval.com/docs/vibe-coding) is also the right conceptual model for the coding agent's iterative loop.
