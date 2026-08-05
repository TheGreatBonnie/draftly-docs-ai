evaluation.md — How do we know Draftly is good?

This should be separate from adlc.md.

adlc.md says:

We continuously evaluate Draftly.

evaluation.md explains:

Exactly how we evaluate it.

For example:

Evaluation
│
├── Datasets
│ ├── Documentation generation
│ ├── Retrieval
│ ├── Support response
│ └── Tool usage
│
├── Evaluators
│ ├── Correctness
│ ├── Relevance
│ ├── Completeness
│ ├── Citation quality
│ └── Hallucination
│
├── Experiments
│
└── Regression tests

You could define evaluation records like:

Input
Expected behavior
Actual behavior
Evaluator
Score
Pass/fail
Failure category
Source

And importantly:

Production failure
↓
Evaluation case
↓
Dataset
↓
Regression test

That creates a direct connection between adlc.md and evaluation.md.
