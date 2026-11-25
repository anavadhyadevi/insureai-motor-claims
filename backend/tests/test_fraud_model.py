from datetime import date, datetime, timezone

import pandas as pd
from sqlalchemy import select

from backend.config import settings
from backend.models import AuditLog, Claim, ClaimDocument, Policy, User
from backend.services.decision import recommend
from backend.services.fraud import build_claim_features, inspect_claim, risk_level


def test_builder_categories_match_model_vocab_and_keeps_rupee_fields_missing():
    # main.py adds the read-only model directory to sys.path at startup.
    import fraud_scoring

    user = User(name="Test", email="feature@example.com", password_hash="x", role="claimant")
    policy = Policy(user_id=1, insurer="I", policy_number="P", vehicle_number="KA01AA1111",
                    sum_insured=100000, deductible=5000, valid_from=date(2026, 1, 25),
                    valid_to=date(2027, 1, 1))
    claim = Claim(policy_id=1, incident_date=date(2026, 2, 17), incident_description="x",
                  claimed_amount=12000, created_at=datetime(2026, 2, 20, tzinfo=timezone.utc))
    claim.policy = policy
    frame = build_claim_features(claim)
    row = frame.iloc[0]

    assert row["Month"] in fraud_scoring.MONTHS
    assert row["MonthClaimed"] in fraud_scoring.MONTHS
    assert row["DayOfWeek"] in fraud_scoring.DAYS
    assert row["DayOfWeekClaimed"] in fraud_scoring.DAYS
    for feature, choices in fraud_scoring.ORDERED.items():
        value = row[feature]
        assert pd_isna(value) or value in choices, (feature, value)
    for feature in fraud_scoring.NOMINAL:
        assert pd_isna(row[feature]), (feature, row[feature])
    for feature in ("Year", "Deductible"):
        assert pd_isna(row[feature])
    assert row["Days_Policy_Accident"] == "15 to 30"
    assert pd_isna(row["Days_Policy_Claim"])
    assert len(frame.columns) == 29


def pd_isna(value):
    return bool(pd.isna(value))


def test_score_bands_follow_configured_boundaries(monkeypatch):
    assert risk_level(settings.fraud_medium_cutoff - 0.0001) == "Low"
    assert risk_level(settings.fraud_medium_cutoff) == "Medium"
    assert risk_level(settings.fraud_high_cutoff - 0.0001) == "Medium"
    assert risk_level(settings.fraud_high_cutoff) == "High"
    assert risk_level(None) is None


def test_decision_routes_medium_and_high_before_missing_documents():
    class Obj:
        def __init__(self, **kwargs):
            self.__dict__.update(kwargs)

    for score in (0.60, 0.7999, 0.80):
        result = recommend(Obj(), [], [], Obj(duplicate_flag=False, fraud_score=score), None)
        assert result["route"] == "human_review"


def test_inspect_claim_records_not_run_when_loader_fails(db_session, monkeypatch):
    user = User(name="Test", email="failed@example.com", password_hash="x", role="claimant")
    db_session.add(user); db_session.flush()
    policy = Policy(user_id=user.user_id, insurer="I", policy_number="FAIL", vehicle_number="KA01AA1111",
                    sum_insured=100000, deductible=5000, valid_from=date(2026, 1, 1), valid_to=date(2027, 1, 1))
    db_session.add(policy); db_session.flush()
    claim = Claim(policy_id=policy.policy_id, incident_date=date(2026, 2, 17), incident_description="x",
                  claimed_amount=12000)
    db_session.add(claim); db_session.flush()

    def fail_load():
        raise ImportError("dependency unavailable")

    monkeypatch.setattr("backend.services.fraud.load_scorer", fail_load)
    result = inspect_claim(db_session, claim)
    assert result.fraud_score is None
    assert result.model_version == "not-run:ImportError"


def test_claimant_submit_explanation_timeline_hide_fraud_fields(client, db_session, monkeypatch):
    from test_api import claim as create_claim, headers, policy as create_policy, register

    token = register(client, "privacy@example.com")
    policy_response = create_policy(client, token, "PRIVACY")
    claim_response = create_claim(client, token, policy_response["policy_id"])
    claim_id = claim_response["claim_id"]
    submitted = client.post(f"/api/claims/{claim_id}/submit", headers=headers(token))
    assert submitted.status_code == 200
    assert set(submitted.json()) >= {"claim_id", "route", "reasoning", "evidence", "module_notes"}
    assert "confidence" not in submitted.json()
    explanation = client.get(f"/api/claims/{claim_id}/explanation", headers=headers(token))
    timeline = client.get(f"/api/claims/{claim_id}/timeline", headers=headers(token))
    claim_list = client.get("/api/claims", headers=headers(token))
    claim_detail = client.get(f"/api/claims/{claim_id}", headers=headers(token))
    notifications = client.get("/api/notifications", headers=headers(token))
    assert explanation.status_code == timeline.status_code == claim_list.status_code == 200
    assert claim_detail.status_code == notifications.status_code == 200
    combined = str([submitted.json(), explanation.json(), timeline.json(), claim_list.json(),
                    claim_detail.json(), notifications.json()]).casefold()
    assert "fraud_score" not in combined
    assert "risk_level" not in combined
    assert "duplicate_flag" not in combined
    assert "duplicate_of" not in combined
    assert "document_contents_verified" not in combined
    assert "document contents not verified" not in combined


def test_review_details_are_investigator_only_and_include_score(client, db_session):
    from test_api import claim as create_claim, headers, policy as create_policy, register

    token = register(client, "reviewer@example.com")
    p = create_policy(client, token, "REVIEW")
    c = create_claim(client, token, p["policy_id"])
    submitted = client.post(f"/api/claims/{c['claim_id']}/submit", headers=headers(token))
    assert submitted.status_code == 200
    assert client.get(f"/api/review/{c['claim_id']}/decision", headers=headers(token)).status_code == 403
    assert client.post("/api/fraud/score", headers=headers(token), json={"claim_id": c["claim_id"]}).status_code == 403
    user = db_session.scalar(select(User).where(User.email == "reviewer@example.com"))
    user.role = "investigator"; db_session.commit()
    login = client.post("/api/auth/login", json={"email": "reviewer@example.com", "password": "safe-password-123"}).json()
    reviewer_headers = headers(login["access_token"])
    response = client.get(f"/api/review/{c['claim_id']}/decision", headers=reviewer_headers)
    assert response.status_code == 200
    assert "fraud_score" in response.json()
    assert response.json()["document_contents_verified"] is False
    assert response.json()["document_contents_note"] == "Document contents not verified (extraction not connected)."
