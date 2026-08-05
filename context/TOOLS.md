tools.md — What can Draftly do?

This documents Draftly's capabilities and interfaces to the outside world.

For example:

Tools
│
├── GitHub
│ ├── Search issues
│ ├── Read issue
│ └── Create/update documentation PR
│
├── Slack
│ ├── Search conversations
│ └── Reply to thread
│
├── Discord
│ ├── Search messages
│ └── Reply to thread
│
├── Documentation
│ ├── Search docs
│ ├── Read docs
│ └── Create draft
│
└── Memory
├── Store knowledge
├── Retrieve knowledge
└── Search historical context

For each tool, define:

Purpose
Inputs
Outputs
Permissions
Failure behavior
Agent(s) allowed to use it
Side effects

This is extremely important for agentic systems because tools are effectively the agent's hands.
