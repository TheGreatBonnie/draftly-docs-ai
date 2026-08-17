# DRAFTLY — DASHBOARD GENERATION PROMPT

Generate the primary authenticated Dashboard screen for Draftly.

IMPORTANT:
The Draftly App Shell already exists.

DO NOT redesign or replace the App Shell.

Reuse the existing:

- sidebar
- topbar
- typography
- spacing system
- semantic color tokens
- light/dark themes
- iconography
- border radius
- interaction patterns
- navigation structure

The Dashboard must feel like a natural continuation of the existing Draftly
application shell.

============================================================
PRODUCT CONTEXT
============================================================

Draftly is an autonomous documentation engineering platform.

It continuously monitors:

- GitHub
- Slack
- Discord

It detects documentation-relevant changes such as:

- pull requests
- releases
- API changes
- issues
- support questions
- developer conversations
- documentation gaps
- stale documentation

Draftly then:

1. Detects a signal
2. Investigates the change
3. Retrieves relevant knowledge
4. Generates documentation
5. Evaluates the result
6. Requests human review when required
7. Publishes approved documentation
8. Tracks the resulting documentation state

Draftly uses agents such as:

- Planner
- Researcher
- Writer
- Fact Checker
- Reviewer
- Publisher

Draftly also uses evaluation and provenance systems to make AI-generated
documentation observable and trustworthy.

The Dashboard is therefore the operational command center for this system.

============================================================
PRIMARY DESIGN PRINCIPLE
============================================================

DO NOT design a generic SaaS dashboard.

DO NOT start with:

- four KPI cards
- a large chart
- a generic activity feed
- colorful metric widgets

Instead, design the Dashboard around the lifecycle:

    SOFTWARE CHANGES
            ↓
    SIGNALS DETECTED
            ↓
    DRAFTLY INVESTIGATES
            ↓
    DOCUMENTATION GENERATED
            ↓
    EVALUATED
            ↓
    HUMAN REVIEW
            ↓
    PUBLISHED
            ↓
    DOCUMENTATION STAYS CURRENT

The Dashboard should make this lifecycle visible.

============================================================
DASHBOARD JOB
============================================================

When an engineer opens Draftly, the Dashboard should immediately answer:

1. What changed in the software?
2. What is Draftly currently doing?
3. What documentation needs human attention?
4. Which workflows are running?
5. Which workflows failed or are blocked?
6. What documentation was recently produced?
7. Is documentation becoming stale?
8. Are evaluations detecting regressions?
9. Where should I go next?

The user should understand the operational state of Draftly within
approximately 5–10 seconds.

============================================================
VISUAL CHARACTER
============================================================

The Dashboard should feel like:

- engineering infrastructure
- documentation observability
- source-control tooling
- AI workflow orchestration
- editorial operations

It should NOT feel like:

- a generic SaaS admin panel
- a CRM dashboard
- a financial dashboard
- a marketing page
- an AI chatbot
- a generic "AI agent dashboard"

The visual hierarchy should come from information relationships,
not decorative elements.

============================================================
ANTI-GENERIC-SAAS RULES
============================================================

STRICTLY AVOID:

- giant KPI cards
- excessive cards
- purple gradients
- blue-purple gradients
- AI sparkle icons
- glassmorphism
- neon colors
- decorative blobs
- oversized illustrations
- excessive rounded corners
- excessive shadows
- giant percentage numbers
- fake AI activity
- decorative charts
- 3D visualizations
- unnecessary animations

Do not create a dashboard composed of:

    [Metric] [Metric] [Metric] [Metric]

followed by:

    [Chart] [Chart]

This is explicitly prohibited.

============================================================
DASHBOARD STRUCTURE
============================================================

Use this conceptual layout:

┌──────────────────────────────────────────────────────────────────┐
│ Dashboard │
│ Documentation engineering command center │
├──────────────────────────────────────────────────────────────────┤
│ │
│ ATTENTION / SYSTEM STATE │
│ │
├───────────────────────────────┬──────────────────────────────────┤
│ Documentation Health │ Human Attention │
│ │ │
├───────────────────────────────┴──────────────────────────────────┤
│ │
│ Active Workflows │
│ │
├───────────────────────────────────────┬──────────────────────────┤
│ Recent Signals │ Agent Activity │
│ │ │
├───────────────────────────────────────┴──────────────────────────┤
│ │
│ Documentation Changes │
│ │
├──────────────────────────────────────────────────────────────────┤
│ Evaluation Signals / Regressions │
│ │
└──────────────────────────────────────────────────────────────────┘

This is a conceptual information hierarchy, not a requirement to
use visible cards for every section.

Use borders, dividers, whitespace, tables, timelines, and structured
rows to create hierarchy.

============================================================
PAGE HEADER
============================================================

Create a compact page header.

Title:

Dashboard

Subtitle:

Documentation engineering command center

Do NOT use:

"Welcome back"

Do NOT use:

"Your AI-powered documentation workspace"

Do NOT use a marketing-style hero.

The header should include contextual actions where appropriate:

[Search]
[Filter]
[View Activity]

Keep actions compact.

============================================================
SECTION 1 — SYSTEM ATTENTION
============================================================

The top portion of the Dashboard should immediately expose things
requiring attention.

Create a compact operational attention area.

Example:

NEEDS ATTENTION

3 documents require review
2 evaluation regressions
1 workflow blocked
1 integration needs attention

Each item should be actionable.

Example:

┌──────────────────────────────────────────────────────────────┐
│ 3 documents require review View → │
│ │
│ OAuth Authentication Guide │
│ API Key Migration Guide │
│ Webhook Configuration │
└──────────────────────────────────────────────────────────────┘

Do not make this a large decorative card.

The information should feel like an engineering queue.

============================================================
SECTION 2 — DOCUMENTATION HEALTH
============================================================

Create a compact Documentation Health section.

The goal is NOT to display arbitrary vanity metrics.

Show meaningful documentation state.

Example:

DOCUMENTATION HEALTH

127 documents
114 current
8 need verification
5 stale

Visualize this using:

- compact segmented indicators
- status rows
- subtle bars
- small trend indicators

Avoid:

- giant circular gauges
- oversized percentages
- decorative charts

Important:

"Current" means verified against known project changes.

"Stale" means relevant source information changed without corresponding
documentation verification.

============================================================
SECTION 3 — HUMAN ATTENTION
============================================================

Create a prominent but compact human-review queue.

Heading:

Human Attention

Show:

- review required
- evaluation failed
- workflow blocked
- publishing approval
- conflicting evidence

Example:

HUMAN ATTENTION

┌──────────────────────────────────────────────────────────────┐
│ REVIEW REQUIRED │
│ OAuth callback migration │
│ 3 source changes · evaluation 94% │
│ │
│ GitHub PR #482 · Authentication Guide │
│ │
│ [Review] │
├──────────────────────────────────────────────────────────────┤
│ EVALUATION FAILED │
│ API key migration guide │
│ Faithfulness regression detected │
│ │
│ [Investigate] │
└──────────────────────────────────────────────────────────────┘

The purpose is to make human intervention obvious.

============================================================
SECTION 4 — ACTIVE WORKFLOWS
============================================================

Create a prominent Active Workflows section.

This is one of the most important parts of the Dashboard.

Show currently running workflows.

Each workflow should communicate:

- workflow name
- current state
- trigger
- current agent
- progress
- elapsed time
- affected document
- source

Example:

ACTIVE WORKFLOWS

OAuth Documentation Update

GitHub PR #482
Running · Researcher
18.4s

Planner ✓
Researcher ●
Writer ○
Fact Checker ○
Reviewer ○
Publisher ○

---

API Migration Documentation

Slack #engineering
Waiting for evidence

Planner ✓
Researcher ✓
Writer ●
Fact Checker ○

Use subtle workflow progression.

Do NOT turn this into a Kanban board.

============================================================
WORKFLOW STATE
============================================================

Supported states:

Queued
Running
Completed
Failed
Blocked
Waiting for Review

Represent state using:

icon + text + semantic color

Never use color alone.

Example:

● Running

✓ Completed

! Failed

◷ Waiting for Review

Do not use animated glowing dots.

============================================================
SECTION 5 — RECENT SIGNALS
============================================================

Create a Recent Signals section showing events Draftly has detected.

Signals may originate from:

GitHub
Slack
Discord

Examples:

GitHub PR #482
OAuth callback behavior changed

GitHub Release v2.8.0
Authentication API updated

Slack #engineering
3 developers discussing API key migration

Discord #support
User question about webhook authentication

Each signal should show:

- source
- event
- timestamp
- detected documentation impact
- resulting workflow if one exists

Example:

RECENT SIGNALS

09:42
GitHub PR #482
OAuth callback behavior changed
Documentation impact detected
→ Workflow started

09:35
Slack #engineering
API key migration discussed
Documentation gap detected
→ Investigation queued

The feed should feel like an engineering event stream.

============================================================
SECTION 6 — AGENT ACTIVITY
============================================================

Create an Agent Activity panel.

Do not show agents as avatars or AI characters.

Represent them as operational processes.

Example:

AGENT ACTIVITY

09:42:41
Fact Checker
Validated OAuth callback examples
✓ 8 claims verified

09:42:29
Writer
Updated Authentication Guide
+14 lines / -6 lines

09:42:17
Researcher
Retrieved 3 relevant sources
GitHub #482
API specification
Slack #engineering

09:41:58
Planner
Created documentation update workflow

Each activity should expose:

- agent
- action
- result
- timestamp

============================================================
SECTION 7 — DOCUMENTATION CHANGES
============================================================

Create a Recent Documentation Changes section.

Show documentation artifacts produced or modified by Draftly.

Example:

RECENT DOCUMENTATION CHANGES

Authentication Guide
Updated
OAuth callback behavior
2 minutes ago
Draftly → Writer

API Key Migration
Needs Review
Deprecation instructions added
18 minutes ago
Draftly → Writer

Webhook Guide
Published
Updated authentication example
42 minutes ago
Draftly → Publisher

Use document-oriented rows rather than generic cards.

Include:

- document title
- state
- change summary
- timestamp
- workflow/source relationship

============================================================
SECTION 8 — EVALUATION SIGNALS
============================================================

Create an Evaluation Signals section.

Draftly uses evaluations as part of its build and operational loop.

Do NOT present evaluation as decorative AI scoring.

Instead show meaningful engineering signals.

Examples:

Evaluation Regression

Authentication Guide
Faithfulness
96% → 91%

Potential issue:
Generated example conflicts with API specification.

---

Evaluation Passed

Webhook Guide
Completeness
98%

12 required concepts verified.

---

Evaluation Warning

API Migration Guide
Consistency
91%

Conflicting terminology detected.

Use:

- score changes
- failed evaluation
- explanation
- affected document
- affected workflow

Avoid giant circular progress indicators.

============================================================
SECTION 9 — DOCUMENTATION FRESHNESS
============================================================

Create a subtle documentation freshness view.

The system should communicate whether documentation remains aligned
with the software.

Example:

DOCUMENTATION FRESHNESS

Current
114

Needs Verification
8

Stale
5

Recently Changed Sources
7

Show relationships such as:

Source changed
↓
Documentation potentially stale
↓
Verification workflow
↓
Review

This should feel like documentation observability rather than
a generic analytics widget.

============================================================
SECTION 10 — SOURCE ACTIVITY
============================================================

Optionally include a compact source activity area.

Example:

SOURCE ACTIVITY

GitHub
42 events
3 documentation workflows

Slack
18 relevant conversations
2 documentation workflows

Discord
7 relevant conversations
1 documentation workflow

Do not display these as three large colorful cards.

Use compact rows or a table-like structure.

============================================================
PROVENANCE
============================================================

Wherever possible, establish relationships between:

SOURCE
↓
SIGNAL
↓
WORKFLOW
↓
AGENT
↓
DOCUMENT
↓
EVALUATION
↓
REVIEW
↓
PUBLICATION

Users should be able to understand why Draftly performed an action.

For example:

GitHub PR #482
↓
OAuth change detected
↓
Documentation workflow
↓
Researcher
↓
Authentication Guide
↓
Fact Checker
↓
Human Review

This relationship is one of Draftly's most important product concepts.

============================================================
INTERACTION MODEL
============================================================

The Dashboard should be navigational.

Users should be able to click:

Signal
→ Signal details

Workflow
→ Workflow execution

Agent
→ Agent execution

Document
→ Document page

Evaluation
→ Evaluation details

Review
→ Review workspace

Do not make dashboard items static.

============================================================
DASHBOARD DENSITY
============================================================

The Dashboard should be information-dense but readable.

Use:

- compact rows
- subtle separators
- clear typography
- small metadata
- timestamps
- status indicators
- contextual actions

Avoid giant empty spaces.

Avoid fitting everything into cards.

Use horizontal rules and whitespace to create sections.

============================================================
TABLES AND LISTS
============================================================

Prefer structured lists and tables where appropriate.

Rows should contain:

Primary information
Secondary metadata
Status
Timestamp
Action

Example:

OAuth Authentication Guide
Updated OAuth callback behavior
Needs Review
2 min ago
Review →

Avoid unnecessary card containers around every row.

============================================================
COLOR USAGE
============================================================

Color communicates state.

Use:

Blue:
active/running/information

Green:
completed/healthy/published

Amber:
warning/review/attention

Red:
failed/error/regression

Neutral:
idle/queued

Do not use color for decoration.

Keep the majority of the Dashboard neutral.

============================================================
LIGHT MODE
============================================================

Use the existing Draftly light theme.

Background:

#F8FAFC

Surface:

#FFFFFF

Muted surface:

#F1F5F9

Primary text:

#0F172A

Secondary text:

#475569

Muted:

#64748B

Border:

#E2E8F0

Accent:

#2563EB

Success:

#059669

Warning:

#D97706

Danger:

#DC2626

============================================================
DARK MODE
============================================================

Use the existing Draftly dark theme.

Background:

#09090B

Surface:

#111113

Muted surface:

#18181B

Elevated:

#27272A

Primary text:

#FAFAFA

Secondary text:

#A1A1AA

Muted:

#71717A

Border:

#27272A

Accent:

#3B82F6

Success:

#34D399

Warning:

#FBBF24

Danger:

#F87171

The Dashboard must look equally intentional in dark mode.

Do not simply invert the light design.

============================================================
TYPOGRAPHY
============================================================

Use the existing Draftly typography system.

Primary:

Inter

Monospace:

JetBrains Mono

Use monospace selectively for:

- PR numbers
- workflow IDs
- timestamps when appropriate
- API paths
- technical identifiers

Avoid excessive monospace text.

============================================================
CARDS
============================================================

Cards are allowed only when they provide meaningful containment.

Prefer:

- sections
- tables
- timelines
- lists
- panels
- dividers

over:

- card grids

Do not create a card around every piece of information.

============================================================
STATUS BADGES
============================================================

Use compact status badges.

Examples:

Running
Completed
Needs Review
Failed
Blocked
Stale
Published

Badges should be restrained.

Do not make every piece of metadata a pill.

============================================================
EMPTY STATES
============================================================

If a section has no content, provide meaningful context.

Example:

No active workflows

"Draftly is not currently processing any documentation changes."

Do not use:

"Nothing here!"

Provide an appropriate next action when possible.

============================================================
LOADING STATES
============================================================

For live workflow activity, show structured progress.

Do NOT use a generic spinner.

Example:

Researcher
Searching project knowledge...
12.4s elapsed

For dashboard sections, use skeleton loading patterns.

============================================================
ERROR STATES
============================================================

Errors should explain:

What happened
Why it matters
What action is available

Example:

Workflow blocked

Researcher could not access repository documentation.

Last successful step:
Planner

[Retry] [View Integration]

Do not use giant red error screens.

============================================================
RESPONSIVE DESIGN
============================================================

Desktop-first.

Primary viewport:

1440 × 900

Also support:

1280 × 800
1728 × 1117
1920 × 1080

At smaller widths:

- sidebar collapses
- sections stack
- secondary panels move below primary content
- tables become horizontally scrollable or responsive lists
- workflow summaries remain readable

Do not turn the Dashboard into a consumer mobile dashboard.

============================================================
MOTION
============================================================

Use restrained animation.

Allowed:

- subtle workflow progress
- row hover
- panel transitions
- status transitions

Avoid:

- bouncing
- floating
- pulsing cards
- animated gradients
- particle effects
- excessive motion

Respect prefers-reduced-motion.

============================================================
ACCESSIBILITY
============================================================

Target WCAG 2.2 AA.

Ensure:

- keyboard navigation
- visible focus
- sufficient contrast
- accessible status labels
- semantic headings
- accessible tables
- color-independent status
- reduced-motion support

============================================================
WHAT NOT TO GENERATE
============================================================

DO NOT generate:

- marketing hero
- pricing section
- onboarding wizard
- chatbot
- AI assistant panel
- generic KPI dashboard
- revenue charts
- user analytics
- decorative AI illustration
- AI sparkle effects
- gradient backgrounds
- glassmorphism
- giant statistic cards
- generic "AI insights" widget

============================================================
SIGNATURE DRAFTLY EXPERIENCE
============================================================

The final Dashboard should make the user feel:

"I can see what changed in my software,
what Draftly discovered,
what the agents are doing,
what documentation was affected,
what needs my attention,
and whether the resulting documentation is trustworthy."

The Dashboard should visually communicate:

        SOFTWARE
        CHANGES
           │
           ▼
        SIGNALS
           │
           ▼
       WORKFLOWS
           │
           ▼
         AGENTS
           │
           ▼
      DOCUMENTATION
           │
           ▼
       EVALUATIONS
           │
           ▼
       HUMAN REVIEW
           │
           ▼
        PUBLISHED

This lifecycle is more important than any individual metric.

============================================================
FINAL QUALITY BAR
============================================================

Before finalizing the Dashboard, verify:

[ ] Existing App Shell is preserved.

[ ] Dashboard does not look like a generic SaaS dashboard.

[ ] Dashboard does not look like a generic AI dashboard.

[ ] There is no gradient-heavy visual language.

[ ] There are no unnecessary AI sparkle effects.

[ ] There are no oversized KPI cards.

[ ] Active workflows are immediately visible.

[ ] Human attention is immediately visible.

[ ] Recent signals are understandable.

[ ] Agent activity is observable.

[ ] Documentation changes are traceable.

[ ] Evaluation regressions are visible.

[ ] Documentation freshness is understandable.

[ ] Provenance relationships are discoverable.

[ ] Users can navigate from signals to workflows to documents.

[ ] Light mode is polished.

[ ] Dark mode is equally polished.

[ ] Status is not communicated by color alone.

[ ] Information density feels appropriate for engineers.

[ ] The dashboard feels like a documentation engineering control plane.

[ ] The interface looks like Draftly, not a generic AI SaaS template.
