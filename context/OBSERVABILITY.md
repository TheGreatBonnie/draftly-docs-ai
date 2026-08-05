observability.md — How do we see what Draftly is doing?

This is another file I'd strongly recommend.

An agent can fail in ways that ordinary application logs don't explain.

For example:

Draftly generated incorrect documentation.

A normal application log might tell you:

ERROR documentation generation failed

But agent observability should tell you:

User request
↓
Retrieved 7 documents
↓
Selected outdated GitHub issue
↓
Researcher subagent
↓
Writer subagent
↓
Generated documentation
↓
Reviewer accepted

That allows you to identify where the failure actually occurred.

observability.md should define:

Trace structure
Run IDs
Agent spans
Subagent spans
Tool-call traces
Retrieval traces
Model calls
Evaluation results
Latency
Token usage
Errors
Alerts
Production dashboards

This becomes the bridge between runtime behavior and ADLC.
