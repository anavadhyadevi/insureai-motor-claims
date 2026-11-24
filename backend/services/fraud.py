"""Fraud model is stubbed; deterministic duplicate detection is implemented."""
from pathlib import Path

import imagehash
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.models import Claim, ClaimDocument, FraudResult, Policy


def inspect_claim(db: Session, claim: Claim) -> FraudResult:
    duplicate_id = None
    current_vehicle = claim.policy.vehicle_number.casefold()
    candidates = db.scalars(select(Claim).join(Claim.policy).where(Claim.claim_id != claim.claim_id))
    for other in candidates:
        same_details = (other.policy.vehicle_number.casefold() == current_vehicle and
                        other.incident_date == claim.incident_date and
                        other.claimed_amount == claim.claimed_amount)
        if same_details:
            duplicate_id = other.claim_id
            break
        this_docs = db.scalars(select(ClaimDocument).where(ClaimDocument.claim_id == claim.claim_id,
                                                         ClaimDocument.doc_type == "photo"))
        other_docs = db.scalars(select(ClaimDocument).where(ClaimDocument.claim_id == other.claim_id,
                                                          ClaimDocument.doc_type == "photo"))
        for left in this_docs:
            for right in other_docs:
                if left.image_hash and right.image_hash and abs(imagehash.hex_to_hash(left.image_hash) - imagehash.hex_to_hash(right.image_hash)) <= 5:
                    duplicate_id = other.claim_id
                    break
            if duplicate_id:
                break
        if duplicate_id:
            break
    result = FraudResult(claim_id=claim.claim_id, fraud_score=None, duplicate_flag=duplicate_id is not None,
                         duplicate_of=duplicate_id, inconsistencies=[], model_version="duplicate-check-v1")
    db.add(result)
    return result
