"""Deterministic Decimal-only approval amount calculations."""
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any


CENT = Decimal("0.01")
ZERO = Decimal("0.00")
AMOUNT_FIELDS = (
    "amount", "invoice_amount", "estimate_amount", "total_amount", "total",
    "repair_cost", "total_cost",
)


def money(value: Any, *, default: Decimal | None = None) -> Decimal:
    """Convert a persisted/API value to two-place money without float arithmetic."""
    if value is None:
        if default is not None:
            return default
        raise ValueError("A money value is required")
    try:
        text = str(value).strip().replace("₹", "").replace(",", "")
        amount = Decimal(text)
    except (InvalidOperation, ValueError):
        raise ValueError("Money values must be valid decimal amounts")
    if not amount.is_finite():
        raise ValueError("Money values must be finite")
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def money_text(value: Any) -> str:
    return format(money(value), ".2f")


def extracted_amount(fields: dict[str, Any] | None) -> Decimal | None:
    if not isinstance(fields, dict):
        return None
    for key in AMOUNT_FIELDS:
        value = fields.get(key)
        if isinstance(value, dict):
            value = value.get("amount", value.get("value"))
        if value is None or isinstance(value, bool):
            continue
        try:
            return money(value)
        except ValueError:
            continue
    return None


def calculate_approval(source_amount: Decimal, deductible: Decimal,
                       sum_insured: Decimal, adjustment: Decimal,
                       expected_amount: Decimal | None = None) -> dict[str, Decimal | bool | None]:
    uses_expected_amount = expected_amount is not None
    after_deductible = (
        max(expected_amount, ZERO) if uses_expected_amount
        else max(source_amount - deductible, ZERO)
    ).quantize(CENT)
    capped_amount = min(after_deductible, sum_insured).quantize(CENT)
    approved_amount = min(max(capped_amount + adjustment, ZERO), sum_insured).quantize(CENT)
    return {
        "source_amount": source_amount.quantize(CENT),
        "deductible": deductible.quantize(CENT),
        "amount_after_deductible": after_deductible,
        "sum_insured": sum_insured.quantize(CENT),
        "capped_amount": capped_amount,
        "adjustment_amount": adjustment.quantize(CENT),
        "approved_amount": approved_amount,
        "expected_amount": expected_amount.quantize(CENT) if expected_amount is not None else None,
        "uses_expected_amount": uses_expected_amount,
    }
