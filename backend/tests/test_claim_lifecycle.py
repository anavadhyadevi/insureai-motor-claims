from sqlalchemy import select

from backend.models import AuditLog, Claim, Decision, Recommendation, User
from backend.services.audit import record
from test_api import claim as create_claim, headers, policy as create_policy, register


def test_claimant_can_have_only_one_active_claim_across_policies(client):
    token = register(client, "one-active@example.com")
    first_policy = create_policy(client, token, "ACTIVE-A")
    second_policy = create_policy(client, token, "ACTIVE-B")
    first_claim = create_claim(client, token, first_policy["policy_id"])

    blocked = client.post("/api/claims", headers=headers(token), json={
        "policy_id": second_policy["policy_id"],
        "incident_date": "2026-02-01",
        "incident_description": "Another incident",
        "claimed_amount": 12000,
    })
    assert blocked.status_code == 409
    assert blocked.json()["detail"] == (
        f"You already have an active claim (#{first_claim['claim_id']}). Please continue that claim."
    )
    assert client.get(f"/api/claims/{first_claim['claim_id']}", headers=headers(token)).status_code == 200


def test_new_claim_allowed_after_approved_or_rejected(client, db_session):
    token = register(client, "terminal-claims@example.com")
    policy = create_policy(client, token, "TERMINAL")
    for status in ("Approved", "Rejected"):
        previous = create_claim(client, token, policy["policy_id"])
        db_session.get(Claim, previous["claim_id"]).status = status
        db_session.commit()

        next_claim = client.post("/api/claims", headers=headers(token), json={
            "policy_id": policy["policy_id"],
            "incident_date": "2026-02-01",
            "incident_description": "Another incident",
            "claimed_amount": 12000,
        })
        assert next_claim.status_code == 201, next_claim.text
        db_session.get(Claim, next_claim.json()["claim_id"]).status = status
        db_session.commit()


def test_claim_description_edit_requires_owner_requested_status_and_only_description(client, db_session):
    token = register(client, "edit-owner@example.com")
    other_token = register(client, "edit-other@example.com")
    policy = create_policy(client, token, "EDIT")
    claim = create_claim(client, token, policy["policy_id"])
    claim_row = db_session.get(Claim, claim["claim_id"])

    payload = {"incident_description": "Updated incident details"}
    assert client.patch(f"/api/claims/{claim['claim_id']}", headers=headers(token), json=payload).status_code == 409

    claim_row.status = "Under review"
    db_session.commit()
    refused_upload = client.post(f"/api/claims/{claim['claim_id']}/documents", headers=headers(token),
                                 data={"doc_type": "invoice"}, files={"file": ("invoice.pdf", b"file", "application/pdf")})
    assert refused_upload.status_code == 409
    claim_row.status = "Documents requested"
    db_session.commit()
    assert client.patch(f"/api/claims/{claim['claim_id']}", headers=headers(other_token), json=payload).status_code == 404
    assert client.patch(f"/api/claims/{claim['claim_id']}", headers=headers(token),
                        json={**payload, "claimed_amount": 9000}).status_code == 422
    assert client.patch(f"/api/claims/{claim['claim_id']}", headers=headers(token),
                        json={"incident_description": "   "}).status_code == 422

    updated = client.patch(f"/api/claims/{claim['claim_id']}", headers=headers(token), json=payload)
    assert updated.status_code == 200, updated.text
    assert updated.json()["incident_description"] == payload["incident_description"]


def test_claimant_sees_investigator_reason_for_document_request(client, db_session):
    token = register(client, "request-reason@example.com")
    policy = create_policy(client, token, "REQUEST-REASON")
    claim = create_claim(client, token, policy["policy_id"])
    claim_row = db_session.get(Claim, claim["claim_id"])
    claim_row.status = "Documents requested"
    investigator = User(name="Investigator", email="reviewer@example.test", password_hash="test-hash",
                        role="investigator")
    db_session.add(investigator)
    recommendation = Recommendation(claim_id=claim["claim_id"], route="request_documents",
                                    reasoning="Request documents", evidence=[], confidence=1.0)
    db_session.add(recommendation)
    db_session.flush()
    reason = "Please provide the repair estimate and registration certificate."
    db_session.add(Decision(claim_id=claim["claim_id"], recommendation_id=recommendation.recommendation_id,
                            investigator_id=investigator.user_id, decision="request_documents",
                            overrides_ai=False, reason=reason))
    db_session.commit()

    explanation = client.get(f"/api/claims/{claim['claim_id']}/explanation", headers=headers(token))
    assert explanation.status_code == 200
    assert explanation.json()["decision"]["reason"] == reason


def test_resubmit_changes_status_and_audits_actor_and_additions(client, db_session):
    token = register(client, "resubmit-owner@example.com")
    policy = create_policy(client, token, "RESUBMIT")
    claim = create_claim(client, token, policy["policy_id"])
    claim_row = db_session.get(Claim, claim["claim_id"])
    claim_row.status = "Documents requested"
    db_session.commit()

    response = client.patch(f"/api/claims/{claim['claim_id']}", headers=headers(token), json={
        "incident_description": "Updated details for review",
    })
    assert response.status_code == 200
    record(db_session, claim_row, "claimant", str(claim_row.policy.user_id), "claimant_evidence_added",
           {"document_id": 41, "doc_type": "repair_estimate"})
    record(db_session, claim_row, "claimant", str(claim_row.policy.user_id), "claimant_evidence_added",
           {"document_id": 42, "doc_type": "photo"})
    db_session.commit()

    resubmitted = client.post(f"/api/claims/{claim['claim_id']}/resubmit", headers=headers(token))
    assert resubmitted.status_code == 200, resubmitted.text
    assert resubmitted.json()["status"] == "Under review"
    event = db_session.scalar(select(AuditLog).where(
        AuditLog.claim_id == claim["claim_id"], AuditLog.action == "claimant_resubmitted",
    ))
    assert event.actor_type == "claimant"
    assert event.actor == str(claim_row.policy.user_id)
    assert event.details == {
        "incident_description_updated": True,
        "added_document_ids": [41],
        "added_photo_ids": [42],
    }
    assert "contents" not in str(event.details).lower()
    assert client.post(f"/api/claims/{claim['claim_id']}/resubmit", headers=headers(token)).status_code == 409

