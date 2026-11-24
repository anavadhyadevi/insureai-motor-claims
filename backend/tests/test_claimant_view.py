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
    db_session.add(DamageFinding(claim_id=claim_id, document_id=document.document_id, part="Bumper",
                                 damage_type="scratch", severity="minor", confidence=0.87,
                                 damage_confidence=0.91, part_confidence=0.84,
                                 damage_status="confirmed", needs_review=False, note=None, box=[0, 0, 1, 1]))
    db_session.add(CoverageResult(claim_id=claim_id, coverage_status="uncertain",
                                  explanation="Policy wording retrieval is not connected."))
    db_session.commit()

    explanation = client.get(f"/api/claims/{claim_id}/explanation", headers=headers(token)).json()
    finding = explanation["findings"][0]
    assert finding["part"] == "Bumper" and finding["damage_type"] == "scratch"
    assert finding["severity"] == "minor" and finding["damage_status"] == "confirmed"
    assert finding["needs_review"] is False
    assert "confidence" not in finding
    assert explanation["recommendation"]["route"] == first.json()["route"]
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
    assert investigator_explanation["coverage"][0]["coverage_status"] == "uncertain"
    assert "not connected" in investigator_explanation["coverage"][0]["explanation"]
    investigator_submit = client.post(f"/api/claims/{claim_id}/submit", headers=headers(token)).json()
    assert investigator_submit["route"] == "request_documents"
    assert "Required documents are missing" in investigator_submit["reasoning"]

