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
