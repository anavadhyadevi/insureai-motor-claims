"""Deterministic, stored-value-based explanation helpers."""
import re

from backend.services.fraud import build_claim_features, risk_level
from backend.services.privacy import DOCUMENT_LABELS, claimant_counterfactual
from backend.services.claim_xai import find_claim_counterfactual


BLOCKED_REASON_TERMS = re.compile(r"\b(?:fraud\w*|risk\w*|duplicate\w*|suspicious\w*)\b", re.IGNORECASE)
def fraud_signal_caption(claim):
    """Use the same populated source-feature count as the fraud explanation."""
    provided_count = int(build_claim_features(claim).notna().sum(axis=1).iloc[0])
    return (f"Proxy model trained on US data, using about {provided_count} of 29 inputs. "
            "Information only; it does not decide the claim.")

AUDIT_TIMELINE_TEMPLATES = {
    "claim_submitted": lambda details: f"Claim #{details.get('claim_id', 'recorded')} was filed.",
    "fraud_model_assessment": lambda details: _fraud_event(details),
    "recommendation_created": lambda details: _recommendation_event(details),
    "ai_auto_approved": lambda details: "The claim was approved automatically after the existing checks.",
    "human_decision": lambda details: _decision_event(details),
    "decision_refused": lambda details: f"A second decision was blocked; the claim remained {details.get('current_status', 'unchanged')}.",
    "claimant_claim_edited": lambda details: "The claimant updated the incident description." if details.get("fields") else "The claimant saved the claim details.",
    "claimant_evidence_added": lambda details: f"The claimant added {DOCUMENT_LABELS.get(details.get('doc_type'), 'a document or photo').lower()}.",
    "claimant_resubmitted": lambda details: "The claimant resubmitted the claim for review.",
    "photo_duplicate_check": lambda details: _photo_check_event(details),
}


def contains_blocked_reason_terms(value: str | None) -> bool:
    return bool(value and BLOCKED_REASON_TERMS.search(value))


def format_audit_event(row: dict) -> str:
    """Format an investigator timeline sentence; unknown actions stay neutral."""
    action = row.get("action")
    details = row.get("details") if isinstance(row.get("details"), dict) else {}
    template = AUDIT_TIMELINE_TEMPLATES.get(action)
    if action == "claim_submitted" and not details.get("claim_id") and row.get("claim_id"):
        details = {**details, "claim_id": row["claim_id"]}
    return template(details) if template else "The claim record was updated."


def _fraud_event(details):
    status = details.get("status")
    level = details.get("risk_level")
    if status and status not in {"scored", "complete", "completed"}:
        return "The automated review signal is unavailable."
    return f"The automated review signal is {level}." if level in {"Low", "Medium", "High"} else "The automated review signal is unavailable."


def _recommendation_event(details):
    labels = {"human_review": "investigator review", "request_documents": "a request for more documents", "proceed": "the next assessment step"}
    return f"The initial checks sent this claim to {labels.get(details.get('route'), 'the next assessment step')}."


def _decision_event(details):
    labels = {"approve": "approved", "reject": "rejected", "request_documents": "requested more documents"}
    result = f"The investigator {labels.get(details.get('decision'), 'recorded a decision')}."
    reason = details.get("reason")
    return f"{result} Reason: {reason}" if isinstance(reason, str) and reason.strip() else result


def _photo_check_event(details):
    matches = details.get("matches") or details.get("matched_claim_ids") or []
    if matches:
        first = matches[0]
        claim_id = first.get("matched_claim_id", first.get("claim_id")) if isinstance(first, dict) else first
        return f"The added photo resembles a photo already attached to claim #{claim_id}." if claim_id else "A similar photo was found among the claims checked."
    return "No similar photo was found among the claims checked."


def build_investigator_checklist(claim, documents, findings, fraud, coverage, recommendation, audit_rows=()):
    from backend.services.decision import REQUIRED

    received = sorted({document.doc_type for document in documents})
    missing = sorted(REQUIRED - set(received))
    latest_duplicate = next((row for row in reversed(list(audit_rows)) if row.get("action") == "photo_duplicate_check"), None)
    duplicate_details = latest_duplicate.get("details", {}) if latest_duplicate else {}
    matches = duplicate_details.get("matches") or duplicate_details.get("matched_claim_ids") or []
    duplicate_flag = getattr(fraud, "duplicate_flag", None) if fraud is not None else None
    if matches:
        duplicate = {"state": "similar_photo_found", "claim_id": (matches[0].get("matched_claim_id", matches[0].get("claim_id")) if isinstance(matches[0], dict) else matches[0])}
    elif duplicate_flag is True:
        duplicate = {"state": "similar_photo_found", "claim_id": getattr(fraud, "duplicate_of", None)}
    elif duplicate_flag is False:
        duplicate = {"state": "no_similar_photo_found"}
    else:
        duplicate = {"state": "not_recorded"}

    finding_lines = []
    photo_documents = {document.document_id: document for document in documents if document.doc_type == "photo"}
    findings_by_photo = {}
    for finding in findings:
        part = getattr(finding, "part", None) or "vehicle part"
        status = getattr(finding, "damage_status", None)
        if status == "confirmed":
            sentence = f"The photo review marked {part} as Confirmed."
        elif status == "possible":
            sentence = f"The photo review marked {part} as Possible and it needs another look."
        else:
            sentence = f"The finding for {part} needs another look."
        document_id = getattr(finding, "document_id", None)
        line = {"finding_id": getattr(finding, "finding_id", None), "part": part, "label": status, "sentence": sentence}
        finding_lines.append(line)
        findings_by_photo.setdefault(document_id, []).append(line)

    photo_groups = []
    for document_id, grouped_findings in findings_by_photo.items():
        document = photo_documents.get(document_id)
        photo_groups.append({
            "document_id": document_id,
            "filename": (getattr(document, "original_filename", None) if document else None) or "Source photo unavailable",
            "uploaded_at": getattr(document, "uploaded_at", None) if document else None,
            "findings": grouped_findings,
        })

    confirmed_count = sum(finding.get("label") == "confirmed" for finding in finding_lines)
    possible_count = sum(finding.get("label") == "possible" for finding in finding_lines)
    review_count = len(finding_lines) - confirmed_count - possible_count
    finding_summary = (
        f"{confirmed_count} Confirmed, {possible_count} Possible, {review_count} needs another look "
        f"across {len(photo_groups)} photo{'s' if len(photo_groups) != 1 else ''}"
    )

    score = getattr(fraud, "fraud_score", None) if fraud is not None else None
    band = risk_level(score) if score is not None else None
    fraud_signal = {
        "text": f"The stored review signal is {band}." if band in {"Low", "Medium", "High"} else "No automated review signal is available for this claim.",
        "level": band if band in {"Low", "Medium", "High"} else None,
        "caption": fraud_signal_caption(claim),
    }

    if missing:
        first = DOCUMENT_LABELS.get(missing[0], "required document")
        start_here = f"Start with the missing {first}."
    elif any(f.get("label") == "possible" for f in finding_lines):
        start_here = "Start by reviewing the Possible damage finding."
    elif duplicate["state"] == "similar_photo_found":
        start_here = "Start by reviewing the similar photo match."
    else:
        start_here = "Review the source documents and coverage details before deciding."

    what_changes = "This comparison is not applicable to a completed decision." if claim.status in {"Approved", "Rejected"} else "No saved recommendation is available for comparison."
    if recommendation is not None and claim.status not in {"Approved", "Rejected"}:
        candidate = find_claim_counterfactual(
            claim, documents, findings, fraud, coverage,
            getattr(fraud, "inconsistencies", None), expected_route=recommendation.route,
        )
        what_changes = claimant_counterfactual(candidate) or "No tested document or finding change alters the next step under the current checks."
        what_changes = what_changes.replace("your claim", "the claim")
        if candidate is None:
            from backend.services.decision import recommend
            baseline = recommend(claim, documents, findings, fraud, coverage, getattr(fraud, "inconsistencies", None))
            if baseline["route"] != recommendation.route:
                what_changes = "The claim evidence has changed since the saved assessment; refresh the assessment before comparing next steps."

    return {
        "documents": {"received": [DOCUMENT_LABELS.get(value, value) for value in received], "missing": [DOCUMENT_LABELS.get(value, value) for value in missing]},
        "duplicate_check": duplicate,
        "damage_findings": finding_lines,
        "damage_finding_summary": finding_summary,
        "damage_findings_by_photo": photo_groups,
        "fraud_signal": fraud_signal,
        "start_here": start_here,
        "what_would_change": what_changes,
    }
