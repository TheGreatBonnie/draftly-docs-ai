from __future__ import annotations

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field


class PublicationStatus(StrEnum):
    QUEUED = "queued"
    PR_OPENED = "pr_opened"
    MERGED = "merged"
    FAILED = "failed"


class DocumentationPublication(BaseModel):
    """How a reviewed change reaches the docs repository."""

    review_id: str
    target_repo: str
    decision: Literal["publish", "draft", "skip"]
    pr_number: int | None = None
    url: str = ""
    status: PublicationStatus = PublicationStatus.QUEUED
    notes: list[str] = Field(default_factory=list)
