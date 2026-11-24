from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AuditLog, CoverageResult, DamageFinding, Recommendation, User
from backend.security import current_user, owned_claim
from backend.services.privacy import claimant_findings, claimant_recommendation, claimant_timeline, COVERAGE_TEXT

router = APIRouter(prefix="/api/claims", tags=["claim evidence"])


@router.get("/{claim_id}/explanation")
def explanation(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owned_claim(claim_id, user, db)
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    coverage = db.scalars(select(CoverageResult).where(CoverageResult.claim_id == claim_id)).all()
    findings = db.scalars(select(DamageFinding).where(DamageFinding.claim_id == claim_id)).all()
    recommendation = None
    if rec is not None:
        recommendation = {"route": rec.route, "reasoning": rec.reasoning, "evidence": rec.evidence}
        if user.role == "claimant":
            recommendation = claimant_recommendation(rec.route, rec.evidence)
    coverage_rows = [{"coverage_status": c.coverage_status, "explanation": c.explanation,
                      "clause_ref": c.clause_ref} for c in coverage]
    finding_rows = [{"finding_id": f.finding_id, "part": f.part, "damage_type": f.damage_type,
                     "severity": f.severity, "damage_status": f.damage_status,
                     "needs_review": f.needs_review, "confidence": f.confidence} for f in findings]
    if user.role == "claimant":
        coverage_rows = [{**row, "coverage_status": COVERAGE_TEXT, "explanation": COVERAGE_TEXT}
                         for row in coverage_rows]
        finding_rows = claimant_findings(finding_rows)
    return {"claim_id": claim_id, "recommendation": recommendation,
            "coverage": coverage_rows, "findings": finding_rows}


@router.get("/{claim_id}/timeline")
def timeline(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owned_claim(claim_id, user, db)
    rows = db.scalars(select(AuditLog).where(AuditLog.claim_id == claim_id).order_by(AuditLog.logged_at))
    events = [{"action": r.action, "actor_type": r.actor_type, "actor": r.actor,
               "details": r.details, "logged_at": r.logged_at} for r in rows]
    return claimant_timeline(events) if user.role == "claimant" else events
