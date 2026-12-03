"""Advisory fraud scoring and deterministic duplicate checks."""
from __future__ import annotations

from datetime import date, datetime, timezone
from functools import lru_cache
import math
from pathlib import Path
import sys
from typing import Any

import imagehash
import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import Claim, ClaimDocument, FraudResult

ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = ROOT / "ml" / "03_fraud_model" / "final_fraud_outputs" / "final_fraud_scorer.joblib"
MODEL_DIR = MODEL_PATH.parents[1]
MODEL_VERSION = "fraud-ensemble-v1"
MONTH_NAMES = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
WEEKDAY_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
if str(MODEL_DIR) not in sys.path:
    sys.path.insert(0, str(MODEL_DIR))


@lru_cache(maxsize=1)
def load_scorer():
    """Load the existing pickle once. main.py adds the model directory to sys.path."""
    if not MODEL_PATH.is_file():
        raise FileNotFoundError("fraud scorer artifact is missing")
    from fraud_scoring import load_scorer as load_saved_scorer
    return load_saved_scorer(MODEL_PATH)


def _as_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return None


def _as_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return datetime.combine(value, datetime.min.time())
    return None


def _week_of_month(value: date) -> int:
    return ((value.day - 1) // 7) + 1


def _policy_accident_band(days: int | None) -> str | float:
    if days is None or days <= 0:
        return np.nan
    if days <= 7:
        return "1 to 7"
    if days <= 14:
        return "8 to 15"
    if days <= 30:
        return "15 to 30"
    return "more than 30"


def _policy_claim_band(days: int | None) -> str | float:
    if days is None or days < 8:
        return np.nan
    if days <= 14:
        return "8 to 15"
    if days <= 30:
        return "15 to 30"
    return "more than 30"


def build_claim_features(claim: Claim) -> pd.DataFrame:
    """Build exactly the scorer's 29 columns; unsupported source data remains NaN."""
    incident = _as_date(claim.incident_date)
    created = _as_datetime(claim.created_at)
    valid_from = _as_date(claim.policy.valid_from) if claim.policy else None
    if created is not None and created.tzinfo is not None:
        created = created.astimezone(timezone.utc).replace(tzinfo=None)
    claim_day = created.date() if created else None
    acc_days = (incident - valid_from).days if incident and valid_from else None
    claim_days = (claim_day - incident).days if claim_day and incident else None
    row = {
        "Month": MONTH_NAMES[incident.month - 1] if incident else np.nan,
        "WeekOfMonth": _week_of_month(incident) if incident else np.nan,
        "DayOfWeek": WEEKDAY_NAMES[incident.weekday()] if incident else np.nan,
        "Make": np.nan,
        "AccidentArea": np.nan,
        "DayOfWeekClaimed": WEEKDAY_NAMES[claim_day.weekday()] if claim_day else np.nan,
        "MonthClaimed": MONTH_NAMES[claim_day.month - 1] if claim_day else np.nan,
        "WeekOfMonthClaimed": _week_of_month(claim_day) if claim_day else np.nan,
        "Sex": np.nan,
        "MaritalStatus": np.nan,
        "Age": np.nan,
        "Fault": np.nan,
        "VehicleCategory": np.nan,
        "VehiclePrice": np.nan,
        "DriverRating": np.nan,
        "Days_Policy_Accident": _policy_accident_band(acc_days),
        "Days_Policy_Claim": _policy_claim_band(claim_days),
        "PastNumberOfClaims": np.nan,
        "AgeOfVehicle": np.nan,
        "AgeOfPolicyHolder": np.nan,
        "PoliceReportFiled": np.nan,
        "WitnessPresent": np.nan,
        "AgentType": np.nan,
        "NumberOfSuppliments": np.nan,
        "AddressChange_Claim": np.nan,
        "NumberOfCars": np.nan,
        "Year": np.nan,
        "BasePolicy": np.nan,
        # Deliberately not mapped from rupees into the USD-scale training field.
        "Deductible": np.nan,
    }
    # Preserve the input column order expected by the serialized sklearn estimators.
    columns = ["Month", "WeekOfMonth", "DayOfWeek", "Make", "AccidentArea", "DayOfWeekClaimed",
               "MonthClaimed", "WeekOfMonthClaimed", "Sex", "MaritalStatus", "Age", "Fault",
               "VehicleCategory", "VehiclePrice", "Deductible", "DriverRating", "Days_Policy_Accident",
               "Days_Policy_Claim", "PastNumberOfClaims", "AgeOfVehicle", "AgeOfPolicyHolder",
               "PoliceReportFiled", "WitnessPresent", "AgentType", "NumberOfSuppliments",
               "AddressChange_Claim", "NumberOfCars", "Year", "BasePolicy"]
    return pd.DataFrame([{key: row[key] for key in columns}], columns=columns)


def score_features(scorer, features: pd.DataFrame):
    """Adapt missing nominal categories to an explicit sentinel for CatBoost."""
    from fraud_scoring import NOMINAL

    model_input = features.copy().astype(object)
    for column in NOMINAL:
        if pd.isna(model_input.loc[0, column]):
            # This preserves missingness; it does not invent a claimant attribute.
            model_input.loc[0, column] = "__missing__"
    return scorer.score(model_input)


def risk_level(score: float | None) -> str | None:
    if score is None or not math.isfinite(float(score)) or not 0 <= float(score) <= 1:
        return None
    if score >= settings.fraud_high_cutoff:
        return "High"
    if score >= settings.fraud_medium_cutoff:
        return "Medium"
    return "Low"


def _duplicate_claim_id(db: Session, claim: Claim) -> int | None:
    current_vehicle = claim.policy.vehicle_number.casefold()
    candidates = db.scalars(select(Claim).join(Claim.policy).where(Claim.claim_id != claim.claim_id))
    this_docs = list(db.scalars(select(ClaimDocument).where(
        ClaimDocument.claim_id == claim.claim_id, ClaimDocument.doc_type == "photo")))
    for other in candidates:
        if (other.policy.vehicle_number.casefold() == current_vehicle and
                other.incident_date == claim.incident_date and other.claimed_amount == claim.claimed_amount):
            return other.claim_id
        other_docs = db.scalars(select(ClaimDocument).where(
            ClaimDocument.claim_id == other.claim_id, ClaimDocument.doc_type == "photo"))
        for left in this_docs:
            for right in other_docs:
                if left.image_hash and right.image_hash and abs(
                        imagehash.hex_to_hash(left.image_hash) - imagehash.hex_to_hash(right.image_hash)) <= 5:
                    return other.claim_id
    return None


def find_photo_duplicate_matches(db: Session, claim_id: int, photos: list[ClaimDocument]) -> list[dict]:
    """Compare newly added photos with photos attached to every other claim."""
    incoming = [photo for photo in photos if photo.doc_type == "photo" and photo.image_hash]
    if not incoming:
        return []
    existing = db.scalars(select(ClaimDocument).where(
        ClaimDocument.claim_id != claim_id,
        ClaimDocument.doc_type == "photo",
        ClaimDocument.image_hash.is_not(None),
    )).all()
    matches = []
    for photo in incoming:
        for other in existing:
            try:
                distance = abs(imagehash.hex_to_hash(photo.image_hash) - imagehash.hex_to_hash(other.image_hash))
            except (TypeError, ValueError):
                continue
            if distance <= 5:
                matches.append({
                    "photo_document_id": photo.document_id,
                    "matched_claim_id": other.claim_id,
                    "matched_document_id": other.document_id,
                    "hash_distance": int(distance),
                })
    return matches


def inspect_claim(db: Session, claim: Claim) -> FraudResult:
    """Score the claim when possible; a missing model never blocks claim processing."""
    duplicate_id = _duplicate_claim_id(db, claim)
    score = None
    version = MODEL_VERSION
    try:
        raw_score = np.asarray(score_features(load_scorer(), build_claim_features(claim))).reshape(-1)
        if raw_score.size != 1 or not math.isfinite(float(raw_score[0])) or not 0 <= float(raw_score[0]) <= 1:
            raise ValueError("scorer returned an invalid value")
        score = float(raw_score[0])
    except Exception as exc:  # Model/dependency errors must not stop a claim.
        version = f"not-run:{type(exc).__name__}"
    result = FraudResult(claim_id=claim.claim_id, fraud_score=score,
                         duplicate_flag=duplicate_id is not None, duplicate_of=duplicate_id,
                         inconsistencies=[], model_version=version)
    db.add(result)
    return result
