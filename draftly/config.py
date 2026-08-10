from __future__ import annotations

from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # CockroachDB
    cockroachdb_url: str = "postgresql://root@localhost:26257/defaultdb?sslmode=disable"

    # LLM providers (embedding used by vector memory; chat providers land in SP3+)
    requesty_api_key: str = ""
    requesty_base_url: str = "https://api.requesty.ai/v1"
    llm_model: str = "tensorx/deepseek-v4-flash"
    embedding_model: str = "azure/openai/text-embedding-3-large@francecentral"
    nvidia_api_key: SecretStr = SecretStr("")

    # Slack / Discord / GitHub (integration handlers land in SP4)
    slack_bot_token: SecretStr = SecretStr("")
    slack_signing_secret: SecretStr = SecretStr("")
    slack_app_token: SecretStr = SecretStr("")
    discord_bot_token: SecretStr = SecretStr("")
    discord_public_key: SecretStr = SecretStr("")
    github_token: SecretStr = SecretStr("")
    github_webhook_secret: SecretStr = SecretStr("")
    github_app_id: str = ""
    github_private_key_path: str = "./private-key.pem"
    github_app_slug: str = ""

    # Clerk (auth)
    clerk_publishable_key: str = ""
    clerk_secret_key: SecretStr = SecretStr("")
    clerk_signing_secret: SecretStr = SecretStr("")

    # Security
    secret_key: str = "change-me-in-production"

    # App
    app_url: str = "http://localhost:5173"
    review_dashboard_url: str = "http://localhost:5173"
    uvicorn_host: str = "0.0.0.0"
    uvicorn_port: int = 8000
    environment: Literal["development", "staging", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    # Memory consolidation
    consolidation_enabled: bool = False
    consolidation_interval_hours: int = 6
    consolidation_batch_size: int = 20

    # Placeholders for SP3+/SP6 (declared, not yet consumed)
    scheduler_enabled: bool = False
    evaluation_thresholds: dict[str, float] = {}

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


settings = Settings()
