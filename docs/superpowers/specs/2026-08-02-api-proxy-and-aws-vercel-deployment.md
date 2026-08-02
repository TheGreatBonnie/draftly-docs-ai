# Spec: Next.js API Proxy + AWS/Vercel Deployment

> Status: Draft (for implementation plan `../plans/2026-08-02-api-proxy-and-aws-vercel-deployment.md`)
> Date: 2026-08-02

## 1. Context

Two codebases exist side by side:

- **`draftly-ai/frontend`** — Next.js 16.2.12 app (App Router, Clerk, Tailwind v4). The client API layer at `frontend/api/*.ts` calls same-origin `/api/*` endpoints which currently return **404** (no route handlers were ever created).
- **`draftly`** — the full-stack reference: FastAPI backend (uvicorn on `:8000`), CockroachDB Cloud, integrations (Slack, Discord, GitHub, Clerk webhooks, SendGrid), and a LangGraph agent pipeline.

`draftly-ai/frontend/api/*` is byte-identical to `draftly/frontend/src/api/*` — the Next.js app is the same SPA re-hosted on Next.js. The backend that served it exists only in `draftly`.

The backend currently runs locally behind ngrok (`https://grit-flagstone-recreate.ngrok-free.dev → http://localhost:8000`). CockroachDB is CockroachDB Cloud.

## 2. Goal

Make the Next.js frontend fully functional against the existing FastAPI backend by **proxying `/api/*` server-side**, then deploy production-ready:

- **Backend** → AWS (ECS Fargate + ALB + ECR, HTTPS via ACM).
- **Frontend** → Vercel.
- **Data** → stays on CockroachDB Cloud.

## 3. Architecture

```
Browser ──► Vercel (Next.js, https://draftly.example.com)
              │  rewrites /api/:path*  ──►  https://api.draftly.example.com/api/:path*
              ▼                                          (server-side; no CORS)
        AWS ALB (HTTPS :443, HTTP→HTTPS redirect)
              ▼
        ECS Fargate (uvicorn :8000)  ──►  CockroachDB Cloud (outbound 26257)
              ▲
        Webhooks/OAuth callbacks hit AWS directly:
        https://api.draftly.example.com/api/{slack,discord,github,clerk}/...
```

- All browser traffic stays on the Vercel origin; the rewrite is executed server-side by Next.js, so **no CORS configuration is needed anywhere**.
- Webhooks and OAuth callbacks (`/api/slack/events`, `/api/slack/interactivity`, `/api/slack/oauth/callback`, `/api/github/webhook`, `/api/github/setup-callback`, `/api/discord/interactions`, `/api/clerk/webhook`) are routed **directly to AWS**, not through Vercel (avoids serverless-function timeouts and duplicate hops).
- Auth: the frontend already attaches a Clerk **"Draftly" JWT template** token as `Authorization: Bearer <jwt>` (`frontend/components/AuthTokenSetter.tsx:24`). The backend verifies it via JWKS (`draftly/src/api/auth.py`). The proxy passes the header through untouched. The **"Draftly" JWT template must exist in the Clerk dashboard** (custom org claims `o.id`, `o.rol`).

## 4. Repo topology

- `draftly-ai` is a parent repo with submodules:
  - `frontend` → `github.com/TheGreatBonnie/draftly-ai-agent-frontend.git`
  - `agent` → `github.com/TheGreatBonnie/draftly-ai-agent-backend.git`
- `draftly` is a **separate** repo (the FastAPI backend). It is not part of `draftly-ai`.
- Vercel imports the **`frontend` repo directly** (its own git remote). AWS deploys the **`draftly` repo**.

## 5. Requirements

### Functional

| ID | Requirement |
|----|-------------|
| F1 | `GET /api/*` (reviews, reviewers, activity, memory, slack, github, discord, docs, knowledge, improvements, review-token routes) return backend data through the Vercel origin. |
| F2 | `POST/PUT/DELETE /api/*` mutations proxy correctly (decide review, link integrations, reviewers CRUD, knowledge ingest/delete, trigger-channels, improvements approve/reject). |
| F3 | Webhook endpoints function in production: Slack events/interactivity/OAuth callback, GitHub webhook/setup-callback, Discord interactions (Ed25519), Clerk webhook (Svix). |
| F4 | Auth: Bearer JWT forwarded unchanged; backend 401s unauthenticated calls. |
| F5 | Unauthenticated `GET /api/health` endpoint for the ALB target-group health check. |
| F6 | Post-OAuth browser redirects land on the Vercel origin (`APP_URL` on the backend). |
| F7 | Dev parity: Next.js proxies to `http://localhost:8000`; browser traffic never traverses ngrok. |

### Non-functional

| ID | Requirement |
|----|-------------|
| N1 | Backend deployed via the existing Terraform (`draftly/infrastructure/aws/`), extended for HTTPS, secrets, and a correct health check. |
| N2 | All secrets live in AWS Secrets Manager; the GitHub App private key is materialized at container boot (never committed, never baked into the image). |
| N3 | `desired_count = 1` for ECS (in-process Discord gateway, Slack socket mode, in-memory installation store / rate-limiters / trace collector). |
| N4 | CockroachDB Cloud IP allowlist updated with the stable AWS egress IP (NAT Elastic IP). |
| N5 | `ENVIRONMENT=production` and production Clerk keys when deployed. |

## 6. Env / config matrix

| Config | Dev | Production |
|--------|-----|------------|
| `API_URL` (Vercel/Next env) | `http://localhost:8000` | `https://api.draftly.example.com` |
| Backend `APP_URL` | `http://localhost:3000` | `https://draftly.example.com` |
| Backend `SLACK_REDIRECT_URI` | `https://<ngrok>/api/slack/oauth/callback` (unchanged) | `https://api.draftly.example.com/api/slack/oauth/callback` |
| Backend `ENVIRONMENT` | `development` | `production` |
| Webhook URLs (Slack/Discord/GitHub/Clerk apps) | ngrok URL (unchanged) | `https://api.draftly.example.com/api/...` |
| Clerk keys | dev instance | production instance (same **"Draftly"** JWT template) |

## 7. Constraints & notes

- **Fargate must stay 1 task.** Discord gateway WebSocket and in-memory state live in-process. Redeploys drop the gateway briefly; it resumes via its reconnect logic.
- **Webhook endpoints require HTTPS.** The ALB currently has only an HTTP listener — this must gain an ACM cert + HTTPS listener (HTTP redirects to HTTPS).
- **The current ALB health check is broken.** It targets `GET /api/reviews` with matcher `200`, but that route returns `401` without a Bearer token. Fixed by adding `/api/health` and repointing the health check.
- **The current ECS task definition only passes `COCKROACHDB_URL`.** All other settings must be injected from Secrets Manager.
- **GitHub App private key** (`github_private_key_path=./private-key.pem`) is not in the image and must be materialized at boot.
- **ngrok is dev-only.** Retired once the ALB domain exists.
- **Egress IP stability.** Use private subnets + a NAT gateway with an Elastic IP so the CockroachDB allowlist entry is stable.

## 8. Out of scope

- Porting any Python logic into Next.js route handlers (the proxy delegates everything).
- Horizontal scaling of the backend.
- CORS configuration (unnecessary with server-side rewrites).
- Migrating off CockroachDB Cloud.

## 9. Risks

| Risk | Mitigation |
|------|------------|
| ALB health check 401 → unhealthy deploy | Add `/api/health`; repoint target group (Task: Backend health) |
| Secrets misconfigured → app crashes at boot | Single JSON secret + bootstrap script; validate with `terraform plan` and a local run of the bootstrap |
| Egress IP changes → DB unreachable | NAT EIP allowlisted in CockroachDB Cloud |
| ngrok URL changes | Dev-only; not used in production |
| Clerk template missing → 401 on all API calls | Verify template exists; document in Clerk dashboard task |

## 10. Success criteria

1. `curl https://api.draftly.example.com/api/health` → `200 {"status":"ok"}`.
2. `curl -H "Authorization: Bearer <Draftly JWT>" https://draftly.example.com/api/reviews` → `200` JSON array.
3. Deployed `/dashboard` loads with real data; activity polling (`/api/activity/events`) returns events; no `/api/* 404` in logs.
4. At least one OAuth connect flow (Slack) completes and redirects to the Vercel frontend.
5. Clerk webhook fires on a signup and creates the user row (DB sync works).
