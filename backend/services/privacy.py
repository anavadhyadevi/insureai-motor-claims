"""Serialization helpers for claimant-visible evidence."""

MISSING_DOCS_KEY = "missing_documents"
DOCUMENT_LABELS = {
    "claim_form": "Claim form",
    "fir": "FIR",
    "rc": "RC",
    "repair_estimate": "Repair estimate",
    "invoice": "Invoice",
    "photo": "Damage photo",
}
REVIEW_TEXT = "Your claim is with an investigator for review."
COVERAGE_TEXT = "Coverage will be confirmed by the investigator."


def claimant_recommendation(route: str, evidence: list) -> dict:
    if route == "human_review":
        message = REVIEW_TEXT
        safe_evidence = [{"reason": message, "points_to": "claim review"}]
    elif route == "request_documents":
        missing = []
        for item in evidence or []:
            points = item.get("points_to") if isinstance(item, dict) else None
            if isinstance(points, dict):
                missing.extend(points.get(MISSING_DOCS_KEY, []))
        missing = list(dict.fromkeys(missing))
        message = "We need more documents from you."
        if missing:
            labels = [DOCUMENT_LABELS.get(doc_type, "document") for doc_type in missing]
            message += " Missing: " + ", ".join(labels) + "."
        safe_evidence = [{"reason": message, "points_to": {MISSING_DOCS_KEY: missing}}]
    else:
        message = "Your claim has been submitted for processing."
        safe_evidence = [{"reason": message, "points_to": "claim status"}]
    result = {"route": message, "reasoning": message, "evidence": safe_evidence}
    return result


def claimant_system_assessment(evidence: list[dict], findings: list[dict]) -> list[str]:
    """Translate reviewer evidence into a small allowlist of claimant-safe statements."""
    reasons = [
        item.get("reason", "").casefold()
        for item in evidence or []
        if isinstance(item, dict) and isinstance(item.get("reason"), str)
    ]
    statements = []

    document_reasons = (
        "required documents are missing", "document extraction is not connected",
        "cross-document inconsistency", "extracted field has low confidence",
        "document fields have not been verified",
    )
    if any(any(marker in reason for marker in document_reasons) for reason in reasons):
        statements.append("We could not automatically verify your documents.")
    elif any("required documents and checks are present" in reason for reason in reasons):
        statements.append("We reviewed the documents submitted with your claim.")

    if any("coverage is uncertain" in reason for reason in reasons):
        statements.append("We could not yet confirm coverage against your policy wording.")

    if any(finding.get("damage_status") == "possible" for finding in findings or []):
        statements.append("Some damage findings were uncertain (Possible).")
    elif any("damage finding needs human review" in reason for reason in reasons):
        statements.append("Some damage findings need further review.")
    elif any("no damage findings are available" in reason for reason in reasons):
        statements.append("We could not identify damage findings from the submitted material.")

    return statements


def claimant_findings(findings: list[dict]) -> list[dict]:
    allowed = ("finding_id", "part", "damage_type", "severity")
    safe_findings = []
    for finding in findings:
        status = finding.get("damage_status")
        safe = {key: finding[key] for key in allowed if key in finding}
        if status in {"confirmed", "possible"}:
            safe["damage_status"] = status
        safe["label"] = "Confirmed" if status == "confirmed" else (
            "Possible (sent for review)" if status == "possible" else "Needs a second look")
        safe_findings.append(safe)
    return safe_findings


def claimant_findings_with_geometry(findings: list[dict]) -> list[dict]:
    """Return claimant-safe finding labels plus coordinates needed for photo overlays."""
    safe = claimant_findings(findings)
    for result, finding in zip(safe, findings):
        document_id = finding.get("document_id")
        box = finding.get("box")
        if isinstance(document_id, int):
            result["document_id"] = document_id
        if (isinstance(box, list) and len(box) == 4
                and all(isinstance(value, (int, float)) for value in box)):
            result["box"] = box
    return safe


def claimant_counterfactual(candidate: dict | None) -> str | None:
    """Allowlist the simulation to one short, non-sensitive claimant message."""
    if not isinstance(candidate, dict):
        return None

    route_messages = {
        "request_documents": "we would still need more documents.",
        "human_review": "your claim would move to investigator review.",
        "proceed": "the checks would allow your claim to move to further assessment.",
    }
    route_message = route_messages.get(candidate.get("route"))
    if route_message is None:
        return None

    kind = candidate.get("kind")
    if kind == "missing_documents":
        labels = [DOCUMENT_LABELS.get(doc_type) for doc_type in candidate.get("documents", [])]
        labels = [label for label in labels if label]
        if not labels:
            return None
        document_text = ", ".join(labels)
        return f"If we receive {document_text}, {route_message}"
    if kind == "finding_confirmed":
        return f"If a clearer photo helps confirm a damage finding, {route_message}"
    if kind == "document_field_verified":
        document_label = DOCUMENT_LABELS.get(candidate.get("doc_type"))
        if not document_label:
            return None
        return f"If the details on your {document_label} can be verified, {route_message}"
    return None


def claimant_safe_reason(reason: str | None) -> str | None:
    """Do not echo investigator free text containing internal signal terms."""
    import re
    if not isinstance(reason, str) or re.search(r"\b(?:fraud\w*|risk\w*|duplicate\w*|suspicious\w*)\b", reason, re.IGNORECASE):
        return None
    return reason


def claimant_timeline(rows: list[dict]) -> list[dict]:
    safe_rows = []
    recommendation_seen = False
    for row in rows:
        action = row.get("action")
        details = row.get("details") or {}
        if action == "fraud_model_assessment":
            continue
        if action == "photo_duplicate_check":
            continue
        if action == "claim_submitted":
            label, actor = "Claim submitted", "claimant"
        elif action == "recommendation_created":
            # Older installations may already contain duplicate events from repeated POSTs.
            if recommendation_seen:
                continue
            recommendation_seen = True
            route = details.get("route") if isinstance(details, dict) else None
            if route == "human_review":
                label = "Sent for investigator review"
            elif route == "request_documents":
                label = "More documents requested"
            else:
                label = "Claim assessment completed"
            actor = "claim"
        elif action == "human_decision":
            label, actor = "Investigator decision", "investigator"
        elif action == "ai_auto_approved":
            label, actor = "Claim approved", "claim"
        elif action == "claimant_resubmitted":
            label, actor = "Claim resubmitted", "claimant"
        elif action == "claimant_claim_edited":
            label, actor = "Claim details updated", "claimant"
        elif action == "claimant_evidence_added":
            label, actor = "Document or photo added", "claimant"
        else:
            label, actor = "Claim updated", "claim"
        safe_rows.append({"action": label, "actor_type": actor, "actor": None,
                          "details": {}, "logged_at": row.get("logged_at")})
    return safe_rows


