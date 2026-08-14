For Draftly, I recommend integrating DeepEval at **three levels**:

1. **End-to-end evaluation** — did Draftly produce a good documentation/support result?
2. **Component evaluation** — did a particular subagent, tool, retriever, or LLM call perform correctly?
3. **Regression evaluation** — did a change to Draftly make the system worse?

DeepEval's current LangChain integration uses a `CallbackHandler` passed through LangChain's runtime `config`, which lets DeepEval trace agent runs, model calls, tools, and retrievers. ([DeepEval][1])

Below is the implementation I'd use with the Draftly architecture we've been designing.

---

# 1. Understand the final integration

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

# 2. Install DeepEval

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

# 3. Configure your environment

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

# 4. Add DeepEval to your Draftly evaluation structure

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

# 5. Create your DeepEval configuration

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

# 6. Create Draftly's evaluation metrics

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

# 7. Create evaluation datasets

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

# 8. Connect DeepEval to a LangChain agent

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

# 9. Apply this to Draftly's agents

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

# 10. Evaluate the Documentation Engineer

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

# 11. Evaluate the whole workflow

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

# 12. Add component-level evaluation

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

# 13. Evaluate the Support Engineer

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

# 14. Add citation/evidence evaluation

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

# 15. Evaluate your subagents separately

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

# 16. Use `assert_test()` for CI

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

# 17. Run the evaluation locally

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

# 18. Add your Draftly evaluation runner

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

# 19. Connect DeepEval to the DeepEval subagent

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

# 20. Feed the failure into Memory Curator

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

# 21. Add the regression loop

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

# 22. Make DeepEval part of your coding-agent loop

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

# 23. Production architecture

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

# 24. CI integration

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

# 25. Recommended Draftly commands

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

# 26. The final Draftly architecture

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

For the architecture we've been building, the important distinction is:

> **Draftly agents create documentation/support outputs. DeepEval determines whether those outputs are actually good enough, explains failures, and feeds those failures back into the improvement loop.**

![Image](https://images.openai.com/static-rsc-4/_Wwoc258KTRysjvpt9Wmx-2wtURL0QHLu6w_kolLHhQdS2ficODycuKiE50gcRCMLlJiL_mOkbzsKEyU7OsRrH4VGxfy3lljzBngSzVAgpKz7Dvs8TzUtAp9wFwpFWaKQHGGf4maLnnvvLXULFAha_76lTpZa54r9QpTT7QtfnZaZmdwrsSgxjc3v6V9k_22?purpose=fullsize)

![Image](https://images.openai.com/static-rsc-4/kgOSd0VcwnZ-wOeBDi3GND2MELSpxUPZqD0-bcNHC8NW-H0eNSnYiZtay7-HnYCpJ7-UazygbnpqPM4T_ebx2aGZ7c4YcwW799exV5L5XLPc5xQXw2WUHkUtSdNsHAi_VuA9A0AJkfBoEUb6cm85bC8ph86hBRIzDBwR648fYTQcBLsm8mqecIgqp39p-STQ?purpose=fullsize)

![Image](https://images.openai.com/static-rsc-4/LyrWHB8uXBUorON15fwJSCSPVV0p8lAKwEL1MG8_0jKVRh2bQkp0oZO3VdD5tltPH-TnzM38OptRZyOD9AbJe-jj9KVcKUMm9pjgAIhfJ2gtzuHfiCbrOymAX9OI5h37vuN4493z5859tJ3zBLheZ2F7ozlOE8xEzGZ5uj52lG0ghoW8vkZiHjjhLAfJoxTJ?purpose=fullsize)

![Image](https://images.openai.com/static-rsc-4/0Q-_av52QYnMtY2-4UAMLHmF55H3OvcsydcMgfpiSoBq9tPWCZ7nLM7GIYhAigWEZO7weeG0cP-9TNPUlRab3RT06hh6OhsiSYerpvZVFzHt58QJD5gXc9d-4Y3eGfH4V0MxCpZFq7VYSi-_8qcyEFvWQhe6wYprkVF3xtpyqnslQBPHDfgzgdmZ2a_35BL_?purpose=fullsize)

![Image](https://images.openai.com/static-rsc-4/hxIDbcRqiLawkFmktaLIADiMEhau5N1c94XVaubEUr7Ymq8rNkkGp2-b_LV5bc_84mxtIiLLMJqk9ZCggUGJC1aydi6gqfDYDqkjogNqRrJJanOZrQT0hjcOSQJkaUuWVHOGNf4Id1Wf_XxSZhKDk-YV8IVVoiga5L1_klLL4HHnZ8RrzYf5LhVAyUbKp7CD?purpose=fullsize)

## 1. Where DeepEval sits in Draftly

The high-level architecture becomes:

```text
                    ┌───────────────────────┐
                    │       Draftly         │
                    │     Orchestrator      │
                    └───────────┬───────────┘
                                │
                 ┌──────────────┼──────────────┐
                 │              │              │
                 ▼              ▼              ▼
          Documentation       Support       Research
             Agents           Agents         Agents
                 │              │              │
                 └──────────────┼──────────────┘
                                │
                                ▼
                       Draftly Output
                                │
                                ▼
                    ┌───────────────────────┐
                    │      DeepEval         │
                    │     Evaluation        │
                    └───────────┬───────────┘
                                │
             ┌──────────────────┼─────────────────┐
             ▼                  ▼                 ▼
       Documentation       Support           Regression
          Metrics           Metrics             Tests
             │                  │                 │
             └──────────────────┼─────────────────┘
                                ▼
                       Evaluation Result
                                │
                    ┌───────────┴───────────┐
                    │                       │
                  PASS                    FAIL
                    │                       │
                    ▼                       ▼
               Continue             Failure Analysis
                                            │
                                            ▼
                                    Memory / Context
                                            │
                                            ▼
                                    Agent Improvement
                                            │
                                            ▼
                                      Re-evaluate
```

This means DeepEval is **inside the Draftly control loop**.

---

# 2. The complete Draftly evaluation loop

A documentation request might start with:

```text
GitHub PR merged
       │
       ▼
GitHub event
       │
       ▼
Draftly workflow
       │
       ▼
GitHub Intelligence
       │
       ▼
Research
       │
       ▼
Documentation Engineer
       │
       ▼
Documentation Reviewer
       │
       ▼
Generated documentation
```

At this point, Draftly **doesn't automatically publish it**.

Instead:

```text
Generated documentation
          │
          ▼
    DeepEval evaluation
          │
          ├── Correctness
          ├── Completeness
          ├── Relevance
          ├── Faithfulness
          ├── Citation quality
          └── Regression
                  │
                  ▼
             Evaluation
               result
```

Then Draftly decides what happens next.

---

# 3. DeepEval should evaluate multiple things

For Draftly, I would divide evaluation into four major categories.

## Documentation evaluation

```text
Documentation
     │
     ├── factual correctness
     ├── completeness
     ├── relevance
     ├── consistency
     ├── citation quality
     ├── source grounding
     └── documentation style
```

Example:

A GitHub PR introduces:

```text
POST /v1/projects/{id}/deploy
```

Draftly generates documentation.

DeepEval can determine whether the documentation:

- describes the endpoint correctly
- contains the required parameters
- describes authentication
- describes errors
- matches repository implementation
- avoids inventing behavior

---

# 4. Support answer evaluation

Support workflows have a different objective.

For example:

```text
User:
"Why is my deployment returning 403?"
```

Draftly gathers:

```text
Slack
GitHub
Documentation
Repository
Previous support conversations
Memory
```

Then Support Engineer generates:

```text
A deployment returns 403 when the API token does
not have deployment:create permission.
```

DeepEval evaluates:

```text
Support answer
      │
      ├── correctness
      ├── relevance
      ├── groundedness
      ├── completeness
      ├── evidence quality
      └── unsupported claims
```

---

# 5. Regression evaluation

This is particularly important for Draftly.

Suppose version 1 produces:

```text
Documentation accuracy: 0.94
Support accuracy:       0.92
Citation quality:       0.91
```

Then you modify the Documentation Engineer.

The new version produces:

```text
Documentation accuracy: 0.97
Support accuracy:       0.91
Citation quality:       0.73
```

You improved documentation accuracy but accidentally damaged citations.

Regression evaluation catches this.

```text
             New agent version
                    │
                    ▼
             Run test suite
                    │
          ┌─────────┴─────────┐
          ▼                   ▼
       New score          Previous score
          │                   │
          └─────────┬─────────┘
                    ▼
             Compare results
                    │
                    ▼
             Regression?
```

---

# 6. Where the DeepEval subagent fits

You already have:

```text
agents/shared/deepeval/
├── __init__.py
├── agent.py
├── prompts.py
└── schemas.py
```

This should **not replace** your `evaluation/` package.

Instead, the two have different responsibilities.

### `evaluation/`

This is your deterministic evaluation infrastructure.

```text
evaluation/
├── datasets/
├── metrics/
├── deepeval/
│   ├── config.py
│   ├── evaluators.py
│   ├── runners.py
│   └── reports.py
└── fixtures/
```

### `agents/shared/deepeval/`

This is an **AI specialist** capable of interpreting evaluation results.

```text
DeepEval Subagent
        │
        ├── reads evaluation results
        ├── examines failed cases
        ├── analyzes traces
        ├── identifies likely causes
        ├── recommends changes
        └── communicates findings
```

That separation is very important.

---

# 7. The DeepEval subagent should not simply run tests

I'd make the DeepEval subagent responsible for:

```text
Evaluation result
       │
       ▼
Failure analysis
       │
       ├── What failed?
       ├── Why did it fail?
       ├── Which agent produced the failure?
       ├── Which tool produced bad evidence?
       ├── Was retrieval insufficient?
       ├── Was the prompt insufficient?
       ├── Was context missing?
       └── Is this a regression?
```

For example:

```text
Metric:
DocumentationCompleteness

Score:
0.61

Expected:
Authentication + parameters + errors

Generated:
Authentication + parameters

Missing:
Error handling

Likely cause:
Documentation Engineer did not receive
the repository's error definitions.

Recommended action:
Add error-handling evidence to the
documentation research workflow.
```

That's much more valuable than:

```text
FAILED: score < threshold
```

---

# 8. DeepEval + memory

This is where your architecture becomes particularly interesting.

You already have:

```text
memory/
├── manager.py
├── retrieval.py
├── consolidation.py
├── ranking.py
└── embeddings.py
```

and:

```text
tools/memory/
├── search_memory.py
├── write_memory.py
├── update_memory.py
└── delete_memory.py
```

DeepEval failures can become **agentic memory**.

For example:

```text
Evaluation failure
       │
       ▼
Failure analysis
       │
       ▼
Extract lesson
       │
       ▼
Memory Curator
       │
       ▼
Persistent memory
```

A memory entry could conceptually contain:

```text
Problem:
Documentation frequently omits API error responses.

Observed in:
7 documentation evaluations

Root cause:
Research workflow retrieves endpoint definitions
but doesn't retrieve exception/error definitions.

Recommended behavior:
When documenting an API endpoint, retrieve:
- request schema
- response schema
- authentication
- errors
- examples

Confidence:
0.94
```

Later:

```text
New documentation task
       │
       ▼
Memory retrieval
       │
       ▼
"Previous evaluations showed..."
       │
       ▼
Documentation Engineer
```

Now evaluation results actually improve future executions.

---

# 9. DeepEval + your skills

Your `skills/` structure also becomes useful.

For example:

```text
skills/shared/deepeval/
├── SKILL.md
└── references/
    ├── evaluation-strategy.md
    ├── failure-analysis.md
    └── regression-evaluation.md
```

The DeepEval subagent can use these as its operational knowledge.

For example:

```text
DeepEval Skill
      │
      ├── Evaluation strategy
      ├── Failure analysis
      └── Regression evaluation
```

The skill tells the agent **how to reason about evaluations**.

DeepEval itself provides the actual evaluation machinery.

---

# 10. DeepEval + tools

You also have:

```text
tools/evaluation/
├── run_evaluation.py
├── evaluate_documentation.py
├── analyze_failure.py
└── check_regression.py
```

These should compose your evaluation infrastructure.

Conceptually:

```text
DeepEval Subagent
       │
       ▼
tools/evaluation/
       │
       ├── run_evaluation
       ├── evaluate_documentation
       ├── analyze_failure
       └── check_regression
       │
       ▼
evaluation/
       │
       ├── datasets
       ├── metrics
       └── deepeval/
       │
       ▼
DeepEval
```

This follows the architecture we've established elsewhere:

```text
Agent
  ↓
Tool
  ↓
Domain/application logic
  ↓
Infrastructure/integration
```

---

# 11. Your evaluation tool shouldn't directly contain everything

For example, conceptually:

```text
tools/evaluation/run_evaluation.py
```

should be thin.

It might call:

```text
evaluation/deepeval/runners.py
```

which calls:

```text
evaluation/deepeval/evaluators.py
```

which uses:

```text
evaluation/metrics/
```

which ultimately invokes DeepEval.

So:

```text
Tool
 │
 ▼
Runner
 │
 ▼
Evaluator
 │
 ▼
Metric
 │
 ▼
DeepEval
```

This prevents your LangChain tools from becoming huge blobs of application logic.

---

# 12. DeepEval + events

Your `events/` layer can also participate.

For example:

```text
DocumentationGenerated
        │
        ▼
EvaluationRequested
        │
        ▼
Evaluation workflow
        │
        ▼
EvaluationCompleted
```

If evaluation fails:

```text
EvaluationCompleted
        │
        ▼
EvaluationFailed
        │
        ▼
DeepEval subagent
        │
        ▼
Failure analysis
        │
        ▼
Memory Curator
```

This creates a clean event-driven architecture.

---

# 13. DeepEval + workflows

This is where everything comes together.

A documentation workflow could conceptually be:

```text
documentation workflow
        │
        ▼
inspect change
        │
        ▼
research
        │
        ▼
generate documentation
        │
        ▼
review
        │
        ▼
evaluate
        │
        ▼
      DeepEval
        │
    ┌───┴────┐
    ▼        ▼
  PASS      FAIL
    │        │
    ▼        ▼
publish   analyze
             │
             ▼
          improve
             │
             ▼
         re-evaluate
```

This gives you the **evaluation loop** rather than a one-shot pipeline.

---

# 14. The really important distinction: runtime evaluation vs build evaluation

You should actually have **two different evaluation modes**.

### Runtime evaluation

This evaluates Draftly's production behavior.

```text
Production event
       │
       ▼
Draftly workflow
       │
       ▼
Generated output
       │
       ▼
DeepEval
       │
       ▼
Quality signal
```

For example:

> "Did Draftly produce a correct answer to this real support question?"

### Build evaluation

This evaluates changes to Draftly itself.

```text
Developer changes agent
          │
          ▼
       git diff
          │
          ▼
   evaluation suite
          │
          ▼
       DeepEval
          │
          ▼
    regression check
```

For example:

> "Did changing the Documentation Engineer prompt reduce documentation quality?"

These are related but should not be conflated.

---

# 15. DeepEval becomes the build-loop ground truth

This is the most important architectural decision from our previous discussions.

Instead of:

```text
Developer
   │
   ▼
Change code
   │
   ▼
Run tests
   │
   ▼
Ship
```

Draftly's agent-development loop becomes:

```text
Developer / Coding Agent
          │
          ▼
      Make change
          │
          ▼
      Run DeepEval
          │
          ▼
      Inspect scores
          │
          ▼
      Inspect failures
          │
          ▼
      Inspect traces
          │
          ▼
     Diagnose cause
          │
          ▼
      Change agent
          │
          ▼
      Run DeepEval
          │
          └──────────────┐
                         │
                    Repeat until
                     acceptable
                         │
                         ▼
                       Ship
```

This is much closer to an **Agent Development Lifecycle** than conventional unit testing.

---

# 16. What the DeepEval agent should be allowed to change

I'd be careful here.

The DeepEval subagent should **recommend or implement changes only through controlled mechanisms**.

Potential change targets:

```text
prompts/
skills/
context/
agent configuration
workflow configuration
retrieval configuration
tool selection
evaluation datasets
```

For example:

```text
Failure:
Citation quality = 0.54

Diagnosis:
Research agent is not retrieving primary
repository sources.

Suggested change:
Research skill should prioritize source files
and official repository documentation.
```

The agent can then modify the appropriate artifact, run evaluations again, and compare results.

---

# 17. Do not let DeepEval become the only test layer

DeepEval should complement, not replace:

```text
                 Draftly Quality System
                         │
       ┌─────────────────┼──────────────────┐
       ▼                 ▼                  ▼
   Unit tests      Integration tests    DeepEval
       │                 │                  │
   Code logic       System behavior    AI behavior
```

You should retain:

### Unit tests

```text
domain/
tools/
memory/
evaluation/
```

### Integration tests

```text
GitHub
Slack
Discord
CockroachDB
DeepEval
```

### Agent evaluations

```text
documentation
support
regression
```

### Production observability

```text
LangSmith
logs
traces
metrics
audit events
```

Each catches a different class of failure.

---

# 18. Recommended final architecture

Putting all the pieces you've designed together:

```text
                         ┌───────────────┐
                         │   GitHub      │
                         │ Slack/Discord │
                         └───────┬───────┘
                                 │
                                 ▼
                           integrations/
                                 │
                                 ▼
                              events/
                                 │
                                 ▼
                              app/api
                                 │
                                 ▼
                           workflows/
                                 │
                ┌────────────────┼────────────────┐
                ▼                ▼                ▼
          Documentation       Support          Research
             Agents           Agents            Agent
                │                │                │
                └────────────────┼────────────────┘
                                 │
                                 ▼
                              tools/
                                 │
                ┌────────────────┼────────────────┐
                ▼                ▼                ▼
             Domain          Memory            Delivery
                │                │                │
                ▼                ▼                ▼
          persistence/      persistence/     GitHub API
                │
                ▼
          CockroachDB
                │
                ▼
        ┌──────────────────┐
        │     DeepEval     │
        └────────┬─────────┘
                 │
        ┌────────┼─────────┐
        ▼        ▼         ▼
   Documentation Support Regression
     metrics     metrics    metrics
        │        │         │
        └────────┼─────────┘
                 ▼
          Failure Analysis
                 │
                 ▼
          DeepEval Agent
                 │
          ┌──────┴───────┐
          ▼              ▼
       Memory          Context
       Curator         / Skills
          │              │
          └──────┬───────┘
                 ▼
            Agent improvement
                 │
                 └──────────────► DeepEval
```

## The key idea

The cleanest way to think about the entire system is:

**Integrations provide reality → tools expose capabilities → agents reason → workflows orchestrate → domain models business state → persistence stores it → DeepEval judges outcomes → memory preserves lessons → future agents improve.**

For Draftly specifically, DeepEval therefore sits at the **quality-control and learning boundary**:

```text
                    ┌───────────────┐
                    │ Draftly Agent │
                    └───────┬───────┘
                            │
                       produces
                            │
                            ▼
                    ┌───────────────┐
                    │     Output    │
                    └───────┬───────┘
                            │
                         evaluate
                            │
                            ▼
                    ┌───────────────┐
                    │    DeepEval   │
                    └───────┬───────┘
                            │
                    ┌───────┴───────┐
                    ▼               ▼
                  PASS            FAIL
                    │               │
                    ▼               ▼
                Publish        Diagnose
                                    │
                                    ▼
                               Learn/Improve
                                    │
                                    ▼
                               Re-evaluate
```

That is the architecture I'd use for Draftly: **DeepEval isn't the final gate after the work is done; it is the feedback signal that continuously tells the documentation/support system what needs to improve.**
