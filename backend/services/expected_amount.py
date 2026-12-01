"""Deterministic expected amount arithmetic. This module has no fraud or recommendation inputs."""
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal("0.01")


def money(value):
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


def amount_snapshot(*, amounts, registration_year, incident_date, schedule_key, rates,
                    zero_depreciation, compulsory_deductible, voluntary_deductible,
                    voluntary_deductible_amount, sum_insured, source_document_id):
    """Return immutable JSON-safe inputs and arithmetic, or a specific unavailable reason."""
    if registration_year is None:
        return {"available": False, "reason": "Vehicle registration year is missing."}
    if registration_year < 1950 or registration_year > incident_date.year:
        return {"available": False, "reason": "Vehicle registration year is invalid for the incident date."}
    if zero_depreciation is None or voluntary_deductible is None:
        return {"available": False, "reason": "Policy add-on details are not confirmed."}
    if not schedule_key:
        return {"available": False, "reason": "Depreciation schedule is missing."}
    age = incident_date.year - registration_year
    lines = []
    net = Decimal("0.00")
    verified = True
    for category in ("metal", "rubber_plastic", "glass"):
        rate = rates.get(category)
        if rate is None:
            return {"available": False, "reason": f"A {category.replace('_', '/')} depreciation rate is missing."}
        rate_value = Decimal(str(rate["rate"]))
        base = money(amounts[category])
        depreciation = Decimal("0.00") if zero_depreciation else money(base * rate_value)
        net_amount = money(base - depreciation)
        verified = verified and bool(rate["verified"])
        lines.append({"category": category, "amount": f"{base:.2f}", "rate": f"{rate_value:.4f}",
                      "depreciation": f"{depreciation:.2f}", "net_amount": f"{net_amount:.2f}",
                      "source_note": rate["source_note"], "verified": bool(rate["verified"]),
                      "sentence": (f"{category.replace('_', '/').capitalize()} parts ₹{base:,.2f} reduced by "
                                   f"{rate_value * 100:.0f}% because the vehicle is {age} years old.")})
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
            "vehicle_age_at_incident": age, "incident_date": incident_date.isoformat(),
            "schedule_key": schedule_key, "lines": lines, "labour": f"{labour:.2f}",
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
