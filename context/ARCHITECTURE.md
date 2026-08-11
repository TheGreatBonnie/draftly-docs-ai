# System Architecture

Draftly is a multi-tenant AI documentation agent that turns support threads
from Slack, Discord, GitHub issues, or the CLI into production-quality
markdown documentation. Inbound signals flow through a deterministic
LangGraph pipeline (ingest → memory_retrieve → research → synthesize →
write_docs → ai_review → human_review|publish → collect_trace → reflect),
with each node owning a single responsibility. The pipeline combines hybrid
retrieval (semantic, episodic, organizational, and reviewer memory) with
web research, rubric-graded AI review with up to three passes, and a
human-in-the-loop approval step before anything is published or replied to
the originating platform. Persistent state, memory, embeddings, and
telemetry live in CockroachDB (30 tables, C-SPANN vector index); all LLM
calls are routed through the Requesty proxy (NVIDIA fallback). A
hill-climbing loop analyzes production traces and generates human-approved
improvement proposals that self-tune prompts, rubrics, and tool configs.
The system is orchestrated by a FastAPI backend with Clerk JWT
authentication and a Next.js review dashboard.

## High-Level Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        External Sources                         │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐             │
│  │  Slack  │  │ Discord │  │  GitHub │  │   CLI   │             │
│  └────┬────┘  └────┬────┘  └────┬────┘  └────┬────┘             │
└───────┼─────────────┼───────────┼─────────────┼─────────────────┘
        │             │           │             │
        ▼             ▼           ▼             ▼
┌─────────────────────────────────────────────────────────────────┐
│                  FastAPI Webhooks & API Routes                  |
│  /api/slack  │  /api/discord  │  /api/github  │  /api/clerk  ...│
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                  LangGraph State Machine (10 nodes + tracing)            │
│                                                                          │
│  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐              │
│  │ Ingest │─▶│Memory  │─▶│Research│─▶│Synthe- │─▶│Write   │              │
│  │(hybrid)│  │Retrieve│  │(hybrid)│  │size    │  │Docs    │              │
│  └────────┘  └────────┘  └────────┘  └────────┘  └───┬────┘              │
│                                                       │                  │
│                          ┌─────── rubric grading ◀────┘                  │
│                          │                                               │
│                          ▼                                               │
│                   ┌────────────┐                                         │
│              ┌───▶│  AI Review │───┐                                     │
│              │    │  (rubric)  │   │                                     │
│              │    └────────────┘   │                                     │
│              │ needs_revision      │ satisfied                           │
│              │                     ▼                                     │
│              │              ┌────────────┐                               │
│              └──────────────│   Human    │                               │
│                             │   Review   │                               │
│                             │(interrupt) │                               │
│                             └──┬───┬───┬─┘                               │
│                     approve    │   │  revise    reject                   │
│                                ▼   │   ▼                                 │
│                         ┌────────┐ │ ┌────────┐                          │
│                         │Publish │ │ │ Write  │──┐                       │
│                         └────┬───┘ │ │ Docs   │◀─┘                       │
│                              │     │ └────────┘                          │
│                              └─────┼──────┐                              │
│                                    ▼      ▼                              │
│                          ┌─────────────────────┐                         │
│                          │     collect_trace    │                        │
│                          └──────────┬──────────┘                         │
│                                     ▼                                    │
│                          ┌─────────────────────┐                         │
│                          │       reflect        │                        │
│                          └──────────┬──────────┘                         │
│                                     ▼                                    │
│                                    END                                   │
└──────────────────────────────────────────┬───────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│  CockroachDB  │   │  LLM APIs     │   │  Review       │
│  (30 tables)  │   │ (Requesty /   │   │  Dashboard    │
│  + C-SPANN    │   │  NVIDIA)      │   │  (Next.js)    │
└───────────────┘   └───────────────┘   └───────────────┘
```

## Data Flow

### 1. Ingest (Hybrid)

- Receive support thread from Slack/Discord/GitHub/CLI
- Create `support_threads` record, log audit event
- Classify question complexity: simple / moderate / complex
- Select documentation type (howto, faq, tutorial, troubleshooting, reference)
- Select research skill based on question keywords

### 2. Memory Retrieve

- 4-way parallel memory retrieval:
  - **Semantic**: Vector similarity search via C-SPANN index on `embeddings`
  - **Episodic**: Full-text search on past `support_threads`
  - **Organizational**: Knowledge patterns from `agent_memory`
  - **Reviewer**: Historical feedback from `review_sessions`

### 3. Research (Hybrid)

- Generate investigation plan via `create_investigation_plan()` (2/4/7 tasks based on complexity)
- Execute DuckDuckGo web searches for each investigation task
- Synthesize search results into structured research output via LLM
- Deterministic verification (`src/agents/verification/`) optionally checks draft claims against sources

### 4. Synthesize

- Merge thread content + memory context + research into a JSON `knowledge_package`
- Extract: key_facts, solutions, code_examples, gaps, sources, recommended_doc_type
- Apply organizational memory patterns

### 5. Write Docs

- Generate production-ready markdown documentation via LLM
- Apply confidence scoring
- Store draft in `documentation` table with status `draft`

### 6. AI Review (Rubric-Based)

- LLM-generated review of documentation quality
- Grade against `DOCUMENTATION_RUBRIC` (accuracy, completeness, clarity, grounding, format)
- Up to `rubric_max_iterations` (default 3) iterative grading passes via `grade_with_rubric()`
- Route based on rubric status:
  - `needs_revision` → back to write_docs (or research if `research_needed`)
  - `max_iterations_reached` (poor quality) → back to research
  - `satisfied` → human_review

### 7. Human Review (HITL)

- Create `review_sessions` record
- Notify assigned reviewers via Slack/Discord/Email
- `interrupt()` pauses LangGraph execution
- Resume via dashboard, Slack buttons, or email links using `Command(resume=...)`

### 8. Publish

- Update documentation status to `approved`/`published`
- Chunk document and store embeddings for semantic search
- Store in organizational memory
- Mark source thread as resolved
- Reply to originating platform (GitHub issue comment, Slack thread, Discord thread)

### 9. Collect Trace (Hill-Climbing)

- Reached from publish and reject terminal paths
- Node-level timing data collected via `_wrap_node_with_tracing()` on all 8 pipeline nodes + reflect
- Builds `AgentTrace` from state: node durations, errors, confidence, publish status
- `TraceCollector.collect()` buffers trace in memory
- When buffer reaches `trace_analysis_interval` threshold, flushes to `agent_traces` table
- On flush, `HillClimber.should_analyze()` checks if analysis cycle is due
- If yes, async task runs: fetch traces → LLM analysis → generate improvements → store proposals
- Proposals reviewed via `/api/improvements/*` endpoints; approved proposals are applied to prompt/rubric/tool configs

### 10. Reflect

- Reached from collect_trace on every completed run
- `reflect_node` distills one durable lesson from the run (via LLM): `{lesson, confidence, tags}`
- Stores reflection in `reflections` table and links it to the run's `episodes` record
- Increments reflection frequency counters for future memory retrieval

## Design Patterns

| Pattern                    | Usage                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| State Machine              | LangGraph pipeline with conditional routing                                                                  |
| Rubric Grading             | Iterative LLM-as-a-judge evaluation (up to 3 passes)                                                         |
| HITL Interrupt             | `interrupt()` + `Command(resume=...)` for human review pauses                                                |
| Hybrid Deep-Agent          | Question classification → skill selection → investigation planning                                           |
| Repository Pattern         | Database abstraction (`src/database.py`) via asyncpg                                                         |
| HMAC Tokens                | Time-limited review tokens for Slack/email quick actions                                                     |
| Hill-Climbing              | Buffer-based trace collection → LLM analysis → improvement proposal generation → human approval → auto-apply |
| Episodic Reflection        | Every run recorded as an episode; `reflect` node persists a distilled lesson linked to the episode           |
| Event Telemetry            | structlog processor snapshots structured events into `agent_events` via background flusher                   |
| Memory Consolidation       | Periodic LLM consolidation of episodes/reflections into organizational knowledge                             |
| Deterministic Verification | Regex-based claim/format checks supplementing rubric grading                                                 |

## Component Architecture

### Agents (`agent/src/agents/`)

- `graph.py` — LangGraph state machine (`build_hybrid_graph()`, 10 nodes: 8 pipeline + `collect_trace` + `reflect`)
- `state.py` — `DocumentationState(TypedDict)` with 44 fields
- `rubrics.py` — 3 rubric definitions (DOCUMENTATION, RESEARCH, SYNTHESIS)
- `checkpointer.py` — LangGraph checkpointer via `AsyncCockroachDBSaver` (pipeline mode disabled for CockroachDB)
- `calibration.py` — Rubric judge calibration metrics (confusion counts vs human labels)
- `nodes/` — Pipeline node implementations:
  - `ingest.py` — Thread creation, question classification, skill selection
  - `memory.py` — 4-way memory retrieval
  - `research.py` — Investigation planning + web search + deterministic verification
  - `synthesize.py` — Knowledge package generation
  - `write.py` — Documentation draft generation
  - `review.py` — AI review with rubric grading
  - `human.py` — HITL interrupt + reviewer notification
  - `publish.py` — Embedding storage + platform reply
  - `reflect.py` — Post-run lesson distillation (episode → reflection link)
- `skills/` — 5 research skills defined as `RESEARCH_SKILLS` dict in `__init__.py` (api_question, configuration, troubleshooting, tutorial, conceptual)
- `planners/investigation.py` — Task-based investigation plan generator
- `runners/github_runner.py` — Full GitHub issue pipeline orchestrator
- `runners/slack_runner.py` — Full Slack thread pipeline orchestrator
- `runners/discord_runner.py` — Full Discord @mention pipeline orchestrator
- `runners/resume.py` — Graph resume after human review decision
- `middleware/rubric.py` — Iterative rubric grading logic
- `verification/deterministic.py` — `DeterministicVerifier` + `VerificationIssue` (regex-based checks)
- `verification/pipeline.py` — Combines deterministic and rubric-based checks
- `tools/` — LangChain tool definitions:
  - `web_tools.py` — DuckDuckGo search
  - `github_tools.py` — GitHub issue search/retrieval
  - `memory_tools.py` — 4 memory search tools
  - `slack_tools.py` — Slack message search

### Memory (`agent/src/memory/`)

- `episodic.py` — Support thread CRUD + full-text search
- `episodes.py` — Episode recording for every completed run
- `reflections.py` — Reflection storage + episode↔reflection linking + frequency counters
- `consolidation.py` — LLM-based consolidation of episodes/reflections into organizational knowledge
- `procedural.py` — Workflow tracking (`agent_workflows`)
- `organizational.py` — Team knowledge (`agent_memory`) + audit logging
- `reviewer.py` — Review session management (`review_sessions`)
- `reviewers.py` — Reviewer CRUD (`reviewers` table)
- `vector_store.py` — Semantic search via `AsyncCockroachDBVectorStore` (C-SPANN index)
- `chunking.py` — Document chunking (1000 chars / 200 overlap) + batch embedding storage
- `organizations.py` — Org management + GitHub installations/workflows
- `users.py` — Clerk user + org membership management

### Integrations (`agent/src/integrations/`)

- `slack.py` — Slack API (messages, DMs, reactions)
- `slack_blocks.py` — Slack Block Kit interactive review cards (approve/reject/revise buttons)
- `slack_app.py` — Slack Bolt app setup and event routing
- `slack_socket.py` — Slack Socket Mode WebSocket connection for real-time events
- `slack_conversation.py` — Thread-aware bot conversation memory
- `slack_feedback.py` — Slack feedback collection
- `slack_home.py` — Slack Home tab setup
- `slack_mcp.py` — MCP server for Slack data access
- `slack_status.py` — Slack status management
- `slack_store.py` — CockroachDB-backed Bolt installation store
- `markdown_to_slack.py` — Markdown to Slack mrkdwn conversion
- `discord.py` — Discord REST API (messages, thread replies, reactions)
- `discord_app.py` — Discord Gateway event handler (MESSAGE_CREATE processing)
- `discord_gateway.py` — Discord Gateway WebSocket client (persistent connection, auto-reconnect)
- `discord_blocks.py` — Discord interactive review cards (embeds, buttons, select menus)
- `discord_interactions.py` — Discord interaction token mapping for review actions
- `github.py` — GitHub REST API (comments, issues)
- `github_app.py` — GitHub App auth (JWT, installation tokens, webhook verification)
- `email.py` — SendGrid email with HTML templates (review notifications with action buttons)
- `llm.py` — LLM abstraction layer (all calls routed through Requesty proxy, NVIDIA fallback provider)
- `cockroach_mcp.py` — CockroachDB Cloud Managed MCP server client (read-only access to schema, recurrence analytics, verified resolutions)

### Analytics (`agent/src/analytics/`)

- `traces.py` — `NodeTrace`/`AgentTrace` dataclasses, `TraceCollector` with buffer/flush/callback
- `analyzer.py` — LLM-based trace analysis (`analyze_production_traces()`)
- `improver.py` — `ImprovementProposal` dataclass, proposal generation, application logic, config loading
- `hill_climber.py` — `HillClimber` orchestrator (interval-based analysis cycle)
- `events.py` — Structured event capture (structlog processor → in-memory buffer → background flusher → `agent_events` table)
- `metrics.py` — ADLC §4 metric families (Agent Quality, Execution, Product) from telemetry tables
- `consolidation_loop.py` — Background memory consolidation cycle (`consolidation_enabled`)
- `seed.py` — Startup seeding of version 1 prompt/rubric configs

### API (`agent/src/api/`)

- `app.py` — FastAPI application, DB pool lifecycle, SPA catch-all; lifespan initializes `TraceCollector` + `HillClimber` + event flusher
- `auth.py` — Clerk JWT verification, role-based access (admin, reviewer)
- `routes/` — API endpoints:
  - `reviews.py` — Auth'd review management (list pending, submit decision)
  - `review.py` — Token-based quick review (HMAC, no auth required)
  - `reviewers.py` — Reviewer CRUD + org member listing + self-registration
  - `github.py` — GitHub App install + webhook handler
  - `slack.py` — Slack interactivity handler (Block Kit button clicks)
  - `discord.py` — Discord interaction handler (component clicks) + settings (guild link, trigger channels, invite URL)
  - `knowledge.py` — Knowledge base management (URL import, doc CRUD)
  - `memory.py` — Memory stats + semantic search
  - `docs.py` — Documentation listing and detail
  - `clerk.py` — Clerk webhook handler (user/org/membership events)
  - `improvements.py` — 10 endpoints: pending proposals, detail, approve, reject, active prompts, active rubrics, tool configs + HMAC token-based review actions
  - `activity.py` — Dashboard telemetry (activity feed, agent events, event summaries)
  - `metrics.py` — ADLC §4 metric aggregations (summary, node-health, timeseries)
  - `health.py` — Liveness/health check

### Frontend (`frontend/`)

- **Stack**: Next.js 16 (App Router) + React 19 + TypeScript + TailwindCSS 4 + recharts
- **Auth**: Clerk (`@clerk/nextjs`), middleware in `frontend/proxy.ts`
- **Pages** (in `frontend/app/`):
  - `(app)/dashboard` — Live review dashboard (metric cards, engine viz, kernel log, pending reviews, event feed)
  - `(app)/reviews` / `(app)/reviews/[id]` — Review list and detail management
  - `(app)/review/[id]` — Quick token-based review form
  - `(app)/reviewers` — Reviewer management
  - `(app)/knowledge` — Knowledge base (upload, URL import)
  - `(app)/memory` — Memory dashboard (stats + semantic search)
  - `(app)/monitor` — ADLC §4 metrics (quality/execution/product panels, trace inspector, 30s polling)
  - `(app)/improvements` — Improvement proposal review/approval (prompts, rubrics, tool configs)
  - `(app)/settings` — Org settings (GitHub App connection, team roles)
  - `help/*` — Static help pages (docs, slack, discord, github, knowledge, reviews)
  - `landing` — Marketing landing page (root `/` re-exports it)
  - `sign-in` / `sign-up` — Clerk auth
- **Components**: Layout, Sidebar, TopNav, Header, ProtectedRoute, ReviewCard, PendingReviewCard, ReviewContent, ReviewDetail, ReviewForm, ReviewHeader, ReviewDocCard, ConfidenceBar, ConfidenceComparison, Badge, URLImportForm, KnowledgeCard, KnowledgeStats, MetricCard, StatsCard, StatusOverview, GlobalStatusCard, EngineViz, KernelLog, LogStream, IngestFeedItem, FilterTabs, AccordionItem, ConfirmDialog, EmptyState, DocMetadata, DocTOC, AuthTokenSetter, SettingsCard, IntegrationCard, IntegrationBar, monitor/_ (KpiSection, QualityPanel, ExecutionPanel, ProductPanel, TraceInspector, SectionCard), landing/_, help/\*

### CLI (`agent/src/cli/`)

- `draftly.py` — CLI entry point: `python -m src.cli.draftly 'question' --org-id <id>`

### Security (`agent/src/security/`)

- `tokens.py` — HMAC-based review tokens (24h expiry, for Slack/email quick actions)

### Knowledge (`agent/src/knowledge/`)

- `url_fetcher.py` — Multi-format URL content fetcher (webpages via trafilatura, PDFs via PyMuPDF, Google Docs, Notion)

### Services (`agent/src/services/`)

- `clerk_admin.py` — Clerk Admin API (list org members, update roles)

## Infrastructure

### Database

- **CockroachDB** with distributed vector index (C-SPANN)
- 30 tables (base schema + migration-only tables; see SCHEMA.md and `agent/infrastructure/cockroachdb/`)
- Vector embeddings: 3072 dimensions via `azure/openai/text-embedding-3-large`
- 19 applied migrations (002–020)

### Deployment

- **Docker**: Single-stage Python 3.11 image (uv-managed deps); `scripts/entrypoint.sh` merges Secrets Manager env JSON, materializes the GitHub App private key, then runs uvicorn
- **AWS**: Terraform-managed ECR + ECS Fargate with ALB (EIPs), CloudWatch logs (`agent/infrastructure/aws/`)
- **Local dev**: No docker-compose; run `main.py`/uvicorn with a local CockroachDB instance (`scripts/init_db.py`, `scripts/seed_demo_data.py`)
- **Entry point**: `main.py` → uvicorn → `src.api.app:app`

### Configuration

- `agent/src/config.py` — Pydantic Settings: CockroachDB (URL + Cloud MCP client: URL, API key, cluster id), Requesty + NVIDIA dual providers with per-stage models (research, review, rubric-grader, analysis) and limits (rubric_max_iterations, max chars/tokens), Slack (bot, signing secret, app token, OAuth), Discord (token, public key, guild, app id), GitHub (PAT + App: id, webhook secret, private key), Clerk (publishable, secret, signing secret), SendGrid, hill-climbing (analysis_model, trace_analysis_interval, auto_apply_improvements, trace_retention_days), event capture (event_capture_enabled, flush interval, buffer size, retention), memory consolidation (enabled, interval, batch size), verification (deterministic_verification_enabled, max_verification_issues_per_type), app/review dashboard URLs. model_config includes `"extra": "ignore"` for env var overrides.

## Security Considerations

- Multi-tenant isolation via `org_id` (references `organizations(clerk_org_id)`)
- Clerk JWT verification for API authentication (`src/api/auth.py`)
- HMAC time-limited tokens for Slack/email quick review actions (`src/security/tokens.py`)
- Webhook signature verification: Slack (signing secret), GitHub (HMAC-SHA256), Clerk (Svix), Discord (Ed25519 public key)
- Role-based access: admin and reviewer roles via Clerk + `require_admin_role`/`require_reviewer_role` dependencies
- Audit logging for all agent/human/system actions
- Environment-based secret management (Secrets Manager via `DRAFTLY_ENV_JSON`; GitHub private key never baked into the image)
