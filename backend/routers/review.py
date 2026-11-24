from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import AuditLog, Claim, CoverageResult, Decision, FraudResult, Notification, Recommendation, User
from backend.schemas import DecisionInput
from backend.security import current_user, owned_claim, require_roles
from backend.services.audit import record

router = APIRouter(prefix="/api/review", tags=["review"])


@router.get("/queue")
def queue(_user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    claims = db.scalars(select(Claim).options(joinedload(Claim.policy)).where(Claim.status.in_(["Submitted", "Under review", "Documents requested"])))
    return [{"claim_id": c.claim_id, "status": c.status, "incident_date": c.incident_date,
             "claimed_amount": c.claimed_amount, "vehicle_number": c.policy.vehicle_number} for c in claims]


@router.get("/{claim_id}/decision")
def get_recommendation(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owned_claim(claim_id, user, db)
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    if not rec:
        raise HTTPException(404, "No recommendation yet")
    return {"route": rec.route, "reasoning": rec.reasoning, "evidence": rec.evidence, "confidence": rec.confidence}


@router.post("/{claim_id}/decision")
def decide(claim_id: int, payload: DecisionInput, user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    claim = db.get(Claim, claim_id)
    if not claim:
        raise HTTPException(404, "Claim not found")
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    if not rec:
        raise HTTPException(409, "Submit the claim for AI recommendation before recording a decision")
    recommended_decision = {"proceed": "approve", "request_documents": "request_documents"}.get(rec.route)
    override = recommended_decision is not None and payload.decision != recommended_decision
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
