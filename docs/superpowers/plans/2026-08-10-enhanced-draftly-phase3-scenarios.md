# Enhanced Draftly — Phase 3 RelayOps Scenarios Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Depends on:** Phases 0–2 complete.

**Goal:** Exercise the full platform against the remaining RelayOps scenarios — the fictional-startup flywheel. Each scenario is defined as a golden (input events, expected impacts, doc checks), run by a scenario runner, and verified end-to-end. The score timeline (96 → 84 → 97 pattern) is recorded in `documentation_scores`.

**Architecture notes:** a scenario = (1) a sequence of git operations / fixture events applied to the RelayOps checkout, (2) expected impact assertions, (3) doc checks, (4) a before/after score delta. Scenarios reuse Phase 1–2 machinery (normalizers, handlers, build loop, drift, persistence); only new glue and fixtures are written per scenario. The runner is deterministic by default (`RubricGate`) with an LLM flag.

**Working directory:** all commands from `/Applications/Projects/hackathon/draftly-ai/draftly`. Commits to the root repo.

---

## Task 1: Scenario runner framework + support fixtures

**Files:**
- Create: `draftly/simulations/runner.py`
- Create: `draftly/simulations/support/__init__.py`
- Create: `draftly/simulations/support/slack_conversations.json`
- Create: `draftly/simulations/support/discord_conversations.json`
- Create: `draftly/tests/simulations/test_runner.py`

- [ ] **Step 1: Tests**
- `Scenario` pydantic model (id, name, setup_events, event_factory, expected_impact, checks, score_version).
- `run_scenario(org, scenario, gate)` executes: apply events → run chain → assert impact (severity + affected docs) → evaluate checks → record scores → return `ScenarioResult` (passed, failures, score_before, score_after).
- Support fixtures load from JSON: each entry is a `slack.support_question` / `discord.support_question` payload (text, channel, ts).

- [ ] **Step 2: Fail** — `ModuleNotFoundError: No module named 'simulations.runner'`.

- [ ] **Step 3: Implementation**
- `simulations/runner.py`: `Scenario`, `ScenarioResult`; `apply_event(event_factory, git, org)`; `run_scenario(...)` reusing `runtime.handlers` where registered, else the deterministic Phase 1 chain; `run_all(org, gate, only: list[str] | None = None)`.
- `simulations/support/*.json`: 6–8 Slack + 3–4 Discord fixture conversations covering the scenarios below (retry config questions, auth questions, CLI confusion, API v2 questions).
- `scripts/run_scenarios.py`: CLI runner (`--only <id>`), prints a table, exits nonzero on failure.

- [ ] **Step 4: Verify** — framework tests green; `run_scenarios.py` lists scenarios with no failures yet registered (placeholders).

- [ ] **Step 5: Commit** — `feat(draftly): scenario runner framework and support fixtures`

---

## Task 2: Scenario — Release drift

**Files:**
- Create: `draftly/simulations/scenarios/release_drift.py`
- Edit: `draftly/tests/simulations/test_scenarios.py` (shared scenario test file)

- [ ] **Steps 1–3**
- Git setup: tag `v0.3.0` on main after committing a new feature (e.g., `src/relayops/webhooks.py` adds signature verification).
- Events: `github.release.created` (tag v0.3.0).
- Expected: impact HIGH on `docs/webhooks.md`; release-drift check records `drift_records`; doc checks assert the release's new capability is documented after the change.
- Score: before (96) → after (97) recorded under version `v0.3.0`.

- [ ] **Step 4: Verify** — scenario passes deterministically; drift row exists.

- [ ] **Step 5: Commit** — `feat(draftly): release-drift scenario`

---

## Task 3: Scenario — Slack gap

**Files:**
- Create: `draftly/simulations/scenarios/slack_gap.py`
- Add: `draftly/integrations/slack.py`

- [ ] **Steps 1–3**
- `integrations/slack.py`: `replay_support_fixture(fixture) -> DocumentationEvent` via `normalize_slack_message` (Phase 0); `SimulatedSlackClient` iterating `simulations/support/slack_conversations.json`.
- Fixture topic: three users ask "how do I set retry backoff?" → support-mining gap → `documentation_decisions` "Support gap: retry backoff" → docs change adds the example.
- Expected: `slack.support_question` events stored+deduped; gap proposal exists; affected doc `docs/workflows.md` updated; score delta recorded.

- [ ] **Step 4: Verify** — scenario passes; 3 fixture events stored; decision row present.

- [ ] **Step 5: Commit** — `feat(draftly): slack support-gap scenario with fixture replay`

---

## Task 4: Scenario — Discord confirmation

**Files:**
- Create: `draftly/simulations/scenarios/discord_confirmation.py`
- Add: `draftly/integrations/discord.py`
- Edit: `draftly/runtime/normalizers.py` (add `normalize_discord_message`)

- [ ] **Steps 1–3**
- `normalize_discord_message` → `EventType.DISCORD_SUPPORT_QUESTION` (entity_id `channel:message_id`), skipping bot messages/empty text (mirror the Slack normalizer).
- `integrations/discord.py`: `replay_discord_fixture(...)` over `discord_conversations.json`.
- Fixture: a question that turns out to already be answered in docs → the run **confirms** the existing doc (no change, an evidence note in the decision row) — the "confirmation" scenario.

- [ ] **Step 4: Verify** — scenario passes; event stored; no unnecessary change produced (change count 0).

- [ ] **Step 5: Commit** — `feat(draftly): discord confirmation scenario and normalizer`

---

## Task 5: Scenario — Scheduled audit

**Files:**
- Create: `draftly/simulations/scenarios/scheduled_audit.py`

- [ ] **Steps 1–3**
- Events: `scheduled.documentation_audit` (manual trigger) → audit run.
- Git setup: a doc is intentionally left stale (e.g., `docs/getting-started.md` still says `pip install relayops` while `pyproject.toml` now uses `uv`).
- Expected: freshness audit flags the page (`drift_records`), impact MEDIUM, change updates the page, checks pass, score recorded.

- [ ] **Step 4: Verify** — scenario passes; drift row references the stale doc with evidence.

- [ ] **Step 5: Commit** — `feat(draftly): scheduled audit scenario`

---

## Task 6: Scenario — Bad example catch

**Files:**
- Create: `draftly/simulations/scenarios/bad_example.py`
- Create: `draftly/evaluations/datasets/bad_example.json`

- [ ] **Steps 1–3**
- Seed a doc containing a wrong example (e.g., `docs/cli.md` shows `relayops workflow deploy` with a flag that does not exist).
- Events: manual `manual.documentation_review`.
- Expected: the build loop's grounding/accuracy checks fail on the bad example → Evaluation Agent directive → repair replaces the example with a correct one → gate green.
- Dataset `bad_example.json` registers as a CI golden (Phase 2 CI gate picks it up).

- [ ] **Step 4: Verify** — scenario passes; a repair occurred (repairs ≥ 1 in the run); the wrong flag is gone from the final doc.

- [ ] **Step 5: Commit** — `feat(draftly): bad-example catch scenario and dataset`

---

## Task 7: Scenario — Breaking auth change (API key → token)

**Files:**
- Create: `draftly/simulations/scenarios/breaking_auth.py`

- [ ] **Steps 1–3**
- Git setup: `src/relayops/auth.py` switches from `RELAYOPS_API_KEY` to `RELAYOPS_TOKEN` (breaking change) in a merged PR (`github.pr.merged`).
- Expected: severity HIGH; `docs/authentication.md` and `docs/getting-started.md` affected; the negative grounding check (`RELAYOPS_TOKEN` must appear correctly — Phase 1 dataset pattern) drives repairs until the migration guide exists; score delta.

- [ ] **Step 4: Verify** — scenario passes; both docs updated; checks include the migration note; grounding holds (no invented APIs).

- [ ] **Step 5: Commit** — `feat(draftly): breaking auth change scenario`

---

## Task 8: Scenario — API v1→v2 migration

**Files:**
- Create: `draftly/simulations/scenarios/api_v2.py`

- [ ] **Steps 1–3**
- Git setup: `client.py` adds `/v2/workflows` endpoints (non-breaking add).
- Events: `github.pr.merged` + release.
- Expected: impact MEDIUM/HIGH on `docs/api-reference.md`; change documents `/v2` endpoints with a deprecation note for `/v1`; consistency check passes (both versions documented consistently).

- [ ] **Step 4: Verify** — scenario passes; api-reference covers `/v2` and the `/v1` deprecation note.

- [ ] **Step 5: Commit** — `feat(draftly): api v1-to-v2 migration scenario`

---

## Task 9: Scenario — Deliberate wrong CLI docs + score timeline (96 → 84 → 97)

**Files:**
- Create: `draftly/simulations/scenarios/wrong_cli_docs.py`
- Create: `draftly/scripts/score_timeline.py`

- [ ] **Steps 1–3**
- Git setup: someone edits `docs/cli.md` with wrong command names and commits directly to main (a "docs drift" injection).
- Events: scheduled freshness audit.
- Expected: score drops (96 → 84 equivalent: the rubric fails multiple checks), drift recorded, repair restores docs, score returns (→ 97).
- `scripts/score_timeline.py`: runs scenarios 2–9 in order, records `documentation_scores` after each, prints the timeline (the demo graph data: 96 → 84 → 97 pattern across the sequence).

- [ ] **Step 4: Verify** — timeline script output shows the drop and recovery; `documentation_scores` rows exist for each version marker.

- [ ] **Step 5: Commit** — `feat(draftly): wrong-cli-docs scenario and score timeline recorder`

---

## Task 10: Phase 3 verification

- [ ] **Step 1** — `uv run ruff check . && uv run mypy . && uv run pytest tests/ -v` all green (unit + live-DB).
- [ ] **Step 2** — `uv run python -m scripts.run_scenarios` — all scenarios pass deterministically; with `--llm` and `REQUESTY_API_KEY` the DeepEval/LLM path runs.
- [ ] **Step 3** — `uv run python -m scripts.score_timeline` prints the 96 → 84 → 97 timeline.
- [ ] **Step 4** — CI green on a push (including the Phase 2 dataset gate).

Commit any verification fixes with a descriptive message.

---

## Out of scope (later plans)

- Phase 4: frontend dashboard. Phase 5: hardening.
