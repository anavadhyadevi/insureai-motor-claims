from backend.config import settings
from backend.services.fraud import risk_level

REQUIRED = {"claim_form", "fir", "rc", "repair_estimate", "photo"}


def recommend(claim, docs, findings, fraud, coverage, inconsistencies=None):
    evidence = []
    level = risk_level(fraud.fraud_score) if fraud else None
    if fraud and fraud.duplicate_flag:
        evidence.append({"reason": "The duplicate check found a match requiring investigator review.",
                         "points_to": {"duplicate_flag": True, "duplicate_of": getattr(fraud, "duplicate_of", None)}})
        return {"route": "human_review", "reasoning": "A claim check requires investigator review.",
                "evidence": evidence, "confidence": 0.9}
    if level in {"Medium", "High"}:
        evidence.append({"reason": "The claim requires investigator review based on the advisory model assessment.",
                         "points_to": {"fraud_score": fraud.fraud_score, "risk_level": level,
                                       "score_percent": fraud.fraud_score * 100,
                                       "priority": level == "High"}})
        return {"route": "human_review", "reasoning": "This claim requires investigator review.",
                "evidence": evidence, "confidence": 0.9}
    present = {d.doc_type for d in docs}
    missing = sorted(REQUIRED - present)
    if missing:
        evidence.append({"reason": "Required documents are missing: " + ", ".join(missing),
                         "points_to": {"missing_documents": missing}})
        return {"route": "request_documents", "reasoning": evidence[0]["reason"], "evidence": evidence, "confidence": 1.0}
    if not findings:
        evidence.append({"reason": "No damage findings are available for assessment.", "points_to": "damage_findings"})
    for finding in findings:
        if finding.needs_review or finding.damage_status in {"possible", "unknown"}:
            evidence.append({"reason": "A damage finding needs human review.",
                             "points_to": {"finding_id": finding.finding_id, "damage_status": finding.damage_status,
                                           "needs_review": finding.needs_review}})
    if inconsistencies:
        evidence.append({"reason": "Document inconsistencies cannot yet be checked automatically.", "points_to": inconsistencies})
    evidence.append({"reason": "Cross-document inconsistency checks are not connected.",
                     "points_to": "document comparison stub"})
    if any(not getattr(doc, "extracted_fields", None) for doc in docs):
        evidence.append({"reason": "Document extraction is not connected, so document fields have not been verified.",
                         "points_to": "document extraction stub"})
    for doc in docs:
        for name, value in (getattr(doc, "extracted_fields", None) or {}).items():
            conf = value.get("confidence") if isinstance(value, dict) else None
            if conf is not None and conf < settings.field_confidence_cutoff:
                evidence.append({"reason": "An extracted field has low confidence.",
                                 "points_to": {"document_id": doc.document_id, "field": name, "confidence": conf}})
    if coverage is None or coverage.coverage_status == "uncertain":
        evidence.append({"reason": "Coverage is uncertain because policy wording retrieval is not connected.",
                         "points_to": "coverage_results"})
    if evidence:
        return {"route": "human_review", "reasoning": "One or more uncertain items require investigator review.",
                "evidence": evidence, "confidence": 0.5}
    return {"route": "proceed", "reasoning": "Required evidence is present and no configured uncertainty flags were found. Recommend proceeding to investigator assessment.",
            "evidence": [{"reason": "The required documents and checks are present.", "points_to": "claim file"}], "confidence": 0.75}
