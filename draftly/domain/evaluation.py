from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

EvaluationStatus = Literal["pending", "running", "passed", "failed"]


class DocumentationEvaluation(BaseModel):
    """Result of measuring a documentation change against a rubric."""

    run_id: str
    metrics: dict[str, float] = Field(default_factory=dict)
    scores: dict[str, float] = Field(default_factory=dict)
    thresholds: dict[str, float] = Field(default_factory=dict)
    failures: list[str] = Field(default_factory=list)
    status: EvaluationStatus = "pending"
