# Diagram Rules

## Purpose

This document defines the rules and standards for generating, reviewing, validating, and repairing ASCII diagrams in the project.

The coding agent must treat diagrams as **engineering artifacts**, not decorative text.

A good diagram must:

- accurately represent the underlying system
- communicate architecture and relationships clearly
- preserve important information
- use consistent visual conventions
- remain readable in terminals, GitHub, Markdown, and plain-text environments
- be structurally valid
- avoid unnecessary visual complexity
- be easy for another developer or agent to understand

The agent must prefer **correctness, clarity, and maintainability over visual decoration**.

---

# 1. Core Principle

Never generate an ASCII diagram directly from an unstructured description when the architecture is complex.

Use this process:

```text
Architecture Understanding
          |
          v
Component Extraction
          |
          v
Relationship Extraction
          |
          v
Diagram Intent
          |
          v
Diagram Specification
          |
          v
Layout Selection
          |
          v
ASCII Rendering
          |
          v
Structural Validation
          |
          v
Semantic Validation
          |
          v
Repair
          |
          v
Re-render
          |
          v
Final Diagram
```

The preferred architecture is:

```text
Architecture
     |
     v
Diagram Spec
     |
     v
Renderer
     |
     v
Validator
     |
     +---- invalid ----> Repair
     |                    |
     |                    +----> Renderer
     |
     v
Final Diagram
```

Do not treat the first generated diagram as final.

---

# 2. Diagram Goals

Before generating a diagram, determine its primary purpose.

A diagram should normally communicate one dominant concept.

Possible purposes include:

- system architecture
- application architecture
- agent architecture
- subagent hierarchy
- request flow
- data flow
- event flow
- execution pipeline
- build loop
- feedback loop
- deployment architecture
- infrastructure architecture
- database architecture
- memory architecture
- RAG architecture
- tool interaction
- API interaction
- authentication flow
- human-in-the-loop workflow
- CI/CD workflow
- evaluation workflow
- error recovery
- state transitions
- component dependencies
- repository structure
- sequence of operations

Do not attempt to represent every aspect of a system in a single diagram.

If multiple concepts are important, produce multiple focused diagrams.

For example:

```text
Diagram 1: System Architecture

Diagram 2: Agent Execution Flow

Diagram 3: Persistent Memory Architecture

Diagram 4: Evaluation / Feedback Loop
```

Prefer several clear diagrams over one overloaded diagram.

---

# 3. Diagram Complexity

Classify diagrams before rendering them.

## Level 1 — Simple

Use for:

- 2–5 components
- linear workflows
- simple relationships

Example:

```text
+---------+      +---------+      +---------+
| Input   | ---> | Process | ---> | Output  |
+---------+      +---------+      +---------+
```

## Level 2 — Moderate

Use for:

- 5–10 components
- branching workflows
- small agent architectures
- simple data flows

Example:

```text
                         +-------------+
                         | Orchestrator|
                         +------+------+
                                |
              +-----------------+-----------------+
              |                 |                 |
              v                 v                 v
        +-----------+     +-----------+     +-----------+
        | Agent A   |     | Agent B   |     | Agent C   |
        +-----------+     +-----------+     +-----------+
```

## Level 3 — Complex

Use for:

- 10+ components
- multiple boundaries
- feedback loops
- persistence
- external integrations
- multiple execution paths

Complex diagrams should use:

- explicit boundaries
- logical grouping
- clear flow direction
- minimal crossings
- labels
- consistent connectors

## Level 4 — Very Complex

Do not force a Level 4 architecture into one diagram.

Split it into focused views.

---

# 4. Diagram Intent Must Be Explicit

Before rendering, determine:

```text
Purpose:
Primary flow:
Primary actors:
Primary components:
External systems:
Persistent systems:
Control flow:
Data flow:
Feedback loops:
Human interactions:
```

The agent should know what the viewer is supposed to understand after looking at the diagram.

If the answer is unclear, simplify the diagram.

---

# 5. Component Extraction

Before rendering, extract all important components.

Represent each component conceptually as:

```text
Node
- id
- label
- type
- responsibility
- boundary
- dependencies
- importance
```

Example:

```text
Node:
  id: documentation_agent
  label: Documentation Agent
  type: agent
  responsibility: Generate technical documentation
  boundary: Agent Runtime
  importance: high
```

Every node should have a unique identifier internally.

The displayed label can be shorter.

For example:

```text
Internal ID:
documentation_generation_agent

Displayed label:
Documentation Agent
```

Do not expose internal IDs unless they are meaningful to the reader.

---

# 6. Relationship Extraction

Before rendering, identify relationships between nodes.

Common relationship types:

```text
calls
invokes
sends
receives
reads
writes
stores
retrieves
publishes
subscribes
triggers
depends_on
evaluates
reviews
generates
updates
authenticates
routes
delegates
returns
```

Represent relationships conceptually as:

```text
Edge
- source
- target
- relationship
- direction
- importance
- label
```

Example:

```text
Edge:
  source: orchestrator
  target: research_agent
  relationship: delegates
  direction: forward
  importance: high
```

Do not render relationships that do not materially help explain the diagram.

---

# 7. Primary Flow Direction

Choose one primary direction for every diagram.

Preferred directions:

### Left to right

Use for:

- pipelines
- request processing
- CI/CD
- data transformation
- sequential workflows

```text
+---------+     +---------+     +---------+     +---------+
| Input   | --> | Process | --> | Validate| --> | Output  |
+---------+     +---------+     +---------+     +---------+
```

### Top to bottom

Use for:

- architectures
- hierarchies
- orchestration
- layered systems
- dependency trees

```text
+-------------+
| User / API  |
+------+------+
       |
       v
+-------------+
| Orchestrator|
+------+------+
       |
       v
+-------------+
| Agent Layer |
+-------------+
```

### Bottom to top

Use sparingly.

Only use it when the semantic meaning strongly requires upward flow.

Do not randomly mix directions.

---

# 8. Flow Direction Rules

The primary flow direction should be visually obvious.

If the flow is left-to-right:

```text
A ---> B ---> C
```

If the flow is top-to-bottom:

```text
A
|
v
B
|
v
C
```

Avoid mixing:

```text
A ---> B
       |
       v
       C ---> D
                ^
                |
                E
```

unless the relationship genuinely requires this structure.

When possible, restructure the layout.

---

# 9. ASCII Character Set

Prefer standard ASCII characters.

Preferred:

```text
+
-
|
>
<
^
v
/
\
(
)
[
]
:
.
*
```

Preferred box:

```text
+----------------------+
| Component            |
+----------------------+
```

Preferred arrow:

```text
---->
```

Preferred vertical arrow:

```text
|
v
```

Avoid Unicode box-drawing characters unless explicitly requested.

Avoid:

```text
┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
```

Avoid emoji inside architecture diagrams unless explicitly requested.

Avoid decorative Unicode symbols.

The default output must work in:

- terminals
- GitHub
- Markdown
- plain text
- code review tools
- log files
- IDE terminals

---

# 10. Box Design

Use consistent box styles.

Preferred:

```text
+----------------------+
| Component             |
+----------------------+
```

For a component with a description:

```text
+----------------------+
| Documentation Agent  |
|----------------------|
| Generates docs       |
+----------------------+
```

For a grouped component:

```text
+--------------------------------+
| Agent Runtime                  |
|                                |
|  +-----------+  +-----------+  |
|  | Research  |  | Reviewer  |  |
|  +-----------+  +-----------+  |
|                                |
+--------------------------------+
```

Do not randomly alternate between box styles.

Bad:

```text
+---------+       /---------\
| Agent A | ----> | Agent B |
+---------+       \---------/
```

Prefer:

```text
+---------+       +---------+
| Agent A | ----> | Agent B |
+---------+       +---------+
```

---

# 11. Box Width

Keep boxes reasonably compact.

Default target:

```text
20–30 characters
```

Maximum preferred width:

```text
40 characters
```

If a component has a very long name, shorten it.

For example:

```text
Bad:

+------------------------------------------------------+
| Autonomous Documentation Engineering Orchestrator    |
+------------------------------------------------------+
```

Prefer:

```text
+------------------------+
| Docs Orchestrator      |
+------------------------+
```

If the full name is important, explain it outside the diagram.

---

# 12. Consistent Box Widths

Related nodes should generally use the same width.

Good:

```text
+-------------+     +-------------+     +-------------+
| Research    | --> | Documentation| --> | Reviewer    |
+-------------+     +-------------+     +-------------+
```

Avoid unnecessary width variation.

If labels differ significantly, use the longest relevant label to establish a consistent width.

---

# 13. Label Rules

Labels should be:

- concise
- descriptive
- understandable
- consistent
- sentence case or title case depending on project conventions

Prefer:

```text
Documentation Agent
```

over:

```text
Agent That Generates Documentation From Support Conversations
```

Use abbreviations only when widely understood or already established.

Avoid ambiguous labels:

```text
+---------+
| Agent   |
+---------+
```

Prefer:

```text
+-------------------+
| Documentation     |
| Agent             |
+-------------------+
```

---

# 14. Multi-Line Labels

Use multiple lines for long labels.

Example:

```text
+----------------------+
| Documentation        |
| Generation Agent     |
+----------------------+
```

Do not create extremely wide boxes just to fit one line.

---

# 15. Arrow Rules

Use arrows consistently.

Primary flow:

```text
--->
```

Reverse flow:

```text
<---
```

Vertical flow:

```text
|
v
```

Reverse vertical flow:

```text
^
|
```

Do not mix arrow styles unnecessarily.

Bad:

```text
A ---> B --> C
D ==> E => F
```

Prefer:

```text
A ---> B ---> C
D ---> E ---> F
```

Unless different arrow types have explicitly defined meanings.

---

# 16. Relationship Semantics

If different arrow styles represent different meanings, document them.

Example:

```text
---->  request / control flow
....>  optional relationship
<----  response
====>  data transfer
```

However, avoid excessive connector types.

Default to one arrow style unless distinction is necessary.

---

# 17. Arrow Labels

Use labels when the relationship is ambiguous.

Example:

```text
+-------------+       +-------------+
| Orchestrator| --run->| Research    |
+-------------+       | Agent       |
                      +-------------+
```

For more readable labels:

```text
+-------------+       +-------------+
| Orchestrator|       | Research    |
+------+------+       | Agent       |
       |              +-------------+
       |
       | delegates
       +------------->
```

Keep labels short.

Prefer:

```text
queries
stores
reads
writes
delegates
evaluates
publishes
```

Avoid long sentences on arrows.

---

# 18. Avoid Crossing Lines

Crossing lines should be avoided whenever possible.

Bad:

```text
+------+       +------+
|  A   | ----> |  B   |
+------+  \    +------+
           \
            \----> C
```

For more complex relationships, reorganize nodes.

Use:

```text
                 +------+
                 |  B   |
                 +------+
                ^
               /
+------+       /
|  A   | -----+
+------+       \
                \
                 v
                 +------+
                 |  C   |
                 +------+
```

If the diagram becomes difficult to understand, split it.

---

# 19. Minimize Backward Edges

Avoid unnecessary arrows that travel against the primary flow.

Bad:

```text
A ---> B ---> C ---> D
      ^           |
      |           |
      +-----------+
```

If the loop is meaningful, make it explicit:

```text
+---------+
| Generate|
+----+----+
     |
     v
+---------+
| Evaluate|
+----+----+
     |
   fail
     |
     v
+---------+
| Improve |
+----+----+
     |
     +----------> Generate
```

Feedback loops must be visually obvious.

---

# 20. Feedback Loops

Use feedback loops for:

- evaluation
- retry
- learning
- correction
- human review
- self-improvement
- validation

Example:

```text
+-----------+
| Generate  |
+-----+-----+
      |
      v
+-----------+
| Evaluate  |
+-----+-----+
      |
      +---- pass ----> Ship
      |
      +---- fail ----> Improve
                           |
                           +----> Generate
```

Do not obscure the loop with unnecessary arrows.

---

# 21. Conditional Branches

When a workflow branches, make the conditions explicit.

Example:

```text
+-----------+
| Evaluate  |
+-----+-----+
      |
      +---- pass ----> +------+
      |                | Ship |
      |                +------+
      |
      +---- fail ----> +-------+
                       | Repair|
                       +-------+
```

Avoid ambiguous branches:

```text
Evaluate
  |
  +----> A
  |
  +----> B
```

when the reader needs to know what determines the branch.

---

# 22. Parallel Execution

For parallel agents or tasks, use a fan-out structure.

```text
                         +-------------+
                         | Orchestrator|
                         +------+------+
                                |
             +------------------+------------------+
             |                  |                  |
             v                  v                  v
        +-----------+      +-----------+      +-----------+
        | Research  |      | Docs      |      | Review    |
        | Agent     |      | Agent     |      | Agent     |
        +-----------+      +-----------+      +-----------+
```

For fan-in:

```text
+-----------+      |
| Agent A   | -----+
+-----------+      |
                   v
+-----------+   +-----------+
| Agent B   |-->| Aggregator|
+-----------+   +-----------+
```

---

# 23. Agent Architecture

For agentic systems, visually separate:

```text
User
Interface
Orchestrator
Subagents
Tools
Memory
External Systems
Evaluation
Human Review
```

Example:

```text
+-------------------+
|       User        |
+---------+---------+
          |
          v
+-------------------+
|    Application    |
+---------+---------+
          |
          v
+-------------------+
| Agent Orchestrator|
+---------+---------+
          |
    +-----+-----+
    |     |     |
    v     v     v
+------+ +------+ +------+
|Agent | |Agent | |Agent |
|  A   | |  B   | |  C   |
+------+ +------+ +------+
```

---

# 24. System Boundaries

Use boundaries to group components that belong to the same subsystem.

Example:

```text
+------------------------------------------------+
| Draftly Agent Runtime                          |
|                                                |
|  +-------------+     +----------------------+  |
|  | Orchestrator| --> | Documentation Agent  |  |
|  +-------------+     +----------------------+  |
|                                                |
+------------------------------------------------+
```

Use boundaries for:

- application
- agent runtime
- database
- AWS infrastructure
- external services
- user environment
- third-party APIs

Do not create boundaries for every individual component.

---

# 25. External Systems

External dependencies should be visually separated.

Example:

```text
+--------------------------+
|       Draftly            |
|                          |
|  +--------------------+  |
|  | Agent Runtime      |  |
|  +---------+----------+  |
|            |             |
+------------|-------------+
             |
             v
      +-------------+
      | Slack       |
      | Discord     |
      | GitHub      |
      +-------------+
```

Use explicit labels such as:

```text
External Services
Third-Party APIs
Cloud Infrastructure
```

when needed.

---

# 26. Persistent Storage

Databases and persistent stores should be distinguishable from compute components.

Example:

```text
+-------------------+
| Agent Runtime     |
+---------+---------+
          |
          | read/write
          v
+-------------------+
| CockroachDB       |
| Persistent Memory |
+-------------------+
```

For vector memory:

```text
+-------------------+
| Agent             |
+---------+---------+
          |
          | semantic search
          v
+-----------------------------+
| CockroachDB                |
|-----------------------------|
| Documents                  |
| Embeddings                 |
| Agent Memory               |
| Evaluation History         |
+-----------------------------+
```

---

# 27. Data Flow vs Control Flow

Do not confuse control flow with data flow.

Control flow:

```text
Orchestrator ---> Agent
```

Data flow:

```text
Document ---> Vector Store
```

If both are present, label them.

Example:

```text
+-------------+      execute      +-------------+
| Orchestrator| ----------------->| Agent       |
+-------------+                   +------+------+
                                         |
                                         | generated docs
                                         v
                                  +-------------+
                                  | Database    |
                                  +-------------+
```

---

# 28. Human-in-the-Loop

Human review should be visually distinct.

Example:

```text
+-------------+
| Agent       |
+------+------+
       |
       v
+-------------+
| Draft       |
+------+------+
       |
       v
+-------------+
| Human Review|
+------+------+
       |
   +---+---+
   |       |
 approve  reject
   |       |
   v       v
 Publish  Revise
```

Do not represent human approval as just another generic processing component when the human interaction is important.

---

# 29. Evaluation Systems

Evaluation should be visually represented as a feedback mechanism rather than just another processing node.

Example:

```text
+-------------+
| Agent       |
+------+------+
       |
       v
+-------------+
| Output      |
+------+------+
       |
       v
+-------------+
| DeepEval    |
+------+------+
       |
       +---- pass ----> Ship
       |
       +---- fail ----> Agent Repair
                              |
                              +----> Re-run
```

---

# 30. Build Loops

For coding-agent workflows, show the iterative nature explicitly.

Preferred:

```text
+----------------+
| Understand     |
+-------+--------+
        |
        v
+----------------+
| Implement      |
+-------+--------+
        |
        v
+----------------+
| Run Tests      |
+-------+--------+
        |
        v
+----------------+
| Run DeepEval   |
+-------+--------+
        |
        +---- pass ----> Ship
        |
        +---- fail ----> Analyze Failure
                              |
                              v
                         Fix Code
                              |
                              +----> Run Tests
```

Do not represent iterative development as a straight pipeline if iteration is essential to the system.

---

# 31. Repository Structure Diagrams

For repository trees, use a standard tree structure.

Example:

```text
draftly/
|
+-- agents/
|   +-- orchestrator.py
|   +-- research.py
|   +-- documentation.py
|   +-- reviewer.py
|
+-- tools/
|   +-- github.py
|   +-- slack.py
|   +-- discord.py
|
+-- context/
|   +-- architecture.md
|   +-- diagram_rules.md
|   +-- evaluation.md
|
+-- tests/
|
+-- main.py
```

Use:

```text
|
+--
```

for directory trees.

Do not mix repository trees with architecture diagrams.

---

# 32. Layered Architecture

For layered systems, use horizontal sections.

Example:

```text
+------------------------------------------------+
| Presentation Layer                             |
|                                                |
|  Web UI / API                                  |
+------------------------------------------------+
                      |
                      v
+------------------------------------------------+
| Agent Layer                                    |
|                                                |
|  Orchestrator / Subagents                      |
+------------------------------------------------+
                      |
                      v
+------------------------------------------------+
| Tool Layer                                     |
|                                                |
|  GitHub / Slack / Discord / Search             |
+------------------------------------------------+
                      |
                      v
+------------------------------------------------+
| Data Layer                                     |
|                                                |
|  CockroachDB / Vector Index / Memory           |
+------------------------------------------------+
```

Keep layer boundaries aligned.

---

# 33. Infrastructure Diagrams

For infrastructure diagrams, separate:

```text
Users
Applications
Compute
Networking
Storage
External Services
```

Example:

```text
+---------+
| Users   |
+----+----+
     |
     v
+-------------------+
| AWS Application   |
|-------------------|
| Draftly API       |
| Agent Runtime     |
+---------+---------+
          |
          v
+-------------------+
| CockroachDB Cloud |
|-------------------|
| Application Data  |
| Agent Memory      |
| Vector Index      |
+-------------------+
```

---

# 34. Avoid Over-Detailing

Do not include implementation details unless they matter to the diagram's purpose.

Bad:

```text
User
 |
 v
FastAPI
 |
 v
Python
 |
 v
asyncio
 |
 v
LangChain
 |
 v
Pydantic
 |
 v
Agent
```

If the goal is to explain the agent architecture, this is unnecessary.

Prefer:

```text
User
 |
 v
Application
 |
 v
Agent Runtime
 |
 v
Subagents
```

Only include implementation details when they matter.

---

# 35. Diagram Density

Avoid diagrams where every inch contains text.

A good diagram has visual breathing room.

Prefer:

```text
+---------+       +---------+
| Input   | ----> | Agent   |
+---------+       +---------+
                       |
                       v
                  +---------+
                  | Output  |
                  +---------+
```

over:

```text
+---------+--->+---------+--->+---------+
| Input   |    | Agent   |    | Output  |
+---------+    +---------+    +---------+
                    |
                    +----> Memory
                    |
                    +----> Tools
                    |
                    +----> Evaluation
```

When the diagram becomes dense, introduce grouping or split it.

---

# 36. Maximum Width

Prefer:

```text
<= 100 characters
```

Hard maximum where possible:

```text
120 characters
```

If the diagram exceeds the limit:

1. shorten labels
2. reduce spacing
3. reorganize the layout
4. switch from horizontal to vertical
5. split the diagram

Do not simply allow unlimited width.

---

# 37. Maximum Height

There is no strict height requirement.

However, avoid unnecessarily tall diagrams.

For large systems:

- use sections
- group components
- split diagrams
- create focused views

The diagram should be understandable without excessive scrolling.

---

# 38. Alignment

Every diagram must be mechanically aligned.

Check:

- box borders
- vertical connectors
- horizontal connectors
- arrows
- labels
- boundaries
- indentation

Bad:

```text
+---------+
| Agent A |
+---------+
      |
      v
   +---------+
   | Agent B |
   +---------+
```

Better:

```text
+---------+
| Agent A |
+---------+
     |
     v
+---------+
| Agent B |
+---------+
```

---

# 39. Whitespace

Whitespace is part of the diagram.

Use whitespace to communicate:

- grouping
- hierarchy
- separation
- flow
- importance

Do not remove whitespace merely to reduce character count.

---

# 40. Diagram Symmetry

Use symmetry when representing parallel components.

Good:

```text
                  +-------------+
                  | Orchestrator|
                  +------+------+
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
     +---------+    +---------+    +---------+
     | Agent A |    | Agent B |    | Agent C |
     +---------+    +---------+    +---------+
```

Avoid unnecessary asymmetric layouts when the components are conceptually equivalent.

---

# 41. Semantic Hierarchy

The diagram should visually reflect system hierarchy.

For example:

```text
Application
    |
    +-- Agent Runtime
            |
            +-- Orchestrator
            |
            +-- Subagents
            |
            +-- Tools
            |
            +-- Memory
```

The most important architectural concepts should receive the strongest visual prominence.

---

# 42. Diagram Legends

Use a legend only when necessary.

Example:

```text
Legend:

---->  control flow
====>  data flow
....>  optional dependency
```

Do not create a legend when the diagram is already self-explanatory.

---

# 43. Error States

If error handling is an important architectural feature, represent it explicitly.

Example:

```text
+---------+
| Execute |
+----+----+
     |
     v
+---------+
| Validate|
+----+----+
     |
     +---- success ---> Done
     |
     +---- error -----> Retry
                            |
                            +----> Execute
```

Do not hide important recovery paths.

---

# 44. Retry Logic

Represent retry limits when relevant.

```text
+----------+
| Execute  |
+----+-----+
     |
     v
+----------+
| Validate |
+----+-----+
     |
     +---- pass ----> Done
     |
     +---- fail ----> Retry
                         |
                    retries < 3
                         |
                         +----> Execute
                         |
                         +----> Escalate
```

---

# 45. Optional Components

Optional components should not appear identical to mandatory components if the distinction matters.

Use labels such as:

```text
(optional)
```

Example:

```text
+-------------------+
| Human Review      |
| (optional)        |
+-------------------+
```

Do not invent visual conventions unless the meaning is clear.

---

# 46. External Events

For event-driven systems, make event boundaries clear.

Example:

```text
+---------+       event       +-------------+
| GitHub  | ----------------> | Event       |
+---------+                   | Ingestion   |
                              +------+------+
                                     |
                                     v
                              +-------------+
                              | Agent       |
                              +-------------+
```

---

# 47. Pub/Sub Systems

Represent producers, brokers, and consumers separately.

```text
+----------+        +-------------+        +----------+
| Producer | -----> | Event Bus   | -----> | Consumer |
+----------+        +-------------+        +----------+
                           |
                           +--------------> Consumer B
```

---

# 48. API Interaction

Use request/response direction explicitly.

```text
+---------+       request       +---------+
| Client  | ------------------> | API     |
+---------+                     +----+----+
                                     |
                                     | response
                                     |
                         <-----------+
```

If the diagram becomes awkward, use:

```text
+---------+                    +---------+
| Client  |                    | API     |
+----+----+                    +----+----+
     |                              |
     | request                      |
     +----------------------------->|
     |                              |
     | response                     |
     |<-----------------------------+
```

---

# 49. Authentication Flow

When showing authentication, make security boundaries clear.

```text
+--------+       authenticate       +-------------+
| User   | -----------------------> | Auth System |
+--------+                          +------+------+
                                           |
                                           | token
                                           v
                                    +-------------+
                                    | Application |
                                    +-------------+
```

---

# 50. Avoid Decorative Diagrams

Do not add:

- random arrows
- decorative stars
- emojis
- unnecessary labels
- fake network topology
- visual effects
- arbitrary icons
- ornamental borders

Every visual element should communicate information.

---

# 51. No Fake Architecture

Never invent components, dependencies, services, databases, agents, or workflows.

If the architecture is uncertain:

- represent the uncertainty explicitly
- omit unsupported details
- label assumptions
- ask the source context rather than fabricating information

Example:

```text
+-------------------+
| External Service  |
| (assumed)         |
+-------------------+
```

Only use assumptions when they are explicitly identified.

---

# 52. Source-of-Truth Rule

The diagram must represent the **current architecture**, not an outdated architecture.

Before modifying a diagram, inspect:

- source code
- configuration
- architecture documentation
- context files
- tests
- agent definitions
- tool definitions
- deployment configuration

If the code and existing diagram disagree, prefer the current implementation unless the task explicitly concerns a planned architecture.

---

# 53. Code-to-Diagram Consistency

When generating diagrams from a repository:

```text
Code
 |
 +-- agents
 |
 +-- tools
 |
 +-- database
 |
 +-- workflows
 |
 +-- APIs
```

must be reflected accurately.

Do not infer that a component exists simply because it is common in similar architectures.

---

# 54. Diagram Specification

For complex diagrams, create an intermediate specification before rendering.

Example:

```yaml
diagram:
  title: Draftly Agent Architecture
  purpose: Explain agent orchestration and persistent memory
  direction: top_to_bottom

nodes:
  - id: user
    label: User
    type: actor

  - id: orchestrator
    label: Agent Orchestrator
    type: agent

  - id: research
    label: Research Agent
    type: agent

  - id: documentation
    label: Documentation Agent
    type: agent

  - id: review
    label: Review Agent
    type: agent

  - id: memory
    label: CockroachDB
    type: database

edges:
  - from: user
    to: orchestrator
    label: request

  - from: orchestrator
    to: research
    label: delegate

  - from: orchestrator
    to: documentation
    label: delegate

  - from: orchestrator
    to: review
    label: delegate

  - from: documentation
    to: memory
    label: write

  - from: review
    to: memory
    label: write
```

The renderer should transform this specification into ASCII.

---

# 55. Separate Semantic Reasoning From Rendering

The LLM should reason about:

- what components exist
- what relationships exist
- what the flow means
- what should be emphasized

The renderer should handle:

- box dimensions
- coordinates
- alignment
- spacing
- connector placement
- line lengths

Do not rely exclusively on LLM visual estimation for geometry.

Preferred:

```text
LLM
 |
 | semantic specification
 v
Diagram Renderer
 |
 | deterministic layout
 v
ASCII
 |
 v
Validator
```

---

# 56. Structural Validation

Every generated diagram must be checked for structural issues.

Validate:

### Box integrity

- top border exists
- bottom border exists
- left border exists
- right border exists
- borders are aligned

### Connector integrity

- arrows point correctly
- connectors terminate at intended nodes
- no accidental dangling connectors
- no accidental overlaps

### Layout integrity

- consistent indentation
- consistent box width
- aligned columns
- reasonable spacing

### Character integrity

- ASCII-safe characters
- no unexpected Unicode
- no malformed characters

---

# 57. Semantic Validation

After structural validation, determine whether the diagram accurately represents the architecture.

Ask:

```text
Does every important component appear?

Does every important relationship appear?

Are relationships represented in the correct direction?

Are external systems correctly identified?

Are persistent stores correctly identified?

Are feedback loops represented?

Are human approval points represented?

Are important failure paths represented?

Does the visual hierarchy match the architecture?

Can a developer understand the system without additional explanation?
```

---

# 58. Diagram Quality Checklist

Before returning the final diagram, check:

```text
[ ] Purpose is clear
[ ] Architecture is accurate
[ ] Important components are included
[ ] Important relationships are included
[ ] Primary flow is obvious
[ ] Direction is consistent
[ ] Labels are concise
[ ] Boxes are aligned
[ ] Connectors are aligned
[ ] Arrow directions are correct
[ ] No unnecessary crossing lines
[ ] No unnecessary components
[ ] No fabricated architecture
[ ] No excessive width
[ ] No excessive density
[ ] ASCII-safe characters are used
[ ] Feedback loops are clear
[ ] Error paths are represented when relevant
[ ] External systems are identifiable
[ ] Persistent storage is identifiable
[ ] Human-in-the-loop is identifiable
[ ] Evaluation loops are identifiable
[ ] Diagram is readable in plain text
```

---

# 59. Validation Failure Categories

Classify failures as one of:

```text
SEMANTIC_ERROR
GEOMETRY_ERROR
ALIGNMENT_ERROR
CONNECTOR_ERROR
LABEL_ERROR
COMPLEXITY_ERROR
WIDTH_ERROR
CHARACTER_ERROR
MISSING_COMPONENT
MISSING_RELATIONSHIP
INCORRECT_RELATIONSHIP
AMBIGUOUS_FLOW
UNNECESSARY_DETAIL
```

Example:

```text
Validation failure:

Type:
ALIGNMENT_ERROR

Problem:
Vertical connector is not aligned with target box.

Repair:
Move target box to the connector's column.
```

---

# 60. Repair Loop

Never silently ignore validation failures.

Use:

```text
Generate
   |
   v
Validate
   |
   +---- pass ----> Final
   |
   +---- fail
          |
          v
     Classify Error
          |
          v
      Repair Spec
          |
          v
        Render
          |
          v
       Validate
```

Continue until:

```text
valid == true
```

or the agent reaches a configured repair limit.

---

# 61. Repair Priority

When multiple problems exist, fix them in this order:

```text
1. Semantic correctness
2. Missing/incorrect relationships
3. Missing components
4. Flow direction
5. Layout structure
6. Connector placement
7. Alignment
8. Box sizing
9. Spacing
10. Cosmetic cleanup
```

Never optimize aesthetics before correctness.

---

# 62. Simplification Rule

If repeated repairs make the diagram increasingly complex, simplify it.

Use this strategy:

```text
Complex Diagram
      |
      v
Remove unnecessary nodes
      |
      v
Remove unnecessary edges
      |
      v
Group related components
      |
      v
Choose simpler layout
      |
      v
Re-render
```

A simpler accurate diagram is better than a detailed unreadable diagram.

---

# 63. Diagram Splitting

Split a diagram when:

- it exceeds practical width
- there are too many components
- multiple concepts are being represented
- relationships become difficult to follow
- there are too many crossing edges
- labels become unreadable
- the viewer needs substantial explanation to understand it

Example:

```text
System Architecture
        +
Agent Execution Flow
        +
Memory Architecture
        +
Evaluation Loop
```

Do not create a single "everything diagram" unless explicitly requested.

---

# 64. Preferred Diagram Patterns

Use established patterns when appropriate.

## Linear Pipeline

```text
+---------+     +---------+     +---------+
| Input   | --> | Process | --> | Output  |
+---------+     +---------+     +---------+
```

## Fan-Out

```text
                 +-------------+
                 | Orchestrator|
                 +------+------+
                        |
           +------------+------------+
           |            |            |
           v            v            v
       +-------+    +-------+    +-------+
       | A     |    | B     |    | C     |
       +-------+    +-------+    +-------+
```

## Fan-In

```text
+-------+       |
| A     | ------+
+-------+       |
                v
+-------+    +-------+
| B     | -->| Merge |
+-------+    +-------+
```

## Feedback Loop

```text
+----------+
| Generate |
+----+-----+
     |
     v
+----------+
| Evaluate |
+----+-----+
     |
     +---- fail ----> Improve
                         |
                         +----> Generate
```

## Layered Architecture

```text
+----------------------+
| Presentation         |
+----------------------+
          |
          v
+----------------------+
| Application / Agents |
+----------------------+
          |
          v
+----------------------+
| Tools / Integrations |
+----------------------+
          |
          v
+----------------------+
| Data / Memory        |
+----------------------+
```

## Human-in-the-Loop

```text
+---------+
| Agent   |
+----+----+
     |
     v
+---------+
| Review  |
+----+----+
     |
  +--+--+
  |     |
  v     v
Approve Reject
  |     |
  v     v
Ship  Revise
```

## Event Flow

```text
+----------+       +-----------+       +----------+
| Producer | ----> | Event Bus | ----> | Consumer |
+----------+       +-----------+       +----------+
```

## Repository Tree

```text
project/
|
+-- agents/
|   +-- orchestrator.py
|   +-- reviewer.py
|
+-- tools/
|   +-- github.py
|
+-- context/
|   +-- architecture.md
|
+-- tests/
|
+-- main.py
```

---

# 65. Architecture Diagram Pattern

For application architectures, prefer:

```text
+-----------------------+
| Users / Clients       |
+-----------+-----------+
            |
            v
+-----------------------+
| Application Interface |
| Web / API / CLI       |
+-----------+-----------+
            |
            v
+-----------------------+
| Agent Orchestrator    |
+-----------+-----------+
            |
       +----+----+
       |    |    |
       v    v    v
    Agent Agent Agent
       |    |    |
       +----+----+
            |
      +-----+-----+
      |           |
      v           v
+----------+  +----------+
| Tools    |  | Memory   |
+----------+  +----------+
```

Adapt this pattern to the actual architecture.

Never add components simply because the template contains them.

---

# 66. Agentic Architecture Pattern

For agentic systems, prefer this conceptual organization:

```text
                         +-------------+
                         |    User     |
                         +------+------+
                                |
                                v
                    +-----------------------+
                    | Agent Orchestrator    |
                    +-----------+-----------+
                                |
              +-----------------+-----------------+
              |                 |                 |
              v                 v                 v
        +-----------+     +-----------+     +-----------+
        | Research  |     | Execution |     | Review    |
        | Agent     |     | Agent     |     | Agent     |
        +-----------+     +-----------+     +-----------+
              |                 |                 |
              +-----------------+-----------------+
                                |
                                v
                       +----------------+
                       | Persistent     |
                       | Memory         |
                       +----------------+
```

Adapt the roles to the actual system.

---

# 67. Documentation Diagram Pattern

When explaining a system to developers, favor:

```text
What enters?
     |
     v
What processes it?
     |
     v
What decisions happen?
     |
     v
Where is data stored?
     |
     v
What comes out?
```

The diagram should answer these questions visually.

---

# 68. Diagram Titles

When embedding diagrams in documentation, use a concise title.

Good:

```text
Draftly Agent Architecture
```

Avoid:

```text
A Diagram Showing How All The Different Components Of The Draftly
Autonomous Documentation Engineering Platform Work Together
```

---

# 69. Diagram Comments

Do not put explanatory prose inside the diagram unless necessary.

Prefer:

```text
+-------------+
| DeepEval    |
+------+------+
       |
       v
Evaluation
```

over:

```text
+--------------------------------------+
| DeepEval                             |
| Used to determine whether the agent  |
| output is good enough to ship        |
+--------------------------------------+
```

Put detailed explanations outside the diagram.

---

# 70. Diagram Context

When a diagram is generated as part of documentation, the surrounding text should explain:

1. what the diagram represents
2. what the reader should focus on
3. important assumptions
4. important implementation details

The diagram should not have to contain all explanatory text.

---

# 71. Deterministic Rendering

Whenever possible, rendering should be deterministic.

Given the same diagram specification:

```text
Input Spec A
      |
      v
Renderer
      |
      v
Diagram A
```

should consistently produce the same layout.

Avoid unnecessary randomness.

---

# 72. Stable Node Ordering

When possible, preserve stable ordering.

For example:

```text
Input
Orchestrator
Agents
Tools
Memory
Output
```

Do not randomly reorder components between diagram generations.

Stable diagrams make documentation diffs easier to review.

---

# 73. Minimal-Diff Principle

When updating an existing diagram, preserve the existing layout when possible.

If one component changes:

```text
Old:
A ---> B ---> C

New:
A ---> B ---> D
```

do not completely redesign the diagram unnecessarily.

This reduces documentation churn.

---

# 74. Diagram Versioning

When the architecture changes significantly, regenerate the diagram from the current source of truth.

Do not patch an outdated diagram indefinitely.

Prefer:

```text
Current Architecture
        |
        v
Fresh Diagram Spec
        |
        v
Fresh Rendering
```

rather than repeatedly editing stale ASCII.

---

# 75. Git-Friendly Output

Diagrams must be suitable for source control.

Prefer:

- deterministic output
- stable indentation
- stable ordering
- no timestamps
- no generated IDs
- no random whitespace
- no environment-specific values

The same architecture should produce minimal Git diffs.

---

# 76. Markdown Compatibility

When diagrams are intended for Markdown, wrap them in fenced code blocks.

Example:

````text
```text
+---------+
| Agent   |
+---------+
````

````

Do not use Markdown tables to represent complex architectures.

ASCII diagrams are preferable for topology and flow.

---

# 77. Terminal Compatibility

Assume:

- monospaced font
- plain terminal
- no color
- no Unicode support
- no interactive rendering

The diagram must remain understandable without styling.

---

# 78. Color Independence

Do not rely on color to communicate meaning.

Instead use:

- labels
- grouping
- line styles
- explicit annotations
- hierarchy

The diagram must remain meaningful in black-and-white text.

---

# 79. Accessibility

A diagram should be understandable from text alone.

Avoid:

```text
"Blue boxes are agents."
````

if the environment cannot guarantee color.

Prefer:

```text
+----------------+
| Agent          |
+----------------+
```

Use explicit textual labels.

---

# 80. Diagram Review Rubric

Evaluate diagrams using the following dimensions.

## Accuracy

Does the diagram accurately represent the architecture?

Score:

```text
0 = incorrect
1 = major inaccuracies
2 = partially accurate
3 = mostly accurate
4 = accurate
5 = highly accurate
```

## Completeness

Are important components and relationships present?

```text
0 = severely incomplete
1 = many missing elements
2 = several missing elements
3 = mostly complete
4 = complete
5 = complete and appropriately scoped
```

## Clarity

Can the reader understand the system quickly?

```text
0 = incomprehensible
1 = very confusing
2 = difficult
3 = understandable
4 = clear
5 = immediately clear
```

## Layout

Is the diagram geometrically clean?

```text
0 = broken
1 = severe alignment problems
2 = several issues
3 = acceptable
4 = clean
5 = highly polished
```

## Complexity

Is the level of detail appropriate?

```text
0 = unusable
1 = severely overloaded
2 = too complex
3 = reasonable
4 = well scoped
5 = exceptionally focused
```

A strong diagram should normally score:

```text
Accuracy:    >= 4
Completeness: >= 4
Clarity:      >= 4
Layout:       >= 4
Complexity:   >= 4
```

---

# 81. Diagram Evaluation Questions

Before accepting a diagram, ask:

```text
1. What is this diagram trying to explain?

2. Can I understand that purpose immediately?

3. What is the primary flow?

4. Can I follow the flow without tracing crossing lines?

5. Are all important components represented?

6. Are all important relationships represented?

7. Are relationship directions correct?

8. Are external systems distinguishable?

9. Are databases and persistent memory distinguishable?

10. Are human interactions visible?

11. Are evaluation and feedback loops visible?

12. Are failure paths visible where important?

13. Are labels concise?

14. Is the diagram aligned?

15. Is it readable in a terminal?

16. Is it below the width limit?

17. Could anything be removed without losing important meaning?

18. Would splitting the diagram improve comprehension?
```

---

# 82. DeepEval Integration

When diagram quality is part of an automated build loop, treat diagram evaluation as an engineering evaluation.

Possible evaluation dimensions:

```text
diagram_accuracy
diagram_completeness
diagram_clarity
diagram_alignment
diagram_readability
diagram_complexity
diagram_consistency
diagram_architecture_coverage
diagram_relationship_coverage
```

Example conceptual evaluation:

```text
                    +----------------+
                    | Generate Code  |
                    +-------+--------+
                            |
                            v
                    +----------------+
                    | Generate Docs  |
                    +-------+--------+
                            |
                            v
                    +----------------+
                    | Generate       |
                    | Diagram        |
                    +-------+--------+
                            |
                            v
                    +----------------+
                    | Validate       |
                    | Diagram        |
                    +-------+--------+
                            |
                            v
                    +----------------+
                    | DeepEval       |
                    | Evaluation     |
                    +-------+--------+
                            |
                  +---------+---------+
                  |                   |
                 PASS                FAIL
                  |                   |
                  v                   v
                 Ship            Analyze Failure
                                      |
                                      v
                                  Repair
                                      |
                                      +----> Re-run
```

The agent should use evaluation failures as feedback for the next iteration.

---

# 83. Diagram as Build Artifact

Treat generated diagrams as build artifacts.

The agent should be able to:

```text
Generate
   |
Validate
   |
Evaluate
   |
Compare
   |
Improve
   |
Regenerate
```

A diagram should therefore be reproducible from:

```text
Source Architecture
+
Diagram Specification
+
Diagram Rules
```

---

# 84. Agent Behavior When Diagram Validation Fails

When validation fails, the coding agent must not simply return the diagram.

It should:

```text
1. Read validation output.
2. Identify the failure category.
3. Locate the affected component or relationship.
4. Determine whether the problem is semantic or geometric.
5. Modify the diagram specification.
6. Re-render.
7. Revalidate.
8. Repeat until acceptable.
```

If the diagram cannot be made readable without significant complexity, simplify it or split it.

---

# 85. Agent Behavior When Architecture Is Too Complex

Do not attempt to represent every dependency.

Use this prioritization:

```text
Critical architecture
        >
Primary relationships
        >
Important integrations
        >
Secondary details
        >
Implementation trivia
```

Only include lower-priority information when the diagram has sufficient space and clarity.

---

# 86. Agent Behavior When Information Is Missing

Never invent missing architecture.

Use:

```text
Unknown
```

or:

```text
Assumed
```

when appropriate.

Example:

```text
+----------------+
| External API   |
| (assumed)      |
+----------------+
```

If the missing information materially changes the diagram, consult the source code or available context before rendering.

---

# 87. Final Output Rule

Unless the user requests an explanation, the final diagram should normally be returned as:

````text
```text
<diagram>
````

````

Do not add unnecessary commentary.

If explanation is useful, provide it outside the diagram.

---

# 88. Final Generation Protocol

Every diagram generation task should follow this protocol:

```text
STEP 1
Understand the request.

STEP 2
Identify the diagram's purpose.

STEP 3
Inspect the relevant architecture/source of truth.

STEP 4
Extract components.

STEP 5
Extract relationships.

STEP 6
Identify the primary flow.

STEP 7
Identify boundaries and logical groups.

STEP 8
Choose the appropriate diagram pattern.

STEP 9
Create an intermediate diagram specification.

STEP 10
Render using ASCII-safe characters.

STEP 11
Validate structure.

STEP 12
Validate semantics.

STEP 13
Evaluate readability and complexity.

STEP 14
Repair failures.

STEP 15
Re-render.

STEP 16
Revalidate.

STEP 17
Return the final diagram.
````

---

# 89. Golden Rules

The following rules override stylistic preferences:

```text
1. Correctness beats aesthetics.

2. Clarity beats completeness.

3. Simplicity beats unnecessary detail.

4. Architecture must come from the source of truth.

5. Never invent components or relationships.

6. Use one primary flow direction.

7. Avoid crossing lines.

8. Keep labels short.

9. Keep diagrams reasonably narrow.

10. Use ASCII-safe characters by default.

11. Separate semantic reasoning from geometric rendering.

12. Validate before returning.

13. Repair validation failures instead of ignoring them.

14. Split complex diagrams when necessary.

15. Preserve stable layouts when updating existing diagrams.

16. Make diagrams deterministic and Git-friendly.

17. Do not rely on color or visual styling.

18. Treat diagrams as engineering artifacts.

19. Prefer several focused diagrams over one overloaded diagram.

20. Never sacrifice architectural correctness for visual polish.
```

---

# 90. Definition of Done

An ASCII diagram is considered complete only when:

```text
[PASS] The diagram has a clear purpose.

[PASS] The architecture is based on the current source of truth.

[PASS] Important components are represented.

[PASS] Important relationships are represented.

[PASS] Relationship directions are correct.

[PASS] The primary flow is obvious.

[PASS] Components are logically grouped.

[PASS] Boxes are aligned.

[PASS] Connectors are aligned.

[PASS] Arrow directions are consistent.

[PASS] Crossing lines are minimized.

[PASS] Labels are concise.

[PASS] ASCII-safe characters are used.

[PASS] The diagram is readable in plain text.

[PASS] Width is within the project limit.

[PASS] No fabricated architecture exists.

[PASS] Important feedback loops are visible.

[PASS] Important error paths are visible.

[PASS] Human-in-the-loop steps are visible when applicable.

[PASS] Persistence and external services are identifiable.

[PASS] Structural validation passes.

[PASS] Semantic validation passes.

[PASS] Evaluation quality meets the project's threshold.

[PASS] The final diagram is deterministic and Git-friendly.
```

## Final Principle

A diagram is not successful because it looks impressive.

A diagram is successful when a developer can look at it and quickly understand:

```text
What exists?
     |
     v
How are the components connected?
     |
     v
What happens first?
     |
     v
What happens next?
     |
     v
Where does data go?
     |
     v
Where is state stored?
     |
     v
What happens when something fails?
     |
     v
How does the system improve or recover?
```

The coding agent should optimize every diagram for **truth, clarity, structure, and maintainability**.
