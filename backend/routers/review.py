from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import AuditLog, Claim, CoverageResult, Decision, FraudResult, Notification, Recommendation, User
from backend.schemas import DecisionInput
from backend.security import require_roles
from backend.security_log import log_security_event
from backend.services.audit import record
from backend.services.fraud import risk_level

router = APIRouter(prefix="/api/review", tags=["review"])


DECIDABLE_STATUSES = {"Submitted", "Under review", "Documents requested"}
DOCUMENT_CONTENTS_NOT_VERIFIED = {
    "document_contents_verified": False,
    "document_contents_note": "Document contents not verified (extraction not connected).",
}


def _refuse_decision(db: Session, claim: Claim, decision: str, user_id: int | None = None):
    if claim.status in {"Approved", "Rejected"}:
        message = f"Claim is already {claim.status}; decisions are final."
    else:
        message = "This claim status cannot be decided. Only Submitted, Under review, or Documents requested claims can be decided."
    record(db, claim, "system", "decision-guard", "decision_refused",
           {"attempted_decision": decision, "current_status": claim.status})
    db.commit()
    log_security_event("decision_refused", user_id=user_id, claim_id=claim.claim_id)
    raise HTTPException(409, message)


@router.get("/summary")
def summary(_user: User = Depends(require_roles("investigator")), db: Session = Depends(get_db)):
    statuses = ("Submitted", "Under review", "Approved", "Rejected", "Documents requested")
    grouped_statuses = dict(db.execute(select(Claim.status, func.count(Claim.claim_id)).group_by(Claim.status)).all())
    cases_by_status = {status: grouped_statuses.get(status, 0) for status in statuses}
    total_cases = db.scalar(select(func.count(Claim.claim_id))) or 0

    fraud_rows = db.scalars(select(FraudResult).order_by(
        FraudResult.claim_id, FraudResult.checked_at.desc(), FraudResult.result_id.desc())).all()
    risk_split = {"Low": 0, "Medium": 0, "High": 0}
    risk_by_claim = {}
    for fraud in fraud_rows:
        if fraud.claim_id in risk_by_claim:
            continue
        level = risk_level(fraud.fraud_score)
        risk_by_claim[fraud.claim_id] = level
        if level in risk_split:
            risk_split[level] += 1

    recent = db.scalars(select(Claim).options(joinedload(Claim.policy))
                        .order_by(Claim.created_at.desc(), Claim.claim_id.desc()).limit(5)).all()
    recent_cases = [{"claim_id": claim.claim_id, "status": claim.status,
                     "incident_date": claim.incident_date, "created_at": claim.created_at,
                     "claimed_amount": claim.claimed_amount,
                     "sum_insured": claim.policy.sum_insured,
                     "vehicle_number": claim.policy.vehicle_number,
                     "priority": risk_by_claim.get(claim.claim_id) == "High"}
                    for claim in recent]
    return {"total_cases": total_cases, "cases_by_status": cases_by_status,
            "priority_cases": sum(1 for level in risk_by_claim.values() if level == "High"),
            "fraud_risk_levels": risk_split, "scored_cases": sum(risk_split.values()),
            "recent_cases": recent_cases}


@router.get("/queue")
def queue(_user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    claims = db.scalars(select(Claim).options(joinedload(Claim.policy)).where(Claim.status.in_(["Submitted", "Under review", "Documents requested"])))
    rows = []
    for claim in claims:
        fraud = db.scalar(select(FraudResult).where(FraudResult.claim_id == claim.claim_id)
                          .order_by(FraudResult.checked_at.desc()))
        level = risk_level(fraud.fraud_score) if fraud else None
        rows.append({"claim_id": claim.claim_id, "status": claim.status, "incident_date": claim.incident_date,
                     "claimed_amount": claim.claimed_amount, "sum_insured": claim.policy.sum_insured,
                     "vehicle_number": claim.policy.vehicle_number,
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
            "model_version": fraud.model_version if fraud else None,
            **DOCUMENT_CONTENTS_NOT_VERIFIED}


@router.post("/{claim_id}/decision")
def decide(claim_id: int, payload: DecisionInput, user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    """Record a decision; rejection reasons are required and claimant-visible in the claim explanation."""
    claim = db.scalar(select(Claim).where(Claim.claim_id == claim_id).with_for_update())
    if not claim:
        raise HTTPException(404, "Claim not found")
    if claim.status not in DECIDABLE_STATUSES:
        _refuse_decision(db, claim, payload.decision, user.user_id)
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    if not rec:
        log_security_event("decision_refused", user_id=user.user_id, claim_id=claim_id)
        raise HTTPException(409, "Submit the claim for AI recommendation before recording a decision")
    recommended_decision = {"proceed": "approve", "request_documents": "request_documents"}.get(rec.route)
    override = recommended_decision is not None and payload.decision != recommended_decision
    if payload.decision == "reject" and not (payload.reason and payload.reason.strip()):
        raise HTTPException(422, "A written reason is required when rejecting a claim; the claimant will see it.")
    if override and not (payload.reason and payload.reason.strip()):
        raise HTTPException(422, "A reason is required when overriding the AI recommendation")
    status = {"approve": "Approved", "reject": "Rejected", "request_documents": "Documents requested"}[payload.decision]
    updated = db.execute(update(Claim).where(
        Claim.claim_id == claim_id, Claim.status.in_(DECIDABLE_STATUSES),
    ).values(status=status).execution_options(synchronize_session=False))
    if updated.rowcount != 1:
        db.refresh(claim)
        _refuse_decision(db, claim, payload.decision, user.user_id)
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
    log_security_event("claim_decision", user_id=user.user_id, claim_id=claim_id)
    return {"decision_id": decision.decision_id, "claim_id": claim_id, "status": status,
            "overrides_ai": override, **DOCUMENT_CONTENTS_NOT_VERIFIED}
