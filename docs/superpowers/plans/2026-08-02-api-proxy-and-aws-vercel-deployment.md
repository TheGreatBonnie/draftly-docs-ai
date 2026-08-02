# API Proxy + AWS/Vercel Deployment — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## ⚠️ Execution status & pivots (2026-08-02)

- **Tasks 1–3 done & committed** (frontend `9f7f8a6`; agent `cefd791`).
- **Task 4/5 done & committed** but **reworked**: flat files became modules (`infrastructure/aws/{ecs-service,ecr-repository,vpc}/main.tf`); later pivoted to **NLB + Caddy sidecar** (commits `ef34916`, `542fad6`) for real HTTPS after the domain `draftly.dpdns.org` was created.
- **AWS apply BLOCKED at account level**: `OperationNotPermitted: This AWS account currently does not support creating load balancers` (ALB **and** NLB). ECS-Fargate design cannot get a public entry point here.
- **DECISION: AWS deployment SKIPPED for now.** User chose **full teardown** (all resources destroyed 2026-08-02 → account back to ~$0; only default VPC + pre-existing buckets remain) and **ngrok for public HTTPS**.
- **Current demo architecture (no AWS):** Next.js dev server on `:3000` ↔ FastAPI backend on `:8000` (agent submodule, `uv run python main.py`, reads `agent/.env`) ↔ CockroachDB Cloud. Public ingress via ngrok tunnel `https://grit-flagstone-recreate.ngrok-free.dev` → `:3000` (frontend proxies `/api/*` → `:8000`). `agent/.env` URLs now: `APP_URL=https://grit-flagstone-recreate.ngrok-free.dev`, `REVIEW_DASHBOARD_URL=<same>`, `SLACK_REDIRECT_URI=<same>/api/slack/oauth/callback`.
- **Verified end-to-end:** `https://grit-flagstone-recreate.ngrok-free.dev/` → 200 (frontend), `/api/health` → `{"status":"ok"}`, `/api/reviews` → 401.
- **Parked, not lost:** all terraform/Dockerfile/entrypoint work is committed in the `agent` submodule (`ef34916`, `bd7889e`, `3327749`, `542fad6`) and can resume later (note: ACM/ALB/NLB/Route53 path in Tasks 4–11 below is stale — any future AWS resume should use the EC2 + Caddy plan discussed, not the ELB-based steps).
- **Hackathon AWS requirement:** satisfied via the "any other AWS service" clause by EC2/ECR/Secrets Manager/S3 in the earlier partial deployment; if a headline service is desired, S3 artifact storage is the cheapest genuine addition. **Decision (2026-08-02): skip for now — revisit before final submission.**

---

**Goal:** Make the Next.js frontend functional by proxying `/api/*` to the existing FastAPI backend, and deploy it production-ready — backend on AWS (ECS Fargate + ALB + HTTPS), frontend on Vercel, data on CockroachDB Cloud.

**Architecture:** Next.js `rewrites()` forwards `/api/:path*` to an env-configured `API_URL`. In dev that's `http://localhost:8000`; in production it's `https://api.<domain>` (AWS ALB → ECS Fargate). Rewrites are server-side so no CORS is needed. Webhooks/OAuth callbacks hit AWS directly. Auth is the existing Clerk "Draftly" JWT forwarded unchanged.

**Tech Stack:** Next.js 16 (`next.config.ts` rewrites), FastAPI/uvicorn, ECS Fargate (Terraform in `draftly/infrastructure/aws/`), ECR, ALB + ACM, AWS Secrets Manager, CockroachDB Cloud, Vercel.

**Repos involved:**
- `draftly-ai` — parent repo; `frontend/` is a git submodule (`github.com/TheGreatBonnie/draftly-ai-agent-frontend.git`), `agent/` is the backend git submodule (`github.com/TheGreatBonnie/draftly-ai-agent-backend.git`).
- `agent/` (submodule) — **canonical FastAPI backend repo for all remaining backend work and ECS deployment** (`/Applications/Projects/hackathon/draftly-ai/agent`). All `src/`, `tests/`, `scripts/`, `Dockerfile`, and `infrastructure/aws/` changes below target this repo. Its `.env` (gitignored) is the one the running dev backend reads.
- `draftly` — sibling backend clone (`/Applications/Projects/hackathon/draftly`) — NOT used for the remaining work; kept in sync only if needed.

> **Domain placeholders:** replace `draftly.example.com` / `api.draftly.example.com` throughout with the real domain. `API_URL` and secrets stay out of git.

---

## File Structure

| File | Repo | Action | Responsibility |
|------|------|--------|----------------|
| `frontend/next.config.ts` | draftly-ai (submodule) | Modify | `/api/:path*` rewrite → `API_URL` |
| `frontend/.env.local` | draftly-ai (submodule) | Modify | Dev `API_URL=http://localhost:8000` (gitignored) |
| `src/api/routes/health.py` | agent (submodule) | Create | Unauthenticated `/api/health` |
| `src/api/app.py` | agent (submodule) | Modify | Mount health router |
| `tests/api/test_health.py` | agent (submodule) | Create | Health endpoint test |
| `scripts/entrypoint.sh` | agent (submodule) | Create | Materialize GitHub key + env JSON, start uvicorn |
| `Dockerfile` | agent (submodule) | Modify | `CMD` → entrypoint |
| `infrastructure/aws/ecs-service.tf` | agent (submodule) | Modify | HTTPS listener, cert, health check path, secrets, env |
| `infrastructure/aws/main.tf` | agent (submodule) | Modify | Pass cert + domain vars, Route53 alias |
| `.env` | agent (submodule) | Modify | Production values (gitignored, local only) |

**Manual (no file):** Vercel project + env, Clerk dashboard (JWT template, production keys, webhook URL), Slack/Discord/GitHub app configs, CockroachDB Cloud allowlist, AWS console (ACM cert, NAT EIP, Secrets Manager).

---

## Phase 0 — Local dev parity

### Task 1: Add the dev proxy rewrite to Next.js

**Files:**
- Modify: `frontend/next.config.ts`
- Modify: `frontend/.env.local`

- [ ] **Step 1: Replace `frontend/next.config.ts`**

```ts
import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
```

- [ ] **Step 2: Add `API_URL` to `frontend/.env.local`**

```env
API_URL=http://localhost:8000
```

- [ ] **Step 3: Verify the proxy forwards (backend must be running on :8000)**

Run:
```bash
curl -i -s http://localhost:3000/api/reviews | head -5
```
Expected: `HTTP/1.1 401` with JSON `{"detail":"Missing or malformed Authorization header"}` (backend's auth response). **Not** a Next.js 404 HTML page.

- [ ] **Step 4: Verify an authed call**

Run (dev token from `AuthTokenSetter.tsx` — use a browser-console copy of the `Draftly` JWT):
```bash
curl -s -H "Authorization: Bearer <Draftly-JWT>" http://localhost:3000/api/activity/events/summary
```
Expected: `200` JSON `{"last_1h":{...},"last_24h":{...}}`.

- [ ] **Step 5: Commit (in the frontend submodule)**

```bash
git -C frontend add next.config.ts .env.local
git -C frontend commit -m "feat: proxy /api/* to FastAPI backend via API_URL"
```

### Task 2: Point the backend at the Next.js origin for dev

**Files:**
- Modify: `../draftly/.env` (gitignored — never commit)

- [ ] **Step 1: Change `APP_URL` in `../draftly/.env`**

```env
APP_URL=http://localhost:3000
REVIEW_DASHBOARD_URL=http://localhost:3000
```

- [ ] **Step 2: Restart the backend**

```bash
# from /Applications/Projects/hackathon/draftly-ai/agent
uv run uvicorn src.api.app:app --reload
```
Expected: uvicorn boots, `INFO: ... Application startup complete.`

- [ ] **Step 3: Verify the backend serves through the proxy**

Run:
```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/api/slack/install-url
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/slack/install-url
```
Expected: both return `401` (same backend response; the Next.js proxy forwards the request and header).

- [ ] **Step 4: Commit**

No commit — `.env` is gitignored in `draftly`. Leave the change in place.

---

## Phase 1 — Backend health endpoint

### Task 3: Add unauthenticated `GET /api/health`

**Files:**
- Create: `agent/src/api/routes/health.py`
- Modify: `agent/src/api/app.py`
- Create: `agent/tests/api/test_health.py`

- [ ] **Step 1: Write the failing test**

Create `agent/tests/api/test_health.py`:
```python
"""Tests for GET /api/health endpoint."""
from __future__ import annotations

import pytest


@pytest.mark.asyncio
async def test_health_returns_ok():
    from src.api.routes.health import health

    result = await health()
    assert result == {"status": "ok"}
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `/Applications/Projects/hackathon/draftly-ai/agent`):
```bash
uv run pytest tests/api/test_health.py -v
```
Expected: FAIL — `ModuleNotFoundError: No module named 'src.api.routes.health'`.

- [ ] **Step 3: Implement the health route**

Create `agent/src/api/routes/health.py`:
```python
from __future__ import annotations

from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}
```

- [ ] **Step 4: Mount it in `src/api/app.py`**

Add `health` to the router import (alphabetical) at `agent/src/api/app.py:20-31`:
```python
from src.api.routes import (
    activity,
    clerk,
    discord,
    docs,
    github,
    health,
    improvements,
    knowledge,
    memory,
    review,
    reviewers,
    reviews,
    slack,
)
```
Add the include below the existing ones (near `app.py:70`):
```python
app.include_router(health.router, prefix="/api", tags=["health"])
```

- [ ] **Step 5: Run test to verify it passes**

```bash
uv run pytest tests/api/test_health.py -v
```
Expected: PASS.

- [ ] **Step 6: Verify the full route unauthenticated**

```bash
curl -s http://localhost:8000/api/health
```
Expected: `{"status":"ok"}` — no auth dependency.

- [ ] **Step 7: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add src/api/routes/health.py src/api/app.py tests/api/test_health.py
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "feat: add unauthenticated /api/health for ALB health checks"
```

---

## Phase 2 — AWS infrastructure

### Task 4: Terraform — HTTPS listener, cert, health check

**Files:**
- Modify: `agent/infrastructure/aws/ecs-service.tf`
- Modify: `agent/infrastructure/aws/main.tf`
- Modify: `agent/infrastructure/aws/staging.tf`

- [ ] **Step 1: Add variables to `ecs-service.tf`**

Add near the top, after the existing `variable "cockroachdb_url"` block:
```hcl
variable "certificate_arn" {
  description = "ACM certificate ARN for the api.<domain> listener"
  type        = string
}

variable "api_domain" {
  description = "Public API domain, e.g. api.draftly.example.com"
  type        = string
}
```

- [ ] **Step 2: Replace the HTTP-only listener**

Replace the `aws_lb_listener.draftly` block with an HTTP→HTTPS redirect plus an HTTPS listener:
```hcl
resource "aws_lb_listener" "draftly_http" {
  load_balancer_arn = aws_lb.draftly.arn
  port              = "80"
  protocol          = "HTTP"

  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}

resource "aws_lb_listener" "draftly_https" {
  load_balancer_arn = aws_lb.draftly.arn
  port              = "443"
  protocol          = "HTTPS"
  certificate_arn   = var.certificate_arn
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.draftly.arn
  }
}
```

- [ ] **Step 3: Fix the health check**

Change the `health_check` block in `aws_lb_target_group.draftly`:
```hcl
  health_check {
    path                = "/api/health"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    timeout             = 5
    interval            = 30
    matcher             = "200"
  }
```

- [ ] **Step 4: Run tasks in private subnets**

The tasks must egress through the NAT gateway (stable EIP for the CockroachDB allowlist). In `ecs-service.tf`, change the service `network_configuration`:
```hcl
  network_configuration {
    subnets          = var.subnet_ids
    security_groups  = [aws_security_group.ecs_service.id]
    assign_public_ip = false
  }
```
> Requires the VPC to have private subnets routed to a NAT gateway (see Task 6, Step 3). This is why `subnet_ids` are private in Task 8.

- [ ] **Step 5: Expose the ALB zone id for Route53**

Add to `ecs-service.tf` outputs:
```hcl
output "alb_zone_id" {
  value = aws_lb.draftly.zone_id
}
```

- [ ] **Step 6: Thread the new variables through `main.tf`**

Add variables:
```hcl
variable "certificate_arn" {
  description = "ACM certificate ARN for api.<domain>"
  type        = string
}

variable "api_domain" {
  description = "Public API domain, e.g. api.draftly.example.com"
  type        = string
}
```
Update the ECS module call to pass them:
```hcl
module "ecs" {
  source = "./ecs-service"

  environment        = var.environment
  vpc_id             = var.vpc_id
  subnet_ids         = var.subnet_ids
  ecr_repository_url = module.ecr.ecr_repository_url
  cockroachdb_url    = var.cockroachdb_url
  certificate_arn    = var.certificate_arn
  api_domain         = var.api_domain
}
```
Add the Route53 alias (after the module outputs):
```hcl
data "aws_route53_zone" "api" {
  name = var.api_domain
}

resource "aws_route53_record" "api" {
  zone_id = data.aws_route53_zone.api.zone_id
  name    = "api.${var.api_domain}"
  type    = "A"
  alias {
    name                   = module.ecs.alb_dns_name
    zone_id                = module.ecs.alb_zone_id
    evaluate_target_health = true
  }
}
```
Also update the `staging.tf` module call to pass the same two variables.

- [ ] **Step 7: Validate**

```bash
cd /Applications/Projects/hackathon/draftly-ai/agent/infrastructure/aws
terraform fmt
terraform validate
```
Expected: `Success! The configuration is valid.`

- [ ] **Step 8: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add infrastructure/aws/ecs-service.tf infrastructure/aws/main.tf infrastructure/aws/staging.tf
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "feat(aws): HTTPS listener, cert, /api/health check, Route53 alias"
```

### Task 5: Secrets bootstrap (entrypoint + Dockerfile + task def)

**Files:**
- Create: `agent/scripts/entrypoint.sh`
- Modify: `agent/Dockerfile`
- Modify: `agent/infrastructure/aws/ecs-service.tf`

- [ ] **Step 1: Write the entrypoint**

Create `../draftly/scripts/entrypoint.sh`:
```bash
#!/usr/bin/env bash
set -euo pipefail

# Merge Secrets Manager JSON blob (DRAFTLY_ENV_JSON) into the environment.
if [[ -n "${DRAFTLY_ENV_JSON:-}" ]]; then
  eval "$(
    python3 -c 'import json, os, sys; d = json.loads(os.environ["DRAFTLY_ENV_JSON"]); print(";".join(f"export {k}={json.dumps(str(v))}" for k, v in d.items()))'
  )"
fi

# Materialize the GitHub App private key from base64 (never baked into the image).
if [[ -n "${GITHUB_PRIVATE_KEY_B64:-}" ]]; then
  printf "%s" "$GITHUB_PRIVATE_KEY_B64" | base64 -d > /app/private-key.pem
  chmod 600 /app/private-key.pem
  export GITHUB_PRIVATE_KEY_PATH=/app/private-key.pem
fi

exec uv run uvicorn src.api.app:app --host 0.0.0.0 --port 8000
```

- [ ] **Step 2: Change the Dockerfile `CMD`**

In `../draftly/Dockerfile`, replace the final line:
```dockerfile
CMD ["uv", "run", "uvicorn", "src.api.app:app", "--host", "0.0.0.0", "--port", "8000"]
```
with:
```dockerfile
RUN chmod +x scripts/entrypoint.sh
CMD ["/app/scripts/entrypoint.sh"]
```

- [ ] **Step 3: Wire secrets into the task definition**

In `ecs-service.tf`, add data sources:
```hcl
data "aws_secretsmanager_secret" "draftly_env" {
  name = "draftly/${var.environment}/env"
}

data "aws_secretsmanager_secret_version" "draftly_env" {
  secret_id = data.aws_secretsmanager_secret.draftly_env.id
}

data "aws_secretsmanager_secret" "github_private_key" {
  name = "draftly/${var.environment}/github-private-key"
}

data "aws_secretsmanager_secret_version" "github_private_key" {
  secret_id = data.aws_secretsmanager_secret.github_private_key.id
}
```
Update the `container_definitions` in `aws_ecs_task_definition.draftly` to add a `secrets` block alongside `environment`:
```hcl
      environment = [
        {
          name  = "COCKROACHDB_URL"
          value = var.cockroachdb_url
        }
      ]

      secrets = [
        {
          name      = "DRAFTLY_ENV_JSON"
          valueFrom = data.aws_secretsmanager_secret_version.draftly_env.arn
        },
        {
          name      = "GITHUB_PRIVATE_KEY_B64"
          valueFrom = data.aws_secretsmanager_secret_version.github_private_key.arn
        }
      ]
```
> The execution role already has `AmazonECSTaskExecutionRolePolicy`, which grants `secretsmanager:GetSecretValue` — no IAM change required.

- [ ] **Step 4: Validate the bootstrap locally**

Build and smoke-test the image (from `/Applications/Projects/hackathon/draftly-ai/agent`):
```bash
docker build -t draftly:test .
docker run --rm -e DRAFTLY_ENV_JSON='{"APP_URL":"http://localhost:3000","ENVIRONMENT":"development"}' -p 18000:8000 draftly:test
curl -s http://localhost:18000/api/health
```
Expected: `{"status":"ok"}`. Stop the container (`Ctrl+C` / `docker stop`).

- [ ] **Step 5: Validate Terraform**

```bash
cd /Applications/Projects/hackathon/draftly-ai/agent/infrastructure/aws
terraform fmt
terraform validate
```
Expected: `Success! The configuration is valid.`

- [ ] **Step 6: Commit**

```bash
git -C /Applications/Projects/hackathon/draftly-ai/agent add scripts/entrypoint.sh Dockerfile infrastructure/aws/ecs-service.tf
git -C /Applications/Projects/hackathon/draftly-ai/agent commit -m "feat(aws): secrets bootstrap, GitHub key materialization, env JSON merge"
```

### Task 6: AWS prerequisites (manual, one-time)

**Files:** none.

- [ ] **Step 1: Request an ACM certificate** (in the AWS region used for the ALB)
  - Console: ACM → Request certificate → Public → domain `api.draftly.example.com` → DNS validation → validate the CNAME in Route53.
  - Record the `certificate_arn` (used as the `certificate_arn` terraform variable).

- [ ] **Step 2: Create the secrets in Secrets Manager**

Run (from `/Applications/Projects/hackathon/draftly-ai/agent`, where the working `.env` lives):
```bash
# Build the env JSON: copy the working dev .env values, then override
# APP_URL=https://draftly.example.com, REVIEW_DASHBOARD_URL=https://draftly.example.com,
# SLACK_REDIRECT_URI=https://api.draftly.example.com/api/slack/oauth/callback,
# ENVIRONMENT=production, and the Clerk keys to the production instance.
# Do NOT include COCKROACHDB_URL (passed via task env) or GITHUB_PRIVATE_KEY.

cat > /tmp/draftly-prod-env.json <<'EOF'
{
  "APP_URL": "https://draftly.example.com",
  "REVIEW_DASHBOARD_URL": "https://draftly.example.com",
  "ENVIRONMENT": "production",
  "LOG_LEVEL": "INFO",
  "SLACK_REDIRECT_URI": "https://api.draftly.example.com/api/slack/oauth/callback",
  "CLERK_PUBLISHABLE_KEY": "<prod>",
  "CLERK_SECRET_KEY": "<prod>",
  "CLERK_SIGNING_SECRET": "<prod>",
  "REQUESTY_API_KEY": "<from dev .env>",
  "REQUESTY_BASE_URL": "https://api.requesty.ai/v1",
  "LLM_MODEL": "tensorx/deepseek-v4-flash",
  "EMBEDDING_MODEL": "azure/openai/text-embedding-3-large@francecentral",
  "SLACK_BOT_TOKEN": "<from dev .env>",
  "SLACK_APP_TOKEN": "<from dev .env>",
  "SLACK_CLIENT_ID": "<from dev .env>",
  "SLACK_CLIENT_SECRET": "<from dev .env>",
  "SLACK_SIGNING_SECRET": "<from dev .env>",
  "DISCORD_BOT_TOKEN": "<from dev .env>",
  "DISCORD_PUBLIC_KEY": "<from dev .env>",
  "DISCORD_GUILD_ID": "<from dev .env>",
  "DISCORD_APP_ID": "<from dev .env>",
  "GITHUB_TOKEN": "<from dev .env>",
  "GITHUB_APP_ID": "<from dev .env>",
  "GITHUB_WEBHOOK_SECRET": "<from dev .env>",
  "GITHUB_APP_SLUG": "<from dev .env>",
  "RESEARCH_MODEL": "anthropic/claude-sonnet-4-6",
  "REVIEW_MODEL": "anthropic/claude-sonnet-4-6",
  "RUBRIC_GRADER_MODEL": "anthropic/claude-haiku-4-5"
}
EOF

aws secretsmanager create-secret \
  --name draftly/production/env \
  --secret-string "file:///tmp/draftly-prod-env.json"

aws secretsmanager create-secret \
  --name draftly/production/github-private-key \
  --secret-string "$(base64 -i private-key.pem)"
```
> Replace the `<...>` placeholders with the real values from the working `draftly/.env`. The secret name format must match the terraform data sources in Task 5 (`draftly/production/...`).

- [ ] **Step 3: Ensure a NAT gateway with an Elastic IP for stable egress**

If the deployment VPC doesn't have one, create a NAT gateway with an Elastic IP and route the **private** subnets to it. Note the EIP (used for the CockroachDB allowlist in Task 7). ECS tasks will run in private subnets with `assign_public_ip = false`.

- [ ] **Step 4: No commit** (no repo changes).

### Task 7: CockroachDB Cloud allowlist + schema init

**Files:** none.

- [ ] **Step 1: Add the AWS egress IP to the CockroachDB Cloud allowlist**

CockroachDB Cloud console → Network security → Add network → enter the **NAT Elastic IP as CIDR** (e.g. `3.123.45.67/32`) → allow connections. (Existing ngrok/dev IPs can stay.)

- [ ] **Step 2: Initialize the schema on CockroachDB Cloud**

Run (from `/Applications/Projects/hackathon/draftly-ai/agent`):
```bash
COCKROACHDB_URL='<cockroachdb-cloud-connection-string>' uv run python scripts/init_db.py
```
Expected: `Schema applied successfully.` and the `feature.vector_index.enabled` check passes.

- [ ] **Step 3: Verify connectivity from the same network path**

```bash
COCKROACHDB_URL='<cockroachdb-cloud-connection-string>' uv run python -c "import asyncio, asyncpg, os; print(asyncio.run(asyncpg.connect(os.environ['COCKROACHDB_URL'])) is not None)"
```
Expected: `True`.

- [ ] **Step 4: No commit** (no repo changes).

### Task 8: Terraform apply + deploy the image

**Files:** none (deployment).

- [ ] **Step 1: Plan and apply**

```bash
cd /Applications/Projects/hackathon/draftly-ai/agent/infrastructure/aws
terraform init
terraform plan \
  -var 'vpc_id=<vpc>' \
  -var 'subnet_ids=["<private-subnet-1>","<private-subnet-2>"]' \
  -var 'cockroachdb_url=<cockroachdb-cloud-connection-string>' \
  -var 'certificate_arn=<arn:aws:acm:...>' \
  -var 'api_domain=draftly.example.com'
terraform apply -auto-approve \
  -var 'vpc_id=<vpc>' \
  -var 'subnet_ids=["<private-subnet-1>","<private-subnet-2>"]' \
  -var 'cockroachdb_url=<cockroachdb-cloud-connection-string>' \
  -var 'certificate_arn=<arn:aws:acm:...>' \
  -var 'api_domain=draftly.example.com'
```
Expected: cluster, task definition, ALB, listeners, Route53 record created.

- [ ] **Step 2: Build and push the image**

```bash
cd /Applications/Projects/hackathon/draftly-ai/agent
aws ecr get-login-password --region us-east-1 \
  | docker login --username AWS --password-stdin <ecr-repository-url>
docker build -t draftly:latest .
docker tag draftly:latest <ecr-repository-url>:latest
docker push <ecr-repository-url>:latest
```

- [ ] **Step 3: Force a new deployment**

```bash
aws ecs update-service \
  --cluster draftly-production-cluster \
  --service draftly-production-service \
  --force-new-deployment
```

- [ ] **Step 4: Verify health + reachability**

```bash
aws ecs wait services-stable \
  --cluster draftly-production-cluster \
  --services draftly-production-service
curl -s https://api.draftly.example.com/api/health
```
Expected: service `ACTIVE`/stable and `{"status":"ok"}`. The HTTP listener also redirects:
```bash
curl -s -o /dev/null -w "%{http_code}\n" http://api.draftly.example.com/api/health
```
Expected: `301`.

- [ ] **Step 5: No commit** (deployment only).

---

## Phase 3 — Vercel

### Task 9: Deploy the frontend to Vercel

**Files:** none (Vercel console).

- [ ] **Step 1: Import the frontend repo**

Vercel → Add New Project → import `TheGreatBonnie/draftly-ai-agent-frontend` (its own git remote — not the parent repo). Framework preset auto-detects Next.js. Keep the default build (`next build`).

- [ ] **Step 2: Set environment variables** (Production + Preview)

```env
API_URL=https://api.draftly.example.com
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<prod publishable key>
CLERK_SECRET_KEY=<prod secret key>
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
```

- [ ] **Step 3: Deploy and verify the rewrite**

Open the deployed app → Dashboard. In browser DevTools → Network, confirm:
- `/api/reviews`, `/api/memory/stats`, `/api/activity/events*`, `/api/slack/installations`, `/api/github/installations`, `/api/discord/status` all return `200` (via the Vercel origin), **no 404s**.

- [ ] **Step 4: Confirm Clerk auth works on the deployed app**

Sign in via Clerk → dashboard loads data. If the "Draftly" JWT template doesn't exist, all API calls 401 → create the template in the Clerk dashboard (JWT Templates → New → name **Draftly**, claims: include `o` organization object and `rol` role; see `src/api/auth.py` parsing `o.id` / `o.rol`).

- [ ] **Step 5: No commit** (Vercel deploys from git automatically).

---

## Phase 4 — Production webhooks & final wiring

### Task 10: Repoint webhook/OAuth configs to the AWS domain

**Files:** none (external consoles).

- [ ] **Step 1: Slack app** (api.slack.com → your app → App Home/OAuth & Interactivity/Event Subscriptions)
  - OAuth redirect URL → `https://api.draftly.example.com/api/slack/oauth/callback`
  - Interactivity Request URL → `https://api.draftly.example.com/api/slack/interactivity`
  - Event Request URL → `https://api.draftly.example.com/api/slack/events`

- [ ] **Step 2: Discord app** (discord.com/developers → application → Interactions)
  - INTERACTIONS ENDPOINT URL → `https://api.draftly.example.com/api/discord/interactions`

- [ ] **Step 3: GitHub App** (github.com/settings/apps → your app)
  - Webhook URL → `https://api.draftly.example.com/api/github/webhook`
  - Webhook secret → the `GITHUB_WEBHOOK_SECRET` value used in the Secrets Manager JSON.

- [ ] **Step 4: Clerk** (Clerk dashboard → Webhooks)
  - Endpoint URL → `https://api.draftly.example.com/api/clerk/webhook`
  - Signing secret → the `CLERK_SIGNING_SECRET` value used in the Secrets Manager JSON.

- [ ] **Step 5: Verify each webhook receives traffic**

For Discord (signature check) send a ping:
```bash
curl -s -X POST https://api.draftly.example.com/api/discord/interactions \
  -H "Content-Type: application/json" \
  -H "X-Signature-Timestamp: $(date +%s)" \
  -H "X-Signature-Ed25519: 00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000" \
  -d '{"type":1}'
```
Expected: `401` JSON (`Invalid signature` with a well-formed header, or missing-signature `401`) — i.e. the endpoint responds, not a 404. Then trigger a real event (e.g. a Slack message to a connected channel, a GitHub issue, a new Clerk signup) and confirm in `draftly-production` CloudWatch logs under the `/ecs/draftly-production` log group.

---

## Phase 5 — End-to-end verification

### Task 11: Full E2E checklist

**Files:** none.

- [ ] **Step 1: API reachability**

```bash
curl -s https://api.draftly.example.com/api/health
curl -s https://draftly.example.com/api/health
```
Expected: both `{"status":"ok"}` (direct AWS + via Vercel rewrite).

- [ ] **Step 2: Authed data**

```bash
curl -s -H "Authorization: Bearer <Draftly-JWT>" https://draftly.example.com/api/reviews
curl -s -H "Authorization: Bearer <Draftly-JWT>" "https://draftly.example.com/api/activity?limit=8"
```
Expected: `200` JSON arrays.

- [ ] **Step 3: Dashboard on Vercel**

Load `/dashboard`: reviews cards, activity feed, memory stats, and Slack/GitHub/Discord connection status render. Activity events poll every few seconds without 404s.

- [ ] **Step 4: One OAuth connect flow**

Slack → Connect → completes OAuth → redirects to `https://draftly.example.com/settings?slack=connected&team_id=...` (proves `APP_URL` + `SLACK_REDIRECT_URI`).

- [ ] **Step 5: Review decision round-trip**

From a review card, approve/reject/revise → the review updates and the paused LangGraph run resumes (`POST /api/reviews/{id}/decide`).

- [ ] **Step 6: Update the spec's success criteria status**

Mark all criteria in `docs/superpowers/specs/2026-08-02-api-proxy-and-aws-vercel-deployment.md` §10 as verified, or note the failures for follow-up.

---

## Self-Review Notes

- **Spec coverage:** F1/F2 → Task 1, 9, 11; F3 → Task 10; F4 → Task 1/9 (JWT template); F5 → Task 3, 4, 8; F6 → Task 2, 6, 9; F7 → Task 1, 2. N1 → Task 4, 8; N2 → Task 5, 6; N3 → existing terraform `desired_count=1` (verified unchanged); N4 → Task 7; N5 → Task 6, 9.
- **Placeholders:** the only placeholders are `draftly.example.com` / `<secret>` values, which are intentional and must be replaced at execution with the real domain and the values from the working `draftly/.env`.
- **Type/name consistency:** `DRAFTLY_ENV_JSON`, `GITHUB_PRIVATE_KEY_B64`, secret names `draftly/${var.environment}/env` and `draftly/${var.environment}/github-private-key` match across Task 5 (terraform), Task 6 (create-secret), and Task 8 (apply). Health check path `/api/health` matches Task 3's route and Task 4's target-group config.
