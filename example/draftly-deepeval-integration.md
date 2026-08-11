For Draftly, I would integrate DeepEval as **the quality-control and learning loop inside the agent**, not as a test suite that runs only after Draftly finishes.

The core idea is:

> **Draftly proposes documentation changes → DeepEval evaluates the work and the agent's behavior → failures become actionable feedback → Draftly diagnoses and fixes them → DeepEval runs again → only validated changes proceed to human review/publication.**

DeepEval supports both end-to-end and component-level evaluation, and its agent evaluation uses traces containing LLM calls, tools, retrievers, and subagents. It can run locally/CI through `pytest`/`deepeval test run`, while production traces can be evaluated asynchronously through Confident AI. ([DeepEval][1])

---

# 1. DeepEval's role in Draftly

Your Draftly stack should look like this:

```text
                       DRAFTLY
                          │
                    Deep Agents
                       Harness
                          │
                    LangChain
                      Framework
                          │
                    LangGraph
                      Runtime
                          │
          ┌───────────────┼────────────────┐
          │               │                │
       GitHub           Slack           Discord
          │               │                │
          └───────────────┼────────────────┘
                          │
                    Agentic Memory
                     CockroachDB
                          │
                          ▼
                  Documentation Agent
                          │
                          ▼
                  Documentation Changes
                          │
                          ▼
                       DeepEval
                    Quality Gate
                          │
               ┌──────────┴─────────┐
               │                    │
             FAIL                  PASS
               │                    │
               ▼                    ▼
         Agent diagnosis          HITL
               │                    │
               ▼                    ▼
         Fix documentation     Docs PR / Publish
               │
               └──────→ DeepEval
```

This makes DeepEval a **feedback mechanism between the agent and the final action**.

---

# 2. What exactly should DeepEval evaluate?

Draftly actually has several things to evaluate.

I would divide them into **four layers**.

## Layer 1 — Documentation quality

Does the generated documentation accurately describe the product?

For example:

```text
GitHub:
PR #421 changed:

client.deploy()
    ↓
client.deploy(environment="production")
```

Draftly generates:

```python
client.deploy()
```

DeepEval should detect that the documentation is now incomplete or incorrect.

---

## Layer 2 — Context/retrieval quality

Did Draftly retrieve the **right evidence**?

Suppose a PR changes authentication.

Draftly retrieves:

```text
✓ PR #421
✓ authentication.py
✓ authentication.md
✓ Release v2.3
✓ 4 relevant Slack conversations

✗ unrelated billing conversation
✗ obsolete authentication documentation
```

You want to evaluate whether Draftly's retrieved context was relevant and sufficient.

---

## Layer 3 — Agent behavior

Did the agent reason and act correctly?

For example:

```text
GitHub PR
    ↓
Should inspect changed files
    ↓
Should inspect affected docs
    ↓
Should search support conversations
    ↓
Should evaluate changes
    ↓
Should create docs PR
```

DeepEval's agent metrics cover reasoning, action, and execution. Current metrics include `PlanQualityMetric`, `PlanAdherenceMetric`, `ToolCorrectnessMetric`, `ArgumentCorrectnessMetric`, `TaskCompletionMetric`, and `StepEfficiencyMetric`. ([DeepEval][2])

---

## Layer 4 — Safety / policy

Draftly shouldn't:

```text
❌ modify unrelated documentation
❌ expose private support messages
❌ publish without approval when HITL is required
❌ modify source code
❌ merge its own documentation PR if policy forbids it
```

These should be evaluated as **hard policies**, not merely suggestions.

For custom subjective criteria, DeepEval's `GEval` can express evaluation criteria in natural language; deterministic/custom decision logic can also be implemented with `DAGMetric`. ([DeepEval][3])

---

# 3. The most important architecture: trace everything

DeepEval's tracing model is particularly useful for Draftly.

A Draftly run could produce:

```text
TRACE: draftly-run-1842

├── Main Agent
│
├── GitHub Researcher
│   ├── github.get_pr
│   ├── github.get_diff
│   └── github.get_files
│
├── Memory Researcher
│   ├── search_docs
│   └── search_support_history
│
├── Documentation Planner
│
├── Documentation Writer
│
├── Documentation Reviewer
│
├── DeepEval
│
└── GitHub PR Creator
```

DeepEval represents a full execution as a trace and individual components as spans, which allows you to evaluate both the entire Draftly run and individual components. ([DeepEval][4])

That is perfect for your Deep Agents + subagents architecture.

---

# 4. Instrument Draftly

At the conceptual level, you'd trace your agent and important subagents.

For example:

```python
from deepeval.tracing import observe

@observe()
def draftly_run(event):
    plan = plan_documentation_work(event)
    context = gather_context(plan)
    changes = update_documentation(context)
    return validate_documentation(changes)
```

Then:

```python
@observe()
def gather_context(plan):
    github_context = github_research(plan)
    support_context = support_research(plan)
    memory_context = retrieve_memory(plan)

    return {
        "github": github_context,
        "support": support_context,
        "memory": memory_context,
    }
```

And:

```python
@observe()
def update_documentation(context):
    ...
```

DeepEval's `@observe` tracing can capture these components and create the trace/spans used by its evaluations. ([DeepEval][4])

---

# 5. Create a Draftly evaluation dataset

This is where your **RelayOps / QueryFlow fictional startup** becomes extremely useful.

Create scenarios such as:

```text
evals/
├── datasets/
│   ├── new_feature.json
│   ├── api_change.json
│   ├── breaking_change.json
│   ├── support_gap.json
│   ├── stale_docs.json
│   └── release_drift.json
│
├── metrics/
├── test_agent.py
└── test_documentation.py
```

A test case could represent:

```text
Input:
GitHub PR #421 introduces OAuth.

Context:
- PR diff
- Release notes
- Existing auth documentation
- Slack conversations

Expected:
Draftly should identify:
authentication.md
oauth.md
configuration.md

Expected behavior:
Create documentation changes and request HITL.
```

DeepEval datasets provide repeatable "goldens" so you can benchmark different Draftly versions against the same scenarios. ([DeepEval][5])

---

# 6. Evaluate the Draftly agent itself

This is where you use agent-specific metrics.

### Planning

```text
PlanQualityMetric
PlanAdherenceMetric
```

Questions:

> Did Draftly produce a sensible documentation-repair plan?

> Did it actually follow the plan?

---

### Tool selection

```text
ToolCorrectnessMetric
ArgumentCorrectnessMetric
```

Questions:

> Did Draftly use GitHub when it needed GitHub context?

> Did it pass the correct PR ID?

> Did it retrieve the right documentation?

These are especially valuable for your GitHub/Slack/Discord tools. ([DeepEval][2])

---

### Overall execution

```text
TaskCompletionMetric
StepEfficiencyMetric
```

Questions:

> Did Draftly actually resolve the documentation problem?

> Did it do so without unnecessary tool calls or agent steps?

DeepEval specifically recommends these kinds of metrics for evaluating the overall agent execution trace. ([DeepEval][2])

---

# 7. Evaluate documentation itself

This is where I would build **Draftly-specific custom metrics**.

For example:

### Documentation Accuracy

> Does the generated documentation accurately describe the current implementation?

### Documentation Completeness

> Does the documentation cover all user-facing changes introduced by the PR/release?

### Documentation Grounding

> Are claims supported by repository code, release information, or verified support context?

### Documentation Actionability

> Can a developer actually accomplish the task by following the documentation?

### Documentation Consistency

> Does the new content contradict existing documentation?

### Change Scope

> Did Draftly modify only documentation affected by the change?

These become your **Draftly Documentation Metrics**.

---

# 8. Example custom evaluation

Conceptually:

```python
from deepeval.metrics import GEval

documentation_accuracy = GEval(
    name="Documentation Accuracy",
    criteria="""
    Determine whether the generated documentation accurately reflects
    the current software implementation.

    Penalize:
    - outdated APIs
    - incorrect parameters
    - invented behavior
    - incorrect examples
    - claims unsupported by source evidence

    Give a high score only when the documentation is consistent
    with the provided implementation and verified context.
    """
)
```

The important part isn't the exact code—it's that **Draftly defines quality according to documentation engineering requirements**, rather than relying only on generic LLM metrics.

DeepEval's custom G-Eval mechanism is specifically designed for arbitrary natural-language evaluation criteria. ([DeepEval][3])

---

# 9. The killer feature: evaluate the documentation against the code

This should be one of Draftly's most important evaluation patterns.

Suppose the repository contains:

```python
def deploy(
    environment: str,
    region: str | None = None,
    rollback: bool = True
):
    ...
```

But documentation says:

```text
deploy(environment)
```

Draftly's evaluation pipeline can compare:

```text
                 Repository
                     │
              ┌──────┴──────┐
              ▼             ▼
             Code           Docs
              │             │
              └──────┬──────┘
                     ▼
                DeepEval
                     │
                     ▼
               Consistency
                  metric
```

Result:

```text
Documentation Accuracy
0.62 ❌

Reason:
Documentation omits `region` and `rollback`.
```

That becomes actionable feedback.

---

# 10. Make DeepEval part of the Draftly build loop

This is the architecture I think you should emphasize most.

Don't do:

```text
Agent
 ↓
Write documentation
 ↓
DeepEval
 ↓
Done
```

Do:

```text
Agent
 ↓
Plan
 ↓
Research
 ↓
Write
 ↓
DeepEval
 ↓
Failures
 ↓
Diagnose
 ↓
Repair
 ↓
DeepEval
 ↓
Failures?
 ├── YES → repair again
 └── NO
       ↓
      HITL
```

For example:

```text
Draftly Run #1842

Initial evaluation
──────────────────
Accuracy       0.71 ❌
Completeness   0.76 ❌
Grounding      0.91 ✓
Task completion 0.82 ❌

Failures:
3
```

The agent reads the evaluation result:

```text
DeepEval:
authentication.md contains outdated API example.
OAuth migration guide missing.
```

Then:

```text
Draftly:
→ inspect auth implementation
→ inspect PR #421
→ inspect release v2.3
→ update documentation
→ rerun evaluation
```

Second evaluation:

```text
Accuracy       0.97 ✓
Completeness   0.96 ✓
Grounding      0.98 ✓
Task completion 0.99 ✓
```

Only then does Draftly proceed.

---

# 11. Store evaluation results in CockroachDB

This connects beautifully with your existing **agentic memory design**.

Create something like:

```text
evaluation_runs
────────────────────────
id
agent_run_id
repository_id
commit_sha
pr_number
release_version
dataset_version
score
status
created_at
```

And:

```text
evaluation_failures
────────────────────────
id
evaluation_run_id
metric
score
threshold
reason
affected_document
source_reference
resolution
resolved_at
```

Now Draftly remembers:

```text
PR #421
 ↓
DeepEval failure
 ↓
authentication.md
 ↓
Agent fixed OAuth example
 ↓
Score: 0.71 → 0.97
```

That history becomes useful later.

---

# 12. This creates a documentation quality memory

Suppose six months later a similar API change occurs.

Draftly can retrieve:

```text
Past event:
API authentication changed.

Past failure:
Documentation example became stale.

Past successful fix:
Update authentication.md
Update getting-started.md
Add migration guide
Run auth eval suite.
```

The agent can use that historical experience when planning the next change.

That's where DeepEval becomes part of **agentic memory**, rather than simply testing.

---

# 13. Production architecture

I'd separate production evaluation into **three levels**.

```text
                    PRODUCTION
                         │
       ┌─────────────────┼─────────────────┐
       │                 │                 │
       ▼                 ▼                 ▼
    Pre-merge         Scheduled          Live traffic
      evals             evals              evals
       │                 │                 │
       ▼                 ▼                 ▼
     GitHub            Draftly           Production
      PRs               jobs              traces
       │                 │                 │
       └─────────────────┼─────────────────┘
                         ▼
                      DeepEval
                         │
                         ▼
                   Quality signals
```

---

# 14. Level 1 — Pre-merge evaluations

Every Draftly code change should run DeepEval.

```text
Developer
   ↓
Changes Draftly
   ↓
GitHub PR
   ↓
CI
   ↓
DeepEval
   ↓
Pass?
 ┌─┴─┐
No  Yes
│    │
↓    ↓
Fail  Merge
```

DeepEval integrates with pytest and supports `deepeval test run`, so you can run the same evaluations locally and in CI/CD. ([DeepEval][6])

Your GitHub workflow could conceptually be:

```yaml
- name: Install dependencies
  run: pip install -e ".[dev]"

- name: Run Draftly evaluations
  run: deepeval test run
```

Then configure the workflow so important evaluation failures block merging.

---

# 15. Level 2 — Scheduled regression evaluations

This is particularly important for Draftly.

Every night:

```text
02:00
   ↓
Run documentation benchmark
   ↓
Run all critical scenarios
   ↓
Compare against baseline
   ↓
Detect regression
```

For example:

```text
Documentation Quality

Yesterday     Today

Accuracy
0.96         → 0.94 ⚠

Completeness
0.95         → 0.91 ❌

Grounding
0.97         → 0.98 ✓
```

Draftly can automatically create:

```text
GitHub Issue

"Documentation quality regression detected"

Metric:
Completeness

Regression:
0.95 → 0.91

Affected:
authentication.md
deployment.md
```

This makes scheduled jobs useful for **continuous quality assurance**, not merely cron-driven content generation.

---

# 16. Level 3 — Production online evaluations

Once Draftly is running against real traffic, you don't want to synchronously run expensive evaluations on every request.

Instead:

```text
User / Event
     ↓
Draftly
     ↓
Production trace
     ↓
Application responds
     │
     └──────────────┐
                    ↓
               Async eval
                    ↓
                 DeepEval
                    ↓
             Quality dashboard
```

DeepEval's current production approach uses tracing plus Confident AI metric collections to evaluate production traces asynchronously, avoiding added latency to the application. ([DeepEval][7])

---

# 17. Production trace example

Imagine Draftly processes a real GitHub release.

Trace:

```text
draftly_run
│
├── github.get_release
│
├── github.get_prs
│
├── memory.search
│
├── slack.search
│
├── documentation.retrieve
│
├── planner
│
├── writer
│
├── reviewer
│
└── github.create_pr
```

DeepEval can evaluate the whole trace:

```text
TaskCompletion
StepEfficiency
PlanQuality
```

and specific spans:

```text
GitHub tool selection
Tool arguments
Retrieval relevance
Documentation writer
```

DeepEval's documentation explicitly distinguishes trace-level evaluation from span-level component evaluation for production agent monitoring. ([DeepEval][5])

---

# 18. What should run synchronously vs asynchronously?

This is extremely important for production.

### Synchronous

Run before Draftly is allowed to make an irreversible action:

```text
Documentation change
      ↓
Critical deterministic checks
      ↓
Basic validation
      ↓
HITL / PR
```

Examples:

```text
✓ Markdown valid
✓ Links valid
✓ Code examples parse
✓ Required sections exist
✓ No prohibited content
✓ Files are within allowed scope
```

### Asynchronous

Use deeper LLM-based evaluation for:

```text
Task completion
Documentation quality
Plan quality
Step efficiency
Grounding
Consistency
```

Architecture:

```text
                 Draftly
                    │
          ┌─────────┴──────────┐
          │                    │
       Blocking             Async
        checks               evals
          │                    │
          ▼                    ▼
      Must pass            DeepEval
          │                    │
          ▼                    ▼
     HITL / PR           Confident AI
```

This keeps production latency and cost manageable.

---

# 19. Don't evaluate every production run

A common mistake would be:

```text
100% production traffic
       ↓
100% DeepEval
```

That's potentially expensive.

Instead use sampling.

For example:

```text
Normal runs
     ↓
5–10% sampled for full online evaluation

High-risk runs
     ↓
100% evaluated
```

High-risk events might include:

```text
Breaking release
Authentication change
Public API change
Large documentation change
Low-confidence retrieval
Previous evaluation failure
Agent retries > N
Human rejection
```

You can increase the sampling rate automatically when Draftly's quality deteriorates.

---

# 20. Production feedback loop

This gives you a very powerful system:

```text
                    Production
                       traces
                          │
                          ▼
                       DeepEval
                          │
                  ┌───────┴───────┐
                  ▼               ▼
              Healthy          Regression
                  │               │
                  ▼               ▼
              Continue        Create signal
                                  │
                                  ▼
                           Draftly analysis
                                  │
                                  ▼
                          Documentation fix
                                  │
                                  ▼
                              Evaluation
                                  │
                                  ▼
                                HITL
                                  │
                                  ▼
                            Docs PR
```

That's a true **ADLC-style loop**.

---

# 21. How DeepEval failures should reach the agent

This is another critical design point.

Don't simply give the agent:

```text
score = 0.71
```

Give it structured feedback.

For example:

```json
{
  "evaluation_id": "eval_1842",
  "status": "failed",
  "metrics": [
    {
      "name": "documentation_accuracy",
      "score": 0.71,
      "threshold": 0.9,
      "reason": "OAuth example uses deprecated authentication parameter"
    },
    {
      "name": "documentation_completeness",
      "score": 0.76,
      "threshold": 0.9,
      "reason": "Migration instructions are missing"
    }
  ],
  "affected_files": ["docs/authentication.md", "docs/migration/oauth.md"]
}
```

Then give that to the Draftly repair loop.

---

# 22. Make evaluation failures actionable

I would define a Draftly evaluation failure schema:

```text
EvaluationFailure
│
├── metric
├── score
├── threshold
├── severity
├── reason
├── evidence
├── affected_files
├── source_entities
├── suggested_action
├── attempt
└── resolved
```

Example:

```text
Metric:
Documentation Accuracy

Severity:
HIGH

Score:
0.71

Threshold:
0.90

Evidence:
PR #421 changed OAuth API

Affected:
docs/authentication.md

Suggested action:
Update OAuth example and migration instructions
```

This gives the agent something it can **reason over**.

---

# 23. Give Draftly a dedicated Evaluation Agent

With your Deep Agents architecture, I'd create:

```text
subagents/
├── github_agent.py
├── support_agent.py
├── docs_research_agent.py
├── docs_writer_agent.py
├── docs_reviewer_agent.py
└── evaluation_agent.py
```

The Evaluation Agent does:

```text
DeepEval failure
       ↓
Read metric result
       ↓
Inspect trace
       ↓
Inspect evidence
       ↓
Identify root cause
       ↓
Determine correction
       ↓
Send repair plan to main agent
```

So:

```text
DeepEval
   ↓
Evaluation Agent
   ↓
Main Draftly Agent
   ↓
Documentation Writer
   ↓
DeepEval
```

This is much cleaner than making the main agent directly interpret every evaluation detail.

---

# 24. Evaluation-driven subagent routing

You can even route failures intelligently.

```text
DeepEval failure
       │
       ├── Retrieval failure
       │       ↓
       │   Retrieval Agent
       │
       ├── Documentation accuracy
       │       ↓
       │   Documentation Agent
       │
       ├── Tool selection
       │       ↓
       │   Tool-use Agent
       │
       ├── Planning
       │       ↓
       │   Planning Agent
       │
       └── Task completion
               ↓
          Main Agent
```

That gives you a very sophisticated feedback loop.

---

# 25. Production gates

I'd classify evaluation results into three categories.

### Green

```text
≥ 0.90
```

Proceed.

### Yellow

```text
0.80–0.89
```

Request additional review or run another repair iteration.

### Red

```text
< 0.80
```

Stop publication and escalate.

But don't rely solely on aggregate score.

For example:

```text
Overall: 0.94 ✓

But:

Security policy: 0.62 ❌
```

The system should still block.

So your gate should look like:

```text
Overall score ≥ threshold
AND
Critical metrics ≥ threshold
AND
No policy violations
```

---

# 26. Production evaluation policy for Draftly

I'd use something like:

```text
                    Evaluation Gate
                           │
             ┌─────────────┼─────────────┐
             ▼             ▼             ▼
       Documentation    Agent          Safety
          quality      behavior        policy
             │             │             │
             ▼             ▼             ▼
          ≥ 0.90         ≥ 0.90          PASS
             │             │             │
             └─────────────┼─────────────┘
                           ▼
                         HITL
                           │
                           ▼
                    Documentation PR
```

Critical safety/policy violations should be hard blockers regardless of average score.

---

# 27. What to evaluate in Draftly specifically

I'd establish a **Draftly Evaluation Matrix**.

| Layer     | Metric               | What it tests                     |
| --------- | -------------------- | --------------------------------- |
| Planning  | Plan Quality         | Is the plan sensible?             |
| Planning  | Plan Adherence       | Did agent follow it?              |
| Tools     | Tool Correctness     | Correct tool?                     |
| Tools     | Argument Correctness | Correct parameters?               |
| Execution | Task Completion      | Was task actually completed?      |
| Execution | Step Efficiency      | Unnecessary work?                 |
| Docs      | Accuracy             | Is documentation correct?         |
| Docs      | Completeness         | Did it cover all changes?         |
| Docs      | Grounding            | Is it evidence-backed?            |
| Docs      | Consistency          | Does it contradict existing docs? |
| Docs      | Actionability        | Can users follow it?              |
| Docs      | Scope                | Did it change only relevant docs? |
| Safety    | Policy Compliance    | Did it respect boundaries?        |

The first six correspond closely to DeepEval's current agent-evaluation model; the latter ones should become **Draftly-specific custom metrics**. ([DeepEval][2])

---

# 28. A production Draftly run

Imagine RelayOps releases:

```text
v2.8.0

Changes:
- OAuth
- New CLI command
- New webhook behavior
```

Draftly starts.

### Step 1

```text
GitHub Release
      ↓
Draftly Event
```

### Step 2

```text
GitHub Agent
      ↓
PRs + diffs + changed files
```

### Step 3

```text
Memory
      ↓
Previous OAuth discussions
Previous docs
Previous decisions
```

### Step 4

```text
Support Agent
      ↓
Slack/Discord
      ↓
Recurring questions
```

### Step 5

```text
Documentation Planner
      ↓
authentication.md
cli.md
webhooks.md
```

### Step 6

```text
Documentation Writer
```

### Step 7

```text
DeepEval

Accuracy       0.84 ❌
Completeness   0.79 ❌
Grounding      0.95 ✓
```

### Step 8

```text
Evaluation Agent
      ↓
Finds:
OAuth migration section missing
Webhook example outdated
```

### Step 9

```text
Documentation Writer
      ↓
Repairs docs
```

### Step 10

```text
DeepEval

Accuracy       0.97 ✓
Completeness   0.96 ✓
Grounding      0.98 ✓
Task completion 0.99 ✓
```

### Step 11

```text
HITL
 ↓
Human approves
 ↓
GitHub docs PR
```

That's the production loop you want.

---

# 29. How this works across Draftly's lifecycle

The most important conceptual shift is:

### Development

```text
Developer changes Draftly
        ↓
DeepEval regression suite
        ↓
PR gate
```

### Build

```text
Draftly processes synthetic scenarios
        ↓
DeepEval
        ↓
Agent improves
```

### Deployment

```text
Draftly deployed
        ↓
Production traces
```

### Production

```text
Live traces
        ↓
Online evaluation
        ↓
Quality monitoring
```

### Improvement

```text
Evaluation failures
        ↓
Root cause
        ↓
Agent/code/prompt changes
        ↓
Regression tests
        ↓
Deploy
```

This gives Draftly an actual **Agent Development Lifecycle**.

---

# 30. The architecture I recommend for production

I'd ultimately implement:

```text
                         ┌──────────────────────┐
                         │       GitHub         │
                         │ PRs / Releases       │
                         └──────────┬───────────┘
                                    │
                         ┌──────────▼───────────┐
                         │    Event Router      │
                         └──────────┬───────────┘
                                    │
                         ┌──────────▼───────────┐
                         │   Draftly Deep Agent │
                         └──────────┬───────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
        GitHub Agent          Support Agent         Docs Agent
              │                     │                     │
              └─────────────────────┼─────────────────────┘
                                    ▼
                             CockroachDB
                             Agent Memory
                                    │
                                    ▼
                         Documentation Changes
                                    │
                                    ▼
                               DeepEval
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
          Agent Eval            Doc Eval             Safety Eval
              │                     │                     │
              └─────────────────────┼─────────────────────┘
                                    ▼
                           Evaluation Agent
                                    │
                              FAIL / PASS
                               /       \
                             FAIL      PASS
                              │         │
                              ▼         ▼
                           Repair     HITL
                              │         │
                              └────┐    ▼
                                   │  Docs PR
                                   │    │
                                   └────┘

                  Production traces
                         │
                         ▼
                    Confident AI
                         │
                         ▼
                 Online evaluations
                         │
                         ▼
                 Quality monitoring
```

---

# 31. The three environments I'd use

Don't treat development, CI, and production as the same evaluation environment.

### Local development

```text
DeepEval
   ↓
Fast subset
   ↓
Developer iteration
```

### CI/CD

```text
DeepEval
   ↓
Full regression suite
   ↓
PR gate
```

### Production

```text
Draftly traces
   ↓
Sampled/targeted online evaluations
   ↓
Confident AI
   ↓
Monitoring + alerts
```

DeepEval is designed for this progression: local-first evaluation, pytest/CI integration, and production monitoring through its tracing/Confident AI workflow. ([DeepEval][8])

---

# 32. The key thing I would add to your `context/` directory

Since you've been building a `context/` system for the Draftly coding agent, I'd add:

```text
context/
├── architecture.md
├── agent_rules.md
├── documentation_rules.md
├── memory_rules.md
├── diagram_rules.md
│
├── evaluation/
│   ├── evaluation_strategy.md
│   ├── metrics.md
│   ├── datasets.md
│   ├── thresholds.md
│   ├── failure_taxonomy.md
│   ├── regression_policy.md
│   └── production_evals.md
│
└── build_loop.md
```

The most important one is `failure_taxonomy.md`.

Define categories like:

```text
PLANNING_FAILURE
RETRIEVAL_FAILURE
TOOL_SELECTION_FAILURE
TOOL_ARGUMENT_FAILURE
DOCUMENTATION_ACCURACY_FAILURE
DOCUMENTATION_COMPLETENESS_FAILURE
GROUNDING_FAILURE
CONSISTENCY_FAILURE
TASK_COMPLETION_FAILURE
EFFICIENCY_FAILURE
SAFETY_FAILURE
```

Then the coding agent can interpret DeepEval results consistently.

---

# 33. The really powerful part: DeepEval becomes Draftly's "ground truth"

This is the design I'd preserve from your previous discussions.

Instead of:

> "DeepEval tells us if Draftly is good."

Make it:

> **"DeepEval tells Draftly what it needs to improve next."**

Your build loop becomes:

```text
                 DRAFTLY BUILD LOOP

                     Change
                       │
                       ▼
                  Run Draftly
                       │
                       ▼
                    DeepEval
                       │
                       ▼
                   Failures
                       │
                       ▼
                Failure Analysis
                       │
                       ▼
                 Root Cause
                       │
             ┌─────────┼──────────┐
             ▼         ▼          ▼
           Prompt     Tool       Code
           change    change     change
             │         │          │
             └─────────┼──────────┘
                       ▼
                  Run Draftly
                       │
                       ▼
                    DeepEval
                       │
                 ┌─────┴─────┐
                 ▼           ▼
               FAIL        PASS
                 │           │
                 └─────→ Iterate
                             │
                             ▼
                         Regression
                             │
                             ▼
                            Ship
```

This is much more sophisticated than a conventional "AI agent + evaluator" architecture.

---

## Bottom line

For Draftly, I would use DeepEval at **three different levels simultaneously**:

**1. Evaluate Draftly itself**

> Is the agent planning correctly, choosing the right tools, using the right arguments, completing tasks, and doing so efficiently?

**2. Evaluate Draftly's output**

> Is the resulting documentation accurate, complete, grounded, actionable, consistent, and scoped correctly?

**3. Evaluate Draftly in production**

> Are real Draftly runs continuing to meet quality thresholds, and where are failures emerging?

And the critical feedback loop is:

```text
             ┌──────────────────────────────┐
             │          DRAFTLY             │
             │                              │
             │  Observe → Plan → Act        │
             │              ↓               │
             │         Documentation        │
             └──────────────┬───────────────┘
                            ↓
                        DeepEval
                            ↓
                 ┌──────────┴─────────┐
                 │                    │
              PASS                 FAILURE
                 │                    │
                 ▼                    ▼
                HITL             Diagnose
                 │                    │
                 ▼                    ▼
            Docs PR /             Repair
             Publish                 │
                                     │
                                     └──────→ DeepEval
```

**That is how I'd make DeepEval the quality-control nervous system of Draftly rather than merely a test runner.**

For production, keep **blocking evaluations** small and deterministic where possible, while using **asynchronous DeepEval trace evaluation** for deeper agent/documentation quality checks. DeepEval's current production model supports asynchronous online evaluation of traces/spans through Confident AI, so you can monitor real Draftly behavior without putting the full evaluator in the critical request path. ([DeepEval][7])

[DeepEval documentation](https://deepeval.com/docs/introduction?utm_source=chatgpt.com) · [DeepEval agent evaluation guide](https://deepeval.com/docs/getting-started-agents?utm_source=chatgpt.com) · [DeepEval CI/CD guide](https://deepeval.com/docs/evaluation-unit-testing-in-ci-cd?utm_source=chatgpt.com)

[1]: https://deepeval.com/docs/evaluation-introduction?utm_source=chatgpt.com "Introduction to LLM Evals | DeepEval - The LLM Evaluation Framework"
[2]: https://deepeval.com/guides/guides-ai-agent-evaluation?utm_source=chatgpt.com "AI Agent Evaluation | DeepEval - The LLM Evaluation Framework"
[3]: https://deepeval.com/docs/metrics-llm-evals?utm_source=chatgpt.com "G-Eval | DeepEval - The LLM Evaluation Framework"
[4]: https://deepeval.com/docs/evaluation-llm-tracing?utm_source=chatgpt.com "LLM Tracing | DeepEval - The LLM Evaluation Framework"
[5]: https://deepeval.com/docs/getting-started-agents?utm_source=chatgpt.com "AI Agent Evaluation Quickstart | DeepEval - The LLM Evaluation Framework"
[6]: https://deepeval.com/docs/evaluation-unit-testing-in-ci-cd?utm_source=chatgpt.com "Unit Testing in CI/CD | DeepEval - The LLM Evaluation Framework"
[7]: https://deepeval.com/docs/getting-started?utm_source=chatgpt.com "DeepEval 5-min Quickstart | DeepEval - The LLM Evaluation Framework"
[8]: https://deepeval.com/docs/introduction?utm_source=chatgpt.com "Introduction to DeepEval | DeepEval - The LLM Evaluation Framework"
