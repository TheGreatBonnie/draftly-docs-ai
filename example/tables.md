For Draftly, I would **not** put all agentic memory into one table. Since your architecture separates memory management, retrieval, consolidation, ranking, evaluations, human review, and event-driven learning, CockroachDB should model those concerns separately.

A good production-oriented design is:

```text
CockroachDB
│
├── projects
│
├── memory_items              ← canonical long-term memories
├── memory_embeddings         ← semantic retrieval
├── memory_sources            ← provenance/evidence
├── memory_links              ← relationships between memories
├── memory_feedback           ← human/agent feedback
├── memory_access_log         ← retrieval history
├── memory_consolidations     ← merge/summarization history
│
├── events                    ← event history
│
├── documentation             ← generated/managed docs
├── support_threads           ← support knowledge
│
└── evaluations               ← DeepEval results
```

The key idea is that **`memory_items` is the center of the memory system**, while the other tables provide provenance, vectors, relationships, feedback, and lifecycle information.

---

# 1. `organizations`

You need a project boundary around memory.

```text
organizations
────────────────────────────
id
name
repository_owner
repository_name
created_at
updated_at
```

Why?

Because you don't want:

```text
Project A memory
        ↓
Project B agent
        ↓
accidentally retrieves it
```

Instead, every memory should have a project scope.

For example:

```text
project_id = acme-docs
```

Then:

```text
memory_items
    ↓
project_id
    ↓
projects
```

---

# 2. `memory_items`

This is the **most important table**.

It stores the actual long-term memories.

Conceptually:

```text
memory_items
──────────────────────────────────
id
project_id
namespace
memory_type
content
summary
status
importance
confidence
source_type
source_id
created_at
updated_at
expires_at
last_accessed_at
access_count
version
metadata
```

A memory might look like:

```text
id:
mem_123

project_id:
project_acme

namespace:
documentation

memory_type:
human_correction

content:
OAuth is not currently supported by the API.

importance:
0.95

confidence:
0.98

status:
active
```

### Important columns

### `memory_type`

This tells Draftly what kind of knowledge it is.

I'd use categories such as:

```text
fact
decision
human_correction
support_resolution
documentation_rule
repository_knowledge
evaluation_failure
evaluation_insight
workflow_learning
project_convention
```

This becomes useful when retrieving memory.

For example:

```text
query:
"authentication documentation"

filter:
memory_type IN (
    'fact',
    'human_correction',
    'documentation_rule'
)
```

---

### `namespace`

Namespaces prevent memory contamination.

Examples:

```text
project
repository
documentation
support
github
evaluation
agent
workflow
```

You can make this more specific:

```text
project:abc
repository:github:owner/repo
documentation:authentication
support:billing
evaluation:documentation
```

---

### `importance`

How valuable is this memory?

For example:

```text
0.1 → almost irrelevant
0.5 → moderately useful
0.9 → highly important
1.0 → critical
```

A human correction might have:

```text
importance = 0.95
```

while a temporary observation might be:

```text
importance = 0.2
```

---

### `confidence`

How certain is Draftly that the memory is correct?

For example:

```text
human-approved:
0.99

repository-derived:
0.90

LLM inference:
0.60
```

This is useful when ranking retrieval results.

---

# 3. `memory_embeddings`

Don't mix your semantic vector representation into your main memory table unless you have a strong reason to.

Instead:

```text
memory_embeddings
────────────────────────────
id
memory_id
embedding
model
dimensions
content_hash
created_at
```

Relationship:

```text
memory_items
      │
      │ 1:N
      ▼
memory_embeddings
```

Why separate them?

Because you may eventually re-embed memories.

For example:

```text
memory_items
      │
      ├── embedding v1
      │
      └── embedding v2
```

You might migrate from:

```text
embedding-model-A
```

to:

```text
embedding-model-B
```

without changing the actual memory.

CockroachDB's distributed vector indexing makes this particularly useful for your architecture.

---

# 4. `memory_sources`

This table provides **provenance**.

This is extremely important for Draftly.

Suppose the memory says:

```text
"The API requires email verification."
```

Draftly should know where that came from.

Potential sources:

```text
GitHub PR #842
GitHub issue #231
Slack message
Discord thread
documentation page
human review
DeepEval failure
repository source file
```

So:

```text
memory_sources
────────────────────────────
id
memory_id
source_type
source_id
source_url
repository
commit_sha
content_hash
evidence
created_at
```

Example:

```text
memory_id:
mem_123

source_type:
github_pull_request

source_id:
842

commit_sha:
a8c72f...

evidence:
"Email verification is required before activation."
```

Now Draftly can say:

```text
Memory
  ↓
Evidence
  ↓
GitHub PR
```

instead of blindly trusting an LLM-generated memory.

---

# 5. `memory_links`

This table models relationships between memories.

This becomes important as your memory graph grows.

For example:

```text
Memory A:
OAuth isn't supported.

Memory B:
API authentication uses API keys.

Memory C:
Authentication documentation should mention API keys.
```

You could establish:

```text
A ── related_to ── B
B ── supports ──── C
A ── contradicts ─ C
```

So:

```text
memory_links
──────────────────────────
id
source_memory_id
target_memory_id
relationship
confidence
created_at
```

Possible relationships:

```text
supports
contradicts
supersedes
related_to
derived_from
duplicate_of
refines
```

This gives Draftly a lightweight **memory graph** on top of CockroachDB.

---

# 6. `memory_feedback`

This is where the agentic nature becomes really valuable.

Store feedback from:

- human reviewers
- documentation reviewers
- support reviewers
- DeepEval
- agents
- workflow outcomes

Structure:

```text
memory_feedback
────────────────────────────
id
memory_id
feedback_type
source
score
comment
created_at
```

Example:

```text
memory_id:
mem_123

feedback_type:
human_correction

source:
documentation_reviewer

score:
0.98

comment:
"Correct. OAuth is not supported."
```

Or:

```text
feedback_type:
evaluation_failure

source:
deepeval

score:
0.42

comment:
"Generated answer incorrectly claimed OAuth support."
```

This enables:

```text
Agent output
     ↓
Reviewer
     ↓
Feedback
     ↓
Memory
     ↓
Future agent
```

---

# 7. `memory_access_log`

I'd add this once you're moving toward production.

It records how memory is actually being used.

```text
memory_access_log
────────────────────────────
id
memory_id
agent
workflow
query
similarity_score
rank
used
created_at
```

Example:

```text
agent:
documentation_engineer

workflow:
documentation_generation

query:
"How does authentication work?"

memory_id:
mem_123

similarity_score:
0.92

rank:
1

used:
true
```

This is useful for determining:

> Which memories actually help agents?

You can eventually discover that a memory is repeatedly retrieved but never used.

That could indicate:

```text
low quality
irrelevant
duplicate
outdated
```

---

# 8. `memory_consolidations`

This supports your:

```text
memory/consolidation.py
```

Suppose you have:

```text
Memory A
"JWT is used."

Memory B
"Authentication uses JWT."

Memory C
"JWT expires after 60 minutes."
```

The curator may consolidate them.

Record that operation:

```text
memory_consolidations
────────────────────────────
id
project_id
operation
target_memory_id
source_memory_ids
reason
model
created_at
```

For example:

```text
operation:
merge

target_memory_id:
mem_500

source_memory_ids:
[mem_100, mem_101, mem_102]

reason:
"Duplicate authentication facts consolidated."
```

This provides an audit trail.

---

# 9. `events`

Your existing event architecture should have persistent storage too.

You previously designed:

```text
events/
├── github_events.py
├── slack_events.py
├── discord_events.py
├── scheduler_events.py
├── evaluation_events.py
└── event_bus.py
```

Those events can eventually be persisted into:

```text
events
────────────────────────────
id
project_id
event_type
aggregate_type
aggregate_id
payload
source
occurred_at
processed_at
status
```

Example:

```text
event_type:
documentation.reviewed

aggregate_type:
documentation

aggregate_id:
doc_123

payload:
{
    "approved": false,
    "feedback": "Missing rate limits"
}
```

Then:

```text
events
   ↓
Memory Curator
   ↓
memory_feedback
   ↓
memory_items
```

---

# 10. `documentation`

This isn't technically a memory table, but it becomes an important source of memory.

For example:

```text
documentation
────────────────────────────
id
project_id
path
title
content
version
commit_sha
status
created_at
updated_at
```

You can then create memory provenance:

```text
memory_sources
       │
       ▼
documentation
```

This means Draftly can distinguish:

```text
memory learned from documentation
```

from:

```text
memory inferred by an agent
```

---

# 11. `support_threads`

Similarly, support conversations become memory sources.

```text
support_threads
────────────────────────────
id
project_id
platform
external_id
question
answer
status
resolved
created_at
updated_at
```

For example:

```text
support_threads
       │
       ▼
resolved question
       │
       ▼
Memory Curator
       │
       ▼
memory_items
```

A resolved support question can become:

```text
memory_type = support_resolution
```

---

# 12. Evaluation tables

Since you're using DeepEval as the **build-loop ground truth**, I would persist evaluation results separately from memory.

Conceptually:

```text
evaluations
────────────────────────────
id
project_id
run_id
case_id
metric
score
threshold
passed
created_at
```

Then:

```text
evaluation
     │
     ├── passed
     │
     └── failed
           │
           ▼
      failure analysis
           │
           ▼
      memory candidate
```

A DeepEval failure shouldn't automatically become a permanent memory.

Instead:

```text
DeepEval
   ↓
Failure
   ↓
Failure Analyzer
   ↓
Memory Candidate
   ↓
Memory Curator
   ↓
memory_items
```

This avoids polluting long-term memory with every transient evaluation failure.

---

# 13. The core memory relationships

Your relational structure can therefore look like:

```text
                         projects
                            │
              ┌─────────────┼──────────────┐
              │             │              │
              ▼             ▼              ▼
        memory_items   documentation   support_threads
              │
     ┌────────┼──────────┐
     │        │          │
     ▼        ▼          ▼
embeddings sources    feedback
     │        │
     │        ├───────────────┐
     │        │               │
     ▼        ▼               ▼
 CockroachDB source       evaluations
 vector index
              │
              ▼
        memory_links
              │
              ▼
       consolidation
```

---

# 14. What I would actually create first

Don't implement every table immediately.

For your current Draftly stage, I'd start with these **seven**:

```text
001_projects.sql
002_memory_items.sql
003_memory_embeddings.sql
004_memory_sources.sql
005_memory_links.sql
006_memory_feedback.sql
007_events.sql
```

Then add:

```text
008_memory_access_log.sql
009_memory_consolidations.sql
010_documentation.sql
011_support_threads.sql
012_evaluations.sql
```

as the corresponding subsystems mature.

---

# 15. Recommended memory schema

The most important part is:

```text
                    memory_items
                         │
          ┌──────────────┼──────────────┐
          │              │              │
          ▼              ▼              ▼
 memory_embeddings  memory_sources  memory_feedback
          │              │
          │              ▼
          │          evidence
          │
          ▼
    vector retrieval

memory_items
      │
      ▼
memory_links
      │
      ▼
memory graph

memory_items
      │
      ▼
memory_access_log
      │
      ▼
retrieval optimization

memory_items
      │
      ▼
memory_consolidations
      │
      ▼
long-term memory maintenance
```

---

# 16. One important design decision: don't duplicate memory everywhere

I would **not** create separate tables such as:

```text
human_memories
support_memories
github_memories
documentation_memories
evaluation_memories
```

That will become cumbersome.

Instead, use:

```text
memory_items
```

with:

```text
memory_type
source_type
namespace
metadata
```

For example:

```text
memory_items
────────────────────────────────────────────
id         = mem_123
type       = human_correction
namespace  = project:acme
content    = OAuth isn't supported
confidence = 0.99
importance = 0.95
```

Another:

```text
memory_items
────────────────────────────────────────────
id         = mem_124
type       = evaluation_failure
namespace  = project:acme
content    = Documentation omitted rate limits
confidence = 0.85
importance = 0.80
```

Same table, different semantic memory.

---

# 17. The final Draftly memory flow

With your existing architecture, the complete system becomes:

```text
                    AGENTS
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
 Documentation      Support      Research
 Engineer           Engineer      Agent
          │            │            │
          └────────────┼────────────┘
                       ▼
                  Memory Tools
                       │
                       ▼
                 Memory Manager
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
      Retrieval     Ranking    Consolidation
          │            │            │
          └────────────┼────────────┘
                       ▼
                 Memory Repository
                       │
              ┌────────┴─────────┐
              ▼                  ▼
       memory_items       memory_sources
              │
       ┌──────┼────────┬───────────┐
       ▼      ▼        ▼           ▼
 embeddings links   feedback    access log
       │
       ▼
 CockroachDB Vector Index
       │
       ▼
 CockroachDB
```

And the learning loop:

```text
GitHub / Slack / Discord
          │
          ▼
       Agents
          │
          ▼
       Workflows
          │
          ▼
     Generated output
          │
     ┌────┴─────┐
     ▼          ▼
 Human       DeepEval
 Review       Evaluation
     │          │
     └────┬─────┘
          ▼
    Feedback / Failure
          │
          ▼
    Memory Curator
          │
          ▼
   memory_items
          │
          ▼
      Embedding
          │
          ▼
 CockroachDB Vector Index
          │
          ▼
     Future runs
```

**That's the core of Draftly's agentic memory.**

The database isn't the "brain." **CockroachDB is the durable substrate; the Memory Curator, Memory Manager, retrieval/ranking/consolidation logic, and agents collectively make the memory system agentic.**
