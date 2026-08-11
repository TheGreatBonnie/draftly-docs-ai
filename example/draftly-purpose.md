# Draftly's Purpose

**Draftly is an autonomous documentation engineering platform that continuously keeps a software project's documentation accurate, complete, evaluated, and aligned with how the product actually evolves.**

The fundamental problem Draftly solves is:

> **Software changes continuously, but documentation usually doesn't.**

Developers create PRs, ship releases, change APIs, answer questions in Slack and Discord, and discover edge cases. Documentation is often updated later—or never.

Draftly closes that gap automatically.

---

# 1. Draftly is the documentation layer of the software lifecycle

Think about a normal development lifecycle:

```text
                    SOFTWARE LIFECYCLE

    ┌──────────┐
    │   Code   │
    └────┬─────┘
         ↓
    ┌──────────┐
    │   PR     │
    └────┬─────┘
         ↓
    ┌──────────┐
    │  Review  │
    └────┬─────┘
         ↓
    ┌──────────┐
    │ Release  │
    └────┬─────┘
         ↓
    ┌──────────┐
    │  Users   │
    └────┬─────┘
         ↓
 ┌──────────────────┐
 │ Slack / Discord  │
 └──────────────────┘
```

Traditionally, documentation is sitting somewhere outside this loop.

```text
Code → PR → Release → Users
                         │
                         │
                   Documentation
                    ← someone
                      remembers
```

Draftly puts documentation **inside the lifecycle**:

```text
             ┌───────────────────────┐
             │       DRAFTLY         │
             │ Documentation Layer   │
             └───────────┬───────────┘
                         │
     ┌───────────────────┼───────────────────┐
     ↓                   ↓                   ↓
   GitHub              Support            Scheduler
     │                   │                   │
   PRs               Slack/Discord       Audits
   Releases          Questions           DeepEval
   Issues             Problems            Drift
     │                   │                   │
     └───────────────────┼───────────────────┘
                         ↓
                 Documentation Agent
                         ↓
                Documentation changes
                         ↓
                     DeepEval
                         ↓
                   Human Review
                         ↓
                  Publish / GitHub PR
```

That's the central purpose of Draftly.

---

# 2. Draftly turns events into documentation knowledge

Draftly doesn't merely ingest documents.

It observes **events**.

For example:

### GitHub

```text
PR #481
"Add OAuth authentication"

        ↓

Release v2.4.0
"OAuth support is now available"

        ↓

GitHub issue
"OAuth redirect URI isn't working"
```

### Slack

```text
Developer:
"How do I configure OAuth?"

        ↓

Support engineer:
"Set OAUTH_REDIRECT_URI..."
```

### Discord

```text
User:
"Why am I getting invalid redirect URI?"
```

Draftly connects these events.

```text
PR
 │
 ├── changed authentication code
 │
 ▼
Release
 │
 ├── introduced OAuth
 │
 ▼
Support
 │
 ├── users ask about OAuth
 │
 ▼
Documentation
 │
 ├── OAuth guide
 │
 └── Troubleshooting
```

This is much more powerful than simply asking an LLM:

> "Write documentation about OAuth."

Draftly has **evidence**.

---

# 3. Draftly continuously detects documentation drift

This is one of the most important purposes of the platform.

Software:

```text
v1.0 → v1.1 → v1.2 → v2.0 → v2.1
```

Documentation:

```text
v1.0 ────────────────────────────────→ ???
```

Eventually:

```text
Software reality ≠ Documentation reality
```

Draftly continuously compares them.

```text
                  SOFTWARE
                     │
          ┌──────────┼───────────┐
          ↓          ↓           ↓
         PRs       Releases      Issues
          │          │           │
          └──────────┼───────────┘
                     ↓
              Change Analysis
                     ↓
             Documentation Map
                     ↓
               Drift Detection
                     ↓
           ┌─────────┴──────────┐
           ↓                    ↓
        In sync             Outdated
                                │
                                ↓
                         Draftly fixes it
```

So Draftly becomes a **documentation drift detection and remediation system**.

---

# 4. Draftly turns support conversations into documentation

This remains one of its strongest capabilities.

Suppose users repeatedly ask:

```text
"How do I configure SSO?"
```

Draftly recognizes:

```text
10 questions
   ↓
Same underlying problem
   ↓
Documentation gap
```

Then:

```text
Support conversations
        ↓
Conversation analysis
        ↓
Recurring problem detection
        ↓
Documentation gap
        ↓
Generate/update docs
        ↓
DeepEval
        ↓
Human review
        ↓
Publish
```

This creates a feedback loop:

```text
Users
  ↓
Questions
  ↓
Support conversations
  ↓
Draftly
  ↓
Documentation
  ↓
Users find answer themselves
  ↓
Fewer support questions
```

So Draftly doesn't just **write documentation**.

It helps organizations **learn what their documentation is missing**.

---

# 5. Draftly understands the software's evolution

GitHub PRs and releases give Draftly a second source of truth.

Support tells Draftly:

> "What users are struggling with."

GitHub tells Draftly:

> "What developers changed."

Releases tell Draftly:

> "What actually shipped."

Scheduled jobs tell Draftly:

> "What needs to be checked even when nobody asks."

DeepEval tells Draftly:

> "Whether the documentation is actually good enough."

Together:

```text
                  DRAFTLY KNOWLEDGE
                         │
       ┌─────────────────┼─────────────────┐
       │                 │                 │
       ▼                 ▼                 ▼
   GitHub              Support          Scheduled
       │                 │                 │
   PRs/Releases      Slack/Discord      Audits
       │                 │                 │
       └─────────────────┼─────────────────┘
                         ↓
                  CockroachDB Memory
                         ↓
                  Agentic Reasoning
```

That gives Draftly a much more complete view of the product.

---

# 6. Draftly isn't just a documentation generator

This distinction is important.

A traditional AI documentation generator looks like:

```text
Prompt
  ↓
LLM
  ↓
Markdown
```

Draftly looks more like:

```text
                    ┌──────────────────┐
                    │ Software Changes │
                    └────────┬─────────┘
                             │
 ┌─────────────┐             │             ┌──────────────┐
 │   Support   │─────────────┼─────────────│ GitHub       │
 │ Slack       │             │             │ PRs          │
 │ Discord     │             │             │ Releases     │
 └─────────────┘             │             └──────────────┘
                             ↓
                     ┌───────────────┐
                     │    Draftly    │
                     │ Intelligence  │
                     └───────┬───────┘
                             ↓
                    Persistent Memory
                             ↓
                       Agent Planning
                             ↓
                    Documentation Work
                             ↓
                       DeepEval Loop
                             ↓
                       Human Review
                             ↓
                    GitHub / Docs Site
```

Draftly is therefore better described as an **autonomous documentation engineering system** rather than an AI writer.

---

# 7. The purpose of scheduled jobs is autonomy

Without scheduled jobs:

> Draftly reacts.

With scheduled jobs:

> **Draftly proactively maintains documentation.**

For example:

```text
Monday
  ↓
New PR merged

Tuesday
  ↓
Draftly detects documentation impact

Wednesday
  ↓
Release happens

Thursday
  ↓
Users ask questions

Friday
  ↓
Draftly detects documentation gaps

Saturday
  ↓
Scheduled DeepEval audit

Sunday
  ↓
Draftly creates improvement PR
```

Nobody needed to explicitly tell Draftly:

> "Go check whether our documentation is outdated."

That's the autonomous component.

---

# 8. The purpose of DeepEval is continuous quality control

DeepEval should not be treated as:

```text
Agent finishes
     ↓
Run tests
     ↓
Done
```

Your architecture is much more interesting:

```text
Agent
 ↓
Generate/update docs
 ↓
DeepEval
 ↓
Failures + traces
 ↓
Agent diagnoses failure
 ↓
Agent changes docs
 ↓
DeepEval
 ↓
Improved?
 ├── No → iterate
 └── Yes → continue
```

So DeepEval becomes part of Draftly's **engineering feedback loop**.

The agent doesn't just generate content.

It **measures whether its work is good enough and learns from the failures**.

---

# 9. Draftly has a persistent memory of the product

This is another important distinction.

Draftly should remember things such as:

```text
Product knowledge
Engineering decisions
PRs
Releases
Support problems
Documentation versions
Previous documentation changes
Human review decisions
DeepEval failures
Successful fixes
```

Then the system can reason across time.

For example:

> "OAuth was introduced in PR #481, released in v2.4.0, generated 23 support questions, and the authentication guide was subsequently updated. The current documentation still fails an example-based evaluation."

That's a **knowledge system**, not a chatbot.

CockroachDB is the persistent layer that lets Draftly maintain this history.

---

# 10. Draftly creates a closed-loop system

The ultimate purpose can be expressed as:

```text
              ┌───────────────────┐
              │      BUILD        │
              │ PRs / Code        │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      RELEASE      │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │       USE         │
              │ Users / Support   │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      OBSERVE      │
              │ Draftly           │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      REASON       │
              │ Deep Agents       │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      UPDATE       │
              │ Documentation     │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      EVALUATE     │
              │ DeepEval          │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      REVIEW       │
              │ Human             │
              └─────────┬─────────┘
                        ↓
              ┌───────────────────┐
              │      PUBLISH      │
              └─────────┬─────────┘
                        │
                        └──────────────→ Observe again
```

That's the **Draftly Flywheel**.

---

# 11. The five things Draftly continuously answers

I would define the platform around five questions:

### ① What changed?

GitHub PRs, commits, releases, issues.

### ② What are users struggling with?

Slack, Discord, support conversations.

### ③ What documentation is affected?

Documentation impact analysis + memory.

### ④ Is the documentation actually correct?

DeepEval + automated audits.

### ⑤ What should we do next?

Deep Agents + subagents + HITL.

This gives Draftly a very clear product identity.

---

# 12. The final purpose statement

For your project documentation and hackathon presentation, I would define Draftly as:

## What is Draftly?

Draftly is an autonomous documentation engineering platform that continuously keeps software documentation synchronized with the evolution of a product.

Instead of treating documentation as a one-time writing task, Draftly treats it as a continuous engineering process. It observes GitHub pull requests, releases, issues, Slack and Discord conversations, and scheduled documentation audits to understand what changed in the product, what users are struggling with, and where documentation has become incomplete or outdated.

Draftly's AI agents use this context and persistent memory to identify documentation gaps, plan changes, generate or update documentation, and validate the results through an iterative DeepEval build loop. When changes require oversight, Draftly routes them through human review before creating documentation pull requests or publishing updates.

The result is a closed-loop documentation system:

**Build → Release → Observe → Understand → Update → Evaluate → Review → Publish → Repeat**

Draftly's goal is not simply to generate documentation.

**Its goal is to make documentation a continuously maintained, quality-controlled part of the software development lifecycle.**

### In one sentence

> **Draftly is the autonomous documentation layer for the software development lifecycle—continuously observing product changes and user feedback, detecting documentation drift, fixing gaps, evaluating its work, and keeping documentation synchronized with reality.**

That positioning also makes your various features feel like **one product rather than a collection of AI features**: GitHub provides the product-change signal, Slack/Discord provide the user signal, scheduled jobs provide proactive monitoring, CockroachDB provides long-term memory, Deep Agents provide reasoning and execution, DeepEval provides the quality feedback loop, and HITL provides governance.
