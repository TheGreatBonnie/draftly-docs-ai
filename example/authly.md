I would make **Authly** the second major “living startup” after RelayOps, but design it specifically to stress Draftly around **authentication, security, SDKs, API evolution, breaking changes, and migration documentation**.

One caveat: **Authly is already used by several real projects/products online**, including an OAuth/OIDC library and authentication services. So for your benchmark, treat **Authly as a fictional internal codename** or choose a more unique name such as `Authly Cloud`, `AuthForge`, or `Keylane`. The architecture below is about the fictional startup.

# 1. Define the fictional startup

I'd position it as:

> **Authly is a developer authentication and authorization platform that lets teams add secure identity, OAuth, organizations, roles, and API access to their applications through APIs and SDKs.**

The core developer experience:

```text
                    Authly
                      │
        ┌─────────────┼─────────────┐
        ▼             ▼             ▼
    Dashboard       REST API       SDKs
        │             │             │
        └─────────────┼─────────────┘
                      ▼
               Identity Layer
                      │
        ┌─────────────┼─────────────┐
        ▼             ▼             ▼
   Authentication  Authorization   Sessions
        │             │             │
        ▼             ▼             ▼
     Users          Roles         Tokens
```

The goal isn't to build a production-grade identity provider.

The goal is to build **just enough of a believable authentication product that its documentation constantly has reasons to change.**

---

# 2. Give Authly a realistic product surface

Start with roughly these capabilities:

### Authentication

```text
Email/password
Magic links
OAuth
OAuth PKCE
Passkeys
MFA
Sessions
```

### Authorization

```text
Roles
Permissions
Organizations
Teams
API scopes
```

### Developer APIs

```text
REST API
Python SDK
JavaScript SDK
CLI
Webhooks
```

### Infrastructure

```text
Projects
Environments
API keys
Secrets
Redirect URLs
Domains
Audit logs
```

This gives Draftly a substantial documentation graph.

---

# 3. Create the repository

I would make the repository look like an actual startup product rather than a documentation fixture.

```text
authly/
│
├── README.md
├── LICENSE
├── pyproject.toml
├── Makefile
│
├── src/
│   └── authly/
│       ├── __init__.py
│       ├── client.py
│       ├── auth.py
│       ├── users.py
│       ├── sessions.py
│       ├── organizations.py
│       ├── roles.py
│       ├── permissions.py
│       ├── oauth.py
│       ├── tokens.py
│       ├── webhooks.py
│       ├── errors.py
│       └── cli.py
│
├── tests/
│   ├── test_auth.py
│   ├── test_users.py
│   ├── test_sessions.py
│   ├── test_oauth.py
│   ├── test_roles.py
│   └── test_webhooks.py
│
├── examples/
│   ├── basic_login.py
│   ├── oauth.py
│   ├── organizations.py
│   └── role_based_access.py
│
├── docs/
│   ├── index.md
│   ├── getting-started.md
│   ├── authentication.md
│   ├── authorization.md
│   ├── oauth.md
│   ├── sessions.md
│   ├── organizations.md
│   ├── roles.md
│   ├── permissions.md
│   ├── api-keys.md
│   ├── webhooks.md
│   ├── sdk.md
│   ├── cli.md
│   ├── security.md
│   ├── troubleshooting.md
│   └── faq.md
│
├── evals/
│   ├── authentication/
│   ├── oauth/
│   ├── authorization/
│   ├── sdk/
│   └── examples/
│
├── simulation/
    │
    ├── roadmap.md
    │
    ├── scenarios/
    │   ├── 001_oauth.md
    │   ├── 002_pkce.md
    │   ├── 003_api_key_deprecation.md
    │   ├── 004_rbac.md
    │   ├── 005_token_rotation.md
    │   ├── 006_sdk_breaking_change.md
    │   ├── 007_support_gap.md
    │   ├── 008_bad_example.md
    │   ├── 009_security_change.md
    │   └── 010_migration.md
    │
    ├── github/
    │   ├── prs/
    │   ├── issues/
    │   └── releases/
    │
    ├── slack/
    │   ├── support/
    │   └── engineering/
    │
    └── discord/
        ├── help/
        └── developers/
│
└── .github/
    └── workflows/
        ├── tests.yml
        └── release.yml
```

This mirrors the philosophy of your RelayOps environment: **code + documentation + evaluations + simulated product evolution**. Your uploaded design specifically recommends making the fictional startup a functioning repository rather than merely a collection of Markdown files.

---

# 4. Create the initial Authly API

Start extremely simple.

For example:

```python
from authly import Authly

authly = Authly(
    project_id="proj_demo",
    api_key="..."
)

user = authly.users.create(
    email="alice@example.com",
    name="Alice"
)
```

Authentication:

```python
session = authly.auth.login(
    email="alice@example.com",
    password="..."
)
```

Authorization:

```python
authly.roles.assign(
    user_id=user.id,
    role="admin"
)
```

Permission check:

```python
authly.permissions.check(
    user_id=user.id,
    permission="documents:write"
)
```

You now have enough API surface for Draftly to analyze.

---

# 5. Create the initial documentation

Initially, make everything correct.

For example:

```text
docs/
├── getting-started.md
├── authentication.md
├── authorization.md
├── oauth.md
├── sessions.md
├── organizations.md
├── roles.md
├── permissions.md
├── api-keys.md
├── sdk.md
└── troubleshooting.md
```

Your `getting-started.md` might explain:

```text
1. Create an Authly project
2. Generate an API key
3. Install the SDK
4. Initialize the client
5. Create a user
6. Authenticate the user
7. Create a session
```

At this point:

```text
Code ──────────────── Docs
  │                     │
  └────── consistent ───┘
```

Draftly has nothing to fix yet.

That's intentional.

---

# 6. Introduce product evolution

This is where Authly becomes useful.

Don't build the entire fictional startup first.

Instead, establish:

```text
v0.1 → v0.2 → v0.3 → v0.4 → v0.5 → ...
```

Each release deliberately creates documentation consequences.

Your uploaded RelayOps design uses exactly this concept: the initial product is correct, then releases introduce changes that can make documentation stale.

For Authly, I'd use this roadmap.

---

# 7. Authly v0.1 — API keys

Initial authentication:

```python
authly = Authly(
    api_key="..."
)
```

Documentation:

```text
Authentication
└── API keys
```

Everything passes.

---

# 8. Authly v0.2 — OAuth

Introduce OAuth.

```text
Authly v0.2

New:
- OAuth
- Google
- GitHub
- PKCE
```

But intentionally don't update every document.

Draftly receives:

```text
GitHub PR #12

feat: add OAuth authentication
```

Draftly should analyze:

```text
Changed code
     ↓
OAuth implementation
     ↓
Documentation impact
     ↓
Existing docs
```

It might identify:

```text
Affected:
✓ docs/authentication.md
✓ docs/getting-started.md
✓ docs/security.md

Missing:
⚠ OAuth guide
⚠ PKCE explanation
⚠ redirect URI configuration
```

---

# 9. Create support conversations

Now populate your fictional Slack.

### `#authly-support`

```text
Developer:

How do I add Google login?

Support:

You need to configure an OAuth provider.

Developer:

Where do I configure the redirect URI?

Support:

In the dashboard under OAuth settings.

Developer:

I don't see that in the documentation.
```

Another:

```text
Developer:

Does Authly support PKCE?

Support:

Yes.

Developer:

Where is the example?

Support:

We're working on that.
```

Now Draftly has a second signal.

```text
GitHub
  ↓
Feature exists

Slack
  ↓
Feature is confusing

Docs
  ↓
Feature poorly documented
```

That is much more valuable than simply asking an LLM to "write OAuth documentation."

---

# 10. Add Discord

Create:

```text
#help
#developers
#oauth
```

Example:

```text
@sam:

Has anyone gotten PKCE working with Authly?

@alex:

I followed the docs but I'm getting
invalid_redirect_uri.

@jamie:

Same problem.
```

Draftly can now correlate:

```text
GitHub
   │
   ▼
OAuth implementation
   │
   ├──────────────┐
   ▼              ▼
Slack          Discord
   │              │
   └──────┬───────┘
          ▼
    Documentation
       problem
```

This follows the same multi-source model in your RelayOps design, where GitHub changes are correlated with Slack and Discord questions.

---

# 11. Introduce a breaking authentication change

This should be one of your most important scenarios.

### Authly v0.3

Change:

```python
Authly(
    api_key="..."
)
```

to:

```python
Authly(
    token="..."
)
```

Or make it more realistic:

```text
API keys
    ↓
Access tokens
    ↓
OAuth-based authentication
```

Then deliberately leave:

```text
README
examples/
docs/getting-started.md
docs/sdk.md
```

using the old API.

Draftly should discover:

```text
BREAKING CHANGE

Authentication initialization changed.

Affected:
├── README.md
├── docs/getting-started.md
├── docs/authentication.md
├── docs/sdk.md
├── examples/basic_login.py
└── examples/oauth.py
```

Then it should propose:

```text
Migration guide required.
```

---

# 12. Create the migration documentation scenario

This is where Authly becomes particularly strong.

Suppose:

### Before

```python
client = Authly(
    api_key=API_KEY
)
```

### After

```python
client = Authly(
    token=AUTHLY_TOKEN
)
```

Draftly should generate something conceptually like:

```text
Migration: API Keys → Access Tokens

1. Generate an access token
2. Replace API_KEY configuration
3. Update SDK initialization
4. Update environment variables
5. Rotate old credentials
6. Validate authentication
```

Then DeepEval evaluates whether the migration actually works.

---

# 13. Add OAuth PKCE

Now introduce:

```text
v0.4

OAuth 2.1 + PKCE
```

The documentation needs:

```text
OAuth overview
Authorization URL
code_verifier
code_challenge
redirect URI
authorization code
token exchange
refresh tokens
```

This creates a rich documentation graph.

For example:

```text
oauth.md
   │
   ├── authentication.md
   ├── security.md
   ├── sdk.md
   └── troubleshooting.md
```

If the implementation changes one OAuth parameter, multiple docs may become affected.

That's exactly the kind of **documentation dependency reasoning** you want Draftly to learn.

---

# 14. Add organizations and RBAC

Authly v0.5:

```text
Organizations
Teams
Roles
Permissions
```

API:

```python
organization = authly.organizations.create(
    name="Acme"
)
```

Then:

```python
authly.roles.assign(
    user_id=user.id,
    role="admin"
)
```

And:

```python
authly.permissions.check(
    user_id=user.id,
    permission="billing:read"
)
```

Now introduce support questions:

```text
How are organizations different from teams?

Can one user belong to multiple organizations?

Where do I define custom roles?

Can permissions be scoped to a project?
```

Draftly can identify that users aren't simply missing a page—they have a **conceptual documentation problem**.

---

# 15. Introduce a deliberately incorrect example

This is essential.

Suppose the actual SDK is:

```python
authly.permissions.check(
    user_id=user.id,
    permission="documents:write"
)
```

But your documentation says:

```python
authly.permissions.has(
    user_id=user.id,
    permission="documents:write"
)
```

The docs look plausible.

But they're wrong.

DeepEval should catch:

```text
❌ Example execution failed

Documentation:
authly.permissions.has()

Actual SDK:
authly.permissions.check()
```

Draftly then needs to:

```text
DeepEval failure
      ↓
Trace analysis
      ↓
Inspect source code
      ↓
Identify stale example
      ↓
Update documentation
      ↓
Run evaluation again
```

That demonstrates the build-loop architecture you've been pursuing with DeepEval.

---

# 16. Add security-sensitive documentation

Authly should have a `security.md`.

For example:

```text
Security
├── API key management
├── Token rotation
├── Session expiration
├── OAuth security
├── PKCE
├── Redirect URI validation
├── Secret management
└── Audit logging
```

Then introduce a release:

```text
v0.6

Changed:
- token expiration defaults
- refresh token rotation
```

Draftly should identify:

```text
Potentially affected:

docs/security.md
docs/authentication.md
docs/sessions.md
docs/oauth.md
docs/configuration.md
```

This gives you a test of **high-risk documentation impact analysis**.

---

# 17. Build Authly's evaluation suite

I'd structure it like this:

```text
evals/
│
├── authentication/
│   ├── login.yaml
│   ├── logout.yaml
│   ├── session.yaml
│   └── token_refresh.yaml
│
├── oauth/
│   ├── oauth_login.yaml
│   ├── pkce.yaml
│   └── redirect_uri.yaml
│
├── authorization/
│   ├── roles.yaml
│   ├── permissions.yaml
│   └── organizations.yaml
│
├── sdk/
│   ├── python.yaml
│   └── javascript.yaml
│
└── documentation/
    ├── examples.yaml
    ├── api_accuracy.yaml
    ├── migration.yaml
    └── getting_started.yaml
```

Evaluate things like:

```text
Documentation correctness
Documentation completeness
Example validity
API accuracy
Migration correctness
Task completion
Consistency
```

The RelayOps design similarly proposes evaluating documentation completeness, correctness, example validity, API accuracy, task completion, relevance, and consistency.

---

# 18. Create Authly's simulation directory

This is the part I'd make particularly deliberate:

```text
simulation/
│
├── roadmap.md
│
├── scenarios/
│   ├── 001_oauth.md
│   ├── 002_pkce.md
│   ├── 003_api_key_deprecation.md
│   ├── 004_rbac.md
│   ├── 005_token_rotation.md
│   ├── 006_sdk_breaking_change.md
│   ├── 007_support_gap.md
│   ├── 008_bad_example.md
│   ├── 009_security_change.md
│   └── 010_migration.md
│
├── github/
│   ├── prs/
│   ├── issues/
│   └── releases/
│
├── slack/
│   ├── support/
│   └── engineering/
│
└── discord/
    ├── help/
    └── developers/
```

Each scenario should specify:

```text
Initial product state
        ↓
Code change
        ↓
GitHub event
        ↓
Release
        ↓
User questions
        ↓
Documentation state
        ↓
Expected Draftly detection
        ↓
Expected documentation changes
        ↓
DeepEval result
```

That makes each scenario a **repeatable Draftly benchmark**, rather than a one-off demo. Your uploaded RelayOps design recommends essentially this scenario-driven structure.

---

# 19. Give Authly a realistic release timeline

I'd use something like:

```text
Authly v0.1
│
└── API keys + basic authentication

Authly v0.2
│
└── OAuth

Authly v0.3
│
└── OAuth PKCE

Authly v0.4
│
└── Organizations + teams

Authly v0.5
│
└── RBAC

Authly v0.6
│
└── Refresh token rotation

Authly v0.7
│
└── Passkeys

Authly v0.8
│
└── API v2

Authly v0.9
│
└── SDK v2

Authly v1.0
│
└── Stable authentication platform
```

Each release should introduce at least one documentation challenge.

---

# 20. The most valuable scenario: API v2

Eventually introduce:

```text
Authly API v2
```

Suppose:

### v1

```http
POST /v1/users
POST /v1/login
POST /v1/tokens/refresh
```

### v2

```http
POST /v2/users
POST /v2/sessions
POST /v2/tokens
```

Now Draftly has to reason about:

```text
API change
     ↓
SDK change
     ↓
Examples change
     ↓
Getting Started change
     ↓
Migration guide
     ↓
FAQ
     ↓
Troubleshooting
```

That's a **much harder test** than simply detecting that a Markdown file is missing.

---

# 21. Connect Authly to Draftly

Your overall system becomes:

```text
                         AUTHLY
                   Fictional SaaS
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
       GitHub          Slack          Discord
          │              │              │
       PRs/issues      Support        Community
       Releases        Questions      Questions
          │              │              │
          └──────────────┼──────────────┘
                         ▼
                    ┌─────────┐
                    │ Draftly │
                    └────┬────┘
                         │
               ┌─────────┴──────────┐
               ▼                    ▼
          CockroachDB           Research
           Memory                Context
               │                    │
               └─────────┬──────────┘
                         ▼
                    Deep Agents
                         │
       ┌─────────────────┼─────────────────┐
       ▼                 ▼                 ▼
    Analyze            Write            Review
       │                 │                 │
       └─────────────────┼─────────────────┘
                         ▼
                      DeepEval
                         │
                  ┌──────┴──────┐
                  ▼             ▼
                FAIL           PASS
                  │             │
                  ▼             ▼
              Remediate       HITL
                  │             │
                  └──────┬──────┘
                         ▼
                 Documentation PR
                         │
                         ▼
                      Publish
```

The crucial point is that **Authly is not another agent**.

It's the **living software company that Draftly operates against**.

---

# 22. The killer demo

I'd make the flagship Authly demonstration this:

```text
Engineer
   │
   │ PR #42
   │ "Replace API keys with OAuth tokens"
   ▼
GitHub
   │
   ▼
Draftly detects breaking change
   │
   ├───────────────┐
   ▼               ▼
Code analysis    Release analysis
   │               │
   └───────┬───────┘
           ▼
      Impact analysis
           │
           ├── authentication.md
           ├── getting-started.md
           ├── sdk.md
           ├── examples/
           └── migration/
           │
           ▼
      Search Slack
           │
           ▼
   "How do I migrate?"
           │
           ▼
      Search Discord
           │
           ▼
   "API key stopped working"
           │
           ▼
      Documentation plan
           │
           ▼
      Documentation agent
           │
           ▼
         DeepEval
           │
       ❌ 3 failures
           │
           ▼
      Agent diagnoses
           │
           ▼
      Fixes documentation
           │
           ▼
         DeepEval
           │
       ✅ 15/15
           │
           ▼
        HITL review
           │
           ▼
      Documentation PR
           │
           ▼
         Approved
           │
           ▼
        Published
```

That single scenario demonstrates **change detection → context gathering → support intelligence → documentation generation → evaluation → autonomous remediation → human review → delivery**.

And that's exactly the direction I'd take Authly: **don't build a giant authentication product. Build a small, believable authentication product whose evolution creates difficult documentation problems.** Your original RelayOps design makes the same important point: the changes are the dataset, and a relatively small application with intentional evolution is more useful than a huge static application.

One reason Authly is particularly strong is that authentication products naturally have **breaking changes, configuration, SDKs, security guidance, migration guides, API references, and user troubleshooting**. Real authentication documentation also tends to have dependencies between initialization, authentication methods, sessions, credentials, and API endpoints, which makes this a realistic domain for testing documentation-impact reasoning.
