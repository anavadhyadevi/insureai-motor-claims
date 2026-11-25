"""Counterfactual simulations for claimant-safe claim explanations.

This module only re-runs the existing decision checks against copied inputs;
it does not persist simulations or invoke a model.
"""
from copy import deepcopy
from itertools import combinations
from types import SimpleNamespace

from backend.config import settings
from backend.services.decision import REQUIRED, recommend


def _copy_document(document):
    return SimpleNamespace(
        document_id=getattr(document, "document_id", None),
        doc_type=document.doc_type,
        extracted_fields=deepcopy(getattr(document, "extracted_fields", None)),
    )


def _copy_finding(finding, *, damage_status=None, needs_review=None):
    return SimpleNamespace(
        finding_id=getattr(finding, "finding_id", None),
        damage_status=damage_status if damage_status is not None else finding.damage_status,
        needs_review=needs_review if needs_review is not None else finding.needs_review,
    )


def _changed_route(claim, documents, findings, fraud, coverage, inconsistencies, current_route):
    result = recommend(claim, documents, findings, fraud, coverage, inconsistencies)
    return result["route"] if result["route"] != current_route else None


def find_claim_counterfactual(
    claim,
    documents,
    findings,
    fraud,
    coverage,
    inconsistencies=None,
    *,
    expected_route=None,
):
    """Find the smallest safe action whose real decision-engine route changes.

    Returned structures are internal inputs to a claimant-safe formatter. No
    recommendation evidence, fraud data, or confidence values are returned.
    """
    baseline = recommend(claim, documents, findings, fraud, coverage, inconsistencies)
    current_route = baseline["route"]
    if expected_route is not None and current_route != expected_route:
        # The saved recommendation no longer matches the current claim snapshot.
        return None

    present = {document.doc_type for document in documents}
    missing = sorted(REQUIRED - present)
    if current_route == "request_documents" and missing:
        # An incomplete subset still hits the same missing-document check, so
        # enumerate subsets in increasing size and report the first real flip.
        for size in range(1, len(missing) + 1):
            for added_types in combinations(missing, size):
                changed_documents = [_copy_document(document) for document in documents]
                changed_documents.extend(
                    SimpleNamespace(document_id=None, doc_type=doc_type, extracted_fields={})
                    for doc_type in added_types
                )
                changed_route = _changed_route(
                    claim, changed_documents, findings, fraud, coverage, inconsistencies, current_route,
                )
                if changed_route:
                    return {
                        "kind": "missing_documents",
                        "documents": list(added_types),
                        "route": changed_route,
                    }

    # The current decision rules check findings after required documents.
    for index, finding in enumerate(findings):
        if not (finding.needs_review or finding.damage_status in {"possible", "unknown"}):
            continue
        changed_findings = [
            _copy_finding(item, damage_status="confirmed", needs_review=False) if i == index
            else _copy_finding(item)
            for i, item in enumerate(findings)
        ]
        changed_route = _changed_route(
            claim, documents, changed_findings, fraud, coverage, inconsistencies, current_route,
        )
        if changed_route:
            return {"kind": "finding_confirmed", "route": changed_route}

    # Confidence is only simulated at the existing cutoff. It is never exposed
    # or represented as a value a claimant can directly change.
    for document_index, document in enumerate(documents):
        fields = getattr(document, "extracted_fields", None) or {}
        for field_name, field_value in fields.items():
            confidence = field_value.get("confidence") if isinstance(field_value, dict) else None
            if confidence is None or confidence >= settings.field_confidence_cutoff:
                continue
            changed_documents = [_copy_document(item) for item in documents]
            changed_fields = deepcopy(changed_documents[document_index].extracted_fields) or {}
            changed_value = changed_fields.get(field_name)
            if not isinstance(changed_value, dict):
                continue
            changed_value["confidence"] = settings.field_confidence_cutoff
            changed_documents[document_index].extracted_fields = changed_fields
            changed_route = _changed_route(
                claim, changed_documents, findings, fraud, coverage, inconsistencies, current_route,
            )
            if changed_route:
                return {
                    "kind": "document_field_verified",
                    "doc_type": document.doc_type,
                    "route": changed_route,
                }

    return None
