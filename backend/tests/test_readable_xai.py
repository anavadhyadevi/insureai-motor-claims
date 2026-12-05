import ast
from pathlib import Path
from types import SimpleNamespace

from backend.models import Claim, CoverageResult, FraudResult, Policy, Recommendation, User
from backend.services.privacy import claimant_safe_reason, claimant_timeline
from backend.services.fraud import build_claim_features
from backend.services.readable_xai import (
    AUDIT_TIMELINE_TEMPLATES, build_investigator_checklist, format_audit_event,
)


def test_every_written_audit_action_has_a_timeline_template_and_unknown_is_neutral():
    root = Path(__file__).resolve().parents[1]
    written_actions = set()
    for source in (root / "routers").glob("*.py"):
        tree = ast.parse(source.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Name) or node.func.id != "record":
                continue
            if len(node.args) >= 5 and isinstance(node.args[4], ast.Constant) and isinstance(node.args[4].value, str):
                written_actions.add(node.args[4].value)
    assert written_actions
    assert written_actions <= AUDIT_TIMELINE_TEMPLATES.keys()
    assert format_audit_event({"action": "future_action", "details": {"secret": "ignored"}}) == "The claim record was updated."


def test_claimant_serialization_suppresses_internal_reason_words():
    events = claimant_timeline([
        {"action": "human_decision", "details": {"reason": "duplicate risk suspicious fraud"}, "logged_at": "today"},
        {"action": "photo_duplicate_check", "details": {"matches": [1]}, "logged_at": "today"},
    ])
    output = str({"reason": claimant_safe_reason("Fraud risk duplicate suspicious"), "timeline": events}).casefold()
    assert all(term not in output for term in ("fraud", "risk", "duplicate", "suspicious"))


def test_counterfactual_checklist_does_not_change_any_database_row(db_session):
    user = User(name="Claimant", email="readable@example.test", password_hash="x")
    db_session.add(user)
    db_session.flush()
    policy = Policy(user_id=user.user_id, insurer="Test", policy_number="READABLE-1", vehicle_number="KA01AA0001",
                    sum_insured=500000, deductible=1000, vehicle_registration_year=2021,
                    valid_from=__import__("datetime").date(2024, 1, 1), valid_to=__import__("datetime").date(2027, 1, 1))
    db_session.add(policy)
    db_session.flush()
    claim = Claim(policy_id=policy.policy_id, incident_date=__import__("datetime").date(2025, 1, 1),
                  incident_description="Test incident", claimed_amount=10000, status="Under review")
    db_session.add(claim)
    db_session.flush()
    fraud = FraudResult(claim_id=claim.claim_id, fraud_score=0.1, duplicate_flag=False, inconsistencies=[])
    coverage = CoverageResult(claim_id=claim.claim_id, explanation="Stored coverage result", coverage_status="uncertain")
    recommendation = Recommendation(claim_id=claim.claim_id, route="request_documents", reasoning="Stored route", evidence=[], confidence=1)
    db_session.add_all([fraud, coverage, recommendation])
    db_session.commit()
    before = {
        "claim": (claim.status, claim.incident_description, claim.claimed_amount),
        "policy": (policy.policy_number, policy.deductible, policy.sum_insured),
        "fraud": (fraud.fraud_score, fraud.duplicate_flag, list(fraud.inconsistencies)),
        "coverage": (coverage.coverage_status, coverage.explanation),
        "recommendation": (recommendation.route, recommendation.reasoning, list(recommendation.evidence)),
        "counts": (db_session.query(Claim).count(), db_session.query(FraudResult).count(),
                   db_session.query(Recommendation).count()),
    }

    checklist = build_investigator_checklist(claim, [], [], fraud, coverage, recommendation)
    provided_input_count = int(build_claim_features(claim).notna().sum(axis=1).iloc[0])
    assert checklist["fraud_signal"]["caption"] == (
        f"Proxy model trained on US data, using about {provided_input_count} of 29 inputs. "
        "Information only; it does not decide the claim."
    )
    db_session.expire_all()
    assert checklist["what_would_change"]
    assert (claim.status, claim.incident_description, claim.claimed_amount) == before["claim"]
    assert (policy.policy_number, policy.deductible, policy.sum_insured) == before["policy"]
    assert (fraud.fraud_score, fraud.duplicate_flag, list(fraud.inconsistencies)) == before["fraud"]
    assert (coverage.coverage_status, coverage.explanation) == before["coverage"]
    assert (recommendation.route, recommendation.reasoning, list(recommendation.evidence)) == before["recommendation"]
    assert (db_session.query(Claim).count(), db_session.query(FraudResult).count(),
            db_session.query(Recommendation).count()) == before["counts"]
    assert not db_session.new and not db_session.dirty and not db_session.deleted
