"""Deterministic expected amount arithmetic. This module has no fraud or recommendation inputs."""
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal("0.01")
IRDA_SCHEDULE_KEY = "irda-motor-tariff"
DEFAULT_SCHEDULE_KEY = IRDA_SCHEDULE_KEY
DEPRECIABLE_CATEGORIES = ("metal", "rubber_plastic", "glass", "fibreglass")


def vehicle_age_years(registration_year, incident_date):
    """Estimate age from the collected year, treating the unknown registration date as Jan 1."""
    days_in_year = 366 if (incident_date.replace(month=12, day=31).timetuple().tm_yday == 366) else 365
    elapsed_days = (incident_date - date(incident_date.year, 1, 1)).days
    return (Decimal(incident_date.year - registration_year)
            + Decimal(elapsed_days) / Decimal(days_in_year))


def line_sentence(*, category, amount, rate, depreciation, net_amount, age, zero_depreciation):
    label = category.replace("_", "/").capitalize()
    scheduled = money(amount * rate)
    if zero_depreciation:
        return (f"{label} parts ₹{amount:,.2f}; scheduled depreciation {rate * 100:.0f}% "
                f"(₹{scheduled:,.2f}) is waived because zero-depreciation applies; "
                f"depreciation ₹{depreciation:,.2f}; net amount ₹{net_amount:,.2f}.")
    return (f"{label} parts ₹{amount:,.2f} reduced by {rate * 100:.0f}% "
            f"(depreciation ₹{depreciation:,.2f}) because the vehicle is {age:.2f} years old; "
            f"net amount ₹{net_amount:,.2f}.")


def resolve_schedule_rates(db, schedule_key, age):
    """Select a policy schedule's age rows, falling back only when it has no rows at all."""
    from sqlalchemy import select
    from backend.models import DepreciationRate

    requested_key = schedule_key
    rows_exist = bool(requested_key and db.scalar(select(DepreciationRate.rate_id).where(
        DepreciationRate.schedule_key == requested_key).limit(1)))
    used_default = not rows_exist
    selected_key = requested_key if rows_exist else DEFAULT_SCHEDULE_KEY
    rows = db.scalars(select(DepreciationRate).where(
        DepreciationRate.schedule_key == selected_key,
        DepreciationRate.min_age <= age,
        DepreciationRate.max_age > age,
    )).all()
    rates = {}
    for row in rows:
        if row.part_category in rates:
            raise ValueError(f"Overlapping {row.part_category} depreciation age bands are configured.")
        rates[row.part_category] = {"rate": row.rate, "source_note": row.source_note, "verified": row.verified}
    return selected_key, rates, used_default


def money(value):
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


def amount_snapshot(*, amounts, registration_year, incident_date, schedule_key, rates,
                    zero_depreciation, compulsory_deductible, voluntary_deductible,
                    voluntary_deductible_amount, sum_insured, source_document_id,
                    used_default_schedule=False):
    """Return immutable JSON-safe inputs and arithmetic, or a specific unavailable reason."""
    if registration_year is None:
        return {"available": False, "reason": "Vehicle registration year is missing."}
    if registration_year < 1950 or registration_year > incident_date.year:
        return {"available": False, "reason": "Vehicle registration year is invalid for the incident date."}
    if zero_depreciation is None or voluntary_deductible is None:
        return {"available": False, "reason": "Policy add-on details are not confirmed."}
    if not schedule_key:
        return {"available": False, "reason": "Depreciation schedule is missing."}
    age = vehicle_age_years(registration_year, incident_date)
    lines = []
    net = Decimal("0.00")
    verified = True
    for category in DEPRECIABLE_CATEGORIES:
        rate = rates.get(category)
        if rate is None:
            if category == "fibreglass" and money(amounts.get(category, 0)) == Decimal("0.00"):
                continue
            return {"available": False, "reason": f"A {category.replace('_', '/')} depreciation rate is missing."}
        rate_value = Decimal(str(rate["rate"]))
        base = money(amounts.get(category, 0))
        scheduled_depreciation = money(base * rate_value)
        depreciation = Decimal("0.00") if zero_depreciation else scheduled_depreciation
        net_amount = money(base - depreciation)
        verified = verified and bool(rate["verified"])
        lines.append({"category": category, "amount": f"{base:.2f}", "rate": f"{rate_value:.4f}",
                      "scheduled_depreciation": f"{scheduled_depreciation:.2f}",
                      "depreciation": f"{depreciation:.2f}", "net_amount": f"{net_amount:.2f}",
                      "source_note": rate["source_note"], "verified": bool(rate["verified"]),
                      "sentence": line_sentence(category=category, amount=base, rate=rate_value,
                          depreciation=depreciation, net_amount=net_amount, age=age,
                          zero_depreciation=zero_depreciation)})
        net += net_amount
    labour = money(amounts["labour"])
    net = money(net + labour)
    compulsory = money(compulsory_deductible)
    voluntary = money(voluntary_deductible_amount) if voluntary_deductible else Decimal("0.00")
    deductible_total = money(compulsory + voluntary)
    after_deductible = max(money(net - deductible_total), Decimal("0.00"))
    cap = money(sum_insured)
    expected = min(after_deductible, cap)
    return {"available": True, "verified": verified, "illustrative": not verified,
            "source_document_id": source_document_id, "registration_year": registration_year,
            "vehicle_age_at_incident": f"{age:.3f}", "age_basis": "Registration year only; Jan 1 assumed for band selection.",
            "zero_depreciation": zero_depreciation, "incident_date": incident_date.isoformat(),
            "schedule_key": schedule_key, "lines": lines, "labour": f"{labour:.2f}",
            "used_default_schedule": used_default_schedule,
            "parts_and_labour": f"{net:.2f}", "compulsory_deductible": f"{compulsory:.2f}",
            "voluntary_deductible": f"{voluntary:.2f}", "deductible_total": f"{deductible_total:.2f}",
            "after_deductibles": f"{after_deductible:.2f}", "sum_insured": f"{cap:.2f}",
            "expected_amount": f"{expected:.2f}", "calculated_at": datetime.now(timezone.utc).isoformat()}


def comparison_sentence(expected, other, label):
    if expected is None or other is None:
        return None
    expected, other = money(expected), money(other)
    difference = money(abs(expected - other))
    if expected == other:
        return f"The expected amount ₹{expected:,.2f} matches the {label} amount of ₹{other:,.2f}."
    direction = "higher" if expected > other else "lower"
    return f"The expected amount ₹{expected:,.2f} is ₹{difference:,.2f} {direction} than the {label} amount of ₹{other:,.2f}."
