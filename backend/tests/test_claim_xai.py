from types import SimpleNamespace

from backend.models import ClaimDocument
from backend.services.claim_xai import find_claim_counterfactual
from backend.services.decision import REQUIRED, recommend
from backend.services.privacy import claimant_counterfactual


def obj(**values):
    return SimpleNamespace(**values)


def low_fraud(**overrides):
    values = {"fraud_score": 0.42, "duplicate_flag": False, "duplicate_of": None, "inconsistencies": []}
    values.update(overrides)
    return obj(**values)


def test_missing_document_counterfactual_is_minimal_and_reruns_real_engine():
    claim = obj()
    documents = [
        ClaimDocument(document_id=index, doc_type=doc_type, extracted_fields={"verified": {"confidence": 0.95}})
        for index, doc_type in enumerate(sorted(REQUIRED - {"fir"}), start=1)
    ]
    fraud = low_fraud()
    coverage = obj(coverage_status="uncertain")
    before = [(document.doc_type, document.extracted_fields.copy()) for document in documents]

    baseline = recommend(claim, documents, [], fraud, coverage, fraud.inconsistencies)
    candidate = find_claim_counterfactual(
        claim, documents, [], fraud, coverage, fraud.inconsistencies,
        expected_route=baseline["route"],
    )

    assert baseline["route"] == "request_documents"
    assert candidate == {"kind": "missing_documents", "documents": ["fir"], "route": "human_review"}
    simulated_docs = [*documents, obj(doc_type="fir", extracted_fields={})]
    assert recommend(claim, simulated_docs, [], fraud, coverage, fraud.inconsistencies)["route"] == candidate["route"]
    assert [(document.doc_type, document.extracted_fields) for document in documents] == before
    message = claimant_counterfactual(candidate)
    assert message == "If we receive FIR, your claim would move to investigator review."
    assert all(term not in message.casefold() for term in ("fraud", "risk", "duplicate", "suspicious"))


def test_earlier_review_check_prevents_a_false_missing_document_flip():
    fraud = low_fraud(fraud_score=0.75)
    candidate = find_claim_counterfactual(
        obj(), [], [], fraud, obj(coverage_status="uncertain"), [], expected_route="human_review",
    )
    assert candidate is None
    assert claimant_counterfactual(candidate) is None


def test_finding_and_uncertain_field_changes_do_not_claim_a_route_flip_when_stub_remains():
    claim = obj()
    documents = [
        obj(document_id=index, doc_type=doc_type,
            extracted_fields={"vehicle_number": {"value": "safe-test-value", "confidence": 0.95}})
        for index, doc_type in enumerate(sorted(REQUIRED), start=1)
    ]
    findings = [obj(finding_id=8, damage_status="possible", needs_review=True)]
    fraud = low_fraud()
    coverage = obj(coverage_status="covered")

    baseline = recommend(claim, documents, findings, fraud, coverage, [])
    candidate = find_claim_counterfactual(
        claim, documents, findings, fraud, coverage, [], expected_route=baseline["route"],
    )
    assert baseline["route"] == "human_review"
    assert any(item["points_to"] == "document comparison stub" for item in baseline["evidence"])
    assert candidate is None
    assert findings[0].damage_status == "possible" and findings[0].needs_review is True

    documents[0].extracted_fields["vehicle_number"]["confidence"] = 0.2
    uncertain_candidate = find_claim_counterfactual(
        claim, documents, [], fraud, coverage, [], expected_route="human_review",
    )
    assert uncertain_candidate is None
    assert documents[0].extracted_fields["vehicle_number"]["confidence"] == 0.2


def test_counterfactual_formatter_only_accepts_allowlisted_claimant_actions_and_routes():
    assert claimant_counterfactual({
        "kind": "missing_documents", "documents": ["fir"], "route": "human_review",
        "reasoning": "Fraud risk duplicate suspicious",
    }) == "If we receive FIR, your claim would move to investigator review."
    assert claimant_counterfactual({"kind": "missing_documents", "documents": ["fir"], "route": "secret"}) is None
    assert claimant_counterfactual({"kind": "missing_documents", "documents": ["unknown"], "route": "proceed"}) is None


def test_stale_saved_route_does_not_get_a_counterfactual_for_a_different_snapshot():
    fraud = low_fraud()
    assert find_claim_counterfactual(
        obj(), [], [], fraud, obj(coverage_status="uncertain"), [], expected_route="human_review",
    ) is None
