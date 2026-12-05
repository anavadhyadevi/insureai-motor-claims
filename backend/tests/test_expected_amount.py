from datetime import date
from decimal import Decimal
from inspect import signature

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.database import Base
from backend.models import DepreciationRate
from backend.schemas import PolicyCreate
from backend.services.expected_amount import amount_snapshot
from backend.services.expected_amount import resolve_schedule_rates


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
    first.pop("calculated_at", None)
    second.pop("calculated_at", None)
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


def test_missing_or_empty_policy_schedule_falls_back_to_default_placeholder():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            DepreciationRate(schedule_key="irda-motor-tariff", part_category=category,
                             min_age=0, max_age=100, rate=Decimal("0.15"),
                             source_note="Tariff pending verification", verified=False,
                             effective_date=date(2026, 1, 1))
            for category in ("metal", "rubber_plastic", "glass")
        ])
        db.commit()
        for policy_key in (None, "schedule-with-no-rows"):
            key, rates, used_default = resolve_schedule_rates(db, policy_key, 3)
            assert key == "irda-motor-tariff"
            assert set(rates) == {"metal", "rubber_plastic", "glass"}
            assert used_default is True
            snapshot = amount_snapshot(
                amounts={"metal": 100, "rubber_plastic": 0, "glass": 0, "labour": 0},
                registration_year=2023, incident_date=date(2026, 1, 1), schedule_key=key,
                rates=rates, zero_depreciation=False, compulsory_deductible=0,
                voluntary_deductible=False, voluntary_deductible_amount=0,
                sum_insured=1000, source_document_id=7, used_default_schedule=used_default)
            assert snapshot["available"] is True
            assert snapshot["used_default_schedule"] is True
    engine.dispose()


def test_new_policy_defaults_to_unverified_default_schedule():
    policy = PolicyCreate(insurer="Insurer", policy_number="P-1", vehicle_number="KA01AA0001",
                          sum_insured=1000, deductible=0, valid_from=date(2026, 1, 1),
                          valid_to=date(2027, 1, 1))
    assert policy.depreciation_schedule_key == "irda-motor-tariff"


def test_zero_depreciation_waives_rate_and_line_text_matches_calculated_values():
    result = amount_snapshot(
        amounts={"metal": Decimal("20000.00"), "rubber_plastic": Decimal("8000.00"),
                 "glass": Decimal("4000.00"),
                 "fibreglass": 0, "labour": Decimal("8000.00")},
        registration_year=2023, incident_date=date(2026, 12, 2),
        schedule_key="irda-motor-tariff",
        rates={"metal": {"rate": Decimal("0.25"), "source_note": "Tariff note", "verified": False},
               "rubber_plastic": {"rate": Decimal("0.50"), "source_note": "Tariff note", "verified": False},
               "glass": {"rate": Decimal("0"), "source_note": "Tariff note", "verified": False},
               "fibreglass": {"rate": Decimal("0.30"), "source_note": "Tariff note", "verified": False}},
        zero_depreciation=True, compulsory_deductible=Decimal("2000"),
        voluntary_deductible=False, voluntary_deductible_amount=0,
        sum_insured=Decimal("608000"), source_document_id=27)
    metal = result["lines"][0]
    assert metal["scheduled_depreciation"] == "5000.00"
    assert metal["depreciation"] == "0.00"
    assert metal["net_amount"] == "20000.00"
    assert "scheduled depreciation 25% (₹5,000.00) is waived because zero-depreciation applies" in metal["sentence"]
    assert "depreciation ₹0.00; net amount ₹20,000.00" in metal["sentence"]
    assert "reduced by" not in metal["sentence"]
    assert result["expected_amount"] == "38000.00"


def test_tariff_metal_age_bands_include_lower_and_exclude_upper_boundary():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    bands = (("0", "0.5", "0"), ("0.5", "1", "0.05"), ("1", "2", "0.10"),
             ("2", "3", "0.15"), ("3", "4", "0.25"), ("4", "5", "0.35"),
             ("5", "10", "0.40"), ("10", "1000", "0.50"))
    with Session(engine) as db:
        db.add_all([DepreciationRate(schedule_key="irda-motor-tariff", part_category="metal",
                                     min_age=Decimal(lower), max_age=Decimal(upper),
                                     rate=Decimal(rate), source_note="Tariff", verified=False,
                                     effective_date=date(2026, 1, 1))
                    for lower, upper, rate in bands])
        db.commit()
        boundary_cases = (
            ("0.499", "0.0000"), ("0.5", "0.0500"),
            ("0.999", "0.0500"), ("1", "0.1000"),
            ("1.999", "0.1000"), ("2", "0.1500"),
            ("2.999", "0.1500"), ("3", "0.2500"),
            ("3.999", "0.2500"), ("4", "0.3500"),
            ("4.999", "0.3500"), ("5", "0.4000"),
            ("9.999", "0.4000"), ("10", "0.5000"),
        )
        for age, expected_rate in boundary_cases:
            _, rates, _ = resolve_schedule_rates(db, "irda-motor-tariff", Decimal(age))
            assert rates["metal"]["rate"] == Decimal(expected_rate)
    engine.dispose()


def test_expected_amount_route_uses_fractional_displayed_vehicle_age(db_session, monkeypatch):
    from types import SimpleNamespace

    from backend.models import Claim, ClaimDocument, Policy, User
    from backend.routers import review
    from backend.schemas import ExpectedAmountInput

    user = User(name="Age boundary", email="age-boundary@example.test", password_hash="x")
    db_session.add(user)
    db_session.flush()
    policy = Policy(user_id=user.user_id, insurer="Test", policy_number="AGE-BOUNDARY",
                    vehicle_number="KA01AA0001", sum_insured=100000, deductible=0,
                    vehicle_registration_year=2024, zero_depreciation=False,
                    voluntary_deductible=False, voluntary_deductible_amount=0,
                    depreciation_schedule_key="irda-motor-tariff",
                    valid_from=date(2024, 1, 1), valid_to=date(2025, 1, 1))
    db_session.add(policy)
    db_session.flush()
    claim = Claim(policy_id=policy.policy_id, incident_date=date(2024, 7, 2),
                  incident_description="Boundary test", claimed_amount=1000, status="Under review")
    db_session.add(claim)
    db_session.flush()
    document = ClaimDocument(claim_id=claim.claim_id, doc_type="repair_estimate", file_path="estimate.pdf")
    db_session.add(document)
    db_session.commit()
    observed = {}

    def resolve(_db, schedule_key, age):
        observed["age"] = age
        rates = {category: {"rate": Decimal("0.00"), "source_note": "test", "verified": False}
                 for category in ("metal", "rubber_plastic", "glass")}
        return schedule_key, rates, False

    monkeypatch.setattr(review, "resolve_schedule_rates", resolve)
    payload = ExpectedAmountInput(source_document_id=document.document_id, metal_amount=100,
                                  rubber_plastic_amount=0, glass_amount=0, labour_amount=0)
    result = review.save_expected_amount(claim.claim_id, payload, SimpleNamespace(), db_session)
    assert observed["age"] == Decimal("0.5")
    assert result["expected_breakdown"]["vehicle_age_at_incident"] == "0.500"
