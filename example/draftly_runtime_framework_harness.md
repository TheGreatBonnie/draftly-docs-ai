I reviewed the LangChain conceptual overview you linked, along with the current LangGraph, LangChain, and Deep Agents documentation. The key takeaway is that **Draftly should not be thought of as choosing between LangChain, LangGraph, and Deep Agents as mutually exclusive alternatives**. They occupy different layers of the agent stack. ([Docs by LangChain][1])

For Draftly, my recommendation is:

> **Use Deep Agents as the primary agent harness, LangGraph as the underlying runtime, LangChain as the model/tool abstraction layer, and CockroachDB + DeepEval + GitHub/Slack/Discord integrations as Draftly's surrounding infrastructure.**

---

# 1. First: Framework vs Runtime vs Harness

LangChain's conceptual model is essentially:

```text
┌──────────────────────────────────────────────┐
│                 AGENT HARNESS                │
│                 Deep Agents                  │
│                                              │
│ Planning • Subagents • Files • Context       │
├──────────────────────────────────────────────┤
│                 AGENT FRAMEWORK              │
│                  LangChain                   │
│                                              │
│ Models • Tools • Middleware • Agent loops    │
├──────────────────────────────────────────────┤
│                  AGENT RUNTIME               │
│                  LangGraph                   │
│                                              │
│ Durable execution • State • HITL • Streaming │
├──────────────────────────────────────────────┤
│              YOUR INFRASTRUCTURE             │
│                                              │
│ CockroachDB • GitHub • Slack • Discord       │
│ DeepEval • Scheduler • Docs repository       │
└──────────────────────────────────────────────┘
```

This distinction is important because **Draftly needs capabilities from all three layers**.

LangChain describes frameworks as providing abstractions and integrations, runtimes as providing production execution capabilities such as persistence, durable execution and HITL, and harnesses as opinionated systems that add planning, subagents, filesystem tools and context management. ([Docs by LangChain][1])

---

# 2. LangChain — the framework

LangChain is the **agent framework**.

It provides abstractions around:

- Models
- Tools
- Agent loops
- Middleware
- Structured content
- Model/provider integrations

LangChain recommends using it when you want to quickly build agents, standardize how agents interact with models/tools, and retain flexibility. ([Docs by LangChain][1])

For Draftly, LangChain is useful for things like:

```text
LLM providers
     │
     ▼
LangChain
     │
     ├── GitHub tools
     ├── Slack tools
     ├── Discord tools
     ├── Search tools
     ├── Database tools
     ├── DeepEval integration
     └── Custom Draftly tools
```

But I **wouldn't build Draftly directly as a plain LangChain agent**.

Why?

Because Draftly is much more complex than a simple:

```text
User → Agent → Tool → Answer
```

It needs long-running, multi-step, autonomous work.

---

# 3. LangGraph — the runtime

LangGraph is the **runtime/orchestration layer**.

The documentation describes it as a low-level orchestration framework/runtime for long-running, stateful agents. It provides capabilities including durable execution, persistence, streaming, and human-in-the-loop control. ([Docs by LangChain][1])

That maps extremely well to Draftly.

For example:

```text
Draftly receives GitHub PR
          ↓
Analyze PR
          ↓
Retrieve memory
          ↓
Determine documentation impact
          ↓
Research
          ↓
Write docs
          ↓
Run DeepEval
          ↓
Failures?
      /       \
    yes        no
     ↓          ↓
Fix docs     HITL
     ↓          ↓
DeepEval     Approval
     ↓          ↓
    └──────────┘
          ↓
Create PR
```

That's a **stateful workflow**.

And you need the ability to pause it:

```text
Agent
  ↓
Generate documentation
  ↓
DeepEval
  ↓
HITL approval
  ↓
⏸ PAUSE
  ↓
Human reviews
  ↓
▶ RESUME
  ↓
Publish
```

That's exactly the sort of runtime problem LangGraph is designed to solve. ([Docs by LangChain][2])

---

# 4. Deep Agents — the harness

This is where I think Draftly should be built.

The Deep Agents SDK is an **agent harness** built for complex, long-running, multi-step agents. It adds capabilities such as:

- Planning
- Task decomposition
- Subagents
- Filesystem/context management
- Context compression
- Shell execution
- Long-term memory support
- Specialized tools

It itself runs on LangGraph. ([Docs by LangChain][3])

That is almost exactly what Draftly needs.

---

# 5. Why Deep Agents fits Draftly better than plain LangChain

Consider a Draftly task:

> "The latest GitHub release introduced OAuth. Determine what documentation needs to change, investigate recent support conversations, update the affected documentation, run evaluations, fix failures, and prepare a PR for human review."

That's not one tool call.

It's a complex task:

```text
                    Main Draftly Agent
                           │
                    Create plan
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
         ▼                 ▼                 ▼
    GitHub Agent      Support Agent      Docs Agent
         │                 │                 │
       PRs             Slack/Discord       Existing
     Releases          conversations       documentation
       Issues                                │
         │                 │                 │
         └─────────────────┼─────────────────┘
                           ▼
                  Documentation Planner
                           │
                           ▼
                  Documentation Writer
                           │
                           ▼
                    DeepEval Agent
                           │
                       Failures?
                      /        \
                    yes         no
                     │           │
                     ▼           ▼
                Fix Agent      HITL
                     │           │
                     └─────┬─────┘
                           ▼
                    GitHub PR Agent
```

Deep Agents' built-in planning and subagent capabilities are specifically designed for this kind of decomposition. ([Docs by LangChain][3])

---

# 6. The important distinction: Deep Agents does NOT replace LangGraph

This is where your previous Draftly architecture becomes clearer.

Don't think:

```text
Deep Agents OR LangGraph
```

Think:

```text
Deep Agents
     │
     ▼
LangGraph
     │
     ▼
Execution infrastructure
```

The current documentation explicitly describes Deep Agents as being built on LangGraph and adding planning, filesystem/context management, subagent spawning, and related capabilities. ([Docs by LangChain][3])

So your stack becomes:

```text
                    DRAFTLY
                       │
              ┌────────┴────────┐
              │  Deep Agents    │
              │    Harness      │
              └────────┬────────┘
                       │
              ┌────────┴────────┐
              │    LangChain    │
              │    Framework    │
              └────────┬────────┘
                       │
              ┌────────┴────────┐
              │    LangGraph    │
              │     Runtime     │
              └─────────────────┘
```

---

# 7. How Draftly should use each layer

I'd define the responsibilities very explicitly.

| Layer               | Draftly responsibility                                   |
| ------------------- | -------------------------------------------------------- |
| **Deep Agents**     | Reasoning, planning, delegation, context engineering     |
| **LangChain**       | Models, tools, middleware, integrations                  |
| **LangGraph**       | Durable stateful execution, HITL, persistence, streaming |
| **CockroachDB**     | Long-term product/documentation memory                   |
| **DeepEval**        | Agent/documentation quality feedback loop                |
| **GitHub**          | Code/PR/release source of truth                          |
| **Slack/Discord**   | User/support source of truth                             |
| **Scheduler**       | Proactive triggers                                       |
| **Docs repository** | Documentation source of truth                            |

This separation is important because you don't want the agent itself becoming responsible for everything.

---

# 8. The Draftly architecture I'd recommend

Given everything we've designed so far, I'd evolve your architecture into:

```text
                          DRAFTLY
                             │
                 ┌───────────┴────────────┐
                 │    Deep Agent          │
                 │      Harness           │
                 │                        │
                 │ Planner                │
                 │ Context Engineering    │
                 │ Subagents              │
                 │ Skills                 │
                 └───────────┬────────────┘
                             │
                    LangChain Framework
                             │
                 ┌───────────┴────────────┐
                 │                        │
              Models                    Tools
                 │                        │
       ┌─────────┼─────────┐      ┌───────┼────────┐
       ▼         ▼         ▼      ▼       ▼        ▼
    OpenAI   Anthropic   Gemini GitHub  Slack   Discord

                             │
                             ▼
                     LangGraph Runtime
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
          Durable          HITL         Streaming
          execution                       │
              │                            ▼
              └──────────────┬─────────────┘
                             ▼
                       Draftly State
                             │
                             ▼
                     CockroachDB Memory
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
          Structured      Vector         Events
            memory        memory          /runs
              │              │              │
              └──────────────┼──────────────┘
                             ▼
                      Context Retrieval
                             │
                             ▼
                         DeepEval
                             │
                             ▼
                     Feedback / Traces
                             │
                             └────→ Agent
```

This is a very strong architecture.

---

# 9. Your Draftly main agent

I'd make the top-level Deep Agent the **Documentation Engineering Manager**.

Its job is **not** to do everything.

Its job is to:

1. Understand the event.
2. Build a plan.
3. Decide which subagents are needed.
4. Delegate work.
5. Maintain context.
6. Inspect results.
7. Iterate when evaluations fail.
8. Request human approval.
9. Coordinate the final change.

Conceptually:

```text
                    Documentation
                    Engineering
                      Manager
                           │
       ┌───────────────────┼──────────────────┐
       │                   │                  │
       ▼                   ▼                  ▼
 GitHub Intelligence   Support Intel.    Documentation
     Subagent             Subagent         Researcher
       │                   │                  │
       ▼                   ▼                  ▼
    PRs                 Slack             Existing docs
  Releases             Discord            knowledge
  Issues
       │                   │                  │
       └───────────────────┼──────────────────┘
                           ▼
                  Documentation Planner
                           │
                           ▼
                  Documentation Writer
                           │
                           ▼
                  Documentation Reviewer
                           │
                           ▼
                     DeepEval Agent
                           │
                           ▼
                      GitHub Agent
```

---

# 10. Why subagents are especially valuable for Draftly

Imagine one giant agent receiving:

```text
GitHub PR
+
GitHub release
+
30 Slack messages
+
20 Discord messages
+
15 documentation files
+
10 DeepEval traces
+
repository structure
```

The context becomes enormous.

Instead:

```text
Main Agent
    │
    ├── GitHub Researcher
    │      └── returns concise change summary
    │
    ├── Support Researcher
    │      └── returns recurring user problems
    │
    ├── Documentation Researcher
    │      └── returns affected pages
    │
    ├── Writer
    │      └── creates changes
    │
    └── Evaluator
           └── returns failures
```

The coordinator maintains the high-level context while specialized agents handle deep investigations.

That's precisely the kind of task delegation Deep Agents is designed to support. ([Docs by LangChain][3])

---

# 11. Scheduled jobs fit outside the agent harness

This is another important architectural distinction.

I wouldn't have Deep Agents "wait until tomorrow" for a scheduled job.

Instead:

```text
                Scheduler
                   │
           02:00 documentation
              audit triggered
                   │
                   ▼
              Draftly Run
                   │
                   ▼
             Deep Agent
```

Your scheduler can trigger:

```text
github.release.created
github.pr.merged
slack.support_threshold_reached
discord.support_pattern_detected
scheduled.documentation_audit
scheduled.deepeval_evaluation
manual.documentation_review
```

Then the Deep Agent handles the actual reasoning.

This keeps **triggering** separate from **agent reasoning**.

---

# 12. Temporal vs LangGraph for Draftly

This is a nuanced decision.

LangChain's overview explicitly lists **Temporal** and **Inngest** alongside LangGraph as examples of agent runtimes/durable execution engines. ([Docs by LangChain][1])

You've previously considered Temporal for durable workflows.

You _could_ architect:

```text
Temporal
   ↓
Draftly workflow
   ↓
Deep Agent
   ↓
LangGraph internally
```

But for the current Draftly version, I would **not start there**.

I'd use:

```text
Deep Agents
     ↓
LangGraph
```

and introduce Temporal later if Draftly's orchestration requirements become substantially more complex.

Why?

Because LangGraph already provides the stateful agent runtime features Draftly needs, while Deep Agents gives you the higher-level agent harness. ([Docs by LangChain][2])

Adding Temporal immediately creates another orchestration layer to operate and reason about.

---

# 13. CockroachDB should remain outside the runtime

Your previous CockroachDB design also fits nicely.

Don't think:

```text
LangGraph = memory
```

Instead:

```text
LangGraph
    │
    │ runtime state
    ▼
Agent execution

Deep Agents
    │
    │ persistent knowledge
    ▼
CockroachDB
```

CockroachDB stores Draftly's **domain memory**, for example:

```text
Repository
PR
Release
Issue
Support conversation
Documentation page
Documentation version
Documentation decision
Agent run
Agent action
Human review
DeepEval result
Documentation failure
```

And your distributed vector indexing can support semantic retrieval across that history.

---

# 14. DeepEval belongs in the build loop

This architecture also fits perfectly with the approach you've already chosen.

Don't make:

```text
DeepEval
    ↓
Final test
```

Make:

```text
                  Deep Agent
                      │
                      ▼
               Documentation
                   change
                      │
                      ▼
                  DeepEval
                      │
                ┌─────┴─────┐
                │           │
              PASS         FAIL
                │           │
                ▼           ▼
              HITL      Failure analysis
                            │
                            ▼
                       Agent changes
                            │
                            ▼
                         DeepEval
                            │
                            └──────→ ...
```

DeepEval becomes **the feedback mechanism that tells the agent what to improve next**.

That's one of the strongest parts of your Draftly concept.

---

# 15. The complete Draftly event lifecycle

Suppose a GitHub release happens.

```text
GitHub
Release v2.5.0
      │
      ▼
Event ingestion
      │
      ▼
Scheduler/Event Router
      │
      ▼
LangGraph execution
      │
      ▼
Deep Agent
      │
      ├──── GitHub Subagent
      │
      ├──── Support Subagent
      │
      └──── Documentation Subagent
      │
      ▼
CockroachDB retrieval
      │
      ▼
Documentation plan
      │
      ▼
Writer
      │
      ▼
DeepEval
      │
      ├──── FAIL → diagnose → modify → retry
      │
      └──── PASS
              │
              ▼
            HITL
              │
              ▼
        GitHub Docs PR
              │
              ▼
           Publish
```

This is **exactly the type of complex, multi-step agent system where the harness/runtime distinction becomes useful**.

---

# 16. What I would NOT do

I wouldn't build Draftly as:

### ❌ Pure LangChain

```text
LangChain
   ↓
One giant agent
   ↓
Tools
```

It doesn't take advantage of the specialized planning/delegation/context capabilities you need.

### ❌ Pure LangGraph

You could absolutely do it, but you'd be rebuilding many higher-level capabilities yourself:

```text
Planning
Subagents
Context management
Filesystem
Task decomposition
```

Deep Agents already provides these on top of LangGraph. ([Docs by LangChain][3])

### ❌ Deep Agents only

Even though Deep Agents is the main harness, don't treat it as your entire architecture.

You still need:

```text
Deep Agents → agent behavior
LangGraph   → execution runtime
LangChain   → model/tool abstractions
CockroachDB → persistent domain memory
DeepEval    → quality feedback
```

---

# 17. The stack I'd use for Draftly

Here's my recommended stack:

```text
┌─────────────────────────────────────────────┐
│                  DRAFTLY                    │
├─────────────────────────────────────────────┤
│                                             │
│  Deep Agents SDK                            │
│  ├── Planning                               │
│  ├── Subagents                              │
│  ├── Context engineering                    │
│  ├── Filesystem                             │
│  └── Agent skills                           │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│  LangChain                                  │
│  ├── Models                                 │
│  ├── Tools                                  │
│  ├── Middleware                             │
│  └── Provider integrations                  │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│  LangGraph                                  │
│  ├── Durable execution                      │
│  ├── Agent state                            │
│  ├── HITL                                   │
│  ├── Persistence                            │
│  └── Streaming                              │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│  Draftly Infrastructure                     │
│  ├── CockroachDB                            │
│  ├── GitHub                                 │
│  ├── Slack                                  │
│  ├── Discord                                │
│  ├── Scheduler                              │
│  └── Documentation repository               │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│  Quality                                    │
│  └── DeepEval                               │
│                                             │
└─────────────────────────────────────────────┘
```

---

# 18. How this changes your Draftly repository

I'd structure the agent layer roughly like:

```text
draftly/
│
├── app/
│
├── agent/
│   ├── draftly_agent.py
│   │
│   ├── subagents/
│   │   ├── github.py
│   │   ├── support.py
│   │   ├── documentation.py
│   │   ├── research.py
│   │   ├── writer.py
│   │   ├── reviewer.py
│   │   └── evaluator.py
│   │
│   ├── skills/
│   │   ├── github/
│   │   ├── documentation/
│   │   ├── support-analysis/
│   │   └── evaluation/
│   │
│   └── prompts/
│
├── runtime/
│   ├── state.py
│   ├── events.py
│   ├── persistence.py
│   └── hitl.py
│
├── integrations/
│   ├── github/
│   ├── slack/
│   ├── discord/
│   └── deepeval/
│
├── memory/
│   ├── cockroachdb.py
│   ├── retrieval.py
│   └── embeddings.py
│
├── scheduler/
│   ├── jobs.py
│   └── triggers.py
│
├── evaluations/
│
└── context/
    ├── architecture.md
    ├── documentation_rules.md
    ├── agent_rules.md
    ├── memory_rules.md
    ├── evaluation_rules.md
    └── diagram_rules.md
```

That would be a much cleaner evolution of the architecture you've been developing.

---

# 19. One architectural principle I strongly recommend

Don't make **LangGraph the business logic**.

And don't make **Deep Agents the business logic** either.

Your business concept should be expressed as Draftly domain operations:

```text
DocumentationEvent
DocumentationImpact
DocumentationPlan
DocumentationChange
DocumentationEvaluation
DocumentationReview
DocumentationPublication
```

Then your agent infrastructure executes those concepts.

For example:

```text
GitHub PR
   ↓
DocumentationEvent
   ↓
Deep Agent
   ↓
DocumentationImpact
   ↓
DocumentationPlan
   ↓
DocumentationChange
   ↓
DeepEval
   ↓
DocumentationEvaluation
   ↓
HITL
   ↓
DocumentationPublication
```

This means you can eventually replace pieces of the underlying infrastructure without rewriting Draftly's product architecture.

---

# 20. Final recommendation

For **your specific Draftly concept**, I'd choose:

### **Primary harness: Deep Agents SDK**

Because Draftly needs:

- Complex planning
- Long-running work
- Task decomposition
- Subagents
- Context management
- Filesystem/document manipulation
- Autonomous behavior

These are precisely the scenarios LangChain identifies for Deep Agents. ([Docs by LangChain][1])

### **Underlying runtime: LangGraph**

Because Draftly needs:

- Durable execution
- Stateful runs
- HITL
- Persistence
- Streaming
- Long-running workflows

Those are core LangGraph capabilities. ([Docs by LangChain][2])

### **Framework: LangChain**

Use it for:

- Model abstractions
- Tool abstractions
- Middleware
- Provider integrations
- Agent components

LangChain itself sits at a higher level and its agents run on LangGraph. ([Docs by LangChain][4])

### **Persistent memory: CockroachDB**

Use your existing design:

```text
CockroachDB
├── Structured memory
├── Vector memory
├── Documentation history
├── GitHub events
├── Support knowledge
├── Agent runs
├── Human decisions
└── DeepEval results
```

### **Quality loop: DeepEval**

Use it as **build-loop ground truth**, not simply a final validator:

```text
Agent → Evaluate → Fail → Diagnose → Change → Evaluate → Pass
```

### **External triggers: GitHub + Slack + Discord + Scheduler**

These are the events that keep Draftly alive:

```text
GitHub PR
GitHub Release
GitHub Issue
Slack conversation
Discord conversation
Scheduled audit
Manual request
```

So the final architecture is:

```text
                         DRAFTLY
                            │
                   ┌────────┴────────┐
                   │   Deep Agents   │
                   │    HARNESS      │
                   └────────┬────────┘
                            │
                       LangChain
                       FRAMEWORK
                            │
                       LangGraph
                        RUNTIME
                            │
        ┌───────────────────┼────────────────────┐
        │                   │                    │
        ▼                   ▼                    ▼
   CockroachDB           DeepEval           Integrations
   MEMORY                FEEDBACK              │
        │                   │          ┌───────┼────────┐
        │                   │          ▼       ▼        ▼
        │                   │       GitHub   Slack   Discord
        │                   │
        └───────────────────┼────────────────────┘
                            ▼
                   Documentation Agent
                            │
                            ▼
                    Human Review / HITL
                            │
                            ▼
                     Documentation PR
                            │
                            ▼
                       Publication
```

**In short: don't choose one. Compose them.**

**Deep Agents is the brain/harness, LangChain is the toolkit/framework, LangGraph is the execution engine, CockroachDB is the long-term memory, and DeepEval is the feedback mechanism.**

That combination is particularly well matched to the Draftly architecture you've been building toward.

[1]: https://docs.langchain.com/oss/python/concepts/products "Runtimes, frameworks, and harnesses - Docs by LangChain"
[2]: https://docs.langchain.com/oss/python/langgraph/overview?utm_source=chatgpt.com "LangGraph overview - Docs by LangChain"
[3]: https://docs.langchain.com/oss/python/deepagents/overview?utm_source=chatgpt.com "Deep Agents overview - Docs by LangChain"
[4]: https://docs.langchain.com/oss/python/langchain/overview?utm_source=chatgpt.com "LangChain overview - Docs by LangChain"
