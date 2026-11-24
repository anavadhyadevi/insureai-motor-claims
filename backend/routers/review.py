from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import AuditLog, Claim, CoverageResult, Decision, FraudResult, Notification, Recommendation, User
from backend.schemas import DecisionInput
from backend.security import require_roles
from backend.services.audit import record
from backend.services.fraud import risk_level

router = APIRouter(prefix="/api/review", tags=["review"])


@router.get("/queue")
def queue(_user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    claims = db.scalars(select(Claim).options(joinedload(Claim.policy)).where(Claim.status.in_(["Submitted", "Under review", "Documents requested"])))
    rows = []
    for claim in claims:
        fraud = db.scalar(select(FraudResult).where(FraudResult.claim_id == claim.claim_id)
                          .order_by(FraudResult.checked_at.desc()))
        level = risk_level(fraud.fraud_score) if fraud else None
        rows.append({"claim_id": claim.claim_id, "status": claim.status, "incident_date": claim.incident_date,
                     "claimed_amount": claim.claimed_amount, "vehicle_number": claim.policy.vehicle_number,
                     "fraud_score": fraud.fraud_score if fraud else None,
                     "score_percent": fraud.fraud_score * 100 if fraud and fraud.fraud_score is not None else None,
                     "risk_level": level, "priority": level == "High",
                     "duplicate_flag": fraud.duplicate_flag if fraud else None,
                     "duplicate_of": fraud.duplicate_of if fraud else None,
                     "model_version": fraud.model_version if fraud else None,
                     "fraud_status": ("scored" if fraud and fraud.fraud_score is not None else
                                      "not run" if fraud else "not checked")})
    return rows


@router.get("/{claim_id}/decision")
def get_recommendation(claim_id: int, user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    if not db.get(Claim, claim_id):
        raise HTTPException(404, "Claim not found")
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    if not rec:
        raise HTTPException(404, "No recommendation yet")
    fraud = db.scalar(select(FraudResult).where(FraudResult.claim_id == claim_id)
                      .order_by(FraudResult.checked_at.desc()))
    level = risk_level(fraud.fraud_score) if fraud else None
    return {"route": rec.route, "reasoning": rec.reasoning, "evidence": rec.evidence,
            "confidence": rec.confidence,
            "fraud_score": fraud.fraud_score if fraud else None,
            "score_percent": fraud.fraud_score * 100 if fraud and fraud.fraud_score is not None else None,
            "risk_level": level, "priority": level == "High",
            "duplicate_flag": fraud.duplicate_flag if fraud else None,
            "duplicate_of": fraud.duplicate_of if fraud else None,
            "model_version": fraud.model_version if fraud else None}


@router.post("/{claim_id}/decision")
def decide(claim_id: int, payload: DecisionInput, user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    """Record a decision; rejection reasons are required and claimant-visible in the claim explanation."""
    claim = db.get(Claim, claim_id)
    if not claim:
        raise HTTPException(404, "Claim not found")
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    if not rec:
        raise HTTPException(409, "Submit the claim for AI recommendation before recording a decision")
    recommended_decision = {"proceed": "approve", "request_documents": "request_documents"}.get(rec.route)
    override = recommended_decision is not None and payload.decision != recommended_decision
    if payload.decision == "reject" and not (payload.reason and payload.reason.strip()):
        raise HTTPException(422, "A written reason is required when rejecting a claim; the claimant will see it.")
    if override and not (payload.reason and payload.reason.strip()):
        raise HTTPException(422, "A reason is required when overriding the AI recommendation")
    status = {"approve": "Approved", "reject": "Rejected", "request_documents": "Documents requested"}[payload.decision]
    claim.status = status
    decision = Decision(claim_id=claim_id, recommendation_id=rec.recommendation_id,
                        investigator_id=user.user_id, decision=payload.decision, overrides_ai=override,
                        reason=payload.reason.strip() if payload.reason else None)
    db.add(decision)
    record(db, claim, "investigator", str(user.user_id), "human_decision",
           {"decision": payload.decision, "overrides_ai": override, "reason": decision.reason})
    db.add(Notification(user_id=claim.policy.user_id, claim_id=claim_id,
                        message=f"Your claim status is now {status}.", is_read=False))
    db.commit()
    return {"decision_id": decision.decision_id, "claim_id": claim_id, "status": status,
            "overrides_ai": override}
