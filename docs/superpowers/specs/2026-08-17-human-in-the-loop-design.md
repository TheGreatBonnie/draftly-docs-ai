# Human-in-the-Loop (HITL) Design Spec

**Date:** 2026-08-17
**Status:** Approved
**Scope:** Tool-level interrupt system for publish/send operations using native deepagents `interrupt_on` + LangGraph checkpointing

---

## 1. Problem

Draftly's agent auto-executes all tool calls, including side-effecting operations that publish to Slack, Discord, create GitHub PRs, or publish documentation changes. There is no human approval gate before these external-facing actions execute. The codebase has partial HITL scaffolding (domain models, workflow functions, Discord/Slack stubs) but no connected system.

## 2. Goals

- Interrupt agent execution before publish/send tool calls for human approval
- Support approval via both Slack and Discord interactive messages
- Use native deepagents `interrupt_on` parameter (not a custom workflow system)
- Maintain the existing fire-and-forget workflow model (event-driven, background execution)
- Zero changes to read-only or internal-write tools (auto-execute)

## 3. Non-Goals

- Web UI review dashboard (future work, enabled by this design but not built here)
- Approval for internal writes (memory, DB) — low-risk, auto-execute
- Per-workflow HITL policies — uniform policy across all workflows
- Custom interrupt logic inside tool functions — interrupt_at the framework level

---

## 4. Architecture

### 4.1 End-to-End Flow

```
Pipeline fires workflow (github/slack/discord event)
    │
    ├─ Agent runs, calls a publish/send tool
    │  interrupt_on fires → agent pauses
    │  LangGraph checkpoint saves state to CockroachDB
    │  result.interrupts contains pending actions
    │
    ├─ Pipeline detects result.interrupts
    │  → ReviewNotificationService.dispatch()
    │  → Creates review record in `reviews` table
    │  → Looks up org reviewers from `reviewers` table
    │  → Sends interactive message to Slack + Discord
    │
    ├─ Reviewer clicks Approve / Reject / Revise
    │  → Slack Bolt action handler OR Discord interaction webhook
    │  → Routes to ReviewDecisionService.decide()
    │
    └─ ReviewDecisionService.decide()
       → Records decision in `reviews` table
       → Resumes agent via Command(resume={"decisions": [...]})
       → Agent executes tool (approve) or receives rejection feedback (reject)
       → Updates Slack/Discord message to show result
       → If new interrupts produced, dispatches those too
```

### 4.2 Key Invariant

The agent never knows whether it is being reviewed by Slack, Discord, or a web UI. The interrupt/resume mechanism is platform-agnostic. The notification service and approval endpoints are the only platform-aware components.

---

## 5. Components

### 5.1 Checkpointer Wiring

**Files changed:**
- `app/composition/agents.py` — wire checkpointer into agent creation
- `app/config.py` — add `checkpoint_database_url` setting (reuses main CockroachDB URL)
- `agents/draftly_agent.py` — no changes (already accepts `checkpointer` param)

**Implementation:**

```python
# app/composition/agents.py
from langgraph.checkpoint_postgres.aio import AsyncPostgresSaver

async def build_agents(models, tools, database_url: str) -> AgentRegistry:
    async with AsyncPostgresSaver.from_conn_string(database_url) as checkpointer:
        await checkpointer.setup()
        subagents = build_subagents(models, tools)
        root = create_draftly_agent(
            model=models.reasoning,
            middleware=[],
            tools=tools.all_tools,
            subagents=subagents,
            checkpointer=checkpointer,
            interrupt_on={
                "create_pull_request": {
                    "allowed_decisions": ["approve", "edit", "reject"],
                },
                "publish_documentation_change": {
                    "allowed_decisions": ["approve", "edit", "reject"],
                },
                "send_slack_message": {
                    "allowed_decisions": ["approve", "reject"],
                },
                "send_discord_message": {
                    "allowed_decisions": ["approve", "reject"],
                },
            },
        )
        return AgentRegistry(root=root, subagents=subagents)
```

**Checkpoint table setup:** `AsyncPostgresSaver.setup()` creates `checkpoints` and `checkpoint_blobs` tables automatically. No manual migration needed.

### 5.2 Review Persistence

**New files:**
- `persistence/migrations/022_reviews.sql`
- `persistence/repositories/reviews.py`

**Schema:**

```sql
CREATE TABLE reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id),
    thread_id STRING NOT NULL,
    workflow STRING NOT NULL,
    tool_name STRING NOT NULL,
    tool_args JSONB NOT NULL,
    action_description STRING,
    status STRING NOT NULL DEFAULT 'pending',
    reviewer_id UUID,
    decision STRING,
    decision_comment TEXT,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    notification_sent_at TIMESTAMPTZ,
    metadata JSONB DEFAULT '{}'::JSONB
);

CREATE INDEX idx_reviews_pending ON reviews(status, created_at)
    WHERE status = 'pending';
CREATE INDEX idx_reviews_org ON reviews(org_id);
CREATE INDEX idx_reviews_thread ON reviews(thread_id);
```

**Repository API:**

```python
class ReviewsRepository:
    async def create_review(self, org_id, thread_id, workflow, tool_name, tool_args,
                            action_description, expires_in_hours=24) -> ReviewRecord: ...
    async def get_review(self, review_id) -> ReviewRecord | None: ...
    async def get_pending_reviews_by_org(self, org_id) -> list[ReviewRecord]: ...
    async def record_decision(self, review_id, reviewer_id, decision, comment=None) -> ReviewRecord: ...
    async def expire_old_reviews(self) -> list[ReviewRecord]: ...
    async def mark_notification_sent(self, review_id) -> None: ...
```

### 5.3 Review Notification Service

**New file:** `services/review_notification.py`

```python
class ReviewNotificationService:
    def __init__(self, reviews_repo, slack_client, discord_client, reviewers_repo):
        ...

    async def dispatch(self, org_id: UUID, interrupts: list, config: dict):
        """Dispatch review requests for each interrupt to Slack and Discord."""
        reviewers = await self.reviewers_repo.get_active_reviewers(org_id)

        for interrupt in interrupts:
            action_request = interrupt.value["action_requests"][0]
            review_config = interrupt.value["review_configs"][0]

            # 1. Create review record
            review = await self.reviews_repo.create_review(
                org_id=org_id,
                thread_id=config["configurable"]["thread_id"],
                workflow=self._detect_workflow(action_request),
                tool_name=action_request["name"],
                tool_args=action_request["args"],
                action_description=self._format_description(action_request),
            )

            # 2. Send to Slack reviewers
            for reviewer in [r for r in reviewers if r.notify_slack and r.slack_user_id]:
                await self._send_slack_review(review, reviewer)

            # 3. Send to Discord reviewers
            for reviewer in [r for r in reviewers if r.notify_discord and r.discord_user_id]:
                await self._send_discord_review(review, reviewer)

            # 4. Mark notification sent
            await self.reviews_repo.mark_notification_sent(review.id)
```

**Slack message format** (Block Kit):

```python
blocks = [
    {
        "type": "header",
        "text": {"type": "plain_text", "text": "Review Required"}
    },
    {
        "type": "section",
        "text": {
            "type": "mrkdwn",
            "text": (
                f"*Workflow:* {review.workflow}\n"
                f"*Action:* `{review.tool_name}`\n"
                f"*Details:* {review.action_description}\n"
                f"*Expires:* <t:{int(review.expires_at.timestamp())}:R>"
            )
        }
    },
    {
        "type": "actions",
        "elements": [
            {
                "type": "button",
                "text": {"type": "plain_text", "text": "Approve"},
                "style": "primary",
                "action_id": f"approve_review:{review.id}",
            },
            {
                "type": "button",
                "text": {"type": "plain_text", "text": "Reject"},
                "style": "danger",
                "action_id": f"reject_review:{review.id}",
            },
            {
                "type": "button",
                "text": {"type": "plain_text", "text": "Revise"},
                "action_id": f"revise_review:{review.id}",
            },
        ]
    }
]
```

**Discord message format:** Reuse existing `integrations/discord/blocks.py` `build_discord_review_card()`.

### 5.4 Review Decision Service

**New file:** `services/review_decision.py`

```python
class ReviewDecisionService:
    def __init__(self, reviews_repo, agent, notification_service):
        ...

    async def decide(self, review_id: UUID, decision: str, reviewer_id: str,
                     comment: str = None, edited_args: dict = None,
                     depth: int = 0) -> ReviewDecisionResult:
        """Process a review decision and resume the agent."""
        if depth > 3:
            raise RuntimeError("Too many nested interrupts")

        review = await self.reviews_repo.get_review(review_id)
        if not review or review.status != "pending":
            return ReviewDecisionResult(already_decided=True)

        # 1. Record decision
        await self.reviews_repo.record_decision(
            review_id, reviewer_id, decision, comment
        )

        # 2. Build resume command
        if decision == "approved":
            resume_decisions = [{"type": "approve"}]
        elif decision == "rejected":
            resume_decisions = [{
                "type": "reject",
                "message": comment or "Rejected by reviewer. Do not retry this action."
            }]
        elif decision == "changes_requested":
            resume_decisions = [{
                "type": "reject",
                "message": f"Changes requested: {comment}. Please revise and retry."
            }]

        # 3. Resume agent
        config = {"configurable": {"thread_id": review.thread_id}}
        result = await self.agent.ainvoke(
            Command(resume={"decisions": resume_decisions}),
            config=config,
            version="v2",
        )

        # 4. Handle nested interrupts
        if hasattr(result, "interrupts") and result.interrupts:
            await self.notification_service.dispatch(
                review.org_id, result.interrupts, config
            )

        return ReviewDecisionResult(decision=decision, agent_result=result)
```

### 5.5 Platform Integration

**Slack (wiring existing stubs):**

File: `integrations/slack/app.py`

Slack Bolt `@app.action()` requires exact action_id strings, not parameterized routes. Two options:

**Option A (recommended):** Register a single handler that matches all review actions using a regex pattern or `re.compile`:
```python
import re

REVIEW_ACTION_PATTERN = re.compile(r"^(approve|reject|revise)_review:(.+)$")

@app.action(REVIEW_ACTION_PATTERN)
async def handle_review_action(ack, body, action):
    await ack()
    match = REVIEW_ACTION_PATTERN.match(action)
    action_type, review_id = match.group(1), match.group(2)

    reviewer_slack_id = body["user"]["id"]
    decision_map = {
        "approve": "approved",
        "reject": "rejected",
        "revise": "changes_requested",
    }

    await review_decision_service.decide(
        review_id=UUID(review_id),
        decision=decision_map[action_type],
        reviewer_id=reviewer_slack_id,
        comment=body.get("actions", [{}])[0].get("value") if action_type == "revise" else None,
    )
```

**Option B:** Register three separate handlers with exact strings (`approve_review:uuid`, etc.) — but this requires dynamic registration per review, which is more complex. Option A is cleaner.

**Discord (wiring existing handler):**

File: `app/api/routes/discord.py`

Replace TODO section (lines 126-141):
```python
# In the interaction handler, after ACTION_MAP lookup:
review_id = UUID(short_key)
await review_decision_service.decide(
    review_id=review_id,
    decision=action_result,
    reviewer_id=interaction["member"]["user"]["id"],
)
```

### 5.6 Pipeline Integration

Each pipeline checks for interrupts after agent invocation:

```python
# In run_github_pipeline(), run_slack_pipeline(), run_discord_pipeline():
result = await agent.ainvoke(messages, config=config, version="v2")

if hasattr(result, "interrupts") and result.interrupts:
    # Agent paused for human review — dispatch notifications
    await review_notification_service.dispatch(
        org_id=org_id,
        interrupts=result.interrupts,
        config=config,
    )
    return  # Don't post a reply yet — wait for review

# No interrupts — proceed as before (post reply)
await post_reply(result)
```

### 5.7 Scheduled Jobs

**Review expiry** (`workflows/scheduled/review_expiry.py`):

```python
async def run_review_expiry(context: WorkflowContext):
    expired = await context.tools.reviews.expire_old_reviews()
    for review in expired:
        # Resume agent with timeout rejection
        config = {"configurable": {"thread_id": review.thread_id}}
        await context.agent.ainvoke(
            Command(resume={"decisions": [{
                "type": "reject",
                "message": "Review timed out after 24 hours. The action was not approved."
            }]}),
            config=config,
            version="v2",
        )
        # Update Slack/Discord message to show expired status
```

Register in `app/composition/workflows.py`:
```python
"review_expiry": run_review_expiry,
```

Add to scheduler in `app/composition/workers.py`:
```python
TASK_REGISTRY["review.expiry"] = {
    "workflow": "review_expiry",
    "schedule": "0 * * * *",  # Every hour
}
```

---

## 6. File Change Summary

| File | Change Type | Description |
|------|-------------|-------------|
| `app/composition/agents.py` | Modify | Wire checkpointer + interrupt_on |
| `app/config.py` | Modify | Add checkpoint_database_url |
| `persistence/migrations/022_reviews.sql` | New | Reviews table |
| `persistence/repositories/reviews.py` | New | Reviews repository |
| `services/review_notification.py` | New | Post-interrupt notification dispatch |
| `services/review_decision.py` | New | Decision processing + agent resume |
| `integrations/slack/app.py` | Modify | Wire review action handlers |
| `app/api/routes/discord.py` | Modify | Wire review interaction handler |
| `app/pipelines/github_pipeline.py` | Modify | Check for interrupts after agent run |
| `app/pipelines/slack_pipeline.py` | Modify | Check for interrupts after agent run |
| `app/pipelines/discord_pipeline.py` | Modify | Check for interrupts after agent run |
| `workflows/scheduled/review_expiry.py` | New | Hourly expiry job |
| `app/composition/workflows.py` | Modify | Register review_expiry |
| `app/composition/workers.py` | Modify | Register expiry schedule |

---

## 7. Error Handling

| Scenario | Handling |
|----------|----------|
| Review timeout (24h) | Scheduled job expires review, resumes agent with rejection, updates messages |
| Agent crash after interrupt | Recovery job scans for `notification_sent_at IS NULL`, re-dispatches |
| Double-click (concurrent approval) | DB-level optimistic lock: `UPDATE ... WHERE status = 'pending'`, second attempt is no-op |
| Nested interrupts (approve → new tool → new interrupt) | Recursive dispatch with depth limit of 3 |
| Slack/Discord API failure | Retry with exponential backoff, mark notification as failed |
| Reviewer not found in platform | Log warning, skip that platform, notify other reviewers |

---

## 8. Testing Strategy

- **Unit tests**: ReviewsRepository CRUD, ReviewNotificationService dispatch logic, ReviewDecisionService decide + resume flow
- **Integration tests**: Slack Bolt action handler wiring, Discord interaction handler wiring, pipeline interrupt detection
- **End-to-end test**: Mock agent with `interrupt_on` tool → verify review record created → simulate button click → verify agent resumes
- **Edge case tests**: Concurrent decisions, expired reviews, nested interrupts, missing reviewers
