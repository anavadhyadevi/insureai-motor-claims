from datetime import date
from decimal import Decimal
from inspect import signature

from backend.services.expected_amount import amount_snapshot


def _calculate():
    return amount_snapshot(
        amounts={"metal": Decimal("20000.00"), "rubber_plastic": Decimal("1000.00"),
                 "glass": Decimal("500.00"), "labour": Decimal("3000.00")},
        registration_year=2023, incident_date=date(2026, 1, 1), schedule_key="schedule-a",
        rates={category: {"rate": Decimal("0.15"), "source_note": "Unverified placeholder", "verified": False}
               for category in ("metal", "rubber_plastic", "glass")},
        zero_depreciation=False, compulsory_deductible=Decimal("500.00"),
        voluntary_deductible=False, voluntary_deductible_amount=Decimal("0"),
        sum_insured=Decimal("50000.00"), source_document_id=1,
    )


def test_amount_calculation_is_independent_of_fraud_duplicate_and_recommendation():
    fraud_score, duplicate_flag, recommendation = 0.01, False, "proceed"
    first = _calculate()
    fraud_score, duplicate_flag, recommendation = 0.99, True, "reject"
    second = _calculate()
    assert (fraud_score, duplicate_flag, recommendation) == (0.99, True, "reject")
    assert first == second
    assert first["expected_amount"] == "20775.00"
    assert first["illustrative"] is True
    assert not ({"fraud_score", "duplicate_flag", "recommendation", "ai_recommendation"}
                & set(signature(amount_snapshot).parameters))


def test_missing_rate_is_unavailable_without_guessing():
    result = amount_snapshot(
        amounts={"metal": 1, "rubber_plastic": 1, "glass": 1, "labour": 1},
        registration_year=2020, incident_date=date(2026, 1, 1), schedule_key="missing",
        rates={}, zero_depreciation=False, compulsory_deductible=0,
        voluntary_deductible=False, voluntary_deductible_amount=0, sum_insured=100,
        source_document_id=1)
    assert result == {"available": False, "reason": "A metal depreciation rate is missing."}
