from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import AuditLog, Claim, ClaimDocument, CoverageResult, Policy, Recommendation, User
from backend.models import Notification
from backend.schemas import ClaimCreate, ClaimEdit, ClaimOut
from backend.security import current_user, owned_claim
from backend.services.audit import record
from backend.services.privacy import claimant_recommendation
from backend.services.fraud import find_photo_duplicate_matches, risk_level

router = APIRouter(prefix="/api/claims", tags=["claims"])


def submission_response(claim_id: int, recommendation: Recommendation, user: User) -> dict:
    module_notes = ["Fraud assessment is advisory and may be unavailable if scoring could not run.",
                    "Document extraction is not connected.", "Policy wording retrieval is not connected."]
    if user.role == "claimant":
        safe = claimant_recommendation(recommendation.route, recommendation.evidence)
        return {"claim_id": claim_id, **safe, "route": recommendation.route,
                "reasoning": safe["reasoning"], "module_notes": []}
    return {"claim_id": claim_id, "route": recommendation.route,
            "reasoning": recommendation.reasoning, "evidence": recommendation.evidence,
            "confidence": recommendation.confidence, "module_notes": module_notes}


@router.post("", response_model=ClaimOut, status_code=201)
def create_claim(payload: ClaimCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role != "claimant":
        raise HTTPException(403, "Only claimants can create claims")
    policy = db.get(Policy, payload.policy_id)
    if not policy or (user.role == "claimant" and policy.user_id != user.user_id):
        raise HTTPException(404, "Policy not found")
    if user.role == "claimant":
        active_claim = db.scalar(
            select(Claim).join(Policy).where(
                Policy.user_id == user.user_id,
                Claim.status.notin_(("Approved", "Rejected")),
            ).order_by(Claim.claim_id).limit(1)
        )
        if active_claim is not None:
            raise HTTPException(
                409,
                f"You already have an active claim (#{active_claim.claim_id}). Please continue that claim.",
            )
    claim = Claim(**payload.model_dump())
    db.add(claim); db.flush()
    record(db, claim, "claimant", str(user.user_id), "claim_submitted", {})
    db.commit(); db.refresh(claim)
    return claim


@router.patch("/{claim_id}", response_model=ClaimOut)
def edit_claim(claim_id: int, payload: ClaimEdit, user: User = Depends(current_user),
               db: Session = Depends(get_db)):
    if user.role != "claimant":
        raise HTTPException(403, "Only the owning claimant can edit this claim")
    claim = owned_claim(claim_id, user, db)
    if claim.status != "Documents requested":
        raise HTTPException(409, "This claim can only be edited when documents are requested.")
    description_changed = claim.incident_description != payload.incident_description
    claim.incident_description = payload.incident_description
    record(db, claim, "claimant", str(user.user_id), "claimant_claim_edited",
           {"fields": ["incident_description"] if description_changed else []})
    db.commit()
    db.refresh(claim)
    return claim


@router.post("/{claim_id}/resubmit")
def resubmit_claim(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role != "claimant":
        raise HTTPException(403, "Only the owning claimant can resubmit this claim")
    claim = owned_claim(claim_id, user, db)
    if claim.status != "Documents requested":
        raise HTTPException(409, "This claim can only be resubmitted when documents are requested.")

    latest_resubmission = db.scalar(select(AuditLog.log_id).where(
        AuditLog.claim_id == claim_id, AuditLog.action == "claimant_resubmitted",
    ).order_by(AuditLog.log_id.desc()).limit(1))
    prior_decisions = db.scalars(select(AuditLog).where(
        AuditLog.claim_id == claim_id, AuditLog.action == "human_decision",
    ).order_by(AuditLog.log_id.desc()))
    latest_document_request = next((event.log_id for event in prior_decisions
                                    if (event.details or {}).get("decision") == "request_documents"), None)
    additions_since = max((value for value in (latest_resubmission, latest_document_request) if value is not None), default=0)
    additions_query = select(AuditLog).where(
        AuditLog.claim_id == claim_id,
        AuditLog.action.in_(("claimant_claim_edited", "claimant_evidence_added")),
    )
    additions_query = additions_query.where(AuditLog.log_id > additions_since)
    additions = list(db.scalars(additions_query.order_by(AuditLog.log_id)))
    added_documents = [event.details["document_id"] for event in additions
                       if event.action == "claimant_evidence_added" and event.details.get("doc_type") != "photo"]
    added_photos = [event.details["document_id"] for event in additions
                    if event.action == "claimant_evidence_added" and event.details.get("doc_type") == "photo"]
    description_updated = any(
        event.action == "claimant_claim_edited"
        and "incident_description" in (event.details or {}).get("fields", [])
        for event in additions
    )

    claim.status = "Under review"
    if added_photos:
        photo_documents = list(db.scalars(select(ClaimDocument).where(
            ClaimDocument.claim_id == claim_id,
            ClaimDocument.document_id.in_(added_photos),
        )))
        matches = find_photo_duplicate_matches(db, claim_id, photo_documents)
        record(db, claim, "system", "photo-duplicate-check", "photo_duplicate_check",
               {"phase": "resubmit", "checked_photo_ids": added_photos, "matches": matches})
    record(db, claim, "claimant", str(user.user_id), "claimant_resubmitted",
           {"incident_description_updated": description_updated,
            "added_document_ids": added_documents, "added_photo_ids": added_photos})
    db.commit()
    db.refresh(claim)
    return {"claim_id": claim_id, "status": claim.status}


@router.get("", response_model=list[ClaimOut])
def list_claims(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Claim).options(joinedload(Claim.policy)).order_by(Claim.created_at.desc())
    if user.role == "claimant":
        query = query.where(Claim.policy.has(Policy.user_id == user.user_id))
    return list(db.scalars(query))


@router.get("/{claim_id}", response_model=ClaimOut)
def get_claim(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return owned_claim(claim_id, user, db)


@router.post("/{claim_id}/submit")
def submit_claim(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role != "claimant":
        raise HTTPException(403, "Only claimants can submit claims")
    claim = owned_claim(claim_id, user, db)
    existing = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id)
                         .order_by(Recommendation.created_at.desc()))
    if existing is not None:
        return submission_response(claim_id, existing, user)
    docs = list(claim.documents)
    from backend.services.fraud import inspect_claim
    fraud = inspect_claim(db, claim); db.flush()
    level = risk_level(fraud.fraud_score)
    fraud_status = "scored" if fraud.fraud_score is not None else "not run"
    record(db, claim, "ai", "fraud-assessment", "fraud_model_assessment",
           {"status": fraud_status, "fraud_score": fraud.fraud_score,
            "score_percent": fraud.fraud_score * 100 if fraud.fraud_score is not None else None,
            "risk_level": level, "duplicate_flag": fraud.duplicate_flag,
            "duplicate_of": fraud.duplicate_of, "model_version": fraud.model_version})
    coverage = db.scalar(select(CoverageResult).where(CoverageResult.claim_id == claim_id).order_by(CoverageResult.result_id.desc()))
    if coverage is None:
        from backend.services.rag import assess_coverage
        coverage = CoverageResult(claim_id=claim_id, **assess_coverage(claim.policy, claim))
        db.add(coverage); db.flush()
    from backend.services.decision import recommend
    payload = recommend(claim, docs, list(claim.findings), fraud, coverage, fraud.inconsistencies)
    low_risk_clean_damage = (level == "Low" and not fraud.duplicate_flag and bool(claim.findings) and
                             all(f.damage_status == "confirmed" and not f.needs_review for f in claim.findings))
    auto_approved = payload["route"] == "proceed" and low_risk_clean_damage
    rec = Recommendation(claim_id=claim_id, **payload)
    db.add(rec); db.flush()
    record(db, claim, "ai", "decision-engine", "recommendation_created",
           {"route": rec.route, "evidence": rec.evidence, "recommendation_id": rec.recommendation_id})
    if claim.status == "Submitted":
        claim.status = "Approved" if auto_approved else "Under review"
    if auto_approved:
        record(db, claim, "ai", "decision-engine", "ai_auto_approved",
               {"recommendation_id": rec.recommendation_id, "fraud_score": fraud.fraud_score,
                "risk_level": level, "duplicate_flag": False})
        db.add(Notification(user_id=claim.policy.user_id, claim_id=claim_id,
                            message="Your claim status is now Approved.", is_read=False))
    db.commit()
    return submission_response(claim_id, rec, user)
