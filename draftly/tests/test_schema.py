from infrastructure.cockroachdb.migrate import apply_schema
from memory.cockroachdb import close_pool, fetch_val, get_pool

EXPECTED_TABLES = {
    "organizations", "support_threads", "documentation", "embeddings",
    "review_sessions", "agent_workflows", "agent_memory", "agent_memory_versions",
    "audit_logs", "reviewers", "github_installations", "clerk_users",
    "user_organizations", "slack_installations", "slack_conversations",
    "episodes", "reflections", "memory_links", "evaluation_results",
    "agent_trace_nodes", "discord_workflows", "agent_traces",
    "documentation_events", "drift_records", "evaluation_runs",
    "evaluation_failures", "scheduled_jobs",
    "github_workflows", "slack_workflows", "user_preferences",
}


async def test_apply_schema_creates_all_tables() -> None:
    await get_pool()
    try:
        await apply_schema()
        await apply_schema()
        count = await fetch_val(
            """
            SELECT COUNT(DISTINCT table_name)
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_name = ANY($1::STRING[])
            """,
            list(EXPECTED_TABLES),
        )
        assert count is not None
        assert int(count) == len(EXPECTED_TABLES)
    finally:
        await close_pool()
