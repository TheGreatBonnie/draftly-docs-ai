from __future__ import annotations

from pydantic import BaseModel, Field


class DocumentationChange(BaseModel):
    """A concrete documentation edit."""

    event_id: str
    document: str
    body: str = Field(min_length=1)
    rationale: str = ""
    sources: list[str] = Field(default_factory=list)
