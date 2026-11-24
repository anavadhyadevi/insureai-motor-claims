from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import Claim, CoverageResult, FraudResult, Policy, Recommendation, User
from backend.schemas import ClaimCreate, ClaimOut
from backend.security import current_user, owned_claim
from backend.services.audit import record

router = APIRouter(prefix="/api/claims", tags=["claims"])


@router.post("", response_model=ClaimOut, status_code=201)
def create_claim(payload: ClaimCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    policy = db.get(Policy, payload.policy_id)
    if not policy or (user.role == "claimant" and policy.user_id != user.user_id):
        raise HTTPException(404, "Policy not found")
    claim = Claim(**payload.model_dump())
    db.add(claim); db.commit(); db.refresh(claim)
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
    docs = list(claim.documents)
    fraud = db.scalar(select(FraudResult).where(FraudResult.claim_id == claim_id).order_by(FraudResult.checked_at.desc()))
    if fraud is None:
        from backend.services.fraud import inspect_claim
        fraud = inspect_claim(db, claim); db.flush()
    coverage = db.scalar(select(CoverageResult).where(CoverageResult.claim_id == claim_id).order_by(CoverageResult.result_id.desc()))
    if coverage is None:
        from backend.services.rag import assess_coverage
        coverage = CoverageResult(claim_id=claim_id, **assess_coverage(claim.policy, claim))
        db.add(coverage); db.flush()
    from backend.services.decision import recommend
    payload = recommend(claim, docs, list(claim.findings), fraud, coverage, fraud.inconsistencies)
    rec = Recommendation(claim_id=claim_id, **payload)
    db.add(rec); db.flush()
    record(db, claim, "ai", "decision-engine", "recommendation_created",
           {"route": rec.route, "evidence": rec.evidence, "recommendation_id": rec.recommendation_id})
    if claim.status == "Submitted":
        claim.status = "Under review"
    db.commit()
    # Fraud score and duplicate details are intentionally excluded from claimant response.
    return {"claim_id": claim_id, "route": rec.route, "reasoning": rec.reasoning,
            "evidence": rec.evidence, "confidence": rec.confidence,
            "module_notes": ["Fraud scoring model is not connected.", "Document extraction is not connected.",
                             "Policy wording retrieval is not connected."]}
