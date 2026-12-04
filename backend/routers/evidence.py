import mimetypes
from pathlib import Path

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AuditLog, ClaimDocument, CoverageResult, DamageFinding, Decision, FraudResult, Recommendation, User
from backend.security import current_user, owned_claim
from backend.services.privacy import (
    claimant_counterfactual, claimant_findings_with_geometry, claimant_recommendation, claimant_system_assessment,
    claimant_timeline, COVERAGE_TEXT, claimant_safe_reason,
)
from backend.services.decision import REQUIRED
from backend.services.claim_xai import find_claim_counterfactual
from backend.services.extraction import normalize_extracted_fields
from backend.services.approval import money_text
from backend.services.expected_amount import comparison_sentence
from backend.services.readable_xai import build_investigator_checklist, format_audit_event

router = APIRouter(prefix="/api/claims", tags=["claim evidence"])


@router.get("/{claim_id}/explanation")
def explanation(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    claim = owned_claim(claim_id, user, db)
    rec = db.scalar(select(Recommendation).where(Recommendation.claim_id == claim_id).order_by(Recommendation.created_at.desc()))
    coverage = db.scalars(select(CoverageResult).where(CoverageResult.claim_id == claim_id)
                          .order_by(CoverageResult.result_id)).all()
    findings = db.scalars(select(DamageFinding).where(DamageFinding.claim_id == claim_id)).all()
    recommendation = None
    if rec is not None:
        recommendation = {"route": rec.route, "reasoning": rec.reasoning, "evidence": rec.evidence}
        if user.role == "claimant":
            recommendation = claimant_recommendation(rec.route, rec.evidence)
    coverage_rows = [{"coverage_status": c.coverage_status, "explanation": c.explanation,
                      "clause_ref": c.clause_ref} for c in coverage]
    finding_rows = [{"finding_id": f.finding_id, "part": f.part, "damage_type": f.damage_type,
                     "document_id": f.document_id,
                     "severity": f.severity, "damage_status": f.damage_status,
                     "needs_review": f.needs_review, "confidence": f.confidence} for f in findings]
    if user.role == "claimant":
        coverage_rows = [{**row, "coverage_status": COVERAGE_TEXT, "explanation": COVERAGE_TEXT}
                         for row in coverage_rows]
        geometry_rows = [
            {**row, "document_id": finding.document_id, "box": finding.box}
            for row, finding in zip(finding_rows, findings)
        ]
        finding_rows = claimant_findings_with_geometry(geometry_rows)
    result = {"claim_id": claim_id, "recommendation": recommendation,
              "coverage": coverage_rows, "findings": finding_rows}
    documents = db.scalars(select(ClaimDocument).where(ClaimDocument.claim_id == claim_id)).all()
    received = sorted({document.doc_type for document in documents})
    missing = sorted(REQUIRED - set(received))
    result["documents"] = {"received": received, "missing": missing}
    if user.role == "claimant":
        decision = db.scalar(select(Decision).where(Decision.claim_id == claim_id).order_by(Decision.decided_at.desc()))
        result["decision"] = {
            "outcome": claim.status,
            "decided_by": "Claims investigator" if decision else "Claims processing",
            "decided_at": decision.decided_at if decision else claim.updated_at,
            "reason": claimant_safe_reason(decision.reason) if decision else None,
            "approved_amount": money_text(claim.approved_amount) if claim.approved_amount is not None else None,
            "approval_breakdown": claim.approval_breakdown,
        }
        if claim.status in {"Approved", "Rejected"}:
            result["decision"]["expected_amount"] = str(claim.expected_amount) if claim.expected_amount is not None else None
            result["decision"]["expected_breakdown"] = claim.expected_breakdown
            result["decision"]["expected_comparisons"] = {
                "claimed": comparison_sentence(claim.expected_amount, claim.claimed_amount, "claimed"),
                "approved": comparison_sentence(claim.expected_amount, claim.approved_amount, "approved"),
            }
        result["next_steps"] = (["Upload the missing documents: " + ", ".join(missing) + "."] if missing
                                 else ["Contact your insurer for help with your claim."])
        result["system_assessment"] = claimant_system_assessment(
            rec.evidence if rec is not None else [], finding_rows)
        result["what_would_change"] = None
        if rec is not None and claim.status not in {"Approved", "Rejected"}:
            fraud = db.scalar(select(FraudResult).where(FraudResult.claim_id == claim_id)
                              .order_by(FraudResult.checked_at.desc(), FraudResult.result_id.desc()))
            latest_coverage = coverage[-1] if coverage else None
            candidate = find_claim_counterfactual(
                claim, documents, findings, fraud, latest_coverage,
                getattr(fraud, "inconsistencies", None), expected_route=rec.route,
            )
            result["what_would_change"] = claimant_counterfactual(candidate)
    elif user.role in {"investigator", "admin"}:
        result["expected_amount"] = str(claim.expected_amount) if claim.expected_amount is not None else None
        result["expected_breakdown"] = claim.expected_breakdown
        result["expected_comparisons"] = {
            "claimed": comparison_sentence(claim.expected_amount, claim.claimed_amount, "claimed"),
            "approved": comparison_sentence(claim.expected_amount, claim.approved_amount, "approved"),
        }
        result["document_files"] = [{
            "document_id": document.document_id,
            "doc_type": document.doc_type,
            "original_filename": document.original_filename or Path(document.file_path).name,
            "content_type": (document.content_type or
                             mimetypes.guess_type(document.original_filename or document.file_path)[0] or
                             "application/octet-stream"),
            "uploaded_at": document.uploaded_at,
        } for document in documents]
        result["extracted_documents"] = [{
            "document_id": document.document_id,
            "doc_type": document.doc_type,
            "extracted_fields": normalize_extracted_fields(document.extracted_fields),
        } for document in documents]
        fraud = db.scalar(select(FraudResult).where(FraudResult.claim_id == claim_id)
                          .order_by(FraudResult.checked_at.desc(), FraudResult.result_id.desc()))
        latest_coverage = coverage[-1] if coverage else None
        audit_rows = [{"action": row.action, "details": row.details or {}} for row in
                      db.scalars(select(AuditLog).where(AuditLog.claim_id == claim_id).order_by(AuditLog.logged_at)).all()]
        result["readable_xai"] = build_investigator_checklist(
            claim, documents, findings, fraud, latest_coverage, rec, audit_rows,
        )
        if claim.status in {"Approved", "Rejected"}:
            decision = db.scalar(select(Decision).where(Decision.claim_id == claim_id)
                                 .order_by(Decision.decided_at.desc()))
            investigator = db.get(User, decision.investigator_id) if decision else None
            result["decision"] = {
                "outcome": claim.status,
                "decided_by": investigator.name if investigator else "Claims processing",
                "decided_at": decision.decided_at if decision else claim.updated_at,
                "reason": decision.reason if decision else None,
                "approved_amount": money_text(claim.approved_amount) if claim.approved_amount is not None else None,
                "approval_breakdown": claim.approval_breakdown,
            }
    return result


@router.get("/{claim_id}/timeline")
def timeline(claim_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owned_claim(claim_id, user, db)
    rows = db.scalars(select(AuditLog).where(AuditLog.claim_id == claim_id).order_by(AuditLog.logged_at))
    events = [{"action": r.action, "actor_type": r.actor_type, "actor": r.actor,
               "details": r.details, "logged_at": r.logged_at, "claim_id": r.claim_id} for r in rows]
    if user.role != "claimant":
        for event in events:
            event["summary"] = format_audit_event(event)
    return claimant_timeline(events) if user.role == "claimant" else events
