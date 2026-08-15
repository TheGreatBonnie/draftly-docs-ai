For Draftly, I recommend integrating DeepEval at **three levels**:

1. **End-to-end evaluation** — did Draftly produce a good documentation/support result?
2. **Component evaluation** — did a particular subagent, tool, retriever, or LLM call perform correctly?
3. **Regression evaluation** — did a change to Draftly make the system worse?

DeepEval's current LangChain integration uses a `CallbackHandler` passed through LangChain's runtime `config`, which lets DeepEval trace agent runs, model calls, tools, and retrievers. ([DeepEval][1])

Below is the implementation I'd use with the Draftly architecture we've been designing.

---

# Step 1. Understand the final integration

The resulting flow should be:

```text
                         Draftly
                            │
                            ▼
                     agents/workflows
                            │
                            ▼
                         tools/
                            │
                            ▼
                    Agent execution
                            │
                            │ CallbackHandler
                            ▼
                    ┌───────────────┐
                    │    DeepEval   │
                    │    Tracing    │
                    └───────┬───────┘
                            │
             ┌──────────────┼──────────────┐
             ▼              ▼              ▼
         End-to-End      Components     Regression
          Metrics         Metrics         Tests
             │              │              │
             └──────────────┼──────────────┘
                            ▼
                     Evaluation Result
                            │
                            ▼
                  DeepEval Subagent
                            │
                  ┌─────────┴─────────┐
                  ▼                   ▼
             PASS / publish      FAIL / diagnose
                                          │
                                          ▼
                                  Memory Curator
                                          │
                                          ▼
                                    Agent improvement
```

This is consistent with DeepEval's current model: instrument the agent, produce traces, and attach metrics to the trace or individual spans. ([DeepEval][2])

---

# Step 2. Install DeepEval

Since Draftly uses `uv`, install it with:

```bash
uv add deepeval
```

You'll also want the LangChain packages you're actually using. For example, if Draftly uses LangChain's OpenAI integration:

```bash
uv add langchain langchain-openai
```

DeepEval's current LangChain integration documents:

```bash
pip install -U deepeval langchain langchain-openai
```

as the basic installation. ([DeepEval][1])

For development-only trace inspection, DeepEval currently documents:

```bash
pip install -U "deepeval[inspect]"
```

but recommends avoiding the optional `inspect` dependency outside development environments because of its additional package size. ([DeepEval][2])

With `uv`, therefore:

```bash
uv add deepeval langchain langchain-openai
uv add --dev "deepeval[inspect]"
```

---

# Step 3. Configure your environment

Create/update:

```text
.env
```

For example:

```text
OPENAI_API_KEY=your-openai-key
```

If you want centralized DeepEval/Confident AI results:

```text
CONFIDENT_API_KEY=your-confident-api-key
```

DeepEval automatically loads dotenv files and gives precedence to existing process environment variables over `.env` files. ([DeepEval][3])

For local development, you can also authenticate with:

```bash
uv run deepeval login
```

DeepEval's CLI supports authentication and stores the project configuration for subsequent runs. ([DeepEval][3])

---

# Step 4. Add DeepEval to your Draftly evaluation structure

Your structure should look roughly like:

```text
evaluation/
│
├── __init__.py
│
├── datasets/
│   ├── __init__.py
│   ├── documentation/
│   │   └── ...
│   ├── support/
│   │   └── ...
│   └── regression/
│       └── ...
│
├── metrics/
│   ├── __init__.py
│   ├── documentation_accuracy.py
│   ├── documentation_completeness.py
│   ├── support_accuracy.py
│   ├── citation_quality.py
│   └── regression.py
│
├── deepeval/
│   ├── __init__.py
│   ├── config.py
│   ├── evaluators.py
│   ├── runners.py
│   └── reports.py
│
└── fixtures/
    ├── support_questions.json
    └── documentation_cases.json
```

And your agent specialist remains separate:

```text
agents/shared/deepeval/
├── __init__.py
├── agent.py
├── prompts.py
└── schemas.py
```

The distinction is important:

```text
evaluation/deepeval/
        │
        └── DeepEval infrastructure

agents/shared/deepeval/
        │
        └── DeepEval reasoning specialist
```

The first **runs evaluations**.

The second **interprets failures and helps Draftly improve**.

---

# Step 5. Create your DeepEval configuration

I'd put your shared configuration in:

```text
evaluation/deepeval/config.py
```

For example:

```python
from dataclasses import dataclass
import os


@dataclass(frozen=True)
class DeepEvalConfig:
    documentation_threshold: float = 0.80
    support_threshold: float = 0.80
    regression_threshold: float = 0.80
    include_reason: bool = True

    @property
    def confident_api_key(self) -> str | None:
        return os.getenv("CONFIDENT_API_KEY")


def get_deepeval_config() -> DeepEvalConfig:
    return DeepEvalConfig(
        documentation_threshold=float(
            os.getenv("DRAFTLY_DOCUMENTATION_EVAL_THRESHOLD", "0.80")
        ),
        support_threshold=float(
            os.getenv("DRAFTLY_SUPPORT_EVAL_THRESHOLD", "0.80")
        ),
        regression_threshold=float(
            os.getenv("DRAFTLY_REGRESSION_EVAL_THRESHOLD", "0.80")
        ),
    )
```

This keeps evaluation thresholds out of your agents.

---

# Step 6. Create Draftly's evaluation metrics

For example:

```text
evaluation/metrics/documentation_accuracy.py
```

```python
from deepeval.metrics import GEval
from deepeval.test_case import LLMTestCaseParams


documentation_accuracy = GEval(
    name="Documentation Accuracy",
    criteria=(
        "Evaluate whether the generated documentation is factually "
        "correct according to the provided expected output and context. "
        "Penalize invented APIs, parameters, behavior, or claims."
    ),
    evaluation_params=[
        LLMTestCaseParams.INPUT,
        LLMTestCaseParams.ACTUAL_OUTPUT,
        LLMTestCaseParams.EXPECTED_OUTPUT,
        LLMTestCaseParams.CONTEXT,
    ],
    threshold=0.80,
)
```

The important thing is that Draftly's metrics should correspond to actual product quality.

For documentation:

```text
Accuracy
Completeness
Citation quality
Groundedness
Relevance
```

For support:

```text
Correctness
Relevance
Groundedness
Completeness
Unsupported claims
```

DeepEval supports LLM-as-a-judge metrics such as `GEval`, as well as specialized agent/RAG metrics. ([DeepEval][4])

---

# Step 7. Create evaluation datasets

DeepEval's current evaluation model uses `Golden` objects inside an `EvaluationDataset`. ([DeepEval][2])

For Draftly, you could create:

```text
evaluation/datasets/documentation/cases.py
```

```python
from deepeval.dataset import EvaluationDataset, Golden


documentation_dataset = EvaluationDataset(
    goldens=[
        Golden(
            input=(
                "Document the authentication flow for the "
                "POST /v1/projects/{id}/deploy endpoint."
            ),
        ),
        Golden(
            input=(
                "Update the deployment documentation after "
                "the latest GitHub release."
            ),
        ),
    ]
)
```

You can later move these into JSON or generate them from real traces.

---

# Step 8. Connect DeepEval to a LangChain agent

This is the critical integration.

Suppose your Draftly agent eventually invokes a LangChain agent:

```python
from langchain.agents import create_agent

agent = create_agent(
    model="openai:gpt-4o-mini",
    tools=[],
    system_prompt="You are Draftly's documentation agent.",
)
```

Import DeepEval's LangChain callback:

```python
from deepeval.integrations.langchain import CallbackHandler
```

Then:

```python
handler = CallbackHandler()
```

and pass it to LangChain:

```python
result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "Document the deployment API.",
            }
        ]
    },
    config={
        "callbacks": [handler],
    },
)
```

That's the core integration.

DeepEval's current documentation specifically uses `CallbackHandler` through:

```python
config={"callbacks": [CallbackHandler()]}
```

to instrument LangChain agent executions. ([DeepEval][1])

---

# Step 9. Apply this to Draftly's agents

This is where your architecture becomes interesting.

Your agents include:

```text
agents/
├── documentation/
│   ├── github_intelligence/
│   ├── documentation_engineer/
│   └── documentation_reviewer/
│
├── support/
│   ├── support_engineer/
│   └── support_reviewer/
│
└── shared/
    ├── research/
    ├── deepeval/
    ├── github_delivery/
    └── memory_curator/
```

You don't necessarily want to put DeepEval code directly into each agent.

Instead, create a reusable evaluation callback.

For example:

```text
evaluation/deepeval/evaluators.py
```

```python
from deepeval.integrations.langchain import CallbackHandler


def create_callback_handler(*, metrics=None) -> CallbackHandler:
    return CallbackHandler(
        metrics=metrics or [],
    )
```

Then your evaluation runner controls which metrics are used.

---

# Step 10. Evaluate the Documentation Engineer

Conceptually:

```python
from evaluation.metrics.documentation_accuracy import (
    documentation_accuracy,
)
from evaluation.deepeval.evaluators import create_callback_handler


handler = create_callback_handler(
    metrics=[documentation_accuracy],
)

result = documentation_engineer.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "Document the deployment API.",
            }
        ]
    },
    config={
        "callbacks": [handler],
    },
)
```

Now DeepEval observes the LangChain execution.

The trace can include:

```text
Documentation Engineer
│
├── LLM
│
├── github/search_code
│
├── github/get_pull_request
│
├── repository/read_file
│
├── Research subagent
│   └── LLM
│
└── Documentation generation
    └── LLM
```

This is exactly where DeepEval's tracing model becomes valuable: it can trace agent runs and component spans including LLM calls, tools, retrievers, and sub-agents. ([DeepEval][2])

---

# Step 11. Evaluate the whole workflow

For Draftly, don't only evaluate individual agents.

Your real product behavior is closer to:

```text
GitHub event
    ↓
GitHub Intelligence
    ↓
Research
    ↓
Documentation Engineer
    ↓
Documentation Reviewer
    ↓
Delivery
```

So you should also evaluate the **entire workflow**.

Conceptually:

```python
handler = CallbackHandler(
    metrics=[
        documentation_accuracy,
        documentation_completeness,
        citation_quality,
    ],
)

result = documentation_workflow.run(
    event,
    callbacks=[handler],
)
```

The actual callback propagation will depend on how your Deep Agent/workflow wrappers expose LangChain runtime configuration, but the principle is the same: **ensure the callback reaches the underlying LangChain execution.**

---

# Step 12. Add component-level evaluation

This is one of the most valuable features for Draftly.

Suppose the final documentation score is:

```text
Documentation Accuracy: 0.61
```

That alone isn't enough.

You want to discover:

```text
Workflow
│
├── GitHub Intelligence       0.94
├── Research                  0.89
├── Documentation Engineer   0.67
├── Documentation Reviewer   0.92
└── Delivery                  1.00
```

Now you know the likely problem is the Documentation Engineer.

DeepEval's tracing architecture supports attaching metrics at the trace level or individual component spans. ([DeepEval][2])

This is exactly why you should instrument the entire Draftly execution instead of simply evaluating the final text.

---

# Step 13. Evaluate the Support Engineer

Your support flow might be:

```text
Slack question
       │
       ▼
Support Engineer
       │
       ├── search Slack
       ├── search GitHub
       ├── search documentation
       ├── search memory
       │
       ▼
Support answer
       │
       ▼
Support Reviewer
       │
       ▼
DeepEval
```

For example, define:

```python
from deepeval.metrics import GEval
from deepeval.test_case import LLMTestCaseParams


support_accuracy = GEval(
    name="Support Answer Accuracy",
    criteria=(
        "Determine whether the support answer correctly answers "
        "the user's question using only the available evidence. "
        "Penalize unsupported claims."
    ),
    evaluation_params=[
        LLMTestCaseParams.INPUT,
        LLMTestCaseParams.ACTUAL_OUTPUT,
        LLMTestCaseParams.CONTEXT,
    ],
    threshold=0.80,
)
```

Then use it in the support evaluation runner.

---

# Step 14. Add citation/evidence evaluation

This is especially important for Draftly.

You don't want:

```text
Draftly:
"Deployments require the deployment:create permission."
```

unless it has evidence.

You want:

```text
Answer
  │
  ├── Claim 1
  │     └── GitHub source
  │
  ├── Claim 2
  │     └── Documentation source
  │
  └── Claim 3
        └── GitHub source
```

Your custom citation metric can therefore evaluate:

```text
Claim
 ↓
Evidence
 ↓
Source
 ↓
Consistency
```

This should become one of Draftly's most important quality metrics.

---

# Step 15. Evaluate your subagents separately

You have:

```text
research
github_intelligence
documentation_engineer
documentation_reviewer
support_engineer
support_reviewer
memory_curator
github_delivery
deepeval
```

I would evaluate these at different levels.

| Component              | Evaluation                  |
| ---------------------- | --------------------------- |
| Research               | evidence quality            |
| GitHub Intelligence    | change accuracy             |
| Documentation Engineer | correctness/completeness    |
| Documentation Reviewer | review accuracy             |
| Support Engineer       | answer correctness          |
| Support Reviewer       | unsupported-claim detection |
| Memory Curator         | memory quality              |
| GitHub Delivery        | delivery safety             |
| Full workflow          | task completion             |

Don't make every subagent use the same metrics.

---

# Step 16. Use `assert_test()` for CI

DeepEval's current recommended testing workflow integrates with pytest through `assert_test()` and `deepeval test run`. ([DeepEval][2])

For example:

```text
tests/evaluation/test_documentation_agent.py
```

```python
import pytest

from deepeval import assert_test
from deepeval.dataset import EvaluationDataset, Golden
from deepeval.integrations.langchain import CallbackHandler
from deepeval.metrics import TaskCompletionMetric

from agents.documentation.documentation_engineer.workflow import (
    documentation_engineer_subagent,
)


dataset = EvaluationDataset(
    goldens=[
        Golden(
            input="Document the deployment API.",
        ),
    ]
)


@pytest.mark.parametrize("golden", dataset.goldens)
def test_documentation_engineer(golden):
    agent = documentation_engineer_subagent(
        model=...,
        tools=...,
    )

    agent.invoke(
        {
            "messages": [
                {
                    "role": "user",
                    "content": golden.input,
                }
            ]
        },
        config={
            "callbacks": [
                CallbackHandler(),
            ]
        },
    )

    assert_test(
        golden=golden,
        metrics=[
            TaskCompletionMetric(),
        ],
    )
```

Then:

```bash
uv run deepeval test run tests/evaluation/test_documentation_agent.py
```

DeepEval explicitly recommends `deepeval test run` for its evaluation test workflow rather than plain pytest because the command adds DeepEval-specific evaluation functionality. ([DeepEval][2])

---

# Step 17. Run the evaluation locally

You can now run:

```bash
uv run deepeval test run
```

Or target a test:

```bash
uv run deepeval test run tests/evaluation/test_documentation_agent.py
```

DeepEval also provides:

```bash
uv run deepeval inspect
```

for inspecting traces and metric reasons locally. ([DeepEval][2])

That is extremely useful during Draftly development.

---

# Step 18. Add your Draftly evaluation runner

Your existing structure contains:

```text
evaluation/deepeval/runners.py
```

I'd use it as the programmatic evaluation entry point.

Conceptually:

```python
from evaluation.deepeval.evaluators import (
    evaluate_documentation,
    evaluate_support,
    evaluate_regression,
)


def run_suite(suite: str):
    if suite == "documentation":
        return evaluate_documentation()

    if suite == "support":
        return evaluate_support()

    if suite == "regression":
        return evaluate_regression()

    if suite == "all":
        return {
            "documentation": evaluate_documentation(),
            "support": evaluate_support(),
            "regression": evaluate_regression(),
        }

    raise ValueError(f"Unknown evaluation suite: {suite}")
```

Then your script:

```text
scripts/run_evals.py
```

can expose:

```bash
uv run python scripts/run_evals.py --suite documentation
```

and:

```bash
uv run python scripts/run_evals.py --suite all
```

This is useful for Draftly's autonomous build loop.

---

# Step 19. Connect DeepEval to the DeepEval subagent

Now we reach the architecture we've discussed previously.

The evaluation runner generates:

```text
EvaluationResult
```

The DeepEval subagent consumes it.

```text
evaluation/
      │
      ▼
DeepEval
      │
      ▼
evaluation result
      │
      ▼
agents/shared/deepeval/
      │
      ▼
Failure analysis
```

For example:

```text
Evaluation:
Documentation Accuracy = 0.64

Failure:
Generated documentation claims that
deployments support rollback.

Evidence:
No rollback implementation found.

Likely cause:
Documentation Engineer inferred behavior
from an outdated documentation example.

Recommendation:
Prioritize source-code evidence over
historical documentation.
```

That becomes the input to your build loop.

---

# Step 20. Feed the failure into Memory Curator

This is where your architecture becomes more powerful.

```text
DeepEval
   │
   ▼
Failure
   │
   ▼
DeepEval Agent
   │
   ▼
Memory Curator
   │
   ▼
memory/
   │
   ▼
CockroachDB
```

For example:

```text
Lesson:

When generating API documentation,
source-code evidence must take precedence
over stale documentation.

Confidence:
0.91

Observed:
5 evaluation failures
```

Your Memory Curator stores this.

Later:

```text
New documentation task
        │
        ▼
search_memory
        │
        ▼
Retrieve previous evaluation lesson
        │
        ▼
Documentation Engineer
```

This turns evaluation into **persistent organizational learning**.

---

# Step 21. Add the regression loop

Now imagine you change:

```text
agents/documentation/documentation_engineer/prompts.py
```

Your build loop should do:

```text
Prompt change
     │
     ▼
Run documentation dataset
     │
     ▼
DeepEval
     │
     ▼
Compare with baseline
     │
     ├── better
     │
     ├── same
     │
     └── worse
            │
            ▼
       Regression
```

Your regression evaluator can compare:

```text
Before:

accuracy       0.87
completeness   0.84
citations      0.91

After:

accuracy       0.91
completeness   0.89
citations      0.74  ← regression
```

Even though the overall result improved, Draftly should flag the citation regression.

---

# Step 22. Make DeepEval part of your coding-agent loop

This is the part I would emphasize most for your project.

Your coding agent should be able to do:

```text
1. Modify Draftly
        ↓
2. Run evaluation
        ↓
3. Read DeepEval results
        ↓
4. Inspect failed traces
        ↓
5. Identify root cause
        ↓
6. Modify Draftly
        ↓
7. Run evaluation again
        ↓
8. Compare results
        ↓
9. Repeat
```

This is substantially more useful than:

```text
code → tests → pass/fail
```

DeepEval's current agent evaluation documentation explicitly supports this style of trace-based evaluation, including end-to-end and component-level evaluation. ([DeepEval][2])

---

# Step 23. Production architecture

I'd eventually have Draftly operate with two evaluation modes.

### Development / CI

```text
Git commit
    ↓
GitHub Actions
    ↓
deepeval test run
    ↓
Documentation tests
Support tests
Regression tests
    ↓
PASS / FAIL
```

### Production

```text
Real GitHub/Slack/Discord event
            ↓
       Draftly workflow
            ↓
         Output
            ↓
     DeepEval tracing
            ↓
       Evaluation
            ↓
      Quality signals
            ↓
     CockroachDB memory
            ↓
       Observability
```

DeepEval's integration documentation also supports sending evaluation results to Confident AI, while local evaluations can run entirely in your environment. ([DeepEval][3])

---

# Step 24. CI integration

For GitHub Actions, your conceptual workflow becomes:

```yaml
name: Draftly Evaluation

on:
  pull_request:
  push:
    branches:
      - main

jobs:
  evaluation:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Install uv
        uses: astral-sh/setup-uv@v5

      - name: Install dependencies
        run: uv sync

      - name: Run Draftly evaluations
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
          CONFIDENT_API_KEY: ${{ secrets.CONFIDENT_API_KEY }}
        run: |
          uv run deepeval test run
```

The important thing is that a failed metric causes the evaluation suite to fail, allowing CI to block a regression. DeepEval documents this CI/CD pattern directly. ([DeepEval][2])

---

# Step 25. Recommended Draftly commands

I'd standardize your project around these:

```bash
# Install
uv add deepeval langchain langchain-openai

# Development trace inspection
uv add --dev "deepeval[inspect]"

# Authenticate with Confident AI if desired
uv run deepeval login

# Run all evaluation tests
uv run deepeval test run

# Run a particular suite
uv run deepeval test run tests/evaluation/test_documentation_agent.py

# Inspect the latest traces
uv run deepeval inspect

# Run your Draftly evaluation orchestrator
uv run python scripts/run_evals.py --suite documentation

uv run python scripts/run_evals.py --suite support

uv run python scripts/run_evals.py --suite regression

uv run python scripts/run_evals.py --suite all
```

DeepEval's CLI supports `deepeval --help`, `deepeval test run`, `deepeval inspect`, and other evaluation workflows. ([DeepEval][5])

---

# Step 26. The final Draftly architecture

The integration should ultimately look like this:

```text
                         ┌─────────────────┐
                         │ GitHub / Slack  │
                         │    / Discord    │
                         └────────┬────────┘
                                  │
                                  ▼
                              events/
                                  │
                                  ▼
                             workflows/
                                  │
                  ┌───────────────┼───────────────┐
                  ▼               ▼               ▼
             Documentation      Support         Research
                Agents          Agents           Agent
                  │               │               │
                  └───────────────┼───────────────┘
                                  │
                                  ▼
                               tools/
                                  │
                                  ▼
                          LangChain execution
                                  │
                          CallbackHandler
                                  │
                                  ▼
                        ┌──────────────────┐
                        │     DeepEval     │
                        │      Tracing     │
                        └────────┬─────────┘
                                 │
             ┌───────────────────┼──────────────────┐
             ▼                   ▼                  ▼
        End-to-End          Component           Regression
          Metrics             Metrics              Tests
             │                   │                  │
             └───────────────────┼──────────────────┘
                                 ▼
                         Evaluation Results
                                 │
                                 ▼
                       agents/shared/deepeval
                                 │
                         Failure Analysis
                                 │
                  ┌──────────────┴─────────────┐
                  ▼                            ▼
             Memory Curator              Agent Improvement
                  │                            │
                  ▼                            │
            CockroachDB                       │
                  │                            │
                  └──────────────┬─────────────┘
                                 ▼
                            Re-evaluate
```

### The most important implementation principle

Don't make this:

```text
Draftly agent
     │
     ▼
DeepEval
```

a hard dependency inside every agent.

Instead, make DeepEval an **evaluation capability that can be attached to LangChain executions**:

```text
Draftly Agent
      │
      │ normal execution
      ▼
LangChain
      │
      ├──────────────► Production
      │
      └── CallbackHandler ──► DeepEval
                                  │
                                  ▼
                              Evaluation
```

That keeps your agents clean while allowing the **same Draftly agents and workflows** to run normally in production, under evaluation locally, and inside CI.

And because your goal is to use DeepEval as the **build-loop ground truth**, the final feedback cycle should be:

```text
CHANGE
  ↓
RUN
  ↓
TRACE
  ↓
EVALUATE
  ↓
ANALYZE FAILURE
  ↓
FIX
  ↓
RE-RUN
  ↓
REGRESSION CHECK
  ↓
SHIP
```

That's the pattern I'd build the rest of Draftly's `evaluation/`, `agents/shared/deepeval/`, `tools/evaluation/`, and `scripts/run_evals.py` around.

[1]: https://deepeval.com/integrations/frameworks/langchain?utm_source=chatgpt.com "LangChain | DeepEval - The LLM Evaluation Framework"
[2]: https://deepeval.com/docs/getting-started-agents?utm_source=chatgpt.com "AI Agent Evaluation Quickstart | DeepEval - The LLM Evaluation Framework"
[3]: https://deepeval.com/docs/getting-started?utm_source=chatgpt.com "DeepEval 5-min Quickstart | DeepEval - The LLM Evaluation Framework"
[4]: https://deepeval.com/tutorials/tutorial-setup?utm_source=chatgpt.com "Set Up DeepEval | DeepEval - The LLM Evaluation Framework"
[5]: https://deepeval.com/docs/command-line-interface?utm_source=chatgpt.com "CLI Settings | DeepEval - The LLM Evaluation Framework"

DeepEval should be treated as **Draftly's evaluation and feedback engine**, not simply as a test library.
