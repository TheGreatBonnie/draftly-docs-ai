from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

Severity = Literal["low", "medium", "high", "critical"]


class DocumentationImpact(BaseModel):
    """What changed and which documents are affected."""

    event_id: str
    affected_documents: list[str] = Field(default_factory=list)
    change_summary: str
    severity: Severity = "medium"
    evidence: list[dict[str, Any]] = Field(default_factory=list)
