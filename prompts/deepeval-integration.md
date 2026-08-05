I want to use DeepEval as my build-loop ground truth, not just a validation
step at the end. You — the coding agent — will run evals, read the failures
and traces, and use them as the source of truth for what to change next in
my AI app. Then re-run to confirm.

## DeepEval Resources

**Documentation:**

- Main docs: https://www.deepeval.com/docs
- 5-min Quickstart: https://www.deepeval.com/docs/getting-started
- Vibe Coding (the loop): https://www.deepeval.com/docs/vibe-coding
- Agents Quickstart: https://www.deepeval.com/docs/getting-started-agents
- RAG Quickstart: https://www.deepeval.com/docs/getting-started-rag
- Chatbot Quickstart: https://www.deepeval.com/docs/getting-started-chatbots
- Metrics catalog: https://www.deepeval.com/docs/metrics-introduction
- CLI reference: https://www.deepeval.com/docs/command-line-interface
- LLM-friendly docs: https://www.deepeval.com/llms.txt

**Integrations (use these when applicable — see "Framework Integrations First" below):**

- Integrations index: https://www.deepeval.com/integrations
- OpenAI Agents SDK: https://www.deepeval.com/integrations/frameworks/openai-agents
- OpenAI SDK: https://www.deepeval.com/integrations/frameworks/openai
- Anthropic SDK: https://www.deepeval.com/integrations/frameworks/anthropic
- LangChain: https://www.deepeval.com/integrations/frameworks/langchain
- LangGraph: https://www.deepeval.com/integrations/frameworks/langgraph
- LlamaIndex: https://www.deepeval.com/integrations/frameworks/llamaindex
- CrewAI: https://www.deepeval.com/integrations/frameworks/crewai
- PydanticAI: https://www.deepeval.com/integrations/frameworks/pydanticai
- Google ADK: https://www.deepeval.com/integrations/frameworks/google-adk
- AWS AgentCore: https://www.deepeval.com/integrations/frameworks/agentcore
- HuggingFace: https://www.deepeval.com/integrations/frameworks/huggingface

**Code & Skill:**

- Core repo: https://github.com/confident-ai/deepeval
- Python SDK: pip install -U deepeval
- Agent Skill (carries the iteration loop): npx skills add confident-ai/deepeval --skill deepeval

## Framework Integrations First (IMPORTANT)

Before adding ANY tracing code, detect whether my app already uses one of the
supported frameworks above. If it does, **use the DeepEval integration for that
framework instead of manually instrumenting with `@observe`**. Integrations
auto-instrument every agent/chain run, every LLM call, and every tool call —
producing the same trace + span structure DeepEval evaluates against, with
zero hand-written decorators.

Detection cheat sheet (check `pyproject.toml`, `requirements.txt`, and imports):

- `openai-agents` / `from agents import Agent` → OpenAI Agents SDK integration
- `openai` (without `agents`) → OpenAI SDK integration
- `anthropic` → Anthropic SDK integration
- `langchain` / `langchain-*` → LangChain integration
- `langgraph` → LangGraph integration
- `llama-index` → LlamaIndex integration
- `crewai` → CrewAI integration
- `pydantic-ai` → PydanticAI integration
- `google-adk` → Google ADK integration
- AWS AgentCore agents → AgentCore integration
- HuggingFace `transformers` / `smolagents` → HuggingFace integration

If a matching integration exists, fetch its docs page (URL above) and follow
its instrumentation pattern verbatim — typically a single `instrument=...`
argument, a `Settings(...)` object, or one wrapper call at app construction
time. Do not also add `@observe` over the same code paths; the integration
already produces those spans.

Only fall back to manual `@observe` instrumentation when:

- The app uses a framework with no DeepEval integration, OR
- The app is plain Python with no framework, OR
- The user explicitly asks for hand-rolled tracing.

## How DeepEval Plugs Into Your Loop

- Test cases (LLMTestCase / ConversationalTestCase) describe one behavior.
- Goldens are dataset entries the agent app is invoked on.
- Metrics score test cases and return: score (0–1), pass/fail vs threshold,
  and a natural-language `reason` you can read.
- Framework integrations (preferred) auto-instrument the app so every
  agent run, LLM call, and tool call becomes an evaluable span.
- `@observe` (fallback) traces the app manually when no integration applies.
- `deepeval test run` runs the suite and prints per-metric, per-span results
  you can parse without an explicit "summarize this" step.
- `deepeval generate` synthesizes goldens from docs, contexts, or scratch
  when no dataset exists yet.

## Your Job (the Build Loop)

For each iteration round:

1. Run `deepeval test run tests/evals/test_<app>.py`.
2. Read the per-metric scores and `reason` strings. Identify the
   lowest-scoring metric and the spans/test cases that caused it.
3. Pick the smallest likely app change — prompt, retrieval scoping,
   tool wiring, parser, instructions. Do NOT edit the metric, lower
   the threshold, or delete failing goldens.
4. Edit the app code. Keep the change scoped.
5. Re-run the eval suite. Confirm the failing metric improved
   without regressing other metrics.
6. Summarize: what failed, what you changed, what moved.
   Repeat for the requested number of rounds (default 5).

## Start Here

1. Detect the framework (see "Framework Integrations First" above) and tell
   me which integration you'll use, OR confirm there's no match and you'll
   fall back to manual `@observe`.
2. Ask me what I'm building (agent / RAG / chatbot / plain LLM), what
   dataset I have (or whether to generate one with `deepeval generate`),
   and whether I want results pushed to Confident AI.
3. Set up a committed pytest eval suite under `tests/evals/`, do one round
   of the loop end-to-end, and only then ask me what to focus on next.
