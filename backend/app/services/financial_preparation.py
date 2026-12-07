"""Pure financial preparation helpers for future matching."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any


MAX_FINANCIAL_AMOUNT = Decimal("9999999999999999.99")


def prepare_financial_amount(
    value: Any,
    *,
    currency_verified: bool = False,
) -> dict[str, Any]:
    if value is None:
        return {"value": None, "status": "null", "currency": "INR" if currency_verified else None}
    if isinstance(value, bool) or isinstance(value, float):
        return {"value": None, "status": "invalid", "currency": None}

    try:
        amount = value if isinstance(value, Decimal) else Decimal(str(value).strip())
    except (InvalidOperation, ValueError, AttributeError):
        return {"value": None, "status": "invalid", "currency": None}

    if not amount.is_finite():
        return {"value": None, "status": "invalid", "currency": None}
    if amount < 0:
        return {"value": amount, "status": "negative", "currency": "INR" if currency_verified else None}
    if amount > MAX_FINANCIAL_AMOUNT:
        return {"value": amount, "status": "invalid", "currency": None}
    try:
        quantized = amount.quantize(Decimal("0.01"))
    except InvalidOperation:
        return {"value": amount, "status": "invalid", "currency": None}
    if quantized != amount:
        return {"value": amount, "status": "invalid", "currency": None}

    integer_digits = max(len(amount.as_tuple().digits) + amount.as_tuple().exponent, 0)
    if integer_digits > 16:
        return {"value": amount, "status": "invalid", "currency": None}

    return {
        "value": amount,
        "status": "zero" if amount == 0 else "positive",
        "currency": "INR" if currency_verified else None,
    }


def prepare_investment_range(
    minimum: Any,
    maximum: Any,
    *,
    currency_verified: bool = False,
) -> dict[str, Any]:
    prepared_minimum = prepare_financial_amount(minimum, currency_verified=currency_verified)
    prepared_maximum = prepare_financial_amount(maximum, currency_verified=currency_verified)
    invalid_bound = (
        prepared_minimum["status"] not in {"null", "zero", "positive"}
        or prepared_maximum["status"] not in {"null", "zero", "positive"}
    )
    if invalid_bound:
        return {
            "minimum": prepared_minimum,
            "maximum": prepared_maximum,
            "status": "invalid",
        }

    if prepared_minimum["value"] is not None and prepared_maximum["value"] is not None:
        if prepared_minimum["value"] > prepared_maximum["value"]:
            return {
                "minimum": prepared_minimum,
                "maximum": prepared_maximum,
                "status": "invalid_range",
            }

    return {
        "minimum": prepared_minimum,
        "maximum": prepared_maximum,
        "status": "valid",
    }
