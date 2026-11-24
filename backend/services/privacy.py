"""Serialization helpers for claimant-visible evidence."""

MISSING_DOCS_KEY = "missing_documents"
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
            message += " Missing: " + ", ".join(missing) + "."
        safe_evidence = [{"reason": message, "points_to": {MISSING_DOCS_KEY: missing}}]
    else:
        message = "Your claim has been submitted for processing."
        safe_evidence = [{"reason": message, "points_to": "claim status"}]
    result = {"route": message, "reasoning": message, "evidence": safe_evidence}
    return result


def claimant_findings(findings: list[dict]) -> list[dict]:
    allowed = ("finding_id", "part", "damage_type", "severity")
    return [{**{key: finding[key] for key in allowed if key in finding},
             "label": "Detected" if finding.get("damage_status") == "confirmed" and finding.get("needs_review") is False
             else "Needs a second look"} for finding in findings]


def claimant_timeline(rows: list[dict]) -> list[dict]:
    safe_rows = []
    recommendation_seen = False
    for row in rows:
        action = row.get("action")
        details = row.get("details") or {}
        if action == "fraud_model_assessment":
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
        else:
            label, actor = "Claim updated", "claim"
        safe_rows.append({"action": label, "actor_type": actor, "actor": None,
                          "details": {}, "logged_at": row.get("logged_at")})
    return safe_rows


