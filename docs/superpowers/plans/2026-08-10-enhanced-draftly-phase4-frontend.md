# Enhanced Draftly — Phase 4 Frontend Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Depends on:** Phases 0–3 complete.

**Goal:** Ship the Documentation Health dashboard by extending the existing `frontend/` Next.js submodule and adding the backing FastAPI endpoints. The dashboard shows: documentation score timeline, open drift, open docs PRs, DeepEval score, support gaps; a drift list with "why Draftly flagged this" evidence drill-down; evaluation results; review/approve controls that resume paused runs; and an activity feed.

**Architecture notes:** the `frontend/` submodule is the legacy dashboard app (Next.js). Reuse its layout/shell; add a new page set for Draftly. The API base URL points at the running FastAPI (`http://localhost:8000`). Auth: Clerk on the frontend; the backend verifies Clerk JWTs (Phase 0 `app/auth.py`) — pass the Clerk token from the frontend as `Authorization: Bearer <token>`.

**Working directory:** `frontend/` commands from `/Applications/Projects/hackathon/draftly-ai/frontend`; backend changes from `draftly/`. Commits to the root repo.

---

## Task 1: Dashboard aggregate API

**Files:**
- Create: `draftly/app/routes/dashboard.py`
- Edit: `draftly/app/main.py` (include router)
- Create: `draftly/tests/app/test_dashboard.py`

- [ ] **Step 1: Test** (live-DB) — seed scores/drift/evals/reviews, then assert:
- `GET /api/dashboard` returns `{score_timeline, open_drift, open_docs_prs, deepeval_score, support_gaps, recent_activity}`.
- `score_timeline`: `documentation_scores` rows ordered (repository filter via org).
- `open_drift`: count + latest 5 from `drift_records` where status open.
- `open_docs_prs`: `publication_records` with status `opened`/`draft`.
- `deepeval_score`: latest `evaluation_runs` avg score.
- `support_gaps`: latest `documentation_decisions` with title starting `Support gap:`.
- `recent_activity`: union of latest agent_runs / evaluation_runs / human_reviews with type + timestamp.

- [ ] **Step 2: Fail** — `ModuleNotFoundError: No module named 'app.routes.dashboard'`.

- [ ] **Step 3: Implementation** — `app/routes/dashboard.py` with one endpoint composing the aggregates via `runtime/persistence.py` helpers (add `list_open_drift`, `count_open_docs_prs`, `latest_eval_score`, `support_gap_decisions`, `recent_activity` there). Auth via `Depends(get_org_id)`.

- [ ] **Step 4: Verify** — test green against live cluster; `/api/dashboard` renders JSON at `http://localhost:8000/api/dashboard`.

- [ ] **Step 5: Commit** — `feat(draftly): dashboard aggregate API`

---

## Task 2: Frontend shell — Draftly pages, Clerk session, API client

**Files (in `frontend/`):**
- Edit: `frontend/package.json` (add `@clerk/nextjs` if not present)
- Create: `frontend/src/app/draftly/layout.tsx` (if app router) or extend the existing layout
- Create: `frontend/src/lib/draftly-api.ts`
- Edit: `frontend/.env.local.example` (add `NEXT_PUBLIC_API_URL`)

- [ ] **Step 1: Spec** — `draftly-api.ts` exposes typed fetchers: `getDashboard()`, `getDrift()`, `getEvaluations()`, `getReviews()`, `postReviewDecision(id, decision, feedback)`, `getActivity()`, all attaching the Clerk token (`useAuth().getToken()` → Bearer header) with `NEXT_PUBLIC_API_URL` fallback `http://localhost:8000`.

- [ ] **Step 2: Implement** — shell route group `/draftly` with a sidebar (Score, Drift, Evaluations, Reviews, Activity) and the API client module.

- [ ] **Step 3: Verify** — `npm run build` (or the submodule's build script) succeeds; a page in the group fetches and renders `GET /api/dashboard` against the live API with a valid Clerk test token.

- [ ] **Step 4: Commit** — `feat(frontend): draftly shell, Clerk session, API client`

---

## Task 3: Score timeline + health cards page

**Files (in `frontend/`):**
- Create: `frontend/src/app/draftly/page.tsx` (overview)

- [ ] **Steps**
- Score timeline: render `score_timeline` as an SVG/line chart (no new heavy chart dep — hand-rolled SVG or a small existing util in the submodule) with version markers (baseline, v0.2.0 … v0.9.0) from `documentation_scores`.
- Health cards: Score (current), Open drift (count), Open docs PRs, DeepEval score, Support gaps — each linking to its page.
- Empty states when the API returns empty lists.

- [ ] **Verify** — page renders against live data after running Phase 3's score timeline; responsive at 1280px and 390px.

- [ ] **Commit** — `feat(frontend): documentation health overview with score timeline`

---

## Task 4: Drift list with evidence drill-down

**Files (in `frontend/`):**
- Create: `frontend/src/app/draftly/drift/page.tsx`
- Create: `frontend/src/app/draftly/drift/[id]/page.tsx`

- [ ] **Steps**
- List page: open `drift_records` with severity badges (low/medium/high/critical), document, evidence preview, status.
- Drill-down: for a drift id, fetch and render the full evidence (source events, eval failures referencing the document, related impact rows) — add `GET /api/drift/{id}` (live-DB test: returns evidence arrays joined from `drift_records.evidence`, `evaluation_failures` rows for the document, and linked `documentation_events`).
- "Why Draftly flagged this": render the evidence + a generated explanation block from the Evaluation Agent's stored `suggested_action`/failure reasons.

- [ ] **Verify** — drill-down renders real evidence after a drift scenario run; unresolved drift count decrements when resolved via the API.

- [ ] **Commit** — `feat(frontend): drift list and evidence drill-down`

---

## Task 5: Evaluations + review/approve controls

**Files (in `frontend/`):**
- Create: `frontend/src/app/draftly/evaluations/page.tsx`
- Create: `frontend/src/app/draftly/reviews/page.tsx`

- [ ] **Steps**
- Evaluations page: latest `evaluation_runs` (score, status, dataset/event), failure rows with severity, expandable failure detail (reason, evidence, suggested_action).
- Reviews page: pending `human_reviews` (Phase 1 API) with Approve / Revise / Reject buttons posting to `POST /api/reviews/{id}/decision`; after approve, the page reflects the resumed run (Phase 1 HITL).
- Add a confirmation step for reject/revise with optional feedback text.

- [ ] **Verify** — a paused run (create via the Phase 1 test/API) is approved from the UI and `agent_runs` shows completed; evaluations render failures with drill-down.

- [ ] **Commit** — `feat(frontend): evaluations and review controls`

---

## Task 6: Activity feed + Phase 4 verification

**Files (in `frontend/`):**
- Create: `frontend/src/app/draftly/activity/page.tsx`

- [ ] **Steps**
- Activity feed: `recent_activity` (runs, evaluations, reviews, jobs) with icons, timestamps, statuses; auto-refresh every 15s.
- Footer/nav polish to match the submodule's existing design language (reuse its CSS/design tokens; check `frontend/` conventions first).

- [ ] **Verify**
- `npm run build` green; pages render against the live API; dashboard, drift drill-down, review flow, and activity all exercised in a browser walkthrough.
- Backend: `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v` green.

- [ ] **Commit** — `feat(frontend): activity feed and phase 4 polish`

---

## Out of scope (later plans)

- Phase 5: hardening (gates surfaced in UI, online-eval sampling, async eval queue, ADLC observability, optional ECS/terraform).
