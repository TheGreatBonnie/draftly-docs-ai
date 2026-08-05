# Draftly Agent Development Lifecycle (ADLC)

## Purpose

Draftly follows the Agent Development Lifecycle (ADLC) to continuously improve agent reliability through a cycle of Build, Test, Deploy, and Monitor.

Unlike traditional deterministic software, Draftly is non-deterministic. It receives unbounded natural-language support conversations and relies on LLM reasoning, retrieval, tools, graph nodes, and generated content. Therefore, pre-deployment testing cannot guarantee correct behavior for every possible production scenario.

Draftly treats production behavior as a source of learning.

The lifecycle is:

**Build → Test → Deploy → Monitor → Learn → Build**

Governance spans the entire lifecycle.

---

## ADLC Principles

1. Agent behavior must be observable through tracing.
2. Agent changes must be evaluated before deployment.
3. Production behavior must be continuously monitored.
4. Production failures must become evaluation cases and regression tests.
5. Agent improvements must be measured against previous versions.
6. Human feedback is a first-class source of evaluation data.
7. Governance, security, permissions, and human approval apply throughout the lifecycle.
8. The goal is continuous improvement rather than one-time validation.

---

## DeepEval Ground Truth

DeepEval is the ground-truth evaluation system for Draftly's agent development
feedback loop (see context/decisions/003-deepeval-ground-truth.md).

DeepEval is not merely a final validation step: the coding agent uses DeepEval
results — metric scores, reason strings, and traces — to determine which
application behavior should be improved next.

The standard evaluation command is:

```bash
deepeval test run tests/evals/test_draftly.py
```

Operational detail, thresholds, the iteration record format, and the framework
integration live in context/EVALUATION.md.

---

# 1. Build

The Build stage defines and improves Draftly's behavior.

## Components affected during Build

- Agent instructions
- System prompts
- Node prompts
- Model configuration
- Tool definitions
- Tool permissions
- Retrieval strategy
- Context assembly
- Persistent memory
- Knowledge sources
- Documentation generation rules
- Review policies
- Human-in-the-loop policies
- Support response rules

## Draftly Context

Draftly may use context from:

- Slack conversations
- Discord conversations
- GitHub issues
- Existing documentation
- Documentation history
- Previous agent runs
- Persistent agent memory
- Human reviewer feedback

## Build Observability

Tracing must be enabled during development.

A trace should make it possible to inspect:

```text
User/support input
        ↓
Context retrieval
        ↓
Agent reasoning
        ↓
Node execution
        ↓
Tool calls
        ↓
Tool results
        ↓
Generated documentation
        ↓
Review
        ↓
Final response/action
```

Every meaningful agent change should be traceable and attributable to a specific version or experiment.

---

# 2. Test

The Test stage determines whether Draftly behaves correctly before changes are deployed.

Testing should combine deterministic tests, evaluation datasets, automated evaluators, experiments, and human review.

## Evaluation Dataset

Evaluation examples should represent realistic Draftly tasks, including:

- Support question → documentation
- GitHub issue → documentation update
- Repeated support issue → FAQ/tutorial
- Technical question → support response
- Ambiguous question → clarification
- Conflicting sources → source prioritization
- Outdated documentation → correction
- Missing information → appropriate escalation

## Evaluation Criteria

Draftly should be evaluated for:

- Factual correctness
- Documentation completeness
- Documentation relevance
- Retrieval quality
- Source quality
- Source attribution
- Hallucination resistance
- Instruction following
- Tool-use correctness
- Node coordination
- Support response quality
- Human-review acceptance

## Regression Testing

Every meaningful production failure should be converted into a regression test.

The process is:

```text
Production failure
        ↓
Trace investigation
        ↓
Root-cause analysis
        ↓
Create evaluation example
        ↓
Add to regression dataset
        ↓
Implement fix
        ↓
Run evaluation
        ↓
Compare against baseline
```

A fix is not complete until the original failure is covered by an automated or human-verified evaluation case.

## Inspect

After running the evaluation suite, the coding agent inspects:

- Metric scores (per-metric and per-case).
- Pass/fail results against thresholds.
- Reason strings for failing test cases.
- Failing test cases.
- Relevant spans and traces.

---

## Agent Iteration Loop

DeepEval drives the coding agent's improvement loop within the Build and Test
stages. Each round is limited to the smallest appropriate application change.

### Diagnose

The coding agent must determine:

1. What behavior failed?
2. Which metric detected it?
3. Which test case exposed it?
4. Which span or component contributed to the failure?
5. What is the likely root cause?
6. What is the smallest application change likely to fix it?

### Modify

The coding agent should modify the application rather than the evaluation
whenever the evaluation correctly represents intended behavior.

Preferred changes are small and scoped.

### Verify

After modifying the application:

1. Re-run the same evaluation suite.
2. Compare before and after scores.
3. Confirm the target metric improved.
4. Confirm other important metrics did not regress.

### Prohibited Optimization

The coding agent must not:

- Lower thresholds to make tests pass.
- Delete failing goldens.
- Disable metrics because they expose failures.
- Modify expected behavior solely to improve scores.
- Remove regression cases without justification.

### Iteration & Completion

The default iteration count is five rounds unless otherwise specified.

An iteration is successful when the intended failure improves without causing
unacceptable regressions. The goal is not to achieve perfect scores by
manipulating evaluation — the goal is to improve Draftly's actual behavior.

The round format, thresholds, and the iteration record are defined in
context/EVALUATION.md and context/decisions/003-deepeval-ground-truth.md.

---

# 3. Deploy

The Deploy stage moves a tested Draftly version into real-world usage.

Before deployment:

1. Run the current evaluation dataset.
2. Compare results against the previous baseline.
3. Check for regressions.
4. Verify tool permissions.
5. Verify governance policies.
6. Verify human-in-the-loop requirements.
7. Confirm tracing is enabled.
8. Deploy the new version.

Deployment environments may include:

```text
Development
    ↓
Evaluation
    ↓
Staging
    ↓
Production
```

Production deployments must retain observability so that agent behavior can be inspected after release.

---

# 4. Monitor

Monitoring observes how Draftly behaves with real production traffic.

## Agent Quality Metrics

Monitor:

- Documentation correctness
- Documentation completeness
- Retrieval relevance
- Response quality
- Hallucination rate
- Source quality
- Tool-call correctness
- Human-review acceptance rate
- Human-review rejection rate

## Execution Metrics

Monitor:

- Failed agent runs
- Failed tool calls
- Node failures
- Excessive agent iterations
- Latency
- Token usage
- Resource usage
- Unexpected tool behavior

## Product Metrics

Monitor:

- Documentation drafts generated
- Documentation updates generated
- Documentation approvals
- Documentation rejections
- Support questions resolved
- Support questions escalated
- Frequently recurring support problems

## Production Observability

Production traces should make it possible to answer:

- What did the user ask?
- What context did Draftly retrieve?
- What sources were used?
- Which tools were called?
- Which nodes executed?
- What did the tools return?
- What documentation was generated?
- Why did Draftly make the decision?
- Was a human involved?
- What was the final result?

---

# 5. Production Feedback Loop

Production monitoring is not the end of the lifecycle.

Production failures, human feedback, and unexpected behavior must feed back into development.

```text
Build
  ↓
Test
  ↓
Deploy
  ↓
Monitor
  ↓
Production behavior
  ↓
Identify failure/opportunity
  ↓
Inspect trace
  ↓
Determine root cause
  ↓
Create evaluation case
  ↓
Add regression test
  ↓
Improve agent
  ↓
Test
  ↓
Deploy
  ↺
```

## Example

Suppose Draftly generates incorrect OAuth documentation.

### 1. Production failure

Draftly generates documentation using outdated information.

### 2. Trace investigation

The trace shows that Draftly retrieved an old GitHub issue instead of the current documentation.

### 3. Root cause

The retrieval strategy incorrectly ranked the outdated source higher.

### 4. Fix

Improve source ranking and retrieval logic.

### 5. Evaluation

Add the failure scenario to the evaluation dataset.

### 6. Regression

Verify that the current authoritative source is selected over the outdated source.

### 7. Deployment

Deploy the improved retrieval behavior.

### 8. Monitoring

Monitor subsequent production traces to verify that the problem is actually reduced.

The production failure has therefore become a permanent improvement to Draftly's test suite.

---

# 6. Governance

Governance applies across Build, Test, Deploy, and Monitor.

## Data Governance

Draftly must control how support conversations, GitHub issues, documentation, and other sources are accessed, stored, retrieved, and used.

## Tool Governance

Graph nodes must only have access to the tools required for their responsibilities.

## Human-in-the-Loop Governance

High-impact actions should require human review where appropriate.

For example:

```text
Draft documentation
       ↓
Human review
       ↓
Approved?
   ↙       ↘
 YES        NO
 ↓          ↓
Publish    Revise
```

## Publishing Governance

Draftly should distinguish between:

- Generating a draft
- Updating a draft
- Requesting review
- Publishing documentation

Generating content does not automatically grant permission to publish it.

## Auditability

Important agent actions should be traceable so that reviewers can determine:

- What happened
- Which context was used
- Which tools were called
- Which node performed the action
- Which version was deployed
- What human decisions occurred

---

# ADLC Success Criteria

Draftly's ADLC is successful when:

- Agent behavior is observable.
- Agent changes can be evaluated before deployment.
- Production behavior is continuously monitored.
- Human feedback is captured.
- Production failures become regression tests.
- Agent quality improves over successive versions.
- Critical failures become increasingly difficult to reproduce.
- High-impact actions remain governed and auditable.

The ultimate goal is not to create an agent that never fails.

The goal is to create an agent that **learns systematically from failures and becomes more reliable with every lifecycle iteration**.
