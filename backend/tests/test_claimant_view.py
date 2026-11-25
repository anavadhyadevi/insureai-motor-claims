from sqlalchemy import func, select

from backend.models import AuditLog, ClaimDocument, CoverageResult, DamageFinding, Recommendation, User
from backend.services.privacy import claimant_timeline
from test_api import claim as create_claim, headers, policy as create_policy, register


def test_claimant_timeline_collapses_older_duplicate_recommendation_events():
    events = [
        {"action": "recommendation_created", "actor_type": "ai", "actor": "x",
         "details": {"route": "human_review"}, "logged_at": "2026-01-01T10:00:00"},
        {"action": "fraud_model_assessment", "actor_type": "ai", "actor": "x",
         "details": {"fraud_score": 0.75}, "logged_at": "2026-01-01T10:00:01"},
        {"action": "recommendation_created", "actor_type": "ai", "actor": "x",
         "details": {"route": "human_review"}, "logged_at": "2026-01-01T10:00:12"},
    ]
    timeline = claimant_timeline(events)
    assert len(timeline) == 1
    assert timeline[0]["action"] == "Sent for investigator review"
    assert timeline[0]["actor_type"] == "claim"


def test_claimant_responses_are_plain_and_repeat_submit_is_idempotent(client, db_session):
    token = register(client, "plain-view@example.com")
    policy = create_policy(client, token, "PLAIN")
    claim = create_claim(client, token, policy["policy_id"])
    claim_id = claim["claim_id"]

    first = client.post(f"/api/claims/{claim_id}/submit", headers=headers(token))
    assert first.status_code == 200, first.text
    rec_count = db_session.scalar(select(func.count(Recommendation.recommendation_id)))
    audit_count = db_session.scalar(select(func.count(AuditLog.log_id)))
    second = client.post(f"/api/claims/{claim_id}/submit", headers=headers(token))
    assert second.status_code == 200
    assert second.json() == first.json()
    assert db_session.scalar(select(func.count(Recommendation.recommendation_id))) == rec_count == 1
    assert db_session.scalar(select(func.count(AuditLog.log_id))) == audit_count
    assert first.json()["route"].startswith("We need more documents from you.")
    assert "confidence" not in first.json()
    assert "request_documents" not in str(first.json())
    assert "not connected" not in str(first.json()).casefold()
    assert "stub" not in str(first.json()).casefold()

    document = ClaimDocument(claim_id=claim_id, doc_type="photo", file_path="private/photo.jpg")
    db_session.add(document); db_session.flush()
    finding = DamageFinding(claim_id=claim_id, document_id=document.document_id, part="Bumper",
                            damage_type="scratch", severity="minor", confidence=0.87,
                            damage_confidence=0.91, part_confidence=0.84,
                            damage_status="possible", needs_review=True, note=None, box=[0, 0, 1, 1])
    db_session.add(finding)
    db_session.add(CoverageResult(claim_id=claim_id, coverage_status="uncertain",
                                  explanation="Policy wording retrieval is not connected."))
    recommendation = db_session.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id))
    recommendation.evidence = [
        {"reason": "Required documents are missing: claim_form, fir.",
         "points_to": {"missing_documents": ["claim_form", "fir"]}},
        {"reason": "Coverage is uncertain because policy wording retrieval is not connected."},
        {"reason": "Fraud risk is High, duplicate check matched, suspicious details found."},
    ]
    db_session.commit()

    explanation = client.get(f"/api/claims/{claim_id}/explanation", headers=headers(token)).json()
    assert explanation["documents"]["received"] == ["photo"]
    assert set(explanation["documents"]["missing"]) == {"claim_form", "fir", "rc", "repair_estimate"}
    assert "fraud_score" not in str(explanation)
    finding = explanation["findings"][0]
    assert finding["part"] == "Bumper" and finding["damage_type"] == "scratch"
    assert finding["severity"] == "minor" and finding["label"] == "Possible (sent for review)"
    assert finding["damage_status"] == "possible"
    assert finding["document_id"] == document.document_id
    assert finding["box"] == [0, 0, 1, 1]
    assert "needs_review" not in finding
    assert "confidence" not in finding
    assert explanation["what_would_change"] == (
        "If we receive Claim form, FIR, RC, Repair estimate, your claim would move to investigator review."
    )
    assert "document_contents_verified" not in explanation
    assert "document contents not verified" not in str(explanation).casefold()
    assert explanation["system_assessment"] == [
        "We could not automatically verify your documents.",
        "We could not yet confirm coverage against your policy wording.",
        "Some damage findings were uncertain (Possible).",
    ]
    forbidden = ("fraud", "risk", "duplicate", "suspicious")
    assert all(term not in str(explanation).casefold() for term in forbidden)
    route_text = explanation["recommendation"]["route"]
    assert route_text.startswith("We need more documents from you.")
    raw_document_names = ("claim_form", "fir", "rc", "repair_estimate", "invoice", "photo")
    assert all(name not in route_text for name in raw_document_names)
    forbidden_route_text = route_text.casefold()
    assert all(term not in forbidden_route_text for term in (
        "fraud", "risk", "duplicate", "suspicious", "confidence", "not connected", "stub",
    ))
    assert all(label in route_text for label in ("Claim form", "FIR"))
    assert explanation["coverage"][0]["coverage_status"] == "Coverage will be confirmed by the investigator."
    assert explanation["coverage"][0]["explanation"] == "Coverage will be confirmed by the investigator."
    assert "not connected" not in str(explanation).casefold()
    assert "stub" not in str(explanation).casefold()

    timeline = client.get(f"/api/claims/{claim_id}/timeline", headers=headers(token)).json()
    assert [event["action"] for event in timeline] == ["Claim submitted", "More documents requested"]
    assert all(event["action"] not in {"ai", "recommendation_created", "fraud_model_assessment"}
               for event in timeline)

    # The same owner is now an investigator; investigator views retain internal details.
    db_session.scalar(select(User).where(User.email == "plain-view@example.com")).role = "investigator"
    db_session.commit()
    investigator_explanation = client.get(f"/api/claims/{claim_id}/explanation", headers=headers(token)).json()
    assert investigator_explanation["findings"][0]["confidence"] == 0.87
    assert investigator_explanation["documents"]["received"] == ["photo"]
    assert set(investigator_explanation["documents"]["missing"]) == {"claim_form", "fir", "rc", "repair_estimate"}
    assert "fraud_score" not in str(investigator_explanation)
    assert investigator_explanation["coverage"][0]["coverage_status"] == "uncertain"
    assert "not connected" in investigator_explanation["coverage"][0]["explanation"]
    investigator_submit = client.post(f"/api/claims/{claim_id}/submit", headers=headers(token)).json()
    assert investigator_submit["route"] == "request_documents"
    assert "Required documents are missing" in investigator_submit["reasoning"]


def test_rejection_reason_is_required_and_visible_only_to_claim_owner(client, db_session):
    owner_token = register(client, "decision-owner@example.com")
    other_token = register(client, "decision-other@example.com")
    policy = create_policy(client, owner_token, "DECISION")
    claim = create_claim(client, owner_token, policy["policy_id"])
    claim_id = claim["claim_id"]
    assert client.post(f"/api/claims/{claim_id}/submit", headers=headers(owner_token)).status_code == 200

    owner = db_session.scalar(select(User).where(User.email == "decision-owner@example.com"))
    owner.role = "investigator"
    db_session.commit()
    investigator_token = client.post("/api/auth/login", json={
        "email": "decision-owner@example.com", "password": "safe-password-123",
    }).json()["access_token"]
    missing_reason = client.post(f"/api/review/{claim_id}/decision", headers=headers(investigator_token),
                                 json={"decision": "reject", "reason": "  "})
    assert missing_reason.status_code == 422
    assert "reason is required" in missing_reason.json()["detail"].lower()

    written_reason = "The submitted repair invoice does not match the vehicle details."
    rejected = client.post(f"/api/review/{claim_id}/decision", headers=headers(investigator_token),
                           json={"decision": "reject", "reason": written_reason})
    assert rejected.status_code == 200

    owner.role = "claimant"
    db_session.commit()
    explanation = client.get(f"/api/claims/{claim_id}/explanation", headers=headers(owner_token))
    assert explanation.status_code == 200
    assert explanation.json()["decision"]["reason"] == written_reason
    assert explanation.json()["decision"]["decided_by"] == "Claims investigator"
    assert client.get(f"/api/claims/{claim_id}/explanation", headers=headers(other_token)).status_code == 404

