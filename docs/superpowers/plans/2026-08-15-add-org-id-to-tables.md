# Add org_id to Tables Missing It - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `org_id` column to 8 tables that currently lack it, by modifying existing migration files, to ensure proper multi-tenant data isolation and query performance.

**Architecture:** The codebase has two patterns for org_id: (1) standalone tables with `org_id STRING REFERENCES organizations(clerk_org_id)` (e.g., memory_items, events, jobs), and (2) child tables linked via FK to parent tables. We'll add org_id to all 8 tables following pattern (1) for consistency.

**Tech Stack:** Python (backend), SQL migrations for CockroachDB, pytest for testing

**Spec:** This plan implements multi-tenant data isolation by adding org_id to all tables missing it.

## Global Constraints

- Migrations use CockroachDB SQL dialect (VECTOR, JSONB, etc.)
- Modify **existing** migration files rather than creating new ones
- Python uses `from __future__ import annotations` and pydantic dataclasses
- Tests use pytest with async test patterns
- All org_id columns use `org_id STRING REFERENCES organizations(clerk_org_id) ON DELETE CASCADE`

---

### Task 1: Add org_id to memory_sources table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/004_memory_sources.sql`
- Modify: `draftly-docs-agent/integrations/cockroachdb/memory_sources_store.py`

**Interfaces:**
- Consumes: N/A (new column)
- Produces: `MemorySourcesStore.insert()` accepts `org_id` parameter

- [ ] **Step 1: Append ALTER to existing migration 004**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE memory_sources
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_memory_sources_org
ON memory_sources (org_id);
```

- [ ] **Step 2: Update MemorySourcesStore.insert() to accept org_id**

- [ ] **Step 3: Find callers of MemorySourcesStore.insert and update them**
  - Check `memory/manager.py` and related code

- [ ] **Step 4: Write/update tests**

- [ ] **Step 5: Commit**

---

### Task 2: Add org_id to memory_links table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/005_memory_links.sql`
- Modify: `draftly-docs-agent/integrations/cockroachdb/memory_links_store.py`

**Interfaces:**
- Consumes: N/A
- Produces: `MemoryLinksStore.insert()` accepts `org_id` parameter

- [ ] **Step 1: Append ALTER to existing migration 005**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE memory_links
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_memory_links_org
ON memory_links (org_id);
```

- [ ] **Step 2: Update MemoryLinksStore.insert() to accept org_id**

- [ ] **Step 3: Find and update callers**

- [ ] **Step 4: Write/update tests**

- [ ] **Step 5: Commit**

---

### Task 3: Add org_id to memory_feedback table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/006_memory_feedback.sql`
- Modify: `draftly-docs-agent/integrations/cockroachdb/memory_feedback_store.py`

**Interfaces:**
- Consumes: N/A
- Produces: `MemoryFeedbackStore.insert()` accepts `org_id` parameter

- [ ] **Step 1: Append ALTER to existing migration 006**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE memory_feedback
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_memory_feedback_org
ON memory_feedback (org_id);
```

- [ ] **Step 2: Update MemoryFeedbackStore.insert() to accept org_id**

- [ ] **Step 3: Find and update callers**

- [ ] **Step 4: Write/update tests**

- [ ] **Step 5: Commit**

---

### Task 4: Add org_id to memory_access_log table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/008_memory_access_log.sql`
- Modify: `draftly-docs-agent/integrations/cockroachdb/memory_access_log_store.py`

**Interfaces:**
- Consumes: N/A
- Produces: `MemoryAccessLogStore.insert()` accepts `org_id` parameter

- [ ] **Step 1: Append ALTER to existing migration 008**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE memory_access_log
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_memory_access_log_org
ON memory_access_log (org_id);
```

- [ ] **Step 2: Update MemoryAccessLogStore.insert() to accept org_id**

- [ ] **Step 3: Update callers in MemoryRepository.record_access() to pass org_id**

- [ ] **Step 4: Write/update tests**

- [ ] **Step 5: Commit**

---

### Task 5: Add org_id to support_messages table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/011_support_threads.sql`
- Modify: `draftly-docs-agent/persistence/repositories/support.py`

**Interfaces:**
- Consumes: support_threads table (has org_id)
- Produces: SupportRepository.save_message() accepts org_id parameter

- [ ] **Step 1: Append ALTER to existing migration 011**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE support_messages
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_support_messages_org
ON support_messages (org_id);
```

- [ ] **Step 2: Update SupportRepository.save_message() to include org_id**

- [ ] **Step 3: Update callers (SupportRepository.save_thread() saves sub-messages)**

- [ ] **Step 4: Write/update tests**

- [ ] **Step 5: Commit**

---

### Task 6: Add org_id to delivery_plans table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/014_delivery.sql`
- Modify: `draftly-docs-agent/domain/delivery/models.py`
- Modify: `draftly-docs-agent/domain/delivery/services.py`
- Modify: `draftly-docs-agent/domain/delivery/repositories.py`
- Modify: `draftly-docs-agent/persistence/repositories/delivery.py`
- Modify: `draftly-docs-agent/tools/delivery/prepare_documentation_change.py`

- [ ] **Step 1: Append ALTER to existing migration 014**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE delivery_plans
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_delivery_plans_org
ON delivery_plans (org_id);
```

- [ ] **Step 2: Add org_id to DeliveryPlan dataclass**

- [ ] **Step 3: Update DeliveryService.prepare_documentation_change() to accept org_id**

- [ ] **Step 4: Update DeliveryRepository.save_plan() and get_plan() for org_id**

- [ ] **Step 5: Update tool function signatures to accept and pass org_id**

- [ ] **Step 6: Write/update tests**

- [ ] **Step 7: Commit**

---

### Task 7: Add org_id to delivery_commits table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/014_delivery.sql`
- Modify: `draftly-docs-agent/domain/delivery/models.py`
- Modify: `draftly-docs-agent/domain/delivery/services.py`
- Modify: `draftly-docs-agent/persistence/repositories/delivery.py`

- [ ] **Step 1: Append ALTER to existing migration 014**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE delivery_commits
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_delivery_commits_org
ON delivery_commits (org_id);
```

- [ ] **Step 2: Add org_id to CommitResult dataclass**

- [ ] **Step 3: Update DeliveryService.create_commit() and publish_documentation_change() to accept org_id**

- [ ] **Step 4: Update DeliveryRepository.save_commit()**

- [ ] **Step 5: Update tool function signatures**

- [ ] **Step 6: Write/update tests**

- [ ] **Step 7: Commit**

---

### Task 8: Add org_id to delivery_pull_requests table

**Files:**
- Modify: `draftly-docs-agent/persistence/migrations/014_delivery.sql`
- Modify: `draftly-docs-agent/domain/delivery/models.py`
- Modify: `draftly-docs-agent/domain/delivery/services.py`
- Modify: `draftly-docs-agent/persistence/repositories/delivery.py`

- [ ] **Step 1: Append ALTER to existing migration 014**

```sql

-- Add org_id for multi-tenant data isolation
ALTER TABLE delivery_pull_requests
ADD COLUMN IF NOT EXISTS org_id STRING
    REFERENCES organizations(clerk_org_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_delivery_pull_requests_org
ON delivery_pull_requests (org_id);
```

- [ ] **Step 2: Add org_id to PullRequestResult dataclass**

- [ ] **Step 3: Update DeliveryService.create_pull_request() and publish_documentation_change() to accept org_id**

- [ ] **Step 4: Update DeliveryRepository.save_pull_request()**

- [ ] **Step 5: Update tool function signatures**

- [ ] **Step 6: Write/update tests**

- [ ] **Step 7: Commit**

---

## Migration Strategy

1. Modify existing migration files by appending ALTER statements:
   - `004_memory_sources.sql` - memory_sources
   - `005_memory_links.sql` - memory_links
   - `006_memory_feedback.sql` - memory_feedback
   - `008_memory_access_log.sql` - memory_access_log
   - `011_support_threads.sql` - support_messages
   - `014_delivery.sql` - delivery_plans, delivery_commits, delivery_pull_requests
2. Use `ADD COLUMN IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` for idempotency
3. Use `ON DELETE CASCADE` on FK for automatic cleanup

## Testing Strategy

1. Check existing test patterns: `tests/` directory structure
2. Verify mock client behavior for new org_id parameter
3. Test that org_id is properly passed through service → repository → DB layers
4. Test cascade delete behavior (optional, may need integration test)

## Rollback Strategy

Each migration is additive (ADD COLUMN). To rollback:
```sql
ALTER TABLE <table> DROP COLUMN IF EXISTS org_id;
DROP INDEX IF EXISTS idx_<table>_org;
```