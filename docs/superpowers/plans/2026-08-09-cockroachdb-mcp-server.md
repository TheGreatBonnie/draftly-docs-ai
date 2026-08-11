# CockroachDB Cloud Managed MCP Server — Implementation Plan (TDD)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the agent a secure, read-only, SQL-level interface to its own CockroachDB memory via the CockroachDB Cloud Managed MCP Server, wired into five agent-runtime use cases (UC-1 evidence-backed review, UC-2 self-describing memory discovery, UC-3 recurring-question analytics, UC-5 operational introspection, UC-8 verified knowledge responses). UC-4 (`explain_query`) is whitelisted but not wired.

**Architecture:** A new `agent/src/integrations/cockroach_mcp.py` mirrors the existing Slack MCP client pattern (module-level cache, `httpx.AsyncClient` headers, lazy `mcp` import, MCP streamable HTTP). It exposes a `CockroachMCPClient`, a `get_cockroach_mcp_tools()` factory (returns `None` when unconfigured/failed — no failure caching), a client-side read-only tool whitelist, internal helpers (`_sql_literal`, `_ensure_limit`, `_extract_rows`, `_select`, `_describe_table`), and five UC helper functions. Four nodes then call those helpers with safe fallback: `review.py` (UC-1), `memory.py` (UC-2 + UC-8), `ingest.py` (UC-3), `reflect.py` (UC-5). New config fields and three new `DocumentationState` keys back it.

**Tech Stack:** Python 3.11, pydantic v2 / pydantic-settings, MCP Python SDK (`mcp>=1.0.0`, already a dependency), `httpx`, structlog, LangGraph state, pytest + pytest-asyncio, ruff.

**Connection model (from spec §2):** URL `https://cockroachlabs.cloud/mcp`; auth `Authorization: Bearer <service-account key>`; cluster scoping header `mcp-cluster-id: <cluster-id>`; read-only consent + client-side whitelist; server enforces one statement/call, 16,384-char SQL, 20s timeout, 10 KiB response, implicit LIMIT 25 / explicit LIMIT ≤ 10,000 / no LIMIT ALL, blocked system schemas.

**Key implementation facts (verified):**
- `select_query`/`show_statement`/`list_tables` return `CallToolResult.content[0].text` as JSON of shape `{"rows": [{<col>: <val>, ...}, ...]}` (from `cockroachdb-mcp-server` source `tools/helpers.go`, `queryResultToMCP`). `list_tables` rows expose `table_name`.
- `mcp` SDK is installed in `agent/.venv`; `streamable_http_client(url=..., http_client=...)` → `read_stream, write_stream, get_session_id`; `ClientSession(read_stream, write_stream)`.
- **Spec §4 correction (UC-5 failed-runs query):** spec writes `trace_data->'verification'->>'status' = 'failed'`, but `AgentTrace` payloads persist `verification_results` (list) and `rubric_results` (list) — there is no `verification` key. A reliable "failed run" signal is the `agent_workflows.status` CHECK-constrained column (`'failed'`). This plan uses `agent_workflows` for `failed_runs`. If you prefer the trace JSONB route, use `trace_data->'verification_results'->0->>'needs_revision' = 'true'` instead — but the plan implements the `agent_workflows` version.

**Verification commands (run in `agent/`):**
- `uv run pytest`
- `uv run ruff check src/integrations/cockroach_mcp.py src/config.py src/agents/state.py src/agents/nodes/review.py src/agents/nodes/memory.py src/agents/nodes/ingest.py src/agents/nodes/reflect.py tests/integrations/test_cockroach_mcp.py tests/test_config.py tests/agents/nodes/test_ingest.py tests/test_review_node.py tests/agents/nodes/test_memory_node.py tests/agents/nodes/test_reflect.py`

---

## Task 1: Baseline check + branch

**Files:** none (no code changes).

- [ ] **Step 1: Confirm green baseline**

Run (in `agent/`): `git status --short && uv run pytest -q`
Expected: reasonably clean tree (ignoring submodule pointer), full suite green. Record the pass count.

- [ ] **Step 2: Create the feature branch**

Run (in `agent/`): `git checkout -b feat/cockroachdb-mcp`
Expected: branch created.

---

## Task 2: Config additions

**Files:**
- Modify: `agent/src/config.py` (add fields after the `# CockroachDB` block at line 8-9)
- Test: create `agent/tests/test_config.py`

- [ ] **Step 1: Write the failing tests**

```python
# agent/tests/test_config.py
from src.config import Settings


def test_cockroach_mcp_settings_defaults(monkeypatch):
    monkeypatch.setenv("COCKROACHDB_URL", "postgresql://dummy/dummy")
    s = Settings(_env_file=None)
    assert s.cockroach_mcp_url == "https://cockroachlabs.cloud/mcp"
    assert s.cockroach_cloud_api_key.get_secret_value() == ""
    assert s.cockroach_cloud_cluster_id == ""
    assert s.cockroach_mcp_database == "defaultdb"


def test_cockroach_mcp_settings_env_override(monkeypatch):
    monkeypatch.setenv("COCKROACHDB_URL", "postgresql://dummy/dummy")
    monkeypatch.setenv("COCKROACH_CLOUD_API_KEY", "test-key")
    monkeypatch.setenv("COCKROACH_CLOUD_CLUSTER_ID", "test-cluster")
    monkeypatch.setenv("COCKROACH_MCP_DATABASE", "draftly")
    s = Settings(_env_file=None)
    assert s.cockroach_cloud_api_key.get_secret_value() == "test-key"
    assert s.cockroach_cloud_cluster_id == "test-cluster"
    assert s.cockroach_mcp_database == "draftly"
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_config.py -q`
Expected: FAIL — `Settings` has no attribute `cockroach_mcp_url`.

- [ ] **Step 3: Implement the config fields**

Add to `agent/src/config.py`, immediately after the `cockroachdb_url: str` line (line 9):

```python
    # CockroachDB Cloud Managed MCP Server (read-only agent access to its own memory)
    cockroach_mcp_url: str = "https://cockroachlabs.cloud/mcp"
    cockroach_cloud_api_key: SecretStr = SecretStr("")
    cockroach_cloud_cluster_id: str = ""
    cockroach_mcp_database: str = "defaultdb"
```

Env vars map automatically: `COCKROACH_MCP_URL`, `COCKROACH_CLOUD_API_KEY`, `COCKROACH_CLOUD_CLUSTER_ID`, `COCKROACH_MCP_DATABASE`.

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_config.py -q`
Expected: PASS (2 passed).

- [ ] **Step 5: Commit**

```bash
git add src/config.py tests/test_config.py
git commit -m "feat(config): add CockroachDB Cloud MCP server settings"
```

---

## Task 3: State additions + ingest initialization

**Files:**
- Modify: `agent/src/agents/state.py` (add three keys under the "Memory retrieval results" block)
- Modify: `agent/src/agents/nodes/ingest.py` (initialize the three keys in the return dict)
- Test: covered in Task 13 (`tests/agents/nodes/test_ingest.py`) — this task only adds the schema/state keys.

- [ ] **Step 1: Add state keys**

In `agent/src/agents/state.py`, after the `semantic_context: list[dict]` line (line 18):

```python
    schema_context: list  # CockroachDB Cloud MCP runtime schema (UC-2)
    recurrence_signal: dict  # CockroachDB Cloud MCP recurrence analytics (UC-3)
    verified_resolutions: list  # CockroachDB Cloud MCP verified resolutions (UC-8)
```

- [ ] **Step 2: Initialize the keys in ingest's return dict**

In `agent/src/agents/nodes/ingest.py`, the `return { ... }` block (lines 62-83) gains three keys. Add them next to the existing `"semantic_context": [],` (line 67):

```python
        "schema_context": [],
        "recurrence_signal": {},
        "verified_resolutions": [],
```

- [ ] **Step 3: Verify nothing else imports these keys yet**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_ingest.py -q 2>&1 | tail -5` — file does not exist yet; expected `ERROR: file or directory not found`. That is fine; the real test arrives in Task 13. No run needed otherwise.

- [ ] **Step 4: Commit**

```bash
git add src/agents/state.py src/agents/nodes/ingest.py
git commit -m "feat(state): add CockroachDB Cloud MCP state keys"
```

---

## Task 4: `cockroach_mcp.py` — client, cache, whitelist, factory

**Files:**
- Create: `agent/src/integrations/cockroach_mcp.py`
- Test: create `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

```python
# agent/tests/integrations/test_cockroach_mcp.py
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from pydantic import SecretStr


def _fake_settings(**overrides) -> SimpleNamespace:
    base = {
        "cockroach_mcp_url": "https://cockroachlabs.cloud/mcp",
        "cockroach_cloud_api_key": SecretStr(""),
        "cockroach_cloud_cluster_id": "",
        "cockroach_mcp_database": "defaultdb",
    }
    base.update(overrides)
    return SimpleNamespace(**base)


@pytest.mark.asyncio
async def test_get_cockroach_mcp_tools_returns_none_without_config():
    from src.integrations.cockroach_mcp import get_cockroach_mcp_tools

    with patch("src.integrations.cockroach_mcp.settings", _fake_settings()):
        result = await get_cockroach_mcp_tools()
    assert result is None


@pytest.mark.asyncio
async def test_get_cockroach_mcp_tools_returns_none_on_connect_failure():
    from src.integrations.cockroach_mcp import get_cockroach_mcp_tools

    settings = _fake_settings(
        cockroach_cloud_api_key=SecretStr("k"), cockroach_cloud_cluster_id="c1"
    )
    with (
        patch("src.integrations.cockroach_mcp.settings", settings),
        patch("src.integrations.cockroach_mcp.CockroachMCPClient") as mock_client_class,
    ):
        mock_client_class.return_value.connect = AsyncMock(side_effect=RuntimeError("boom"))
        result = await get_cockroach_mcp_tools()
    assert result is None


@pytest.mark.asyncio
async def test_get_cockroach_mcp_tools_caches_client():
    from src.integrations.cockroach_mcp import get_cockroach_mcp_tools

    settings = _fake_settings(
        cockroach_cloud_api_key=SecretStr("k"), cockroach_cloud_cluster_id="c1"
    )
    with (
        patch("src.integrations.cockroach_mcp.settings", settings),
        patch.dict("src.integrations.cockroach_mcp._mcp_clients", {}, clear=True),
        patch("src.integrations.cockroach_mcp.CockroachMCPClient") as mock_client_class,
    ):
        mock_client = mock_client_class.return_value
        mock_client.connect = AsyncMock()
        first = await get_cockroach_mcp_tools()
        second = await get_cockroach_mcp_tools()
    assert first is mock_client
    assert second is mock_client


def test_filter_tools_drops_write_tools():
    from src.integrations.cockroach_mcp import _filter_tools

    names = [
        "list_databases",
        "select_query",
        "insert_rows",
        "create_table",
        "explain_query",
        "get_cluster",
        "delete_rows",
    ]
    assert _filter_tools(names) == [
        "list_databases",
        "select_query",
        "explain_query",
        "get_cluster",
    ]


@pytest.mark.asyncio
async def test_cockroach_mcp_client_call_tool():
    from src.integrations.cockroach_mcp import CockroachMCPClient

    client = CockroachMCPClient(url="https://test.com", headers={})
    mock_session = AsyncMock()
    mock_session.call_tool.return_value = "rows"
    client._session = mock_session

    result = await client.call_tool("select_query", {"query": "SELECT 1"})
    assert result == "rows"
    mock_session.call_tool.assert_called_once_with("select_query", {"query": "SELECT 1"})


@pytest.mark.asyncio
async def test_cockroach_mcp_client_call_tool_no_session():
    from src.integrations.cockroach_mcp import CockroachMCPClient

    client = CockroachMCPClient(url="https://test.com", headers={})
    assert await client.call_tool("select_query", {"query": "SELECT 1"}) is None


@pytest.mark.asyncio
async def test_mcp_cache_helpers():
    from src.integrations.cockroach_mcp import (
        CockroachMCPClient,
        get_cockroach_mcp_client,
        set_cockroach_mcp_client,
    )

    client = CockroachMCPClient(url="https://test.com", headers={})
    assert get_cockroach_mcp_client("c_NONEXISTENT") is None
    set_cockroach_mcp_client("c1", client)
    assert get_cockroach_mcp_client("c1") is client
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the module**

Create `agent/src/integrations/cockroach_mcp.py`:

```python
"""CockroachDB Cloud Managed MCP Server client for read-only agent access to its own memory."""
from __future__ import annotations

from typing import Any

import httpx
import structlog

from src.config import settings

logger = structlog.get_logger()

# Read-only tools only; any write tool the server advertises is dropped client-side.
_READ_ONLY_TOOLS = frozenset(
    {
        "list_clusters",
        "get_cluster",
        "list_databases",
        "list_tables",
        "get_table_schema",
        "select_query",
        "explain_query",
        "show_statement",
        "show_running_queries",
    }
)

# Module-level cache: cluster_id -> CockroachMCPClient (not serializable, can't go in state)
_mcp_clients: dict[str, CockroachMCPClient] = {}


def get_cockroach_mcp_client(cluster_id: str) -> CockroachMCPClient | None:
    """Look up a cached MCP client for the given cluster."""
    return _mcp_clients.get(cluster_id)


def set_cockroach_mcp_client(cluster_id: str, client: CockroachMCPClient) -> None:
    """Cache an MCP client for the given cluster."""
    _mcp_clients[cluster_id] = client


def _filter_tools(tool_names: list[str]) -> list[str]:
    """Keep only the read-only tools from the whitelist."""
    return [name for name in tool_names if name in _READ_ONLY_TOOLS]


class CockroachMCPClient:
    """Wrapper around the MCP client for the CockroachDB Cloud Managed MCP Server."""

    def __init__(self, url: str, headers: dict[str, str]) -> None:
        self.url = url
        self.headers = headers
        self._session: Any = None
        self._streams: Any = None
        self._cleanup: Any = None
        self._http_client: httpx.AsyncClient | None = None
        self.tool_names: list[str] = []

    async def connect(self) -> None:
        """Connect to the MCP server, initialize a session, and discover read-only tools."""
        from mcp import ClientSession
        from mcp.client.streamable_http import streamable_http_client

        self._http_client = httpx.AsyncClient(headers=self.headers)
        streams_cm = streamable_http_client(
            url=self.url,
            http_client=self._http_client,
        )
        self._streams = await streams_cm.__aenter__()
        read_stream, write_stream, _get_session_id = self._streams

        self._session = ClientSession(read_stream, write_stream)
        await self._session.__aenter__()
        await self._session.initialize()
        self._cleanup = streams_cm

        try:
            tools_result = await self._session.list_tools()
            advertised = [t.name for t in tools_result.tools]
            self.tool_names = _filter_tools(advertised)
            dropped = [name for name in advertised if name not in self.tool_names]
            logger.info(
                "cockroach_mcp_connected",
                url=self.url,
                tools=self.tool_names,
                dropped=dropped,
            )
        except Exception as e:
            logger.warning("cockroach_mcp_tools_list_failed", error=str(e))

    async def call_tool(self, name: str, arguments: dict) -> Any:
        """Call a tool on the MCP server. Returns the raw CallToolResult (or None)."""
        if not self._session:
            return None
        try:
            return await self._session.call_tool(name, arguments)
        except Exception as e:
            logger.error("cockroach_mcp_tool_call_failed", tool=name, error=str(e))
            return None

    async def close(self) -> None:
        """Close the MCP connection."""
        try:
            if self._session:
                await self._session.__aexit__(None, None, None)
            if self._cleanup:
                await self._cleanup.__aexit__(None, None, None)
            if self._http_client:
                await self._http_client.aclose()
        except Exception:
            pass


async def get_cockroach_mcp_tools() -> CockroachMCPClient | None:
    """Return a connected read-only MCP client from settings, or None when unavailable.

    Returns None when the API key or cluster id is unconfigured or on connection
    failure (failures are never cached).
    """
    api_key = settings.cockroach_cloud_api_key.get_secret_value()
    cluster_id = settings.cockroach_cloud_cluster_id
    if not api_key or not cluster_id:
        return None

    cached = get_cockroach_mcp_client(cluster_id)
    if cached:
        return cached

    try:
        client = CockroachMCPClient(
            url=settings.cockroach_mcp_url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "mcp-cluster-id": cluster_id,
            },
        )
        await client.connect()
        set_cockroach_mcp_client(cluster_id, client)
        return client
    except ImportError:
        logger.warning("mcp_sdk_not_installed")
        return None
    except Exception as e:
        logger.error("cockroach_mcp_connection_failed", error=str(e))
        return None
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (7 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add CockroachDB Cloud MCP client with read-only whitelist"
```

---

## Task 5: Internal helpers — `_sql_literal`, `_ensure_limit`, `_extract_rows`, `_select`

**Files:**
- Modify: `agent/src/integrations/cockroach_mcp.py`
- Test: `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/integrations/test_cockroach_mcp.py`:

```python
@pytest.mark.asyncio
async def test_sql_literal_escapes_single_quotes():
    from src.integrations.cockroach_mcp import _sql_literal

    assert _sql_literal("it's") == "'it''s'"


def test_ensure_limit_appends_only_when_missing():
    from src.integrations.cockroach_mcp import _ensure_limit

    assert _ensure_limit("SELECT 1", 25) == "SELECT 1 LIMIT 25"
    assert _ensure_limit("SELECT 1 LIMIT 5", 25) == "SELECT 1 LIMIT 5"


def test_extract_rows_from_rows_shape():
    from src.integrations.cockroach_mcp import _extract_rows

    result = SimpleNamespace(
        is_error=False,
        content=[SimpleNamespace(text='{"rows": [{"a": 1}]}')],
    )
    assert _extract_rows(result) == [{"a": 1}]


def test_extract_rows_none():
    from src.integrations.cockroach_mcp import _extract_rows

    assert _extract_rows(None) == []


def test_extract_rows_error_result():
    from src.integrations.cockroach_mcp import _extract_rows

    result = SimpleNamespace(is_error=True, content=[SimpleNamespace(text='{"rows": []}')])
    assert _extract_rows(result) == []


def test_extract_rows_invalid_json():
    from src.integrations.cockroach_mcp import _extract_rows

    result = SimpleNamespace(is_error=False, content=[SimpleNamespace(text="not json")])
    assert _extract_rows(result) == []


@pytest.mark.asyncio
async def test_select_calls_tool_and_extracts_rows():
    from src.integrations.cockroach_mcp import _select

    client = SimpleNamespace(
        call_tool=AsyncMock(
            return_value=SimpleNamespace(
                is_error=False,
                content=[SimpleNamespace(text='{"rows": [{"a": 1}]}')],
            )
        )
    )
    rows = await _select(client, "defaultdb", "SELECT a FROM t")
    assert rows == [{"a": 1}]
    client.call_tool.assert_awaited_once_with(
        "select_query", {"query": "SELECT a FROM t LIMIT 25"}
    )


@pytest.mark.asyncio
async def test_select_returns_empty_for_none_client():
    from src.integrations.cockroach_mcp import _select

    assert await _select(None, "defaultdb", "SELECT 1") == []
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — `_sql_literal` / `_ensure_limit` / `_extract_rows` / `_select` not defined.

- [ ] **Step 3: Implement the helpers**

Add to `agent/src/integrations/cockroach_mcp.py` (import `asyncio`, `json`, and `re` at the top):

```python
import asyncio
import json
import re
```

Then append:

```python
def _sql_literal(value: str) -> str:
    """Inline a SQL string literal with single-quote doubling."""
    return "'" + str(value).replace("'", "''") + "'"


def _ensure_limit(sql: str, limit: int) -> str:
    """Append an explicit LIMIT when the statement does not already have one."""
    if re.search(r"\bLIMIT\b", sql, re.IGNORECASE):
        return sql
    return f"{sql} LIMIT {limit}"


def _extract_rows(result: Any) -> list[dict]:
    """Extract the rows list from a CallToolResult whose text is '{"rows": [...]}'."""
    if result is None:
        return []
    if getattr(result, "is_error", False):
        return []
    content = getattr(result, "content", None) or []
    if not content:
        return []
    text = getattr(content[0], "text", None)
    if not text:
        return []
    try:
        payload = json.loads(text)
    except (TypeError, ValueError):
        return []
    if isinstance(payload, dict):
        rows = payload.get("rows")
        if isinstance(rows, list):
            return [r for r in rows if isinstance(r, dict)]
        return []
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    return []


async def _select(client: Any, database: str, sql: str, limit: int = 25) -> list[dict]:
    """Run a guarded select_query and return extracted rows ([] on any failure)."""
    if client is None:
        return []
    full_sql = _ensure_limit(sql, limit)
    result = await client.call_tool("select_query", {"query": full_sql})
    rows = _extract_rows(result)
    logger.info("cockroach_mcp_select", rows=len(rows))
    return rows
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (15 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add cockroach_mcp SQL/rows helpers"
```

---

## Task 6: UC-1 helper — `review_evidence(state)`

**Files:**
- Modify: `agent/src/integrations/cockroach_mcp.py`
- Test: `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/integrations/test_cockroach_mcp.py`:

```python
_ROW = lambda text: SimpleNamespace(  # noqa: E731
    is_error=False, content=[SimpleNamespace(text=text)]
)


@pytest.mark.asyncio
async def test_review_evidence_collects_thread_docs_facts_and_feedback():
    from src.integrations.cockroach_mcp import review_evidence

    client = SimpleNamespace(
        call_tool=AsyncMock(
            side_effect=[
                _ROW('{"rows": [{"question_summary": "q", "resolution": "use X"}]}'),
                _ROW('{"rows": [{"title": "t", "version": 2, "status": "published"}]}'),
                _ROW('{"rows": [{"key": "k1", "value": "v1", "confidence": 0.9}]}'),
                _ROW(
                    '{"rows": [{"title": "t", "status": "rejected", '
                    '"reviewer_feedback": "fix it"}]}'
                ),
            ]
        )
    )
    with (
        patch(
            "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
            new_callable=AsyncMock,
            return_value=client,
        ),
        patch("src.integrations.cockroach_mcp.settings", _fake_settings()),
    ):
        result = await review_evidence(
            {"org_id": "org-1", "support_thread_id": "st-1", "draft_title": "t"}
        )

    assert "use X" in result["memory_evidence"]
    assert "published" in result["memory_evidence"]
    assert "k1" in result["memory_evidence"]
    assert any("rejected" in i for i in result["issues"])
    assert result["confidence_delta"] < 0
    assert client.call_tool.await_count == 4


@pytest.mark.asyncio
async def test_review_evidence_default_when_unconfigured():
    from src.integrations.cockroach_mcp import review_evidence

    with patch(
        "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
        new_callable=AsyncMock,
        return_value=None,
    ):
        result = await review_evidence({"org_id": "org-1"})

    assert result == {"memory_evidence": "", "issues": [], "confidence_delta": 0.0}
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — `review_evidence` not defined.

- [ ] **Step 3: Implement `review_evidence`**

Append to `agent/src/integrations/cockroach_mcp.py`:

```python
async def review_evidence(state: dict) -> dict:
    """UC-1: collect memory evidence, issues, and a confidence delta for the review node.

    Returns {"memory_evidence": str, "issues": list[str], "confidence_delta": float}.
    Degrades to empty defaults when MCP is unavailable.
    """
    client = await get_cockroach_mcp_tools()
    if client is None:
        return {"memory_evidence": "", "issues": [], "confidence_delta": 0.0}

    db = settings.cockroach_mcp_database
    org = _sql_literal(str(state.get("org_id", "")))
    thread = _sql_literal(str(state.get("support_thread_id", "")))
    title = str(state.get("draft_title") or state.get("question", "")).strip()

    parts: list[str] = []
    issues: list[str] = []
    delta = 0.0

    jobs: list[tuple[str, str]] = []
    if state.get("support_thread_id"):
        jobs.append(
            (
                "thread",
                f"SELECT question_summary, resolution FROM {db}.public.support_threads "
                f"WHERE org_id = {org} AND id = {thread}",
            )
        )
    if title:
        jobs.append(
            (
                "documentation",
                f"SELECT title, version, status FROM {db}.public.documentation "
                f"WHERE org_id = {org} AND title ILIKE {_sql_literal(title)} "
                f"ORDER BY version DESC LIMIT 5",
            )
        )
    jobs.append(
        (
            "memory",
            f"SELECT key, value, confidence FROM {db}.public.agent_memory "
            f"WHERE org_id = {org} AND memory_type = 'organizational' "
            f"ORDER BY created_at DESC LIMIT 5",
        )
    )
    jobs.append(
        (
            "reviews",
            f"SELECT d.title, r.status, r.reviewer_feedback "
            f"FROM {db}.public.review_sessions r "
            f"JOIN {db}.public.documentation d ON d.id = r.doc_id "
            f"WHERE d.org_id = {org} ORDER BY r.created_at DESC LIMIT 5",
        )
    )
    gathered = await asyncio.gather(*(_select(client, db, q) for _, q in jobs))
    for (label, _), rows in zip(jobs, gathered):
        if label == "thread":
            for r in rows:
                resolution = str(r.get("resolution") or "").strip()
                if resolution:
                    parts.append(f"Prior resolved thread: {resolution}")
                    delta += 0.05
                elif r.get("question_summary"):
                    issues.append("Prior thread exists without a resolution.")
        elif label == "documentation":
            for r in rows:
                parts.append(
                    f"Documentation v{r.get('version')} ({r.get('status')}): {r.get('title')}"
                )
                if r.get("status") == "published":
                    issues.append("Documentation for this title is already published.")
        elif label == "memory":
            for r in rows:
                parts.append(
                    f"Org fact {r.get('key')}: {r.get('value')} "
                    f"(conf {r.get('confidence')})"
                )
        else:
            for r in rows:
                status = str(r.get("status") or "")
                feedback = str(r.get("reviewer_feedback") or "").strip()
                if status in ("rejected", "needs_changes"):
                    issues.append(
                        f"Prior review {status}: {feedback}"
                        if feedback
                        else f"Prior review {status}"
                    )
                    delta -= 0.1
                elif feedback:
                    parts.append(f"Review {status}: {feedback}")

    return {
        "memory_evidence": "\n".join(parts),
        "issues": issues,
        "confidence_delta": delta,
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (17 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add UC-1 review_evidence helper"
```

---

## Task 7: UC-2 helper — `schema_context(database=None)`

**Files:**
- Modify: `agent/src/integrations/cockroach_mcp.py`
- Test: `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/integrations/test_cockroach_mcp.py`:

```python
@pytest.mark.asyncio
async def test_schema_context_lists_tables_and_indexes():
    from src.integrations.cockroach_mcp import schema_context

    client = SimpleNamespace(
        call_tool=AsyncMock(
            side_effect=[
                _ROW(
                    '{"rows": [{"table_name": "support_threads"}, '
                    '{"table_name": "documentation"}]}'
                ),
                _ROW('{"rows": [{"index_name": "idx_org"}]}'),
                _ROW('{"rows": [{"constraint_name": "pk"}]}'),
                _ROW('{"rows": [{"index_name": "idx_doc_org"}]}'),
                _ROW('{"rows": [{"constraint_name": "fk"}]}'),
            ]
        )
    )
    with (
        patch(
            "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
            new_callable=AsyncMock,
            return_value=client,
        ),
        patch("src.integrations.cockroach_mcp.settings", _fake_settings()),
    ):
        result = await schema_context()

    assert result is not None
    assert {s["table"] for s in result} == {"support_threads", "documentation"}
    assert all(s["indexes"] and s["constraints"] for s in result)
    calls = [c.args for c in client.call_tool.await_args_list]
    assert calls[0][0] == "list_tables"
    show_calls = {c[1]["query"] for c in calls[1:]}
    assert show_calls == {
        "SHOW INDEXES FROM defaultdb.public.support_threads",
        "SHOW CONSTRAINTS FROM defaultdb.public.support_threads",
        "SHOW INDEXES FROM defaultdb.public.documentation",
        "SHOW CONSTRAINTS FROM defaultdb.public.documentation",
    }


@pytest.mark.asyncio
async def test_schema_context_none_when_unconfigured():
    from src.integrations.cockroach_mcp import schema_context

    with patch(
        "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
        new_callable=AsyncMock,
        return_value=None,
    ):
        assert await schema_context() is None
```

Note: assertions are order-insensitive because `_describe_table` issues the index/constraint calls via `asyncio.gather`, so the side_effect row order must not be relied on.

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — `schema_context` not defined.

- [ ] **Step 3: Implement `schema_context`**

Append to `agent/src/integrations/cockroach_mcp.py`:

```python
async def _describe_table(client: Any, db: str, table: str) -> dict:
    """UC-2 internal: fetch one table's indexes and constraints concurrently."""
    qualified = f"{db}.public.{table}"
    idx_result, cons_result = await asyncio.gather(
        client.call_tool(
            "show_statement",
            {"query": f"SHOW INDEXES FROM {qualified}", "limit": 25},
        ),
        client.call_tool(
            "show_statement",
            {"query": f"SHOW CONSTRAINTS FROM {qualified}", "limit": 25},
        ),
    )
    return {
        "table": table,
        "indexes": _extract_rows(idx_result),
        "constraints": _extract_rows(cons_result),
    }


async def schema_context(database: str | None = None) -> list[dict] | None:
    """UC-2: describe the runtime schema via list_tables + SHOW INDEXES/CONSTRAINTS.

    Returns a list of {"table": name, "indexes": rows, "constraints": rows} or None
    when MCP is unavailable. Caps to the 5 most recent tables (10 KiB response budget).
    """
    client = await get_cockroach_mcp_tools()
    if client is None:
        return None

    db = database or settings.cockroach_mcp_database
    result = await client.call_tool("list_tables", {"database": db, "limit": 25})
    tables = [
        r.get("table_name")
        for r in _extract_rows(result)
        if isinstance(r.get("table_name"), str)
    ]

    return list(
        await asyncio.gather(*(_describe_table(client, db, t) for t in tables[:5]))
    )
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (19 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add UC-2 schema_context helper"
```

---

## Task 8: UC-3 helper — `recurrence_signal(org_id, question)`

**Files:**
- Modify: `agent/src/integrations/cockroach_mcp.py`
- Test: `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/integrations/test_cockroach_mcp.py`:

```python
@pytest.mark.asyncio
async def test_recurrence_signal_top_questions_and_resolved_count():
    from src.integrations.cockroach_mcp import recurrence_signal

    client = SimpleNamespace(
        call_tool=AsyncMock(
            side_effect=[
                _ROW('{"rows": [{"question_summary": "how to deploy", "occurrences": 4}]}'),
                _ROW('{"rows": [{"thread_count": 7}]}'),
            ]
        )
    )
    with (
        patch(
            "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
            new_callable=AsyncMock,
            return_value=client,
        ),
        patch("src.integrations.cockroach_mcp.settings", _fake_settings()),
    ):
        result = await recurrence_signal("org-1", "how to deploy")

    assert result["resolved_thread_count"] == 7
    assert result["recurring_questions"][0]["occurrences"] == 4
    assert client.call_tool.await_count == 2


@pytest.mark.asyncio
async def test_recurrence_signal_default_when_unconfigured():
    from src.integrations.cockroach_mcp import recurrence_signal

    with patch(
        "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
        new_callable=AsyncMock,
        return_value=None,
    ):
        assert await recurrence_signal("org-1", "q") == {}
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — `recurrence_signal` not defined.

- [ ] **Step 3: Implement `recurrence_signal`**

Append to `agent/src/integrations/cockroach_mcp.py`:

```python
async def recurrence_signal(org_id: str, question: str) -> dict:
    """UC-3: aggregate recurring questions + resolved-thread count (30-day window).

    Returns {"recurring_questions": list, "resolved_thread_count": int}, or {} when
    MCP is unavailable.
    """
    client = await get_cockroach_mcp_tools()
    if client is None:
        return {}

    db = settings.cockroach_mcp_database
    org = _sql_literal(org_id)

    recurring = await _select(
        client,
        db,
        f"SELECT question_summary, COUNT(*) AS occurrences "
        f"FROM {db}.public.support_threads "
        f"WHERE org_id = {org} AND created_at >= now() - INTERVAL '30 days' "
        f"GROUP BY question_summary ORDER BY occurrences DESC LIMIT 10",
    )

    resolved = await _select(
        client,
        db,
        f"SELECT COUNT(*) AS thread_count FROM {db}.public.support_threads "
        f"WHERE org_id = {org} AND status = 'resolved' "
        f"AND created_at >= now() - INTERVAL '30 days'",
    )
    resolved_count = int(resolved[0]["thread_count"]) if resolved else 0

    return {"recurring_questions": recurring, "resolved_thread_count": resolved_count}
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (21 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add UC-3 recurrence_signal helper"
```

---

## Task 9: UC-5 helper — `operational_context(org_id)`

**Files:**
- Modify: `agent/src/integrations/cockroach_mcp.py`
- Test: `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/integrations/test_cockroach_mcp.py`:

```python
@pytest.mark.asyncio
async def test_operational_context_workflow_counts_and_failed_runs():
    from src.integrations.cockroach_mcp import operational_context

    client = SimpleNamespace(
        call_tool=AsyncMock(
            side_effect=[
                _ROW('{"rows": [{"current_node": "review", "status": "completed", "count": 3}]}'),
                _ROW('{"rows": [{"failed_runs": 1}]}'),
            ]
        )
    )
    with (
        patch(
            "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
            new_callable=AsyncMock,
            return_value=client,
        ),
        patch("src.integrations.cockroach_mcp.settings", _fake_settings()),
    ):
        result = await operational_context("org-1")

    assert result is not None
    payload = json.loads(result)
    assert payload["workflows"][0]["count"] == 3
    assert payload["failed_runs"] == 1


@pytest.mark.asyncio
async def test_operational_context_none_when_unconfigured():
    from src.integrations.cockroach_mcp import operational_context

    with patch(
        "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
        new_callable=AsyncMock,
        return_value=None,
    ):
        assert await operational_context("org-1") is None
```

Note: `import json` is needed at the top of the test file (add `import json` alongside the existing imports).

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — `operational_context` not defined.

- [ ] **Step 3: Implement `operational_context`**

Append to `agent/src/integrations/cockroach_mcp.py`:

```python
async def operational_context(org_id: str) -> str | None:
    """UC-5: workflow status counts + failed-runs count (7-day window) as a JSON string.

    Returns None when MCP is unavailable. Corrects spec §4: the persisted
    AgentTrace payload has no 'verification' key, so failed runs come from the
    agent_workflows.status CHECK column ('failed').
    """
    client = await get_cockroach_mcp_tools()
    if client is None:
        return None

    db = settings.cockroach_mcp_database
    org = _sql_literal(org_id)

    workflows = await _select(
        client,
        db,
        f"SELECT current_node, status, COUNT(*) AS count "
        f"FROM {db}.public.agent_workflows "
        f"WHERE org_id = {org} AND created_at >= now() - INTERVAL '7 days' "
        f"GROUP BY current_node, status ORDER BY count DESC LIMIT 25",
    )

    failed = await _select(
        client,
        db,
        f"SELECT COUNT(*) AS failed_runs FROM {db}.public.agent_workflows "
        f"WHERE org_id = {org} AND status = 'failed' "
        f"AND created_at >= now() - INTERVAL '7 days'",
    )
    failed_runs = int(failed[0]["failed_runs"]) if failed else 0

    return json.dumps({"workflows": workflows, "failed_runs": failed_runs})
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (23 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add UC-5 operational_context helper"
```

---

## Task 10: UC-8 helper — `verified_resolutions(org_id, question)`

**Files:**
- Modify: `agent/src/integrations/cockroach_mcp.py`
- Test: `agent/tests/integrations/test_cockroach_mcp.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/integrations/test_cockroach_mcp.py`:

```python
@pytest.mark.asyncio
async def test_verified_resolutions_lookup():
    from src.integrations.cockroach_mcp import verified_resolutions

    client = SimpleNamespace(
        call_tool=AsyncMock(
            return_value=_ROW(
                '{"rows": [{"question_summary": "how to deploy", '
                '"resolution": "use CDK", "resolved_at": "2026-08-01"}]}'
            )
        )
    )
    with (
        patch(
            "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
            new_callable=AsyncMock,
            return_value=client,
        ),
        patch("src.integrations.cockroach_mcp.settings", _fake_settings()),
    ):
        result = await verified_resolutions("org-1", "how to deploy")

    assert result == [
        {"question_summary": "how to deploy", "resolution": "use CDK", "resolved_at": "2026-08-01"}
    ]
    query = client.call_tool.await_args.args[1]["query"]
    assert "%how to deploy%" in query
    assert "ILIKE" in query


@pytest.mark.asyncio
async def test_verified_resolutions_none_when_unconfigured():
    from src.integrations.cockroach_mcp import verified_resolutions

    with patch(
        "src.integrations.cockroach_mcp.get_cockroach_mcp_tools",
        new_callable=AsyncMock,
        return_value=None,
    ):
        assert await verified_resolutions("org-1", "q") is None
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: FAIL — `verified_resolutions` not defined.

- [ ] **Step 3: Implement `verified_resolutions`**

Append to `agent/src/integrations/cockroach_mcp.py`:

```python
async def verified_resolutions(org_id: str, question: str) -> list[dict] | None:
    """UC-8: exact resolved-thread lookup by question_summary ILIKE.

    Returns a list of resolved threads or None when MCP is unavailable.
    """
    client = await get_cockroach_mcp_tools()
    if client is None:
        return None

    db = settings.cockroach_mcp_database
    org = _sql_literal(org_id)
    pattern = _sql_literal(f"%{question}%")

    return await _select(
        client,
        db,
        f"SELECT question_summary, resolution, resolved_at "
        f"FROM {db}.public.support_threads "
        f"WHERE org_id = {org} AND status = 'resolved' "
        f"AND question_summary ILIKE {pattern} "
        f"ORDER BY resolved_at DESC LIMIT 5",
    )
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/integrations/test_cockroach_mcp.py -q`
Expected: PASS (25 passed).

- [ ] **Step 5: Commit**

```bash
git add src/integrations/cockroach_mcp.py tests/integrations/test_cockroach_mcp.py
git commit -m "feat(integrations): add UC-8 verified_resolutions helper"
```

---

## Task 11: Wire UC-1 into the review node

**Files:**
- Modify: `agent/src/agents/nodes/review.py` (module import + evidence application)
- Test: `agent/tests/test_review_node.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/test_review_node.py`:

```python
@pytest.mark.asyncio
async def test_ai_review_node_applies_memory_evidence():
    state = {
        "org_id": "org-1",
        "question": "How to deploy?",
        "draft_content": "# Deploy",
        "knowledge_package": {"summary": "s", "sources": []},
        "doc_id": "doc-1",
    }

    captured: dict[str, str] = {}

    async def fake_grade(
        content, rubric, system_prompt="", max_iterations=None, evidence=""
    ):
        captured["evidence"] = evidence
        return {
            "status": "needs_revision",
            "evaluations": [
                {
                    "result": "needs_revision",
                    "explanation": "needs work",
                    "criteria": [
                        {
                            "name": "Completeness",
                            "passed": False,
                            "gap": "missing step",
                            "needs_research": False,
                        }
                    ],
                    "iteration": 1,
                    "grading_run_id": "rubric-1",
                }
            ],
            "final_content": "# Deploy",
        }

    with (
        patch("src.agents.nodes.review.call_llm", new_callable=AsyncMock) as mock_call,
        patch("src.agents.middleware.rubric.grade_with_rubric", fake_grade),
        patch(
            "src.agents.middleware.rubric.get_active_rubric",
            new_callable=AsyncMock,
        ) as mock_rubric,
        patch(
            "src.agents.verification.run_verification_pipeline",
            new_callable=AsyncMock,
        ) as mock_verify,
        patch("src.agents.nodes.review.execute", new_callable=AsyncMock),
        patch(
            "src.agents.nodes.review.review_evidence",
            new_callable=AsyncMock,
            return_value={
                "memory_evidence": "Prior resolved thread: use CDK",
                "issues": ["Documentation for this title is already published."],
                "confidence_delta": -0.1,
            },
        ) as mock_evidence,
    ):
        mock_call.return_value = (
            '{"confidence": 0.5, "issues": [], "suggestions": [], "passed": false}'
        )
        mock_rubric.return_value = "## rubric"
        mock_verify.return_value = _FakeVerificationResult()

        from src.agents.nodes.review import ai_review_node_hybrid

        result = await ai_review_node_hybrid(state)

    mock_evidence.assert_awaited_once_with(state)
    assert "use CDK" in captured["evidence"]
    combined = json.loads(result["review_feedback"])
    assert combined["memory_evidence"] == "Prior resolved thread: use CDK"
    assert any("already published" in i for i in result["review_result"]["issues"])
    assert result["confidence_score"] >= 0.0


@pytest.mark.asyncio
async def test_ai_review_node_memory_evidence_empty_when_unconfigured():
    state = {
        "org_id": "org-1",
        "question": "How to deploy?",
        "draft_content": "# Deploy",
        "knowledge_package": {"summary": "s", "sources": []},
        "doc_id": "doc-1",
    }

    async def fake_grade(
        content, rubric, system_prompt="", max_iterations=None, evidence=""
    ):
        return {
            "status": "satisfied",
            "evaluations": [
                {
                    "result": "satisfied",
                    "explanation": "ok",
                    "criteria": [
                        {
                            "name": "Completeness",
                            "passed": True,
                            "gap": None,
                            "needs_research": False,
                        }
                    ],
                    "iteration": 1,
                    "grading_run_id": "rubric-1",
                }
            ],
            "final_content": "# Deploy",
        }

    with (
        patch("src.agents.nodes.review.call_llm", new_callable=AsyncMock) as mock_call,
        patch("src.agents.middleware.rubric.grade_with_rubric", fake_grade),
        patch(
            "src.agents.middleware.rubric.get_active_rubric",
            new_callable=AsyncMock,
        ) as mock_rubric,
        patch(
            "src.agents.verification.run_verification_pipeline",
            new_callable=AsyncMock,
        ) as mock_verify,
        patch("src.agents.nodes.review.execute", new_callable=AsyncMock),
        patch(
            "src.agents.nodes.review.review_evidence",
            new_callable=AsyncMock,
            return_value={"memory_evidence": "", "issues": [], "confidence_delta": 0.0},
        ),
    ):
        mock_call.return_value = (
            '{"confidence": 0.5, "issues": [], "suggestions": [], "passed": false}'
        )
        mock_rubric.return_value = "## rubric"
        mock_verify.return_value = _FakeVerificationResult()

        from src.agents.nodes.review import ai_review_node_hybrid

        result = await ai_review_node_hybrid(state)

    assert json.loads(result["review_feedback"])["memory_evidence"] == ""
```

Note: `tests/test_review_node.py` does not import `json` yet — add `import json` to the existing imports at the top of the file in this task.

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/test_review_node.py -q`
Expected: FAIL — `review_evidence` is not imported in `src.agents.nodes.review` (or no `memory_evidence` key in feedback).

- [ ] **Step 3: Implement the wiring**

In `agent/src/agents/nodes/review.py`:

1. Add the module-level import after line 9 (`from src.integrations.llm import call_llm, stage_llm_kwargs`):

```python
from src.integrations.cockroach_mcp import review_evidence
```

2. Fetch the MCP evidence before grading, after the review-parse block (after line 122, `review = json.loads(...)` / fallback) and before line 124 (`# Grade with rubric`):

```python
    # CockroachDB Cloud MCP evidence (UC-1): memory evidence + issues + confidence delta
    evidence = await review_evidence(state)
```

3. Feed the memory evidence into the grader — change the `grade_with_rubric(...)` call (lines 126-130) so `evidence=` combines the knowledge-package evidence with the MCP memory evidence:

```python
    base_evidence = _build_evidence(state)
    if evidence["memory_evidence"]:
        base_evidence = (
            f"{base_evidence}\n{evidence['memory_evidence']}"
            if base_evidence
            else evidence["memory_evidence"]
        )
    rubric_result = await grade_with_rubric(
        content=draft_content,
        rubric=rubric,
        evidence=base_evidence,
    )
```

4. Apply the issues and confidence delta after `confidence` is computed (after line 155, `extract_confidence_from_rubric_result(...)` block) and before `feedback = review.get("issues", [])`:

```python
    if evidence["issues"]:
        review.setdefault("issues", []).extend(evidence["issues"])
    confidence = max(0.0, confidence + evidence["confidence_delta"])
```

5. Add `"memory_evidence"` to the `combined_feedback` dict (lines 164-168):

```python
    combined_feedback = {
        "rubric_feedback": feedback,
        "verification_feedback": verification_feedback,
        "deterministic_issues": verification_result.to_dict(),
        "memory_evidence": evidence["memory_evidence"],
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/test_review_node.py -q`
Expected: PASS (all review node tests, including the two new ones).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/review.py tests/test_review_node.py
git commit -m "feat(review): wire CockroachDB MCP evidence into review node (UC-1)"
```

---

## Task 12: Wire UC-2 + UC-8 into the memory retrieval node

**Files:**
- Modify: `agent/src/agents/nodes/memory.py` (module imports + calls)
- Test: `agent/tests/agents/nodes/test_memory_node.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/agents/nodes/test_memory_node.py`:

```python
@pytest.mark.asyncio
async def test_memory_retrieve_appends_schema_context_and_verified_resolutions():
    from src.agents.nodes.memory import memory_retrieve_node

    hybrid = [
        {"id": "1", "content_type": "documentation", "content_id": "doc-1",
         "content_text": "a", "metadata": {}, "similarity": 0.9},
    ]
    schema = [{"table": "support_threads", "indexes": [], "constraints": []}]
    verified = [{"question_summary": "q", "resolution": "r"}]

    with patch(
        "src.agents.nodes.memory.hybrid_search", new_callable=AsyncMock, return_value=hybrid
    ), patch(
        "src.agents.nodes.memory.search_threads", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.search_memory", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.get_reviewer_memory", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.schema_context", new_callable=AsyncMock, return_value=schema
    ) as mock_schema, patch(
        "src.agents.nodes.memory.verified_resolutions",
        new_callable=AsyncMock,
        return_value=verified,
    ) as mock_verified:
        result = await memory_retrieve_node({"org_id": "org-1", "question": "how to deploy"})

    assert result["semantic_context"] == hybrid + schema
    assert result["verified_resolutions"] == verified
    mock_schema.assert_awaited_once()
    mock_verified.assert_awaited_once_with("org-1", "how to deploy")


@pytest.mark.asyncio
async def test_memory_retrieve_falls_back_when_mcp_unavailable():
    from src.agents.nodes.memory import memory_retrieve_node

    hybrid = [
        {"id": "1", "content_type": "documentation", "content_id": "doc-1",
         "content_text": "a", "metadata": {}, "similarity": 0.9},
    ]

    with patch(
        "src.agents.nodes.memory.hybrid_search", new_callable=AsyncMock, return_value=hybrid
    ), patch(
        "src.agents.nodes.memory.search_threads", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.search_memory", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.get_reviewer_memory", new_callable=AsyncMock, return_value=[]
    ), patch(
        "src.agents.nodes.memory.schema_context", new_callable=AsyncMock, return_value=None
    ), patch(
        "src.agents.nodes.memory.verified_resolutions", new_callable=AsyncMock, return_value=None
    ):
        result = await memory_retrieve_node({"org_id": "org-1", "question": "how to deploy"})

    assert result["semantic_context"] == hybrid
    assert result["verified_resolutions"] == []
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_memory_node.py -q`
Expected: FAIL — `src.agents.nodes.memory` has no attribute `schema_context` / `verified_resolutions`.

- [ ] **Step 3: Implement the wiring**

In `agent/src/agents/nodes/memory.py`:

1. Add the module import after line 11 (`from src.memory.vector_store import hybrid_search`):

```python
from src.integrations.cockroach_mcp import schema_context, verified_resolutions
```

2. Insert after `existing_docs = [r for r in semantic_results if r["content_type"] == "documentation"]` (line 43) and before the `logger.info`:

```python
    # CockroachDB Cloud MCP context (UC-2 + UC-8)
    schema = await schema_context()
    verified = await verified_resolutions(org_id, question)
    semantic_context = semantic_results
    if schema:
        semantic_context = semantic_results + schema
```

3. Update the return dict (lines 54-58):

```python
    return {
        "similar_threads": [dict(r) for r in episodic_results],
        "existing_docs": existing_docs,
        "reviewer_feedback_history": [dict(r) for r in reviewer_results],
        "semantic_context": semantic_context,
        "verified_resolutions": verified or [],
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_memory_node.py -q`
Expected: PASS (all memory node tests, including the two new ones).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/memory.py tests/agents/nodes/test_memory_node.py
git commit -m "feat(memory): wire CockroachDB MCP schema + verified resolutions (UC-2, UC-8)"
```

---

## Task 13: Wire UC-3 into the ingest node

**Files:**
- Modify: `agent/src/agents/nodes/ingest.py` (module import + call)
- Test: create `agent/tests/agents/nodes/test_ingest.py`

- [ ] **Step 1: Write the failing tests**

```python
# agent/tests/agents/nodes/test_ingest.py
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_ingest_stores_recurrence_signal():
    from src.agents.nodes.ingest import ingest_node_hybrid

    state = {
        "org_id": "org-1",
        "source": "cli",
        "channel_id": "c",
        "thread_id": "t",
        "question": "how to deploy",
    }

    with (
        patch(
            "src.agents.nodes.ingest.create_thread", new_callable=AsyncMock, return_value="st-1"
        ),
        patch("src.agents.nodes.ingest.store_audit_log", new_callable=AsyncMock),
        patch(
            "src.agents.nodes.ingest._classify_complexity",
            new_callable=AsyncMock,
            return_value="moderate",
        ),
        patch(
            "src.agents.nodes.ingest.recurrence_signal",
            new_callable=AsyncMock,
            return_value={
                "recurring_questions": [{"question_summary": "q", "occurrences": 2}],
                "resolved_thread_count": 3,
            },
        ) as mock_recurrence,
    ):
        result = await ingest_node_hybrid(state)

    mock_recurrence.assert_awaited_once_with("org-1", "how to deploy")
    assert result["recurrence_signal"] == {
        "recurring_questions": [{"question_summary": "q", "occurrences": 2}],
        "resolved_thread_count": 3,
    }
    assert result["schema_context"] == []
    assert result["verified_resolutions"] == []


@pytest.mark.asyncio
async def test_ingest_recurrence_signal_defaults_when_unconfigured():
    from src.agents.nodes.ingest import ingest_node_hybrid

    state = {
        "org_id": "org-1",
        "source": "cli",
        "channel_id": "c",
        "thread_id": "t",
        "question": "how to deploy",
    }

    with (
        patch(
            "src.agents.nodes.ingest.create_thread", new_callable=AsyncMock, return_value="st-1"
        ),
        patch("src.agents.nodes.ingest.store_audit_log", new_callable=AsyncMock),
        patch(
            "src.agents.nodes.ingest._classify_complexity",
            new_callable=AsyncMock,
            return_value="simple",
        ),
        patch(
            "src.agents.nodes.ingest.recurrence_signal",
            new_callable=AsyncMock,
            return_value={},
        ),
    ):
        result = await ingest_node_hybrid(state)

    assert result["recurrence_signal"] == {}
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_ingest.py -q`
Expected: FAIL — `src.agents.nodes.ingest` has no attribute `recurrence_signal`.

- [ ] **Step 3: Implement the wiring**

In `agent/src/agents/nodes/ingest.py`:

1. Add the module import after line 5 (`from src.agents.planners.investigation import _classify_complexity`):

```python
from src.integrations.cockroach_mcp import recurrence_signal
```

2. Insert after `research_skill = get_skill_for_question(question, "research")` (line 53):

```python
    # CockroachDB Cloud MCP recurrence analytics (UC-3)
    recurrence = await recurrence_signal(org_id, question)
```

3. Add the return key (the return dict already gains `"recurrence_signal": recurrence or {},` — the empty defaults for `schema_context` / `verified_resolutions` were added in Task 3):

```python
        "recurrence_signal": recurrence or {},
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_ingest.py -q`
Expected: PASS (2 passed).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/ingest.py tests/agents/nodes/test_ingest.py
git commit -m "feat(ingest): wire CockroachDB MCP recurrence signal (UC-3)"
```

---

## Task 14: Wire UC-5 into the reflect node

**Files:**
- Modify: `agent/src/agents/nodes/reflect.py` (module import + prompt append)
- Test: `agent/tests/agents/nodes/test_reflect.py`

- [ ] **Step 1: Write the failing tests**

Append to `agent/tests/agents/nodes/test_reflect.py`:

```python
@pytest.mark.asyncio
async def test_reflect_appends_operational_context_when_available():
    from src.agents.nodes.reflect import reflect_node

    state = {
        "org_id": "org-1",
        "episode_id": "ep-1",
        "question": "how to deploy",
        "confidence_score": 0.9,
        "published_urls": [{"platform": "draftly"}],
        "human_feedback": "",
    }

    parsed = type("R", (), {"lesson": "Deploy via CLI", "confidence": 0.8, "tags": ["deploy"]})()
    with patch(
        "src.agents.nodes.reflect.operational_context",
        new_callable=AsyncMock,
        return_value='{"workflows": [], "failed_runs": 1}',
    ) as mock_ops, patch(
        "src.agents.nodes.reflect.call_llm_structured",
        new_callable=AsyncMock,
        return_value=(parsed, ""),
    ) as mock_llm, patch(
        "src.agents.nodes.reflect.store_reflection",
        new_callable=AsyncMock,
        return_value="ref-1",
    ), patch(
        "src.agents.nodes.reflect.link_episode_reflection", new_callable=AsyncMock
    ):
        await reflect_node(state)

    mock_ops.assert_awaited_once_with("org-1")
    prompt = mock_llm.await_args.args[0]
    assert "Operational context" in prompt
    assert "failed_runs" in prompt


@pytest.mark.asyncio
async def test_reflect_skips_operational_context_when_unavailable():
    from src.agents.nodes.reflect import reflect_node

    state = {
        "org_id": "org-1",
        "episode_id": "ep-1",
        "question": "how to deploy",
        "confidence_score": 0.9,
        "published_urls": [{"platform": "draftly"}],
        "human_feedback": "",
    }

    parsed = type("R", (), {"lesson": "Deploy via CLI", "confidence": 0.8, "tags": []})()
    with patch(
        "src.agents.nodes.reflect.operational_context",
        new_callable=AsyncMock,
        return_value=None,
    ), patch(
        "src.agents.nodes.reflect.call_llm_structured",
        new_callable=AsyncMock,
        return_value=(parsed, ""),
    ) as mock_llm, patch(
        "src.agents.nodes.reflect.store_reflection",
        new_callable=AsyncMock,
        return_value="ref-1",
    ), patch(
        "src.agents.nodes.reflect.link_episode_reflection", new_callable=AsyncMock
    ):
        await reflect_node(state)

    prompt = mock_llm.await_args.args[0]
    assert "Operational context" not in prompt
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_reflect.py -q`
Expected: FAIL — `src.agents.nodes.reflect` has no attribute `operational_context`.

- [ ] **Step 3: Implement the wiring**

In `agent/src/agents/nodes/reflect.py`:

1. Add the module import after line 10 (`from src.memory.reflections import link_episode_reflection, store_reflection`):

```python
from src.integrations.cockroach_mcp import operational_context
```

2. Insert after `outcome = "published" if state.get("published_urls") else "rejected"` (line 33) and before the `prompt = (...)` assignment:

```python
    # CockroachDB Cloud MCP operational context (UC-5)
    ops = await operational_context(org_id)
```

3. After the `prompt = (...)` string (lines 34-40), append the context when non-empty:

```python
    if ops:
        prompt += f"\n\nOperational context:\n{ops}\n"
```

- [ ] **Step 4: Run tests to verify they pass**

Run (in `agent/`): `uv run pytest tests/agents/nodes/test_reflect.py -q`
Expected: PASS (all reflect node tests, including the two new ones).

- [ ] **Step 5: Commit**

```bash
git add src/agents/nodes/reflect.py tests/agents/nodes/test_reflect.py
git commit -m "feat(reflect): wire CockroachDB MCP operational context (UC-5)"
```

---

## Task 15: Full suite + lint + commit

**Files:** none (verification only).

- [ ] **Step 1: Run the full backend suite**

Run (in `agent/`): `uv run pytest -q`
Expected: all tests pass (baseline count + ~30 new). Fix any regressions before proceeding.

- [ ] **Step 2: Run ruff on touched files**

Run (in `agent/`):
```bash
uv run ruff check src/integrations/cockroach_mcp.py src/config.py src/agents/state.py src/agents/nodes/review.py src/agents/nodes/memory.py src/agents/nodes/ingest.py src/agents/nodes/reflect.py tests/integrations/test_cockroach_mcp.py tests/test_config.py tests/agents/nodes/test_ingest.py tests/test_review_node.py tests/agents/nodes/test_memory_node.py tests/agents/nodes/test_reflect.py
```
Expected: no violations. Note: the `_ROW = lambda` helper in the test file may trigger E731; if so, replace it with a `def _row(text): ...` function.

- [ ] **Step 3: Commit any lint fixes**

```bash
git add -A
git commit -m "chore: ruff fixes for CockroachDB MCP wiring"
```

- [ ] **Step 4: Update docs (fix pre-existing drift)**

Update the two pre-existing docs so they no longer describe the MCP integration as unimplemented:

1. `context/MEMORY.md` (line 352) — change the status note that marks the CockroachDB Cloud MCP Server integration as "aspirational / planned" to `Implemented (2026-08-09): read-only agent-runtime use cases UC-1/2/3/5/8 via the Managed MCP Server; see docs/superpowers/specs/2026-08-09-cockroachdb-cloud-mcp-server.md`.
2. `context/FEATURES.md` (line 272) — flip the CockroachDB MCP Server row's status from "Not Implemented" to "Implemented", with a one-line note on the wired use cases (UC-1 evidence-backed review, UC-2 schema discovery, UC-3 recurrence analytics, UC-5 operational introspection, UC-8 verified knowledge responses).

Commit as a separate commit so the docs change is reviewable on its own:

```bash
git add context/MEMORY.md context/FEATURES.md
git commit -m "docs: mark CockroachDB Cloud MCP Server as implemented"
```

- [ ] **Step 5: Manual smoke test (requires the user's Cloud MCP connection env vars)**

1. Ensure `COCKROACH_CLOUD_API_KEY` and `COCKROACH_CLOUD_CLUSTER_ID` are set in `agent/.env`.
2. Run a CLI/API run (e.g. the CLI draftly flow) and watch logs for `cockroach_mcp_connected` (with a read-only tool list) and `cockroach_mcp_select` lines.
3. Confirm the review node's `review_feedback` includes a non-empty `memory_evidence` with real rows.
4. Confirm every node still completes when the API key / cluster id are removed (fallback contract).

---

## Self-review notes

- **Spec coverage:** config (§3) → Task 2; state (§3) → Task 3; module + client + whitelist + factory (§2, §3) → Task 4; internal helpers (§3) → Task 5; UC-1 (§3/§4) helper + review wiring → Tasks 6, 11; UC-2 helper + memory wiring → Tasks 7, 12; UC-3 helper + ingest wiring → Tasks 8, 13; UC-5 helper + reflect wiring → Tasks 9, 14; UC-8 helper + memory wiring → Tasks 10, 12; observability (§3) → `cockroach_mcp_select` / connect logs; fallback contract (§3) → every helper returns a safe default on `None`; verification (§5) → Tasks 1, 15. UC-4 whitelisted in Task 4, not wired. Non-goals honored (no writes via MCP, no explain wiring, no UC-6/7).
- **Known spec deviation:** UC-5 failed-runs query uses `agent_workflows.status = 'failed'` because the spec's `trace_data->'verification'->>'status'` path does not exist in the persisted `AgentTrace` payload.
