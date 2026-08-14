For Draftly, I would **not** make each agent directly aware of OpenRouter/NVIDIA/Requesty/OrcaRouter. Instead, add a **model-provider abstraction/router** underneath the existing `agents/` layer.

This fits especially well with the architecture we've been building: your Deep Agents and subagents should ask for a **model capability/role**, while a centralized model runtime decides which available provider/model actually executes the call.

LangChain's current Deep Agents model system supports `provider:model` identifiers and runtime model selection through `wrap_model_call`; LangChain also explicitly recommends middleware for dynamic model selection and fallbacks. ([Docs by LangChain][1])

## 1. The architecture I recommend

```text
                         Draftly
                            │
                            ▼
                 ┌─────────────────────┐
                 │   Deep Agents       │
                 │                     │
                 │ documentation       │
                 │ support             │
                 │ research            │
                 │ deepeval             │
                 │ github_delivery      │
                 │ memory_curator      │
                 └──────────┬──────────┘
                            │
                     asks for capability
                            │
                            ▼
                 ┌─────────────────────┐
                 │  Model Runtime      │
                 │                     │
                 │ ModelRouter         │
                 │ ModelRegistry       │
                 │ ProviderHealth      │
                 │ CapabilityMatcher   │
                 │ FallbackPolicy      │
                 └──────────┬──────────┘
                            │
                  selects provider/model
                            │
         ┌──────────────────┼───────────────────┐
         │                  │                   │
         ▼                  ▼                   ▼
    OpenRouter          NVIDIA             Requesty
         │                  │                   │
         │                  │                   │
         └──────────────────┼───────────────────┘
                            │
                            ▼
                       OrcaRouter
```

The important distinction is:

> **Agents decide what they need. The model runtime decides where to get it.**

That means `documentation_engineer` doesn't need to know whether it is using OpenRouter, NVIDIA, Requesty, or OrcaRouter.

---

# 2. Where this belongs in Draftly

I would add a new integration/runtime layer:

```text
draftly/

├── agents/
│
├── integrations/
│   ├── github/
│   ├── slack/
│   ├── discord/
│   ├── cockroachdb/
│   ├── deepeval/
│   ├── langsmith/
│   │
│   └── llm/
│       ├── __init__.py
│       ├── openrouter.py
│       ├── nvidia.py
│       ├── requesty.py
│       ├── orcarouter.py
│       └── common.py
│
├── model_runtime/
│   ├── __init__.py
│   ├── registry.py
│   ├── router.py
│   ├── policies.py
│   ├── health.py
│   ├── capabilities.py
│   └── middleware.py
│
├── tools/
├── workflows/
├── domain/
├── events/
├── persistence/
└── ...
```

I'd call it `model_runtime/` rather than putting everything inside `integrations/`.

Why?

`integrations/llm/` answers:

> "How do I communicate with this provider?"

`model_runtime/` answers:

> "Which provider/model should Draftly use right now?"

That separation becomes extremely useful as Draftly grows.

---

# 3. Your four providers

You have:

- OpenRouter
- NVIDIA
- Requesty
- OrcaRouter

These aren't all equivalent.

### OpenRouter

LangChain has a native `ChatOpenRouter` integration, and it supports tool calling, structured output, streaming, async, and other chat-model capabilities. ([Docs by LangChain][2])

### NVIDIA

NVIDIA has a native `ChatNVIDIA` integration through `langchain-nvidia-ai-endpoints`, including tool calling, structured output, streaming, async, and model discovery. ([Docs by LangChain][3])

### Requesty

Requesty is OpenAI-compatible and exposes a router endpoint. Its docs specifically show using `https://router.requesty.ai/v1` with the OpenAI SDK, and its model IDs include provider-prefixed names such as `openai/gpt-4.1-mini` and `anthropic/claude-sonnet-4-20250514`. ([Requesty Docs][4])

### OrcaRouter

OrcaRouter is also OpenAI-compatible and exposes `https://api.orcarouter.ai/v1`; its documentation describes model routing and fallback chains through `extra_body.models`, as well as an `orcarouter/auto` option. ([OrcaRouter][5])

So your runtime can normalize all four behind one interface.

---

# 4. Environment configuration

I would have:

```text
.env

OPENROUTER_API_KEY=...
NVIDIA_API_KEY=...
REQUESTY_API_KEY=...
ORCAROUTER_API_KEY=...

DRAFTLY_DEFAULT_MODEL=...
DRAFTLY_REASONING_MODEL=...
DRAFTLY_FAST_MODEL=...
DRAFTLY_RESEARCH_MODEL=...
DRAFTLY_EVALUATION_MODEL=...
```

Don't put provider-specific API keys into agent files.

---

# 5. Model registry

The registry describes what Draftly has available.

For example:

```python
from dataclasses import dataclass, field
from typing import Literal


Provider = Literal[
    "openrouter",
    "nvidia",
    "requesty",
    "orcarouter",
]


@dataclass(frozen=True)
class ModelSpec:
    provider: Provider
    model: str

    capabilities: set[str] = field(default_factory=set)

    priority: int = 100

    cost_tier: Literal[
        "low",
        "medium",
        "high",
    ] = "medium"

    enabled: bool = True

    def supports(self, capability: str) -> bool:
        return capability in self.capabilities


class ModelRegistry:

    def __init__(self, models: list[ModelSpec]):
        self._models = models

    def available(self) -> list[ModelSpec]:
        return [
            model
            for model in self._models
            if model.enabled
        ]

    def find(
        self,
        *,
        capability: str | None = None,
        provider: Provider | None = None,
    ) -> list[ModelSpec]:

        models = self.available()

        if provider:
            models = [
                model
                for model in models
                if model.provider == provider
            ]

        if capability:
            models = [
                model
                for model in models
                if model.supports(capability)
            ]

        return sorted(
            models,
            key=lambda model: model.priority,
        )
```

Now Draftly can represent models like:

```python
ModelSpec(
    provider="openrouter",
    model="some/model",
    capabilities={
        "tool_calling",
        "reasoning",
        "structured_output",
    },
    priority=10,
    cost_tier="medium",
)
```

The actual model IDs should come from each provider's current model catalog rather than being hardcoded based on assumptions. Deep Agents itself recommends checking the provider's catalog for valid model identifiers. ([Docs by LangChain][1])

---

# 6. Provider adapters

Each provider gets a small adapter.

For OpenRouter:

```python
from langchain_openrouter import ChatOpenRouter


class OpenRouterProvider:

    name = "openrouter"

    def __init__(self, api_key: str):
        self.api_key = api_key

    def create_model(
        self,
        model: str,
        **kwargs,
    ):
        return ChatOpenRouter(
            model=model,
            api_key=self.api_key,
            **kwargs,
        )
```

For NVIDIA:

```python
from langchain_nvidia_ai_endpoints import ChatNVIDIA


class NVIDIAProvider:

    name = "nvidia"

    def __init__(self, api_key: str):
        self.api_key = api_key

    def create_model(
        self,
        model: str,
        **kwargs,
    ):
        return ChatNVIDIA(
            model=model,
            api_key=self.api_key,
            **kwargs,
        )
```

NVIDIA's current LangChain integration supports model discovery using `get_available_models()`, which is useful for your runtime registry. ([Docs by LangChain][3])

---

# 7. OpenAI-compatible providers

Requesty and OrcaRouter can share a generic adapter.

```python
from langchain_openai import ChatOpenAI


class OpenAICompatibleProvider:

    def __init__(
        self,
        *,
        name: str,
        base_url: str,
        api_key: str,
    ):
        self.name = name
        self.base_url = base_url
        self.api_key = api_key

    def create_model(
        self,
        model: str,
        **kwargs,
    ):
        return ChatOpenAI(
            model=model,
            base_url=self.base_url,
            api_key=self.api_key,
            **kwargs,
        )
```

Then:

```python
requesty = OpenAICompatibleProvider(
    name="requesty",
    base_url="https://router.requesty.ai/v1",
    api_key=settings.requesty_api_key,
)

orcarouter = OpenAICompatibleProvider(
    name="orcarouter",
    base_url="https://api.orcarouter.ai/v1",
    api_key=settings.orcarouter_api_key,
)
```

Requesty explicitly documents this OpenAI-compatible approach. ([Requesty Docs][4])

OrcaRouter likewise documents the OpenAI-compatible endpoint approach. ([OrcaRouter][5])

---

# 8. The key part: ModelRouter

Your agents should never do this:

```python
model = ChatOpenRouter(...)
```

Instead:

```python
model = model_router.get(
    capability="reasoning",
)
```

A simplified router could look like:

```python
class ModelRouter:

    def __init__(
        self,
        registry,
        providers,
        health,
    ):
        self.registry = registry
        self.providers = providers
        self.health = health

    def get(
        self,
        *,
        capability: str,
    ):
        candidates = self.registry.find(
            capability=capability,
        )

        candidates = [
            candidate
            for candidate in candidates
            if self.health.is_healthy(
                candidate.provider
            )
        ]

        if not candidates:
            raise RuntimeError(
                f"No healthy model supports "
                f"capability={capability}"
            )

        selected = candidates[0]

        provider = self.providers[
            selected.provider
        ]

        return provider.create_model(
            selected.model
        )
```

Now:

```python
model_router.get(
    capability="reasoning"
)
```

could dynamically return:

```text
OpenRouter → Model A
```

or:

```text
NVIDIA → Model B
```

or:

```text
Requesty → Model C
```

or:

```text
OrcaRouter → Model D
```

without changing the agent.

---

# 9. Don't route only by provider

This is where I would make Draftly more sophisticated.

Instead of:

```python
model_router.get("openrouter")
```

use:

```python
model_router.get(
    capability="reasoning",
    task="documentation_generation",
    latency="normal",
    cost="medium",
)
```

Then your routing policy can reason about:

```text
Task
 │
 ├── capability
 ├── quality requirement
 ├── tool-calling requirement
 ├── context requirement
 ├── latency requirement
 ├── cost budget
 └── provider health
          │
          ▼
      ModelRouter
          │
          ▼
    Candidate models
          │
          ▼
     Best available
```

---

# 10. Different Draftly agents get different model requirements

This maps nicely onto your existing subagents.

For example:

```text
github_intelligence
        │
        ▼
capability = research
        │
        ▼
ModelRouter
```

Documentation engineer:

```text
documentation_engineer
        │
        ▼
capability = reasoning
        │
        ▼
ModelRouter
```

Documentation reviewer:

```text
documentation_reviewer
        │
        ▼
capability = verification
        │
        ▼
ModelRouter
```

Support engineer:

```text
support_engineer
        │
        ▼
capability = support
        │
        ▼
ModelRouter
```

DeepEval:

```text
deepeval_subagent
        │
        ▼
capability = evaluation
        │
        ▼
ModelRouter
```

---

# 11. This is where Deep Agents middleware becomes powerful

LangChain's current middleware system allows a model to be changed **at each model call**, rather than rebuilding the agent. ([Docs by LangChain][6])

For example:

```python
from dataclasses import dataclass
from typing import Callable

from langchain.agents.middleware import (
    ModelRequest,
    ModelResponse,
    wrap_model_call,
)


@dataclass
class DraftlyRuntimeContext:
    capability: str
    preferred_provider: str | None = None


def create_model_router_middleware(model_router):

    @wrap_model_call
    def route_model(
        request: ModelRequest,
        handler: Callable[
            [ModelRequest],
            ModelResponse,
        ],
    ) -> ModelResponse:

        context = request.runtime.context

        model = model_router.get(
            capability=context.capability,
            preferred_provider=context.preferred_provider,
        )

        return handler(
            request.override(
                model=model,
            )
        )

    return route_model
```

Now the same agent can change models between calls.

---

# 12. Example

Imagine the documentation engineer starts:

```text
Call #1

Documentation Engineer
        │
        ▼
ModelRouter
        │
        ▼
OpenRouter / Model A
        │
        ▼
GitHub tools
```

Then it needs a complex reasoning step:

```text
Call #2

Documentation Engineer
        │
        ▼
ModelRouter
        │
        ▼
NVIDIA / Model B
        │
        ▼
Reasoning
```

Then it reviews the generated documentation:

```text
Call #3

Documentation Engineer
        │
        ▼
ModelRouter
        │
        ▼
Requesty / Model C
```

And the agent itself doesn't need to know any of this.

---

# 13. What happens if OpenRouter goes down?

This is even more important for your requirement.

You don't want:

```text
OpenRouter fails
      ↓
agent fails
      ↓
workflow stops
```

You want:

```text
OpenRouter
    │
    X
    │
    ▼
ModelRouter
    │
    ▼
NVIDIA
    │
    ▼
success
    │
    ▼
agent continues
```

LangChain has provider-agnostic model fallback middleware specifically for automatically falling back to alternative models when the primary fails. ([Docs by LangChain][7])

But I would still put your **provider-aware fallback policy inside Draftly's model runtime**, because Draftly needs to know more than simply "try model B."

---

# 14. Provider fallback chain

For example:

```python
FALLBACKS = {
    "reasoning": [
        "openrouter",
        "nvidia",
        "requesty",
        "orcarouter",
    ],

    "research": [
        "requesty",
        "openrouter",
        "orcarouter",
        "nvidia",
    ],

    "fast": [
        "nvidia",
        "openrouter",
        "requesty",
        "orcarouter",
    ],
}
```

But don't make this static forever.

The router should dynamically adjust it based on:

```text
provider health
        +
latency
        +
rate limits
        +
model capabilities
        +
cost
        +
recent failures
        +
task requirements
```

---

# 15. Provider health tracking

You already have `observability/`, so I'd connect the model runtime to it.

Something like:

```text
model_runtime/
│
├── router.py
├── registry.py
├── policies.py
├── health.py
└── middleware.py
          │
          ▼
observability/
├── metrics.py
├── tracing.py
└── audit.py
```

Track:

```text
provider
model
request_id
latency
input_tokens
output_tokens
cost
success
failure
failure_type
retry_count
fallback_used
```

Then Draftly can learn:

```text
OpenRouter
────────────────
Success:       98.2%
Latency:       1.4s
Tool calling:  excellent

NVIDIA
────────────────
Success:       99.1%
Latency:       0.8s
Tool calling:  excellent

Requesty
────────────────
Success:       99.5%
Latency:       0.9s

OrcaRouter
────────────────
Success:       97.8%
Latency:       1.1s
```

and adapt its routing.

---

# 16. Your agents become much cleaner

Your current:

```python
def build_subagents(
    *,
    models,
    tools,
):
```

could eventually become:

```python
def build_subagents(
    *,
    model_runtime,
    tools,
):
```

Then:

```python
github_intelligence_subagent(
    model_runtime=model_runtime,
    tools=tools.github_intelligence,
)
```

and:

```python
documentation_engineer_subagent(
    model_runtime=model_runtime,
    tools=tools.documentation_engineer,
)
```

The subagent itself can request:

```python
model_runtime.get(
    capability="reasoning"
)
```

instead of constructing a provider-specific model.

---

# 17. Even better: preserve your existing `models.fast` / `models.reasoning`

You don't necessarily need to throw away your current API.

I'd actually keep:

```python
models.fast
models.reasoning
models.research
models.evaluation
```

but make those **logical model handles**, not fixed provider instances.

For example:

```python
models.fast
```

means:

```text
FastModelProfile
```

rather than:

```text
ChatOpenRouter(...)
```

So:

```python
documentation_reviewer_subagent(
    model=models.reasoning,
    tools=...
)
```

still works.

Internally:

```text
models.reasoning
       │
       ▼
ModelRuntime
       │
       ├── OpenRouter
       ├── NVIDIA
       ├── Requesty
       └── OrcaRouter
```

This minimizes changes to the agent architecture you've already built.

---

# 18. Runtime model selection can also use the current task

This is where Draftly becomes genuinely agentic.

For example:

```python
model_runtime.select(
    task="documentation_generation",
    capability="reasoning",
    complexity="high",
)
```

could produce:

```text
Task:
Documentation generation

Complexity:
High

Required:
✓ tool calling
✓ structured output
✓ long context
✓ reasoning

Available:
OpenRouter ✓
NVIDIA ✓
Requesty ✓
OrcaRouter ✓

Selected:
NVIDIA / Model X
```

Then:

```python
model_runtime.select(
    task="support_answer",
    capability="fast",
    complexity="low",
)
```

might select:

```text
Requesty / Model Y
```

---

# 19. Don't dynamically switch providers blindly

There is one important caveat.

You should **not** simply say:

```text
provider A failed
→ provider B
→ provider C
→ provider D
```

for every exception.

For example:

```text
Invalid request
```

shouldn't necessarily trigger four retries.

Instead classify failures:

```text
ModelFailure
│
├── timeout
│      → retry
│
├── rate_limit
│      → provider fallback
│
├── service_unavailable
│      → provider fallback
│
├── authentication
│      → disable provider
│
├── context_length
│      → choose larger-context model
│
├── unsupported_tool_call
│      → choose compatible model
│
└── invalid_request
       → fail fast / repair request
```

This is particularly important for an agent like Draftly because tool calling is fundamental to your subagents.

---

# 20. Model capability matching is critical

Before switching providers, verify:

```text
Does replacement model support:

✓ tool calling?
✓ structured output?
✓ required context window?
✓ streaming?
✓ reasoning?
✓ required input modality?
```

Deep Agents require chat models that support tool calling, so your router shouldn't fall back to an arbitrary text-generation model. ([Docs by LangChain][1])

For example:

```python
candidate.supports("tool_calling")
```

must be checked before selecting it.

---

# 21. Requesty and OrcaRouter can also act as routers

There's an interesting second layer here.

You have:

```text
Draftly ModelRouter
```

which could route to:

```text
OpenRouter
NVIDIA
Requesty
OrcaRouter
```

But Requesty and OrcaRouter themselves are routing layers.

So you potentially get:

```text
Draftly
   │
   ▼
ModelRouter
   │
   ├── NVIDIA
   │
   ├── OpenRouter
   │       └── underlying model provider
   │
   ├── Requesty
   │       └── underlying model provider
   │
   └── OrcaRouter
           └── underlying model provider
```

That's actually useful.

For example, Draftly can decide:

```text
High-reliability task
        ↓
Requesty
        ↓
Requesty's fallback/load balancing
```

Requesty documents fallback policies and load balancing as part of its gateway functionality. ([Requesty Docs][4])

Or:

```text
Cost-sensitive task
        ↓
OrcaRouter
        ↓
orcarouter/auto
```

OrcaRouter documents smart routing and fallback chains. ([OrcaRouter][5])

So you don't have to implement every routing capability yourself.

---

# 22. The final Draftly model architecture

I'd evolve your project toward:

```text
draftly/
│
├── agents/
│   ├── draftly_agent.py
│   ├── subagents.py
│   │
│   ├── documentation/
│   ├── support/
│   └── shared/
│
├── model_runtime/
│   ├── __init__.py
│   ├── registry.py
│   ├── router.py
│   ├── policies.py
│   ├── health.py
│   ├── capabilities.py
│   └── middleware.py
│
├── integrations/
│   │
│   ├── llm/
│   │   ├── __init__.py
│   │   ├── openrouter.py
│   │   ├── nvidia.py
│   │   ├── requesty.py
│   │   ├── orcarouter.py
│   │   └── common.py
│   │
│   ├── github/
│   ├── slack/
│   ├── discord/
│   ├── cockroachdb/
│   ├── deepeval/
│   └── langsmith/
│
├── tools/
├── workflows/
├── domain/
├── events/
├── scheduler/
├── persistence/
├── memory/
├── evaluation/
├── security/
├── observability/
├── context/
├── skills/
├── api/
└── tests/
```

## The runtime flow

```text
                    ┌───────────────────┐
                    │     Draftly       │
                    │   Deep Agent      │
                    └─────────┬─────────┘
                              │
                              ▼
                   "I need reasoning"
                              │
                              ▼
                  ┌────────────────────┐
                  │    ModelRuntime    │
                  │                    │
                  │ capability matcher │
                  │ routing policy     │
                  │ health             │
                  │ cost               │
                  │ fallback           │
                  └──────────┬─────────┘
                             │
              ┌──────────────┼───────────────┐
              │              │               │
              ▼              ▼               ▼
         OpenRouter       NVIDIA          Requesty
              │              │               │
              │              │               │
              └──────────────┼───────────────┘
                             │
                             ▼
                        OrcaRouter
                             │
                             ▼
                     Selected model
                             │
                             ▼
                       Tool calling
                             │
                             ▼
                      Draftly continues
```

### The most important design decision

I would **not** make "provider switching" a responsibility of `agents/`, `tools/`, or `workflows/`.

Keep the dependency direction:

```text
agents/
    ↓
model_runtime/
    ↓
integrations/llm/
    ↓
provider APIs
```

and separately:

```text
agents/
    ↓
tools/
    ↓
domain/
    ↓
persistence/
    ↓
integrations/
```

That preserves the architecture we've been establishing.

**In practice, your existing `models.fast`, `models.reasoning`, etc. become logical model profiles backed by `ModelRuntime`.** This lets the existing `subagents.py` continue looking almost exactly as it does today while the provider underneath can change dynamically.

This is also directly aligned with the current Deep Agents/LangChain approach: models can be selected at runtime with middleware, and middleware can implement dynamic routing, retries, and fallbacks without rebuilding the agent. ([Docs by LangChain][8])

[Deep Agents model configuration and runtime model selection](https://docs.langchain.com/oss/python/deepagents/models?utm_source=chatgpt.com)
[LangChain middleware and model fallback documentation](https://docs.langchain.com/oss/python/langchain/middleware/built-in?utm_source=chatgpt.com)

If you implement it this way, **a provider outage becomes a model-routing event rather than a Draftly workflow failure**.

[1]: https://docs.langchain.com/oss/python/deepagents/models?utm_source=chatgpt.com "Models - Docs by LangChain"
[2]: https://docs.langchain.com/oss/python/integrations/chat/openrouter?utm_source=chatgpt.com "ChatOpenRouter integration - Docs by LangChain"
[3]: https://docs.langchain.com/oss/python/integrations/chat/nvidia_ai_endpoints?utm_source=chatgpt.com "ChatNVIDIA integration - Docs by LangChain"
[4]: https://docs.requesty.ai/frameworks/openai?utm_source=chatgpt.com "OpenAI - Requesty AI Documentation"
[5]: https://docs.orcarouter.ai/introduction?utm_source=chatgpt.com "Welcome to OrcaRouter - OrcaRouter"
[6]: https://docs.langchain.com/oss/python/langchain/middleware/overview?utm_source=chatgpt.com "Overview - Docs by LangChain"
[7]: https://docs.langchain.com/oss/python/langchain/middleware/built-in?utm_source=chatgpt.com "Prebuilt middleware - Docs by LangChain"
[8]: https://docs.langchain.com/oss/python/langchain/middleware/custom?utm_source=chatgpt.com "Custom middleware - Docs by LangChain"
