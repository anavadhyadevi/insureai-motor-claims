import pymupdf
from sqlalchemy import select

from backend.models import ClaimDocument, User
from backend.services.decision import REQUIRED, recommend
from test_api import claim as create_claim, headers, policy as create_policy, register


def _create_text_pdf(text):
    document = pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), text)
    contents = document.tobytes()
    document.close()
    return contents


def test_pdf_extraction_is_stored_and_old_bare_field_shape_is_supported(client, db_session, monkeypatch, tmp_path):
    import backend.services.storage as storage

    monkeypatch.setattr(storage.settings, "upload_dir", tmp_path)
    token = register(client, "ocr-investigator@example.com")
    policy = create_policy(client, token, "OCR")
    claim = create_claim(client, token, policy["policy_id"])
    pdf = _create_text_pdf(
        "Policy Number: ABCD-123456 Vehicle Number: KA01AB1234 "
        "Claimant Name: Fake Person Date of incident: 10/10/2026 Amount: 12500 "
        "This generated document contains sample text only for extraction testing."
    )
    uploaded = client.post(
        f"/api/claims/{claim['claim_id']}/documents", headers=headers(token),
        data={"doc_type": "claim_form"}, files={"file": ("sample.pdf", pdf, "application/pdf")},
    )
    assert uploaded.status_code == 201, uploaded.text
    stored = db_session.scalar(select(ClaimDocument).where(ClaimDocument.doc_type == "claim_form"))
    assert stored.extracted_fields["fields"]["vehicle_number"] == "KA01AB1234"
    assert stored.extracted_fields["text_layer_confidence"] == 0.95
    assert "Extracted" in stored.extracted_fields["note"]
    assert "raw_text" not in stored.extracted_fields

    old_shape = ClaimDocument(
        claim_id=claim["claim_id"], doc_type="invoice", file_path=str(tmp_path / "legacy.pdf"),
        original_filename="legacy.pdf", extracted_fields={"amount": "123.45"},
    )
    db_session.add(old_shape)
    db_session.commit()
    db_session.scalar(select(User).where(User.email == "ocr-investigator@example.com")).role = "investigator"
    db_session.commit()
    investigator_view = client.get(
        f"/api/claims/{claim['claim_id']}/explanation", headers=headers(token),
    )
    assert investigator_view.status_code == 200
    old_document = next(item for item in investigator_view.json()["extracted_documents"]
                        if item["document_id"] == old_shape.document_id)
    assert old_document["extracted_fields"] == {
        "fields": {"amount": "123.45"}, "text_layer_confidence": None, "note": "",
    }


def test_corrupt_pdf_upload_succeeds_and_claimant_cannot_see_extracted_fields(
    client, db_session, monkeypatch, tmp_path,
):
    import backend.services.storage as storage

    monkeypatch.setattr(storage.settings, "upload_dir", tmp_path)
    token = register(client, "ocr-claimant@example.com")
    policy = create_policy(client, token, "OCR-CORRUPT")
    claim = create_claim(client, token, policy["policy_id"])
    response = client.post(
        f"/api/claims/{claim['claim_id']}/documents", headers=headers(token),
        data={"doc_type": "fir"}, files={"file": ("broken.pdf", b"not a readable pdf", "application/pdf")},
    )
    assert response.status_code == 201, response.text
    document = db_session.scalar(select(ClaimDocument).where(ClaimDocument.doc_type == "fir"))
    assert document.extracted_fields["fields"] == {}
    assert "failed" in document.extracted_fields["note"]

    claimant_view = client.get(
        f"/api/claims/{claim['claim_id']}/explanation", headers=headers(token),
    )
    assert claimant_view.status_code == 200
    assert "document_files" not in claimant_view.json()
    assert "extracted_fields" not in str(claimant_view.json())

    user = db_session.scalar(select(User).where(User.email == "ocr-claimant@example.com"))
    user.role = "investigator"
    db_session.commit()
    investigator_view = client.get(
        f"/api/claims/{claim['claim_id']}/explanation", headers=headers(token),
    )
    assert investigator_view.status_code == 200
    stored_fields = investigator_view.json()["extracted_documents"][0]["extracted_fields"]
    assert stored_fields["fields"] == {}
    assert "failed" in stored_fields["note"]


def test_old_and_new_extraction_shapes_never_change_decision_routing():
    from types import SimpleNamespace

    docs = [SimpleNamespace(doc_type=doc_type, extracted_fields={}) for doc_type in REQUIRED]
    docs[0].extracted_fields = {"vehicle_number": {"confidence": 0.01}}
    legacy_route = recommend(
        SimpleNamespace(), docs, [], SimpleNamespace(duplicate_flag=False, fraud_score=None),
        SimpleNamespace(coverage_status="covered"),
    )
    docs[0].extracted_fields = {
        "fields": {"vehicle_number": "FAKE123"}, "text_layer_confidence": 0.95, "note": "sample",
    }
    new_route = recommend(
        SimpleNamespace(), docs, [], SimpleNamespace(duplicate_flag=False, fraud_score=None),
        SimpleNamespace(coverage_status="covered"),
    )
    assert legacy_route["route"] == new_route["route"]
    assert any("document fields have not been verified" in item["reason"]
               for item in new_route["evidence"])
