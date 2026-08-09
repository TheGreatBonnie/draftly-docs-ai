import pytest
from pydantic import ValidationError

from domain.change import DocumentationChange
from domain.evaluation import DocumentationEvaluation
from domain.impact import DocumentationImpact
from domain.plan import DocumentationPlan
from domain.publication import DocumentationPublication, PublicationStatus
from domain.review import DocumentationReview, ReviewDecision


def test_impact_roundtrip() -> None:
    i = DocumentationImpact(
        event_id="evt_1",
        affected_documents=["doc_1"],
        change_summary="API endpoint renamed",
        severity="medium",
    )
    assert DocumentationImpact.model_validate(i.model_dump()) == i


def test_plan_roundtrip() -> None:
    p = DocumentationPlan(
        event_id="evt_1",
        tasks=["update reference page"],
        affected_pages=["/api/v1/users"],
    )
    assert p.tasks == ["update reference page"]
    assert DocumentationPlan.model_validate(p.model_dump()) == p


def test_change_requires_body() -> None:
    with pytest.raises(ValidationError):
        DocumentationChange(event_id="evt_1", document="doc_1", body="")


def test_evaluation_defaults() -> None:
    ev = DocumentationEvaluation(run_id="run_1", metrics={"accuracy": 0.9})
    assert ev.status == "pending"
    assert ev.scores == {}


def test_review_decision_enum() -> None:
    r = DocumentationReview(evaluation_id="run_1", decision=ReviewDecision.APPROVE)
    assert r.decision == "approve"


def test_publication_status_enum() -> None:
    p = DocumentationPublication(
        review_id="rev_1", target_repo="acme/docs", decision="publish"
    )
    assert p.status == PublicationStatus.QUEUED
