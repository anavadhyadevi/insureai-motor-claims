from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import Claim, CoverageResult, Policy, Recommendation, User
from backend.models import Notification
from backend.schemas import ClaimCreate, ClaimOut
from backend.security import current_user, owned_claim
from backend.services.audit import record
from backend.services.privacy import claimant_recommendation
from backend.services.fraud import risk_level

router = APIRouter(prefix="/api/claims", tags=["claims"])


def submission_response(claim_id: int, recommendation: Recommendation, user: User) -> dict:
    module_notes = ["Fraud assessment is advisory and may be unavailable if scoring could not run.",
                    "Document extraction is not connected.", "Policy wording retrieval is not connected."]
    if user.role == "claimant":
        safe = claimant_recommendation(recommendation.route, recommendation.evidence)
        return {"claim_id": claim_id, **safe, "module_notes": []}
    return {"claim_id": claim_id, "route": recommendation.route,
            "reasoning": recommendation.reasoning, "evidence": recommendation.evidence,
            "confidence": recommendation.confidence, "module_notes": module_notes}


@router.post("", response_model=ClaimOut, status_code=201)
def create_claim(payload: ClaimCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    policy = db.get(Policy, payload.policy_id)
    if not policy or (user.role == "claimant" and policy.user_id != user.user_id):
        raise HTTPException(404, "Policy not found")
    claim = Claim(**payload.model_dump())
    db.add(claim); db.flush()
    record(db, claim, "claimant", str(user.user_id), "claim_submitted", {})
    db.commit(); db.refresh(claim)
    return claim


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
