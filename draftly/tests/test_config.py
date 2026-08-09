import pytest

from config import Settings


def test_defaults() -> None:
    s = Settings()
    assert s.cockroachdb_url.startswith("postgresql://")
    assert s.environment == "development"
    assert s.uvicorn_port == 8000


def test_env_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("UVICORN_PORT", "9999")
    monkeypatch.setenv("ENVIRONMENT", "staging")
    s = Settings()
    assert s.uvicorn_port == 9999
    assert s.environment == "staging"


def test_unknown_env_ignored(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SOME_RANDOM_VAR", "x")
    Settings()
