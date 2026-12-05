from datetime import date, timedelta
from io import BytesIO

from PIL import Image
from sqlalchemy import select

from backend.models import AuditLog, Claim, ClaimDocument, DamageFinding, Policy, User
from backend.services.decision import recommend


def register(client, email="person@example.com"):
    response = client.post("/api/auth/register", json={"name": "Test Person", "email": email, "password": "safe-password-123"})
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_cors_credentials_for_localhost_origin(client):
    response = client.get("/api/health", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert response.headers["access-control-allow-credentials"] == "true"


def policy(client, token, suffix="A"):
    today = date.today()
    response = client.post("/api/policies", headers=headers(token), json={
        "insurer": "Demo insurer", "policy_number": f"POL-{suffix}", "vehicle_number": f"KA01AB{suffix}1234",
        "sum_insured": 400000, "deductible": 1000,
        "valid_from": today.isoformat(), "valid_to": (today + timedelta(days=365)).isoformat(),
    })
    assert response.status_code == 201, response.text
    return response.json()


def claim(client, token, policy_id):
    response = client.post("/api/claims", headers=headers(token), json={
        "policy_id": policy_id, "incident_date": date.today().isoformat(),
        "incident_description": "Vehicle incident", "claimed_amount": 12000,
    })
    assert response.status_code == 201, response.text
    return response.json()


def add_amount_source(db_session, claim_id, amount="13000.00", doc_type="repair_estimate"):
    document = ClaimDocument(
        claim_id=claim_id, doc_type=doc_type, file_path=f"{doc_type}.pdf",
        original_filename=f"{doc_type}.pdf", content_type="application/pdf",
        extracted_fields={"fields": {"amount": amount}},
    )
    db_session.add(document)
    db_session.commit()
    db_session.refresh(document)
    return document


def test_auth_policy_claim_ownership(client):
    owner_token = register(client)
    other_token = register(client, "other@example.com")
    p = policy(client, owner_token)
    c = claim(client, owner_token, p["policy_id"])
    assert client.get(f"/api/claims/{c['claim_id']}", headers=headers(other_token)).status_code == 404
    assert client.get("/api/claims").status_code == 401
    assert client.get("/api/policies", headers=headers(owner_token)).json()[0]["policy_id"] == p["policy_id"]
    assert client.get("/api/claims", headers=headers(other_token)).json() == []


def test_claimed_amount_validation_and_amount_above_sum_insured(client):
    token = register(client)
    p = policy(client, token, "AMOUNT")
    base = {"policy_id": p["policy_id"], "incident_date": date.today().isoformat(),
            "incident_description": "Vehicle incident"}

    for value in (0, -1, "not-a-number", 100_000_001):
        response = client.post("/api/claims", headers=headers(token), json={**base, "claimed_amount": value})
        assert response.status_code == 422

    valid = client.post("/api/claims", headers=headers(token), json={**base, "claimed_amount": 12000})
    assert valid.status_code == 201, valid.text
    second_token = register(client, "amount-second@example.com")
    second_policy = policy(client, second_token, "AMOUNT-SECOND")
    above_sum_insured = client.post("/api/claims", headers=headers(second_token),
                                    json={**base, "policy_id": second_policy["policy_id"],
                                          "claimed_amount": 400001})
    assert above_sum_insured.status_code == 201, above_sum_insured.text


def test_compatibility_response_formats(client, db_session, monkeypatch):
    import backend.main as main
    monkeypatch.setattr(main, "analyse", lambda _image: {
        "image": {"width": 16, "height": 16},
        "findings": [{"part": "Door", "damage": "dent", "severity": "moderate", "confidence": .8,
                      "damage_confidence": .82, "damage_status": "confirmed", "part_confidence": .8,
                      "needs_review": False, "note": None, "box": [1, 2, 5, 6]}],
        "summary": {"num_findings": 1, "confirmed_findings": 1, "worst_severity": "moderate", "needs_human_review": False},
        "note": "advisory",
    })
    img = BytesIO(); Image.new("RGB", (16, 16)).save(img, format="JPEG")
    assert client.post("/api/vision/analyse", files={
        "file": ("damage.jpg", img.getvalue(), "image/jpeg"),
    }).status_code == 401
    vision_token = register(client, "visioncompat@example.com")
    response = client.post("/api/vision/analyse", headers=headers(vision_token),
                           files={"file": ("damage.jpg", img.getvalue(), "image/jpeg")})
    assert response.status_code == 200
    assert response.json()["damages"][0]["label"] == "dent on Door"
    assert response.json()["findings"][0]["damage_status"] == "confirmed"
    assert client.post("/api/rag/ask", json={"question": "Is policy coverage connected?"}).status_code == 401
    rag_token = register(client, "ragcompat@example.com")
    rag = client.post("/api/rag/ask", headers=headers(rag_token),
                      json={"question": "Is policy coverage connected?"}).json()
    assert set(rag) == {"answer", "sources"}
    assert client.post("/api/fraud/score", json={"Make": "Honda"}).status_code == 401
    token = register(client, "compat@example.com")
    db_session.scalar(select(User).where(User.email == "compat@example.com")).role = "investigator"
    db_session.commit()
    token = client.post("/api/auth/login", json={"email": "compat@example.com", "password": "safe-password-123"}).json()["access_token"]
    fraud_response = client.post("/api/fraud/score", headers=headers(token), json={"Make": "Honda"})
    assert fraud_response.status_code == 200
    fraud = fraud_response.json()
    assert fraud["score"] is None and fraud["available"] is False


def test_claim_create_and_submit_are_claimant_only(client, db_session):
    token = register(client, "claim-role@example.com")
    p = policy(client, token, "ROLE")
    c = claim(client, token, p["policy_id"])
    user = db_session.scalar(select(User).where(User.email == "claim-role@example.com"))
    user.role = "investigator"
    db_session.commit()
    staff_token = client.post("/api/auth/login", json={
        "email": "claim-role@example.com", "password": "safe-password-123",
    }).json()["access_token"]
    claim_payload = {"policy_id": p["policy_id"], "incident_date": date.today().isoformat(),
                     "incident_description": "Another incident", "claimed_amount": 12000}
    assert client.post("/api/claims", headers=headers(staff_token), json=claim_payload).status_code == 403
    assert client.post(f"/api/claims/{c['claim_id']}/submit", headers=headers(staff_token)).status_code == 403


def test_photo_upload_persists_authoritative_findings(client, db_session, monkeypatch):
    import backend.routers.documents as documents
    monkeypatch.setattr(documents, "analyse", lambda _image: {"findings": [{
        "part": "Bumper", "damage": "scratch", "severity": "minor", "confidence": .61,
        "damage_confidence": .7, "damage_status": "possible", "part_confidence": .61,
        "needs_review": True, "note": "calibrated flag", "box": [0, 0, 10, 10],
    }]})
    token = register(client)
    p = policy(client, token)
    c = claim(client, token, p["policy_id"])
    img = BytesIO(); Image.new("RGB", (16, 16), "red").save(img, format="JPEG")
    response = client.post(f"/api/claims/{c['claim_id']}/photos", headers=headers(token),
                           files={"file": ("photo.jpg", img.getvalue(), "image/jpeg")})
    assert response.status_code == 201, response.text
    assert response.json()["extraction_note"] == "Document received."
    assert "confidence" not in response.json()["findings"][0]
    assert "damage_confidence" not in response.json()["findings"][0]
    finding = db_session.scalar(select(DamageFinding))
    doc = db_session.scalar(select(ClaimDocument))
    assert doc.image_hash and finding.damage_status == "possible" and finding.needs_review is True


def test_document_upload_validates_category_empty_body_and_size(client, monkeypatch, tmp_path):
    import backend.services.storage as storage

    token = register(client, "upload-validation@example.com")
    p = policy(client, token, "UPLOAD-VALIDATION")
    c = claim(client, token, p["policy_id"])
    monkeypatch.setattr(storage.settings, "upload_dir", tmp_path)
    monkeypatch.setattr(storage, "MAX_UPLOAD_BYTES", 8)

    invalid_type = client.post(
        f"/api/claims/{c['claim_id']}/documents", headers=headers(token),
        data={"doc_type": "not_allowed"}, files={"file": ("document.pdf", b"data", "application/pdf")},
    )
    assert invalid_type.status_code == 422
    assert "Unsupported doc_type" in invalid_type.json()["detail"]

    empty = client.post(
        f"/api/claims/{c['claim_id']}/documents", headers=headers(token),
        data={"doc_type": "claim_form"}, files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty.status_code == 422
    assert "empty" in empty.json()["detail"].casefold()

    oversized = client.post(
        f"/api/claims/{c['claim_id']}/documents", headers=headers(token),
        data={"doc_type": "claim_form"}, files={"file": ("large.pdf", b"123456789", "application/pdf")},
    )
    assert oversized.status_code == 413
    assert "8 bytes" in oversized.json()["detail"]


def test_legacy_claim_submit_requires_auth_and_owned_policy(client):
    assert client.post("/api/claims/submit?policyNumber=anything").status_code == 401
    token = register(client)
    response = client.post("/api/claims/submit?policyNumber=absent&accidentDate=2026-01-01", headers=headers(token))
    assert response.status_code == 404


def test_decision_priority_and_authoritative_review_flag():
    class Obj:
        def __init__(self, **kwargs):
            self.__dict__.update(kwargs)
    claim_obj = Obj()
    missing = recommend(claim_obj, [], [], Obj(duplicate_flag=False, fraud_score=None), None)
    assert missing["route"] == "request_documents"
    assert set(missing["evidence"][0]["points_to"]["missing_documents"]) == {
        "claim_form", "fir", "photo", "rc", "repair_estimate",
    }
    docs = [Obj(doc_type=name) for name in ("claim_form", "fir", "rc", "repair_estimate", "photo")]
    uncertain = recommend(claim_obj, docs, [Obj(finding_id=3, needs_review=True, damage_status="confirmed")],
                           Obj(duplicate_flag=False, fraud_score=None), Obj(coverage_status="covered"))
    assert uncertain["route"] == "human_review"
    assert any(e["points_to"].get("finding_id") == 3 for e in uncertain["evidence"] if isinstance(e["points_to"], dict))
    duplicate = recommend(claim_obj, [], [], Obj(duplicate_flag=True, fraud_score=None), None)
    assert duplicate["route"] == "human_review"


def test_investigator_role_and_override_reason(client, db_session):
    token = register(client)
    p = policy(client, token)
    c = claim(client, token, p["policy_id"])
    submitted = client.post(f"/api/claims/{c['claim_id']}/submit", headers=headers(token))
    assert submitted.status_code == 200 and submitted.json()["route"] == "request_documents"
    claimant_queue = client.get("/api/review/queue", headers=headers(token))
    assert claimant_queue.status_code == 403
    investigator = db_session.scalar(select(User).where(User.email == "person@example.com"))
    investigator.role = "investigator"; db_session.commit()
    # Fresh login token still resolves the current database role.
    login = client.post("/api/auth/login", json={"email": "person@example.com", "password": "safe-password-123"}).json()
    investigator_token = login["access_token"]
    assert client.get("/api/review/queue", headers=headers(investigator_token)).status_code == 200
    recommendation = client.get(f"/api/review/{c['claim_id']}/decision", headers=headers(investigator_token))
    assert recommendation.status_code == 200
    assert recommendation.json()["document_contents_verified"] is False
    assert recommendation.json()["document_contents_note"] == "Document contents not verified (extraction not connected)."
    amount_document = add_amount_source(db_session, c["claim_id"])
    missing_reason = client.post(f"/api/review/{c['claim_id']}/decision", headers=headers(investigator_token),
                                 json={"decision": "approve", "approved_amount": "12000.00",
                                       "source_document_id": amount_document.document_id,
                                       "source_amount": "13000.00"})
    assert missing_reason.status_code == 422
    decision = client.post(f"/api/review/{c['claim_id']}/decision", headers=headers(investigator_token),
                           json={"decision": "approve", "reason": "Manual review accepted.",
                                 "approved_amount": "12000.00", "source_document_id": amount_document.document_id,
                                 "source_amount": "13000.00"})
    assert decision.status_code == 200 and decision.json()["overrides_ai"] is True
    assert decision.json()["document_contents_verified"] is False
    assert decision.json()["document_contents_note"] == "Document contents not verified (extraction not connected)."
    assert db_session.scalar(select(AuditLog).where(AuditLog.action == "recommendation_created")) is not None
    assert db_session.scalar(select(AuditLog).where(AuditLog.action == "human_decision")).details["overrides_ai"] is True


def test_approved_and_rejected_decisions_are_final_and_refusals_are_audited(client, db_session):
    token = register(client, "final-decisions@example.com")
    p = policy(client, token, "FINAL")
    user = db_session.scalar(select(User).where(User.email == "final-decisions@example.com"))
    for final_status, initial_decision, refused_decision in (
        ("Approved", "approve", "reject"),
        ("Rejected", "reject", "approve"),
    ):
        user.role = "claimant"
        db_session.commit()
        c = claim(client, token, p["policy_id"])
        claim_id = c["claim_id"]
        amount_document = add_amount_source(db_session, claim_id)
        assert client.post(f"/api/claims/{claim_id}/submit", headers=headers(token)).status_code == 200
        user.role = "investigator"
        db_session.commit()
        initial_payload = {"decision": initial_decision, "reason": "Initial investigator decision."}
        if initial_decision == "approve":
            initial_payload.update({"approved_amount": "12000.00", "source_document_id": amount_document.document_id,
                                    "source_amount": "13000.00"})
        decided = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json=initial_payload)
        assert decided.status_code == 200
        refusal = client.post(f"/api/review/{claim_id}/decision", headers=headers(token), json={
            "decision": refused_decision, "reason": "This reason must not be logged.",
        })
        assert refusal.status_code == 409
        assert "decisions are final" in refusal.json()["detail"]
        assert db_session.get(Claim, claim_id).status == final_status

    refusals = db_session.scalars(select(AuditLog).where(AuditLog.action == "decision_refused")).all()
    assert len(refusals) == 2
    assert all(row.actor_type == "system" and row.actor == "decision-guard" for row in refusals)
    assert all(set(row.details) == {"attempted_decision", "current_status"} for row in refusals)
    assert "This reason must not be logged." not in str([row.details for row in refusals])


def test_investigator_downloads_claimant_file_but_other_claimant_cannot(
    client, db_session, monkeypatch, tmp_path,
):
    import backend.services.storage as storage

    owner_token = register(client, "document-owner@example.com")
    other_token = register(client, "document-other@example.com")
    investigator_token = register(client, "document-reviewer@example.com")
    p = policy(client, owner_token, "PRIVATE-DOC")
    c = claim(client, owner_token, p["policy_id"])
    reviewer = db_session.scalar(select(User).where(User.email == "document-reviewer@example.com"))
    reviewer.role = "investigator"
    db_session.commit()
    investigator_token = client.post("/api/auth/login", json={
        "email": "document-reviewer@example.com", "password": "safe-password-123",
    }).json()["access_token"]

    monkeypatch.setattr(storage.settings, "upload_dir", tmp_path)
    private_file = tmp_path / "private-estimate.pdf"
    private_file.write_bytes(b"%PDF-1.4 private test file")
    document = ClaimDocument(claim_id=c["claim_id"], doc_type="repair_estimate",
                             file_path=str(private_file), original_filename="repair-estimate.pdf",
                             content_type="application/pdf")
    db_session.add(document)
    db_session.commit()
    db_session.refresh(document)

    path = f"/api/claims/{c['claim_id']}/documents/{document.document_id}/file"
    downloaded = client.get(path, headers=headers(investigator_token))
    assert downloaded.status_code == 200
    assert downloaded.content == b"%PDF-1.4 private test file"
    assert downloaded.headers["content-type"] == "application/pdf"
    assert client.get(path, headers=headers(other_token)).status_code == 404

    reviewer_explanation = client.get(f"/api/claims/{c['claim_id']}/explanation",
                                      headers=headers(investigator_token)).json()
    assert reviewer_explanation["document_files"] == [{
        "document_id": document.document_id,
        "doc_type": "repair_estimate",
        "original_filename": "repair-estimate.pdf",
        "content_type": "application/pdf",
        "uploaded_at": document.uploaded_at.isoformat(),
    }]
    claimant_explanation = client.get(f"/api/claims/{c['claim_id']}/explanation",
                                      headers=headers(owner_token)).json()
    assert "document_files" not in claimant_explanation


def test_duplicate_photo_hash_check(db_session):
    from backend.services.fraud import inspect_claim
    user = User(name="Hash test", email="hash@example.test", password_hash="not-used", role="claimant")
    db_session.add(user); db_session.flush()
    first_policy = Policy(user_id=user.user_id, insurer="I", policy_number="HASH-1", vehicle_number="KA01AA1111",
                          sum_insured=1, deductible=0, valid_from=date.today(), valid_to=date.today())
    second_policy = Policy(user_id=user.user_id, insurer="I", policy_number="HASH-2", vehicle_number="KA01BB2222",
                           sum_insured=1, deductible=0, valid_from=date.today(), valid_to=date.today())
    db_session.add_all([first_policy, second_policy]); db_session.flush()
    first = Claim(policy_id=first_policy.policy_id, incident_date=date.today(), incident_description="First", claimed_amount=10)
    second = Claim(policy_id=second_policy.policy_id, incident_date=date.today(), incident_description="Second", claimed_amount=20)
    db_session.add_all([first, second]); db_session.flush()
    db_session.add_all([
        ClaimDocument(claim_id=first.claim_id, doc_type="photo", file_path="first.jpg", image_hash="0000000000000000"),
        ClaimDocument(claim_id=second.claim_id, doc_type="photo", file_path="second.jpg", image_hash="0000000000000000"),
    ]); db_session.flush()
    result = inspect_claim(db_session, second)
    assert result.duplicate_flag is True and result.duplicate_of == first.claim_id
