from fastapi import APIRouter, Depends, HTTPException
from decimal import Decimal
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import AuditLog, Claim, ClaimDocument, CoverageResult, Decision, FraudResult, Notification, Recommendation, User
from backend.schemas import DecisionInput, ExpectedAmountInput
from backend.security import require_roles
from backend.security_log import log_security_event
from backend.services.audit import record
from backend.services.fraud import risk_level
from backend.services.approval import calculate_approval, extracted_amount, money, money_text
from backend.services.expected_amount import amount_snapshot, comparison_sentence, resolve_schedule_rates, vehicle_age_years
from backend.services.readable_xai import contains_blocked_reason_terms

router = APIRouter(prefix="/api/review", tags=["review"])


DECIDABLE_STATUSES = {"Submitted", "Under review", "Documents requested"}
DOCUMENT_CONTENTS_NOT_VERIFIED = {
    "document_contents_verified": False,
    "document_contents_note": "Document contents not verified (extraction not connected).",
}


def _build_approval_snapshot(claim: Claim, payload: DecisionInput, db: Session):
    if payload.approved_amount is None:
        raise HTTPException(422, "Enter the approved amount before approving this claim.")
    if payload.source_document_id is None or payload.source_amount is None:
        raise HTTPException(422, "Select an invoice or repair estimate and enter its reviewed amount.")
    source_document = db.get(ClaimDocument, payload.source_document_id)
    if (source_document is None or source_document.claim_id != claim.claim_id
            or source_document.doc_type not in {"invoice", "repair_estimate"}):
        raise HTTPException(422, "The selected amount source must be this claim's invoice or repair estimate.")

    try:
        source_amount = money(payload.source_amount)
        deductible = money(claim.policy.deductible)
        sum_insured = money(claim.policy.sum_insured)
        adjustment = money(payload.adjustment_amount)
        entered_amount = money(payload.approved_amount)
        claimed_amount = money(claim.claimed_amount)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error

    if sum_insured < Decimal("0.00") or deductible < Decimal("0.00"):
        raise HTTPException(422, "Policy deductible and sum insured must be valid non-negative amounts.")
    expected_snapshot = claim.expected_breakdown if isinstance(claim.expected_breakdown, dict) else None
    expected_amount = None
    if (claim.expected_amount is not None and expected_snapshot
            and expected_snapshot.get("available") is True):
        expected_amount = money(claim.expected_amount)
    calculation = calculate_approval(source_amount, deductible, sum_insured, adjustment,
                                     expected_amount=expected_amount)
    if entered_amount != calculation["approved_amount"]:
        raise HTTPException(422, f"Approved amount must match the breakdown: {money_text(calculation['approved_amount'])}.")
    if (entered_amount != claimed_amount or adjustment != Decimal("0.00")) and not (payload.reason and payload.reason.strip()):
        raise HTTPException(422, "A written reason is required when the approved amount differs from the claimed amount or an adjustment is applied.")

    extracted = source_document.extracted_fields if isinstance(source_document.extracted_fields, dict) else {}
    extracted_fields = extracted.get("fields") if isinstance(extracted.get("fields"), dict) else extracted
    originally_extracted = extracted_amount(extracted_fields)
    snapshot = {
        "source_document_id": source_document.document_id,
        "source_document_type": source_document.doc_type,
        "extracted_source_amount": money_text(originally_extracted) if originally_extracted is not None else None,
        **{key: money_text(value) for key, value in calculation.items() if isinstance(value, Decimal)},
        "uses_expected_amount": calculation["uses_expected_amount"],
        "expected_amount": (money_text(expected_amount) if expected_amount is not None else None),
        "depreciation_note": (None if expected_amount is not None else
                              "No depreciation applied: save an expected amount snapshot first"),
        "adjustment_reason": payload.reason.strip() if adjustment != Decimal("0.00") and payload.reason else None,
    }
    return entered_amount, snapshot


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
                     "claimed_amount": money_text(claim.claimed_amount),
                     "approved_amount": money_text(claim.approved_amount) if claim.approved_amount is not None else None,
                     "sum_insured": money_text(claim.policy.sum_insured),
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
                     "claimed_amount": money_text(claim.claimed_amount), "sum_insured": money_text(claim.policy.sum_insured),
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
    claim = db.get(Claim, claim_id)
    if not claim:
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
            "claimed_amount": money_text(claim.claimed_amount),
            "approved_amount": money_text(claim.approved_amount) if claim.approved_amount is not None else None,
            "approval_breakdown": claim.approval_breakdown,
            "policy_money": {"deductible": money_text(claim.policy.deductible),
                             "sum_insured": money_text(claim.policy.sum_insured)},
            **DOCUMENT_CONTENTS_NOT_VERIFIED}


def _expected_payload(claim):
    snapshot = claim.expected_breakdown
    return {"expected_amount": str(claim.expected_amount) if claim.expected_amount is not None else None,
            "expected_breakdown": snapshot,
            "comparisons": {
                "claimed": comparison_sentence(claim.expected_amount, claim.claimed_amount, "claimed"),
                "approved": comparison_sentence(claim.expected_amount, claim.approved_amount, "approved"),
            }}


@router.get("/{claim_id}/expected-amount")
def get_expected_amount(claim_id: int, _user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    claim = db.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(404, "Claim not found")
    return _expected_payload(claim)


@router.post("/{claim_id}/expected-amount")
def save_expected_amount(claim_id: int, payload: ExpectedAmountInput,
                         _user: User = Depends(require_roles("investigator", "admin")), db: Session = Depends(get_db)):
    claim = db.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(404, "Claim not found")
    if claim.status not in DECIDABLE_STATUSES:
        raise HTTPException(409, "Expected amount is read-only after a final decision.")
    doc = db.get(ClaimDocument, payload.source_document_id)
    if doc is None or doc.claim_id != claim_id or doc.doc_type not in {"invoice", "repair_estimate"}:
        raise HTTPException(422, "Select this claim's invoice or repair estimate as the source document.")
    rates = {}
    schedule = claim.policy.depreciation_schedule_key
    age = (vehicle_age_years(claim.policy.vehicle_registration_year, claim.incident_date)
           if claim.policy.vehicle_registration_year is not None else Decimal("-1"))
    try:
        schedule, rates, used_default_schedule = resolve_schedule_rates(db, schedule, age)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    snapshot = amount_snapshot(
        amounts={"metal": payload.metal_amount, "rubber_plastic": payload.rubber_plastic_amount,
                 "glass": payload.glass_amount, "fibreglass": payload.fibreglass_amount,
                 "labour": payload.labour_amount},
        registration_year=claim.policy.vehicle_registration_year, incident_date=claim.incident_date,
        schedule_key=schedule, rates=rates, zero_depreciation=claim.policy.zero_depreciation,
        compulsory_deductible=claim.policy.deductible, voluntary_deductible=claim.policy.voluntary_deductible,
        voluntary_deductible_amount=claim.policy.voluntary_deductible_amount or 0,
        sum_insured=claim.policy.sum_insured, source_document_id=doc.document_id,
        used_default_schedule=used_default_schedule)
    if snapshot.get("available"):
        claim.expected_amount = Decimal(snapshot["expected_amount"])
        snapshot["comparisons"] = {
            "claimed": comparison_sentence(claim.expected_amount, claim.claimed_amount, "claimed"),
            "approved": comparison_sentence(claim.expected_amount, claim.approved_amount, "approved"),
        }
        claim.expected_breakdown = snapshot
    else:
        claim.expected_amount = None
        claim.expected_breakdown = snapshot
    db.commit()
    return _expected_payload(claim)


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
    if payload.reason and contains_blocked_reason_terms(payload.reason):
        raise HTTPException(422, "This reason is shown to the claimant. Please rewrite it without internal review terms.")
    if override and not (payload.reason and payload.reason.strip()):
        raise HTTPException(422, "A reason is required when overriding the AI recommendation")
    approval_snapshot = None
    approved_amount = None
    if payload.decision == "approve":
        approved_amount, approval_snapshot = _build_approval_snapshot(claim, payload, db)
    status = {"approve": "Approved", "reject": "Rejected", "request_documents": "Documents requested"}[payload.decision]
    updated = db.execute(update(Claim).where(
        Claim.claim_id == claim_id, Claim.status.in_(DECIDABLE_STATUSES),
    ).values(status=status).execution_options(synchronize_session=False))
    if updated.rowcount != 1:
        db.refresh(claim)
        _refuse_decision(db, claim, payload.decision, user.user_id)
    claim.status = status
    if payload.decision == "approve":
        claim.approved_amount = approved_amount
        claim.approval_breakdown = approval_snapshot
    decision = Decision(claim_id=claim_id, recommendation_id=rec.recommendation_id,
                        investigator_id=user.user_id, decision=payload.decision, overrides_ai=override,
                        reason=payload.reason.strip() if payload.reason else None)
    db.add(decision)
    record(db, claim, "investigator", str(user.user_id), "human_decision",
           {"decision": payload.decision, "overrides_ai": override, "reason": decision.reason,
            **({"approval_breakdown": approval_snapshot} if approval_snapshot is not None else {})})
    db.add(Notification(user_id=claim.policy.user_id, claim_id=claim_id,
                        message=f"Your claim status is now {status}.", is_read=False))
    db.commit()
    log_security_event("claim_decision", user_id=user.user_id, claim_id=claim_id)
    return {"decision_id": decision.decision_id, "claim_id": claim_id, "status": status,
            "overrides_ai": override,
            "approved_amount": money_text(approved_amount) if approved_amount is not None else None,
            "approval_breakdown": approval_snapshot,
            **DOCUMENT_CONTENTS_NOT_VERIFIED}
