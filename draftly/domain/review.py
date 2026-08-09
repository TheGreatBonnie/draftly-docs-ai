from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel


class ReviewDecision(StrEnum):
    APPROVE = "approve"
    REVISE = "revise"
    REJECT = "reject"


class DocumentationReview(BaseModel):
    """Human/agent decision on an evaluation."""

    evaluation_id: str
    decision: ReviewDecision
    feedback: str = ""
