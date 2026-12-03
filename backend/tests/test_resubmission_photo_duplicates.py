from datetime import date

from sqlalchemy import select

from backend.models import AuditLog, Claim, ClaimDocument, Policy, User
from backend.routers.claims import resubmit_claim
from backend.services.audit import record
from backend.services.fraud import find_photo_duplicate_matches
from backend.services.privacy import claimant_timeline


def _claim_with_policy(db_session, suffix, status):
    user = User(name=f"Claimant {suffix}", email=f"claimant-{suffix}@example.test",
                password_hash="test-hash", role="claimant")
    db_session.add(user)
    db_session.flush()
    policy = Policy(user_id=user.user_id, insurer="Test insurer", policy_number=f"POL-{suffix}",
                    vehicle_number=f"KA01{suffix}1234", sum_insured=100000, deductible=0,
                    valid_from=date(2025, 1, 1), valid_to=date(2027, 1, 1))
    db_session.add(policy)
    db_session.flush()
    claim = Claim(policy_id=policy.policy_id, incident_date=date(2026, 1, 1),
                  incident_description="Vehicle incident", claimed_amount=12000, status=status)
    db_session.add(claim)
    db_session.flush()
    return user, claim


def test_added_photo_duplicate_is_audited_on_upload_and_resubmit(db_session):
    _, existing_claim = _claim_with_policy(db_session, "EXISTING", "Under review")
    claimant, requested_claim = _claim_with_policy(db_session, "REQUESTED", "Documents requested")
    existing_photo = ClaimDocument(claim_id=existing_claim.claim_id, doc_type="photo",
                                   file_path="earlier.jpg", original_filename="earlier.jpg",
                                   image_hash="0000000000000000")
    added_photo = ClaimDocument(claim_id=requested_claim.claim_id, doc_type="photo",
                                file_path="added.jpg", original_filename="added.jpg",
                                image_hash="0000000000000000")
    db_session.add_all([existing_photo, added_photo])
    db_session.flush()
    record(db_session, requested_claim, "investigator", "9", "human_decision",
           {"decision": "request_documents", "reason": "Please add a clear photo."})
    record(db_session, requested_claim, "claimant", str(claimant.user_id), "claimant_evidence_added",
           {"document_id": added_photo.document_id, "doc_type": "photo"})

    matches = find_photo_duplicate_matches(db_session, requested_claim.claim_id, [added_photo])
    expected = [{
        "photo_document_id": added_photo.document_id,
        "matched_claim_id": existing_claim.claim_id,
        "matched_document_id": existing_photo.document_id,
        "hash_distance": 0,
    }]
    assert matches == expected
    record(db_session, requested_claim, "system", "photo-duplicate-check", "photo_duplicate_check",
           {"phase": "upload", "checked_photo_ids": [added_photo.document_id], "matches": matches})
    db_session.commit()

    upload_check = db_session.scalar(select(AuditLog).where(
        AuditLog.claim_id == requested_claim.claim_id, AuditLog.action == "photo_duplicate_check",
    ))
    assert upload_check.details["matches"] == expected
    safe_events = claimant_timeline([{
        "action": upload_check.action, "actor_type": upload_check.actor_type,
        "actor": upload_check.actor, "details": upload_check.details,
        "logged_at": upload_check.logged_at,
    }])
    assert "duplicate" not in str(safe_events).lower()

    result = resubmit_claim(requested_claim.claim_id, claimant, db_session)
    assert result["status"] == "Under review"
    checks = db_session.scalars(select(AuditLog).where(
        AuditLog.claim_id == requested_claim.claim_id, AuditLog.action == "photo_duplicate_check",
    )).all()
    resubmit_check = next(event for event in checks if event.details["phase"] == "resubmit")
    assert resubmit_check.details["matches"] == expected
