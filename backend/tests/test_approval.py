from decimal import Decimal

from sqlalchemy import select

from backend.models import AuditLog, Claim, ClaimDocument, Decision, Policy, User
from backend.services.approval import calculate_approval
from test_api import headers, policy, register


def _case(client, db_session, suffix="APPROVAL"):
    token = register(client, f"{suffix.lower()}@example.com")
    policy_row = policy(client, token, suffix)
    claim_response = client.post("/api/claims", headers=headers(token), json={
        "policy_id": policy_row["policy_id"], "incident_date": "2026-01-02",
        "incident_description": "Vehicle incident", "claimed_amount": "12000.00",
    })
    assert claim_response.status_code == 201
    claim_id = claim_response.json()["claim_id"]
    source = ClaimDocument(
        claim_id=claim_id, doc_type="invoice", file_path="invoice.pdf",
        original_filename="invoice.pdf", content_type="application/pdf",
        extracted_fields={"fields": {"amount": "13000.00"}},
    )
    for doc_type in ("claim_form", "fir", "rc", "repair_estimate", "photo"):
        db_session.add(ClaimDocument(claim_id=claim_id, doc_type=doc_type, file_path=f"{doc_type}.bin"))
    db_session.add(source)
    db_session.commit()
    db_session.refresh(source)

    user = db_session.scalar(select(User).where(User.email == f"{suffix.lower()}@example.com"))
    user.role = "investigator"
    db_session.commit()
    investigator_token = client.post("/api/auth/login", json={
        "email": user.email, "password": "safe-password-123",
    }).json()["access_token"]
    assert client.post(f"/api/claims/{claim_id}/submit", headers=headers(investigator_token)).status_code == 200
    return investigator_token, claim_id, source.document_id


def test_decimal_approval_snapshot_and_claimant_exposure(client, db_session):
    token, claim_id, source_id = _case(client, db_session)
    response = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json={
        "decision": "approve", "source_document_id": source_id,
        "source_amount": "13000.00", "approved_amount": "12000.00",
    })
    assert response.status_code == 200, response.text
    assert response.json()["approved_amount"] == "12000.00"
    assert response.json()["approval_breakdown"] == {
        "source_document_id": source_id, "source_document_type": "invoice",
        "extracted_source_amount": "13000.00",
        "source_amount": "13000.00", "deductible": "1000.00",
        "amount_after_deductible": "12000.00", "sum_insured": "400000.00",
        "capped_amount": "12000.00", "adjustment_amount": "0.00",
        "approved_amount": "12000.00", "adjustment_reason": None,
    }
    claim = db_session.get(Claim, claim_id)
    assert claim.approved_amount == Decimal("12000.00")
    assert isinstance(claim.approved_amount, Decimal)
    assert db_session.scalar(select(AuditLog).where(AuditLog.claim_id == claim_id,
                                                     AuditLog.action == "human_decision")).details["approval_breakdown"]

    claimant = db_session.get(Policy, claim.policy_id).user_id
    user = db_session.get(User, claimant)
    user.role = "claimant"
    db_session.commit()
    claimant_token = client.post("/api/auth/login", json={
        "email": user.email, "password": "safe-password-123",
    }).json()["access_token"]
    explanation = client.get(f"/api/claims/{claim_id}/explanation", headers=headers(claimant_token)).json()
    assert explanation["decision"]["approved_amount"] == "12000.00"
    assert explanation["decision"]["approval_breakdown"]["deductible"] == "1000.00"


def test_approval_amount_and_required_reason_validation(client, db_session):
    token, claim_id, source_id = _case(client, db_session, "APPROVAL-REASON")
    base = {"decision": "approve", "source_document_id": source_id, "source_amount": "13000.00"}
    missing_amount = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json=base)
    assert missing_amount.status_code == 422

    different_amount = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json={
        **base, "approved_amount": "12000.01",
    })
    assert different_amount.status_code == 422
    assert "must match the breakdown" in different_amount.json()["detail"]

    no_reason_for_difference = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json={
        "decision": "approve", "source_document_id": source_id, "source_amount": "12000.00",
        "approved_amount": "11000.00",
    })
    assert no_reason_for_difference.status_code == 422
    assert db_session.get(Claim, claim_id).status == "Under review"


def test_nonzero_adjustment_requires_reason_and_approval_source_is_claim_owned(client, db_session):
    token, claim_id, source_id = _case(client, db_session, "APPROVAL-ADJUSTMENT")
    no_reason = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json={
        "decision": "approve", "source_document_id": source_id,
        "source_amount": "12500.00", "adjustment_amount": "500.00", "approved_amount": "12000.00",
    })
    assert no_reason.status_code == 422
    assert "written reason" in no_reason.json()["detail"]

    wrong_source = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json={
        "decision": "approve", "source_document_id": 999999,
        "source_amount": "13000.00", "approved_amount": "12000.00",
    })
    assert wrong_source.status_code == 422


def test_decimal_calculation_applies_floor_cap_and_final_adjustment_cap():
    assert calculate_approval(Decimal("500.00"), Decimal("1000.00"),
                              Decimal("400000.00"), Decimal("-25.00"))["approved_amount"] == Decimal("0.00")
    result = calculate_approval(Decimal("500000.00"), Decimal("1000.00"),
                                 Decimal("400000.00"), Decimal("50000.00"))
    assert result["amount_after_deductible"] == Decimal("499000.00")
    assert result["capped_amount"] == Decimal("400000.00")
    assert result["approved_amount"] == Decimal("400000.00")
