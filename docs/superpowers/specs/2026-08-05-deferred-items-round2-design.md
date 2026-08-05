# Spec: Deferred Items Round 2 — Memory Versioning, Embedding Cleanup, Consolidation LLM, Stats UI

> Status: Draft (for implementation plan `../plans/2026-08-05-deferred-items-round2.md`)
> Date: 2026-08-05

## 1. Context

The agentic-memory production-readiness plan (`../plans/2026-08-02-agentic-memory-production.md`) is DONE (20/20 tasks, 405 tests passing, merged to `agent` `master` at `9851f1f`). Four deferred items remain, tracked in that plan's status section:

1. **Publish memory key versioning** — `store_memory` (`agent/src/memory/organizational.py:33-41`) upserts on `(org_id, key)` via `ON CONFLICT DO UPDATE`, silently overwriting `value`/`source`/`confidence`. No history.
2. **Old embeddings with `NULL org_id`** — migration 016 backfills `org_id = COALESCE(metadata->>'org_id', org_id)`; legacy rows whose metadata lacked `org_id` stay NULL and are unreachable (all search paths filter `org_id = $1`) yet still pollute global embedding counts and the duplicate-embedding metric.
3. **Full consolidation LLM pass** — `consolidate` (`agent/src/memory/consolidation.py:15-46`) is a stub: literal-string lesson dedupe, fixed confidence 0.6, no cross-episode synthesis.
4. **Full frontend stats UI** — the memory page (`frontend/app/(app)/memory/page.tsx`) renders only the 6 base table counts; the quality metrics added in Task 19 (stale rate, duplicate groups, reflections, resolution proxy, memory-link counts) are unused.

A fifth deferred item, the **live-cluster end-to-end workflow run**, is an ops verification task, not code; it is included as a final verification step in the implementation plan only.

## 2. Goal

Close the four code gaps in a single spec → plan → implementation cycle (TDD, same conventions as Round 1: subagent-driven execution, per-task commits, code-quality review gates, merge + push).

## 3. Repo topology

- `draftly-ai` parent repo (submodules `agent` → `draftly-ai-agent-backend.git`, `frontend` → `draftly-ai-agent-frontend.git`).
- All backend changes land in the `agent` submodule (branch off `master` at `9851f1f`).
- Frontend changes are isolated to `frontend/app/(app)/memory/page.tsx` (single file; branch off `main` at `cdab219`).
- Migrations applied via `psql` per `MIGRATIONS.md` convention; `schema.sql` kept in sync; a schema-sync test already exists (Task 12) and must be extended.

## 4. Requirements

### 4.1 Memory versioning

| ID | Requirement |
|----|-------------|
| V1 | Every `store_memory` upsert on an existing `(org_id, key)` archives the pre-image (previous `value`, `source`, `confidence`) into a new `agent_memory_versions` table atomically with the upsert. |
| V2 | New inserts (no prior row) write **no** history row. |
| V3 | The upsert itself is unchanged: `agent_memory` stays the single current row, `UNIQUE (org_id, key)` intact, reads untouched. |
| V4 | Archiving works identically with and without the `conn` argument (publish-node transactional path preserved). |
| V5 | `GET /api/memory/versions?key=...` returns the version list for an org-scoped key, ordered oldest→newest: `[{version, value, source, confidence, superseded_at}]`. Empty list for unknown key. |
| V6 | Version rows cascade-delete when the parent `agent_memory` row is deleted. |

### 4.2 Embedding `org_id` cleanup

| ID | Requirement |
|----|-------------|
| E1 | Migration backfills `embeddings.org_id` for `content_type IN ('documentation','support_threads')` from `documentation.id` / `support_threads.id` by `content_id` join. |
| E2 | Rows still `org_id IS NULL` after backfill are deleted (unreachable dead weight; no org can claim them). |
| E3 | After cleanup, `embeddings.org_id` is `NOT NULL` (every write path — `store_embedding` — always sets it). |
| E4 | Migration is idempotent and re-runnable; `schema.sql` synced; `MIGRATIONS.md` records it. |

### 4.3 Consolidation LLM pass

| ID | Requirement |
|----|-------------|
| C1 | `consolidate(org_id)` synthesizes reflections from episodes in the last 7 days **without** an existing reflection (`NOT EXISTS` guard — same idempotency as today). |
| C2 | Episodes are processed in batches (`consolidation_batch_size`, default 20) via `call_llm_structured` with the default requesty model (`llm_model`), temperature 0. |
| C3 | LLM output schema: `{reflections: [{lesson, confidence (0..1), tags, episode_indices: [int]}]}` — indices reference batch positions (no UUID echoing). |
| C4 | Each synthesized reflection stores with `episode_id = NULL`; every referenced episode is linked via `memory_links` (`relation='yields_reflection'`, the existing `link_episode_reflection`). |
| C5 | A synthesized reflection + its links are written in one `transaction()` — no partial batch. |
| C6 | Safety dedupe: an exact-match active reflection causes `increment_reflection_frequency` instead of a new row. |
| C7 | On parse failure (`parsed is None`): log, write nothing for the batch, continue with the next batch. |
| C8 | Schedule/loop unchanged (`consolidation_enabled`, `consolidation_interval_hours`); `consolidate` remains callable standalone. |

### 4.4 Frontend stats UI

| ID | Requirement |
|----|-------------|
| U1 | Memory page gains a **Memory Health** panel (below the counts grid) following the existing `glass-panel`/`glass-card`/material-icon styling. |
| U2 | Panel shows: stale memory count + rate as a progress bar; duplicate embedding groups; reflections (count + avg confidence as %); resolution proxy avg confidence as %; memory-link breakdown (relation → count rows). |
| U3 | All quality keys are optional in `MemoryStats` — render defaults (0 / empty) when absent. |
| U4 | No new dependencies; gates are `npx tsc --noEmit` and a production build. |

## 5. Design

### 5.1 Memory versioning

**Migration `018_add_memory_versions.sql`:**

```sql
CREATE TABLE IF NOT EXISTS agent_memory_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    memory_id UUID NOT NULL REFERENCES agent_memory(id) ON DELETE CASCADE,
    version INT NOT NULL,
    value JSONB,
    source STRING,
    confidence FLOAT,
    superseded_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_memory_versions_memory
    ON agent_memory_versions (memory_id, version);
```

**`store_memory` archive-on-conflict.** One atomic data-modifying CTE (single round-trip, works with `fetch_one` or `fetch_one_conn`):

```sql
WITH archived AS (
    INSERT INTO agent_memory_versions (memory_id, version, value, source, confidence)
    SELECT am.id,
           COALESCE((SELECT MAX(version) FROM agent_memory_versions v
                     WHERE v.memory_id = am.id), 0) + 1,
           am.value, am.source, am.confidence
    FROM agent_memory am
    WHERE am.org_id = $1 AND am.key = $3
    RETURNING memory_id
), upserted AS (
    INSERT INTO agent_memory
        (org_id, memory_type, key, value, source, confidence, last_accessed)
    VALUES ($1, $2, $3, $4::jsonb, $5, $6, now())
    ON CONFLICT (org_id, key)
    DO UPDATE SET value = excluded.value, source = excluded.source,
                  confidence = excluded.confidence, last_accessed = now()
    RETURNING id::text AS id
)
SELECT id FROM upserted
```

`version` derives from the current max + 1 (1 for the first archived version). Both sub-statements see the same snapshot, so `archived` always reads the pre-upsert row.

**Read API.** New route in `agent/src/api/routes/memory.py`:

```
GET /api/memory/versions?key=<string>
Authorization: Bearer <jwt>   (Depends(get_verified_token))
```

Response: ordered list (oldest→newest by `version`):

```json
[{ "version": 1, "value": {...}, "source": "slack", "confidence": 0.9,
   "superseded_at": "2026-08-05T..." }]
```

Empty `[]` when the key is unknown or has never been overwritten. The org-scoped lookup: `WHERE m.org_id = $1 AND m.key = $2` joined from `agent_memory` to `agent_memory_versions`.

### 5.2 Embedding `org_id` cleanup

**Migration `019_embeddings_org_id_cleanup.sql`:**

```sql
-- 1. Backfill from source tables by content_id
UPDATE embeddings e
SET org_id = COALESCE(
    (SELECT d.org_id FROM documentation d WHERE d.id::text = e.content_id),
    (SELECT s.org_id FROM support_threads s WHERE s.id::text = e.content_id),
    e.org_id
)
WHERE e.org_id IS NULL
  AND e.content_type IN ('documentation', 'support_threads');

-- 2. Delete true orphans (no recoverable org)
DELETE FROM embeddings WHERE org_id IS NULL;

-- 3. Enforce the invariant going forward
ALTER TABLE embeddings ALTER COLUMN org_id SET NOT NULL;
```

Idempotent: after the first run there are no NULL rows, so steps 1–2 are no-ops and step 3 is already satisfied. `content_id` is a STRING; source PKs are UUID, compared via `id::text`. Only writers today are `store_document_chunks` (→ `documentation`); `support_threads` join kept defensively for legacy rows.

**schema.sql sync:** `embeddings.org_id` becomes `NOT NULL` in `schema.sql` (fresh installs). Verified safe: `store_embedding` (`vector_store.py`) always supplies `org_id`; no other insert path exists.

### 5.3 Consolidation LLM pass

Rewrite `agent/src/memory/consolidation.py` replacing the literal-dedupe stub:

- **Query** (unchanged shape): episodes in window with `NOT EXISTS` reflection guard, ordered ascending.
- **Batching:** slice into `consolidation_batch_size` groups.
- **Prompt:** per-episode one-line summaries (question / outcome / `input_summary`), numbered, plus instruction to emit distinct, durable, cross-episode lessons with confidence and tags and the indices of episodes each lesson covers.
- **Schema:** `ConsolidatedReflection(lesson: str, confidence: float = Field(ge=0.0, le=1.0), tags: list[str] = [], episode_indices: list[int] = [])`; `ConsolidationOutput(reflections: list[ConsolidatedReflection] = [])`.
- **Call:** `call_llm_structured(prompt, ConsolidationOutput, system_prompt=_SYSTEM_PROMPT, model=settings.llm_model, provider="requesty", temperature=0.0)` → `(parsed, error)`; `None` → log + continue.
- **Dedupe:** for each lesson, exact-normalized match against active reflections → `increment_reflection_frequency`, else new reflection.
- **Conn-aware reflection helpers:** add `conn: Any = None` to `store_reflection` (→ `fetch_one_conn`) and `link_episode_reflection` (→ `execute_conn`); add a small `find_active_reflection(org_id, lesson, conn=None)` helper. With `conn=None` behavior is unchanged, so `reflect.py` keeps working untouched. (Today reflect.py is *not* transactional — that stays as-is; consolidation is the one caller requiring atomicity.)
- **Atomic batch:** inside one `transaction()`: per reflection, `store_reflection(org_id, None, lesson, confidence, tags, conn=conn)`, dedupe via `find_active_reflection(..., conn=conn)`; then `link_episode_reflection(org_id, episode_id, reflection_id, conn=conn)` per referenced episode index.
- **Config:** `consolidation_batch_size: int = 20` (new, in the `# Memory consolidation` block).
- Remove `_lesson_from_episode` (unused after rewrite).
- `consolidation_loop.py` unchanged.

### 5.4 Frontend stats UI

Single-file change to `frontend/app/(app)/memory/page.tsx`:

- New `Memory Health` panel below the counts grid, rendered from the existing `stats` state (`getMemoryStats()` on mount).
- Stale memory: `stale_memory_count` + `stale_memory_rate` rendered as a labeled progress bar (percent width, capped 0–100).
- Duplicate embedding groups: count tile.
- Reflections: `reflections.count` + `reflections.avg_confidence` as a percentage.
- Resolution proxy: `resolution_proxy_avg_confidence` as a percentage.
- Memory links: `memory_link_counts` rendered as relation → count rows (empty state: "No memory links yet.").
- Guard every key with `??` defaults so absent optional fields render 0 / empty.
- Follow existing tokens (`glass-panel`, `text-on-surface`, `text-on-surface-variant`, `text-xs`, `material-symbols-outlined` icons).

## 6. Data flow

- **Store:** publish node / knowledge API → `store_memory` → CTE archives pre-image + upserts current row → `agent_memory_versions` grows.
- **Read:** `GET /api/memory/versions?key=...` → `fetch_all` join → ordered list.
- **Consolidation:** schedule loop → `consolidate(org_id)` → batch fetch → LLM → transaction(store reflections + links).
- **Frontend:** `getMemoryStats()` → Memory Health panel (pure render of existing payload; no new endpoint).

## 7. Error handling

- **Versioning:** single CTE is atomic; no partial archive. On DB failure the whole statement fails (same behavior as today's upsert).
- **Consolidation:** `call_llm_structured` never raises; parse failure logs `consolidation_llm_failed` and skips the batch. Store/link failures inside the `transaction()` roll back the batch; loop-level `try/except` in `_run_consolidation_once` already isolates per-org failures.
- **Frontend:** absent/undefined metric keys default to 0/empty; search failures already caught in `handleSearch`.

## 8. Testing

### Backend (agent submodule)

- `store_memory` archives pre-image on conflict (assert CTE SQL contains `agent_memory_versions` + `ON CONFLICT`); new inserts write no history; version increments on successive overwrites (1, 2, …).
- Version route: ordered response shape, empty for unknown key, org scoping.
- Schema-sync test (existing Task 12 pattern) extended to cover `agent_memory_versions` (018) and `embeddings.org_id NOT NULL` (019).
- Consolidation: mocked `call_llm_structured` → reflections + links created in one transaction (conn-aware helpers used); dedupe increments frequency; parse-failure writes nothing; idempotency (`NOT EXISTS`); batch-size slicing; `store_reflection`/`link_episode_reflection` still work with `conn=None`.

### Frontend

- `npx tsc --noEmit` clean; production build succeeds; existing memory-page behavior unchanged (counts grid + search intact).

## 9. Out of scope

- Live-cluster end-to-end workflow run (ops verification; final plan step only).
- Publishing memory history into the existing review/dashboard UI (version list API consumers).
- A `version` read-back in `search_memory` / retrieval paths.
- Making `embeddings.content_type`/`content_id` NOT NULL.
- Renaming/UX overhaul of the memory page beyond the added panel.

## 10. Verification commands (run in `agent/`)

- `uv run pytest`
- `uv run ruff check src tests` (gate: clean on touched files; 28 pre-existing errors in untouched test files are baseline)
- `uv run mypy src` (gate: only the pre-existing `src/integrations/slack_mcp.py:47` error)
- Frontend: `npx tsc --noEmit` (and production build) in `frontend/`
