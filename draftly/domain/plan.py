from __future__ import annotations

from pydantic import BaseModel, Field


class DocumentationPlan(BaseModel):
    """Work items to reconcile documentation with a change."""

    event_id: str
    tasks: list[str] = Field(default_factory=list)
    affected_pages: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
    strategy: str = "patch"
