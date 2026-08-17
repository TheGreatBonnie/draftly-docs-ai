# Draftly Design System

Version: 1.0
Product: Draftly
Category: Autonomous Documentation Engineering Platform
Primary surfaces: Desktop web application
Modes: Light and Dark
Design philosophy: Editorial engineering control plane

---

# 1. Product Identity

Draftly is an autonomous documentation engineering platform.

It continuously observes software development activity across GitHub, Slack,
and Discord, detects documentation-relevant changes and knowledge gaps,
researches context, generates documentation, evaluates its quality, requests
human review when necessary, and publishes approved changes.

Draftly is NOT:

- a generic SaaS dashboard
- a chatbot
- a generic AI assistant
- a project-management application
- a CRM
- a conventional documentation CMS
- a collection of KPI cards
- a marketing website

Draftly IS:

- a documentation engineering control plane
- an AI operations interface
- a provenance-aware documentation system
- a workflow observability environment
- a human + agent collaboration workspace
- a living interface between software changes and documentation

Every major visual decision must reinforce this identity.

---

# 2. Core Design Principle

The interface must communicate:

    SIGNAL
       ↓
    UNDERSTAND
       ↓
    RESEARCH
       ↓
    GENERATE
       ↓
    EVALUATE
       ↓
    REVIEW
       ↓
    PUBLISH
       ↓
    LEARN

The UI should make this lifecycle visible.

Prefer:

- timelines
- execution graphs
- activity streams
- source provenance
- document diffs
- workflow states
- evaluation evidence
- structured agent activity
- contextual side panels
- dense information relationships

Avoid:

- oversized KPI cards
- decorative gradients
- generic AI sparkles
- floating "AI assistant" widgets
- excessive rounded cards
- generic SaaS hero layouts
- dashboard grids with no operational meaning

---

# 3. Design Personality

Draftly should feel:

- technical
- intelligent
- precise
- calm
- trustworthy
- operational
- editorial
- developer-native
- information-dense
- deliberate
- mature

Draftly should NOT feel:

- playful
- gimmicky
- futuristic for the sake of appearance
- overly colorful
- childish
- consumer-oriented
- template-generated
- "AI startup landing page"
- overly glassy
- overly rounded

The product should feel like software used by a serious engineering team.

---

# 4. Anti-Generic-SaaS Rules

These rules are mandatory.

## 4.1 Do not use dashboard-card-first layouts

Do not create screens where the primary structure is:

    Card
    Card
    Card
    Card

Instead use information hierarchy.

Example:

    Workflow timeline
    ├── execution state
    ├── agent activity
    ├── evidence
    └── resulting artifact

Cards may be used as supporting containers, but not as the primary
organizational mechanism.

---

## 4.2 Avoid excessive rounded rectangles

Default border radius:

- 6px for controls
- 8px for panels
- 10px maximum for major surfaces

Do NOT use:

- 16px everywhere
- 20px everywhere
- pill-shaped containers everywhere
- excessive floating cards

The interface should feel engineered rather than soft.

---

## 4.3 Avoid excessive shadows

Default:

    no shadow

Use borders and tonal contrast instead.

Use shadows only when communicating:

- modal elevation
- popover elevation
- command palette
- floating contextual panel

Never use shadows as decoration.

---

## 4.4 Avoid gradient backgrounds

Do not use:

- purple-blue gradients
- neon gradients
- mesh gradients
- glowing backgrounds
- rainbow gradients
- "AI aura" effects

Gradients are not part of Draftly's core visual language.

---

## 4.5 Avoid decorative AI symbolism

Do not use:

- sparkle icons as generic AI indicators
- robot illustrations
- glowing brains
- circuit-board backgrounds
- neural-network decorations
- magic wand metaphors
- floating particles

AI should be communicated through behavior and system state,
not decoration.

---

## 4.6 Avoid excessive empty dashboard space

Draftly is an operational application.

Information density is intentional.

Use whitespace to create hierarchy, not to make a dashboard
look artificially luxurious.

---

# 5. Visual Metaphor

The primary visual metaphor is:

    SOFTWARE CHANGE → DOCUMENTATION CHANGE

Secondary metaphors:

    WORKFLOW
    EVIDENCE
    PROVENANCE
    VERSIONING
    REVIEW
    OBSERVABILITY

The UI should feel closer to:

- GitHub
- Linear
- modern developer observability tools
- source-control interfaces
- editorial systems
- IDEs

than:

- consumer AI apps
- generic SaaS dashboards
- marketing sites

Do not copy the visual identity of any specific product.

Use these products only as conceptual references for density,
workflow clarity, and developer ergonomics.

---

# 6. Layout Philosophy

Draftly is desktop-first.

Primary viewport:

    1440 × 900

Supported:

    1280 × 800
    1440 × 900
    1728 × 1117
    1920 × 1080

Minimum useful desktop width:

    1024px

---

# 7. Application Shell

The primary application shell consists of:

    ┌────────────────────────────────────────────────────────┐
    │ Topbar                                                 │
    ├────────────┬───────────────────────────────────────────┤
    │            │                                           │
    │ Sidebar    │ Main workspace                            │
    │            │                                           │
    │            │                                           │
    │            │                                           │
    └────────────┴───────────────────────────────────────────┘

Sidebar:

    224px expanded
    64px collapsed

Topbar:

    56px–64px

Main content:

    flexible

---

# 8. Navigation

Primary navigation:

- Dashboard
- Inbox
- Workflows
- Agents
- Documentation
- Reviews
- Knowledge
- Evaluations
- Analytics

Secondary navigation:

- Integrations
- Settings

Navigation should emphasize operational state.

Example:

    Inbox                  12
    Workflows               4
    Reviews                 3

Counts must represent meaningful state.

Do not add counters merely for decoration.

---

# 9. Navigation Icons

Use simple technical line icons.

Preferred characteristics:

- 1.5px–2px stroke
- monochrome
- geometric
- recognizable at small sizes

Avoid:

- colorful icons
- 3D icons
- emoji
- decorative illustrations
- excessive icon variation

Icons should support navigation rather than become visual decoration.

---

# 10. Typography

Primary font:

    Inter

Fallback:

    system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif

Monospace:

    "JetBrains Mono", "SFMono-Regular", Consolas, monospace

Use monospace for:

- GitHub references
- commit hashes
- API paths
- identifiers
- workflow IDs
- timestamps when useful
- code
- evaluation metrics where appropriate

---

# 11. Typography Hierarchy

Page title:

    24px–28px
    font-weight: 600

Section heading:

    16px–18px
    font-weight: 600

Body:

    14px–15px
    font-weight: 400

Secondary text:

    12px–13px

Metadata:

    11px–12px

Do not use extremely large headings inside the application.

Draftly is a workspace, not a marketing page.

---

# 12. Color Philosophy

Color communicates state.

Color must NOT be used merely to make screens visually exciting.

Primary color:

    Blue

Success:

    Green

Warning:

    Amber

Error:

    Red

Information:

    Cyan/Blue

Neutral:

    Slate/Gray

Most of the interface should remain neutral.

Color should draw attention to:

- active state
- changed state
- errors
- important actions
- evaluation results
- human review requirements

---

# 13. Light Mode

Light mode is the default.

Base background:

    #F8FAFC

Primary surface:

    #FFFFFF

Secondary surface:

    #F1F5F9

Tertiary surface:

    #E2E8F0

Primary text:

    #0F172A

Secondary text:

    #475569

Muted text:

    #64748B

Border:

    #E2E8F0

Strong border:

    #CBD5E1

Primary action:

    #2563EB

Primary action hover:

    #1D4ED8

Success:

    #059669

Warning:

    #D97706

Error:

    #DC2626

Info:

    #0891B2

---

# 14. Dark Mode

Dark mode is a first-class design mode.

Do NOT implement dark mode by simply inverting colors.

Dark mode must have its own tonal hierarchy.

Base background:

    #09090B

Primary surface:

    #111113

Secondary surface:

    #18181B

Tertiary surface:

    #27272A

Primary text:

    #FAFAFA

Secondary text:

    #A1A1AA

Muted text:

    #71717A

Border:

    #27272A

Strong border:

    #3F3F46

Primary action:

    #3B82F6

Primary action hover:

    #60A5FA

Success:

    #34D399

Warning:

    #FBBF24

Error:

    #F87171

Info:

    #22D3EE

---

# 15. Dark Mode Rules

Never use pure black:

    #000000

Never use pure white as the dominant background.

Use multiple dark surfaces to establish hierarchy.

Example:

    Background
        ↓
    Surface
        ↓
    Elevated surface
        ↓
    Focused surface

Dark mode should feel like a professional engineering environment.

It should NOT feel like:

- gaming software
- cyberpunk UI
- neon AI interface
- hacker aesthetic

---

# 16. Theme Switching

Support:

    Light
    Dark
    System

Theme switching must preserve:

- semantic meaning
- contrast
- hierarchy
- status colors
- interaction states

Never change the layout between themes.

Only visual tokens should change.

---

# 17. Design Tokens

Use semantic tokens rather than hardcoded colors.

Example:

    --background
    --surface
    --surface-muted
    --surface-elevated
    --border
    --border-strong
    --text-primary
    --text-secondary
    --text-muted
    --accent
    --success
    --warning
    --danger
    --info

Components should reference semantic tokens.

Do not hardcode light-mode values inside individual components.

---

# 18. Spacing

Use a consistent 4px base grid.

Preferred spacing:

    4
    8
    12
    16
    20
    24
    32
    40
    48

Avoid arbitrary spacing values.

Dense operational screens:

    8–16px

Major section separation:

    24–32px

Page-level separation:

    32–48px

---

# 19. Borders

Borders are an important part of Draftly's visual language.

Use:

    1px solid border

Prefer subtle borders over shadows.

Borders should help users understand:

- containment
- grouping
- hierarchy
- workflow relationships
- document boundaries
- table rows

Avoid heavy borders around every element.

---

# 20. Cards

Cards are secondary components.

Use cards for:

- agent summaries
- evaluation summaries
- integration summaries
- compact document previews

Do NOT use cards for everything.

Avoid:

    card inside card inside card

Prefer:

    page
      ↓
    section
      ↓
    table / timeline / workspace

---

# 21. Tables

Tables are first-class components.

Use tables for:

- workflow runs
- documents
- agent executions
- evaluations
- integrations
- activity
- event history

Tables should support:

- sorting
- filtering
- pagination where needed
- row selection
- status indicators
- contextual actions

Rows should feel interactive without excessive hover animation.

---

# 22. Workflow Visualization

Workflow visualization is one of Draftly's signature UI patterns.

Use:

    nodes
    connectors
    states
    timestamps
    execution paths

Example:

    Trigger
       │
       ▼
    Planner ✓
       │
       ▼
    Researcher ✓
       │
       ▼
    Writer ✓
       │
       ▼
    Fact Checker ⟳
       │
       ▼
    Reviewer ○
       │
       ▼
    Publisher ○

Use visual state:

    queued
    running
    completed
    failed
    blocked
    waiting-for-review

Do not turn workflows into generic Kanban boards.

---

# 23. Agent Visualization

Agents should appear as operational processes.

Do NOT represent agents as cartoon avatars.

Instead show:

    Agent
    Status
    Current task
    Duration
    Tools
    Sources
    Output
    Evaluation

Example:

    RESEARCHER
    ● Running

    Investigating OAuth callback changes

    Sources
    GitHub #482
    API specification
    Authentication guide

    Duration
    18.4s

---

# 24. Agent Status

Use subtle status indicators.

Queued:

    gray

Running:

    blue

Completed:

    green

Failed:

    red

Waiting for human:

    amber

Blocked:

    red + explicit label

Do not rely on color alone.

Always pair status color with:

- icon
- label
- text

---

# 25. Activity Feeds

Activity feeds are a core Draftly pattern.

Prefer chronological streams over card grids.

Example:

    09:42:13  Researcher
              Retrieved GitHub PR #482

    09:42:17  Researcher
              Found 3 related documents

    09:42:29  Writer
              Generated authentication changes

    09:42:41  Fact Checker
              Validation passed

Use timestamps and concise descriptions.

---

# 26. Provenance

Every AI-generated artifact should have traceable provenance.

Expose:

- source
- timestamp
- workflow
- agent
- evidence
- evaluation
- reviewer
- publication state

Use contextual panels rather than permanently displaying all information.

---

# 27. Source Visualization

Sources should look like evidence.

Example:

    GitHub PR #482
    OAuth callback update

    Slack #engineering
    API migration discussion

    Documentation
    Authentication Guide

Use source-specific icons sparingly.

Do not make source logos dominate the interface.

---

# 28. Documentation Editor

The documentation editor should feel like a developer writing environment.

Use:

    document outline
    editor
    contextual evidence panel

Recommended structure:

    ┌────────────┬──────────────────────┬───────────────┐
    │ Outline    │ Document             │ Evidence      │
    │            │                      │               │
    │ Intro      │ # OAuth              │ GitHub #482   │
    │ Setup      │                      │ Slack         │
    │ PKCE       │ Content              │ API spec      │
    │ Rotation   │                      │ Evaluation    │
    └────────────┴──────────────────────┴───────────────┘

Do not make it resemble a generic Notion clone.

---

# 29. Diff Visualization

Documentation changes should use a source-control-inspired diff system.

Added content:

    subtle green background

Removed content:

    subtle red background

Modified content:

    neutral emphasis

Avoid saturated full-width colors.

The content must remain readable.

---

# 30. Human Review

Human review is a core Draftly feature.

The UI must communicate:

    AI proposes
    Human decides

Review interfaces should prioritize:

- proposed change
- evidence
- evaluation
- comments
- approval

Primary actions:

    Request Changes
    Reject
    Approve
    Approve & Publish

Do not hide approval actions inside overflow menus.

---

# 31. Evaluation UI

DeepEval results should be treated as engineering signals.

Display:

    Correctness
    Completeness
    Faithfulness
    Consistency
    Helpfulness

Prefer:

- score + explanation
- trend
- regression indicator
- failed test
- affected document
- affected workflow

Avoid decorative circular gauges everywhere.

Use compact bars, tables, sparklines, and score comparisons.

---

# 32. Knowledge UI

Knowledge should feel like a navigable information system.

Use:

- relationships
- topic hierarchy
- source lists
- document references
- historical changes
- semantic search

Avoid making knowledge look like a generic "AI memory" feature.

Do not use:

- brain icons
- glowing nodes
- sci-fi knowledge graphs
- decorative neural networks

If a graph is used, it must communicate meaningful relationships.

---

# 33. Search

Search is a primary interaction.

Support:

    documents
    workflows
    agents
    sources
    evaluations
    knowledge

Command palette:

    ⌘K / Ctrl+K

Search results should be structured.

Example:

    Documents
    OAuth Authentication Guide

    Workflows
    OAuth Documentation Update

    Sources
    GitHub PR #482

    Knowledge
    OAuth / PKCE

---

# 34. Notifications

Notifications should communicate operational events.

Examples:

    Documentation requires review
    Evaluation regression detected
    Workflow failed
    GitHub integration disconnected
    Documentation published

Avoid:

    "Your AI has something magical for you!"

Notifications must remain professional.

---

# 35. Empty States

Empty states must explain the system.

Bad:

    "Nothing here yet!"

Good:

    "No documentation workflows have been created."

    "Connect GitHub, Slack, or Discord to begin detecting
     documentation-relevant changes."

Empty states should provide a meaningful next action.

---

# 36. Loading States

Use skeletons for structural loading.

Use progress indicators for:

- workflow execution
- agent execution
- evaluations
- synchronization

Never display a generic spinner for long-running AI operations.

For AI operations show:

    Current stage
    Current agent
    Current action
    Elapsed time

Example:

    Researcher
    Searching project knowledge...

    12.4s elapsed

---

# 37. AI Activity

AI activity must feel observable.

Use:

    agent name
    action
    status
    elapsed time
    sources
    result

Avoid fake streaming text intended to simulate intelligence.

Do not display fabricated "thinking" content.

Show structured execution information instead.

---

# 38. Animation

Animation should communicate state.

Use:

- 100–180ms micro-interactions
- 180–250ms panel transitions
- subtle progress animation
- workflow state transitions

Avoid:

- bouncing cards
- excessive parallax
- floating animations
- animated gradients
- constant pulsing
- decorative particles

Running states may use a subtle animated indicator.

---

# 39. Hover Behavior

Hover should reveal:

- available actions
- additional metadata
- row affordances

Do not dramatically transform components on hover.

Avoid:

    scale(1.05)

for ordinary UI elements.

---

# 40. Focus States

Every interactive element must have a clear focus state.

Focus indicators must work in both:

    Light mode
    Dark mode

Do not remove browser-accessible focus indicators without replacing them.

---

# 41. Accessibility

Target:

    WCAG 2.2 AA

Requirements:

- sufficient contrast
- keyboard navigation
- visible focus
- semantic HTML
- accessible labels
- status communicated without color alone
- reduced-motion support
- readable typography
- accessible tables
- accessible dialogs

Do not sacrifice accessibility for visual novelty.

---

# 42. Responsive Behavior

Desktop is primary.

Tablet should remain functional.

Mobile should prioritize:

    Inbox
    Reviews
    Workflow status
    Notifications

Complex workflow graphs may transform into vertical timelines on small screens.

Documentation editor should become:

    document
    ↓
    evidence
    ↓
    review

rather than maintaining a three-column layout.

---

# 43. Density

Draftly should support three conceptual information densities:

    Comfortable
    Compact
    Dense

Default:

    Comfortable

Workflow and observability screens:

    Compact

Large datasets:

    Dense

Density should be controlled by spacing and typography, not tiny text.

Never sacrifice readability merely to fit more information.

---

# 44. Dashboard Rules

The Dashboard must NOT become:

    KPI
    KPI
    KPI
    KPI

Instead prioritize:

    Documentation state
    ↓
    Active workflows
    ↓
    Agent activity
    ↓
    Recent changes
    ↓
    Evaluation signals
    ↓
    Human attention required

The Dashboard should answer:

1. What changed?
2. What is Draftly doing?
3. What needs human attention?
4. Is documentation healthy?
5. What did Draftly recently publish?
6. Where are documentation gaps appearing?

---

# 45. Dashboard Hero Rule

Do not create a marketing-style hero section.

Do not use:

    "Welcome to the future of documentation"

Do not use:

    huge headline
    gradient background
    giant illustration
    CTA button

The Dashboard is an operational workspace.

Use a compact contextual header instead.

---

# 46. Page Header Rules

Every page should communicate:

    WHAT
    CONTEXT
    STATE
    ACTION

Example:

    Documentation
    127 documents · 8 awaiting review

    [Search] [Filter] [Create]

Avoid giant page headers.

---

# 47. Data Visualization

Charts should communicate decisions.

Preferred:

- line charts
- compact bars
- sparklines
- timelines
- comparison indicators

Avoid:

- 3D charts
- donut charts everywhere
- decorative graphs
- excessive chart colors

Use one primary visual emphasis per chart.

---

# 48. Status Color Restraint

Color should have semantic meaning.

Never use:

    blue = random decoration
    green = random decoration
    purple = AI decoration
    orange = random decoration

If a color is used, it must communicate something.

---

# 49. Purple Restriction

Purple should NOT be a primary Draftly brand color.

Avoid the common AI-generated pattern:

    white background
    purple gradient
    sparkle icon
    rounded cards
    AI label

This visual combination is explicitly prohibited.

---

# 50. Gradient Restriction

No gradients in the application UI unless they communicate a meaningful
data visualization.

No:

    blue → purple
    purple → pink
    cyan → purple

No gradient buttons.

No gradient cards.

No gradient backgrounds.

---

# 51. Glassmorphism Restriction

Do not use glassmorphism as a default design language.

Avoid:

- translucent cards
- backdrop blur everywhere
- glowing borders
- frosted panels

Glass effects may only appear in a narrowly justified overlay context.

---

# 52. AI UI Anti-Pattern List

Never generate interfaces using this combination:

    rounded card
    + purple gradient
    + sparkle icon
    + "AI-powered"
    + giant whitespace
    + centered text
    + floating blob

This is considered generic AI-generated UI.

---

# 53. Generic SaaS Anti-Pattern List

Avoid:

- excessive KPI cards
- generic revenue-style dashboards
- oversized stat numbers
- random trend arrows
- meaningless percentages
- decorative illustrations
- excessive rounded cards
- excessive gradients
- generic onboarding illustrations
- oversized CTAs
- card grids without relationships

Every element must have an operational purpose.

---

# 54. Visual Hierarchy

Use hierarchy in this order:

    1. Human attention required
    2. Active system state
    3. Important changes
    4. Evidence
    5. Metrics
    6. Metadata

Do not allow decorative elements to compete with system state.

---

# 55. Primary Action Hierarchy

Use one dominant action per contextual area.

Examples:

Review:

    Approve & Publish

Workflow:

    View Workflow

Document:

    Request Review

Integration:

    Connect

Avoid multiple competing primary buttons.

---

# 56. Content Style

UI copy should be:

- concise
- technical
- factual
- direct
- human-readable

Prefer:

    "OAuth callback changed"

over:

    "An exciting AI-powered change has been detected!"

Prefer:

    "Evaluation failed"

over:

    "Your AI encountered a little hiccup!"

---

# 57. Terminology

Use consistent terminology:

Signal
Workflow
Agent
Run
Source
Evidence
Document
Evaluation
Review
Knowledge
Publication
Integration

Do not randomly alternate between:

    task
    job
    mission
    operation
    workflow

unless they represent different concepts.

---

# 58. Information Architecture

Primary navigation:

    Dashboard
    Inbox
    Workflows
    Agents
    Documentation
    Reviews
    Knowledge
    Evaluations
    Analytics

Secondary:

    Integrations
    Settings

Do not add navigation items simply to make the sidebar appear comprehensive.

---

# 59. Component Reuse

All screens must reuse the same component language.

Core reusable components:

    AppShell
    Sidebar
    Topbar
    PageHeader
    Tabs
    DataTable
    StatusBadge
    ActivityFeed
    Timeline
    WorkflowGraph
    AgentStatus
    EvidencePanel
    DiffViewer
    EvaluationScore
    ReviewPanel
    CommandPalette
    EmptyState
    ErrorState

Do not create visually different versions of the same component for each page.

---

# 60. Design Consistency

If a component exists in one screen, reuse its:

- typography
- spacing
- border radius
- iconography
- status colors
- interaction behavior

Do not redesign components on a per-screen basis.

---

# 61. Light/Dark Parity

Every new component must be designed simultaneously for:

    Light
    Dark

Do not treat dark mode as an afterthought.

Every token must have:

    light value
    dark value

Test:

- text contrast
- border visibility
- status colors
- hover state
- selected state
- disabled state
- focus state
- modal surfaces

---

# 62. Theme-Specific Surfaces

Light mode:

    background → near-white
    surface → white
    elevated → subtle gray

Dark mode:

    background → near-black
    surface → charcoal
    elevated → slightly lighter charcoal

Avoid excessive contrast between neighboring surfaces.

---

# 63. Charts in Dark Mode

Charts must remain readable.

Do not simply reuse light-mode chart colors.

Maintain semantic meaning:

    success
    warning
    error
    information

Use lower visual intensity in dark mode.

---

# 64. Dark Mode Borders

Borders should be subtle.

Do not use bright white borders.

Preferred:

    #27272A
    #3F3F46

Use stronger borders only for:

- focused components
- selected components
- important boundaries

---

# 65. Dark Mode Text

Do not use pure white for all text.

Use:

    primary → #FAFAFA
    secondary → #A1A1AA
    muted → #71717A

This creates hierarchy and reduces visual fatigue.

---

# 66. Illustration Rules

Draftly is an engineering application.

Illustrations should be rare.

Prefer:

- diagrams
- workflow visualizations
- source relationships
- document previews
- system state

over decorative illustrations.

---

# 67. Icons and Logos

Use icons only when they improve recognition.

Use GitHub, Slack, and Discord logos where source identity matters.

Do not fill the UI with brand logos.

The Draftly logo should be:

- minimal
- geometric
- technical
- recognizable at 16px
- recognizable at 24px
- suitable for dark and light backgrounds

---

# 68. No Emoji UI

Do not use emoji as primary UI icons.

Do not use:

    🤖
    ✨
    🚀
    🧠
    📚

for application navigation or system states.

Use professional icons instead.

---

# 69. Command Palette

Command palette is a first-class interaction.

Shortcut:

    ⌘K / Ctrl+K

Actions:

    Search documents
    Search workflows
    Open review
    View agent run
    Search knowledge
    Navigate
    Change theme
    Open settings

The command palette should feel like a developer-tool command interface.

---

# 70. Keyboard-First Interaction

Where appropriate support:

    ⌘K / Ctrl+K
    /
    Esc
    Enter
    Arrow keys
    Tab
    Shift+Tab

Documentation and review interfaces should be comfortable for keyboard users.

---

# 71. Workflow Deep-Linking

Every meaningful object should have a stable contextual route.

Examples:

    /workflows/:id
    /workflows/:id/runs/:runId
    /documents/:id
    /reviews/:id
    /agents/:id
    /evaluations/:id
    /knowledge/:topic

The UI should make it easy to move from:

    Source
       ↓
    Workflow
       ↓
    Agent Run
       ↓
    Document
       ↓
    Evaluation
       ↓
    Review

---

# 72. Provenance Navigation

Users must be able to answer:

    Why did Draftly create this?
    What changed?
    Which sources were used?
    Which agent created it?
    How was it evaluated?
    Who approved it?

The design should make these questions easy to answer.

---

# 73. Trust Model

Draftly's visual language must reinforce:

    Evidence > AI confidence

    Human approval > automatic publication

    Observable execution > opaque intelligence

    Source provenance > unsupported claims

    Evaluation > subjective quality claims

Do not visually imply that AI is infallible.

---

# 74. AI Confidence

Confidence must never be represented as:

    99% = guaranteed truth

Instead use:

    Evidence confidence
    Evaluation score
    Verification status

Separate:

    AI confidence

from:

    verified evidence

---

# 75. Human Attention

Human attention is the most important resource.

The interface should make these states highly visible:

    Needs Review
    Evaluation Failed
    Workflow Blocked
    Integration Disconnected
    Documentation Stale

Do not bury these states in secondary pages.

---

# 76. Notification Priority

Priority levels:

    Critical
    High
    Normal
    Informational

Use color sparingly.

Critical:

    red indicator + explicit text

High:

    amber indicator + explicit text

Normal:

    neutral

Informational:

    blue/gray

---

# 77. Error Design

Errors should explain:

    What happened
    Why it matters
    What can be done

Example:

    Workflow failed

    Researcher could not access the GitHub repository.

    Last successful step:
    Planner

    [Retry] [View Integration]

Avoid:

    "Something went wrong."

---

# 78. Failure Visualization

Failures should preserve context.

Show:

    workflow
    agent
    failed action
    timestamp
    error
    affected artifact
    recovery action

Never show a giant red error page for recoverable workflow failures.

---

# 79. Evaluation Regression

Evaluation regressions should visually connect:

    score decrease
        ↓
    failed evaluation
        ↓
    affected document
        ↓
    workflow
        ↓
    source

This is a core Draftly workflow.

---

# 80. Documentation Freshness

Freshness should be visible but not treated as a decorative KPI.

Show:

    Last verified
    Last changed
    Source changed
    Verification state

Example:

    OAuth Guide

    Last verified:
    2 hours ago

    Source changed:
    18 minutes ago

    Status:
    Needs Review

---

# 81. Publishing State

Use explicit states:

    Draft
    In Review
    Approved
    Published
    Superseded
    Stale

Do not use ambiguous states such as:

    Active
    Live-ish
    Almost ready

---

# 82. Integration State

Explicit states:

    Connected
    Syncing
    Degraded
    Disconnected
    Error

Show:

    last synchronization
    events processed
    errors

---

# 83. Visual Rhythm

Screens should alternate between:

    dense information
    breathing space
    dense information

Do not make every region equally dense.

Do not make every region equally spacious.

Hierarchy creates rhythm.

---

# 84. Signature Draftly Patterns

The following should become recognizable Draftly UI patterns:

1. Workflow execution graph
2. Agent activity timeline
3. Evidence panel
4. Documentation diff
5. Evaluation regression
6. Human review workspace
7. Knowledge relationship view
8. Source-to-document provenance trail
9. Documentation freshness state
10. Live system activity

These patterns are more important to Draftly's identity than decorative branding.

---

# 85. Dashboard Signature

The Draftly dashboard should visually communicate:

    WHAT CHANGED
         ↓
    WHAT DRAFTLY IS DOING
         ↓
    WHAT NEEDS ATTENTION
         ↓
    WHAT WAS PRODUCED
         ↓
    HOW GOOD IT IS

This is the central dashboard narrative.

---

# 86. No Generic AI Dashboard

The following layout is explicitly prohibited:

    ┌─────────┐ ┌─────────┐ ┌─────────┐
    │  92%    │ │  124    │ │  38     │
    │ Accuracy│ │ Tasks   │ │ Users   │
    └─────────┘ └─────────┘ └─────────┘

followed by:

    [pretty chart]
    [pretty chart]
    [AI activity cards]

Instead the dashboard must be driven by active documentation workflows.

---

# 87. No Generic AI Assistant

Do not make a chat window the primary interface.

Draftly's primary interaction is:

    Observe
    Investigate
    Generate
    Evaluate
    Review
    Publish

Chat may exist as a secondary interaction for:

    search
    investigation
    knowledge exploration

but never as the main product surface.

---

# 88. No Marketing UI Inside Product

Do not use:

    huge headlines
    testimonials
    pricing cards
    promotional banners
    oversized CTAs
    decorative hero illustrations

Those belong to the public marketing website.

The application is an operational tool.

---

# 89. Motion Philosophy

Motion should explain:

    state change
    navigation
    progress
    hierarchy

Motion should never exist solely to impress.

Respect:

    prefers-reduced-motion

---

# 90. Responsive Navigation

Desktop:

    expanded sidebar

Tablet:

    compact sidebar

Mobile:

    bottom navigation or drawer

The information hierarchy must remain unchanged.

---

# 91. Component States

Every interactive component should define:

    default
    hover
    focus
    active
    selected
    disabled
    loading
    error

AI-related components should additionally support:

    queued
    running
    completed
    failed
    blocked
    waiting-for-human

---

# 92. Accessibility Rule

Never communicate meaning using color alone.

Bad:

    green = success

Good:

    green icon + "Completed"

Bad:

    red dot

Good:

    red icon + "Evaluation failed"

---

# 93. Visual Restraint

If a visual element does not communicate:

- hierarchy
- state
- relationship
- action
- evidence
- context

remove it.

Draftly should be visually interesting because of its information architecture,
not because of decoration.

---

# 94. Design Review Checklist

Before accepting any generated screen, verify:

[ ] Does this look like an engineering product?

[ ] Does it avoid generic SaaS dashboard patterns?

[ ] Does it avoid generic AI visual language?

[ ] Is there a clear information hierarchy?

[ ] Are cards used sparingly?

[ ] Are workflow relationships visible?

[ ] Is system state visible?

[ ] Are human-review requirements obvious?

[ ] Is provenance accessible?

[ ] Are evidence and evaluation visible where relevant?

[ ] Does the screen work in light mode?

[ ] Does the screen work in dark mode?

[ ] Are colors semantic?

[ ] Are there unnecessary gradients?

[ ] Are there unnecessary shadows?

[ ] Are there excessive rounded corners?

[ ] Are there unnecessary decorative elements?

[ ] Are icons functional rather than decorative?

[ ] Is typography consistent?

[ ] Is the screen keyboard accessible?

[ ] Does the screen feel like Draftly rather than a generic AI product?

---

# 95. Stitch Generation Rule

When generating a new screen, Stitch must prioritize:

1. Existing Draftly design system
2. Existing application shell
3. Existing component vocabulary
4. Existing semantic tokens
5. Existing interaction patterns
6. Product-specific information architecture

Do NOT invent a new visual style for each screen.

Do NOT introduce new colors without justification.

Do NOT introduce new border radii without justification.

Do NOT introduce new card styles without justification.

Do NOT introduce new typography styles without justification.

---

# 96. Stitch Iteration Rule

When modifying a screen:

PRESERVE:

- design system
- navigation
- typography
- color tokens
- component language
- information hierarchy

CHANGE ONLY:

- requested layout
- requested interaction
- requested content
- requested density
- requested visual refinement

Do not redesign unrelated sections.

---

# 97. Design Agent Instruction

The Stitch design agent should reason about Draftly as an
engineering control plane.

Before generating a screen ask:

1. What operational problem does this screen solve?
2. What information is most important?
3. What state does the user need to understand?
4. What action should the user take?
5. What evidence supports that state?
6. What relationships should be visible?
7. Does the design accidentally resemble a generic SaaS dashboard?
8. Does the design accidentally resemble a generic AI-generated UI?
9. Does it work equally well in light and dark mode?

---

# 98. Final Design Principle

Draftly should not look impressive because it contains:

    gradients
    glass
    AI sparkles
    giant metrics
    animations
    decorative illustrations

Draftly should look impressive because it makes a complicated
autonomous documentation system feel understandable.

The interface should make this visible:

    Software changes
          ↓
    Signals detected
          ↓
    Agents investigate
          ↓
    Knowledge retrieved
          ↓
    Documentation generated
          ↓
    DeepEval evaluates
          ↓
    Human reviews
          ↓
    Documentation published
          ↓
    System learns

The complexity of the underlying system should be reflected through
clarity, not decoration.

Draftly's visual identity is:

    ENGINEERING
        +
    EDITORIAL
        +
    OBSERVABILITY
        +
    AI ORCHESTRATION
        +
    HUMAN CONTROL

Never generic SaaS.

Never generic AI.

Never decorative for decoration's sake.
