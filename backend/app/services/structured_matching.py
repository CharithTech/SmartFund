from decimal import Decimal
from typing import Any

from app.services.normalization import (
    normalize_funding_stage,
    normalize_geography,
    normalize_sector,
    parse_preference_values,
)


WEIGHTS = {
    "sector": 25,
    "funding_stage": 20,
    "financial": 20,
    "geography": 10,
}


def _factor(name: str, weight: int, score: float | None, status: str, explanation: str) -> dict:
    return {"factor": name, "weight": weight, "score": score, "status": status, "explanation": explanation}


def sector_factor(startup: Any, investor: Any) -> dict:
    industry = normalize_sector(getattr(startup, "industry", None))
    preferences = parse_preference_values(
        "preferred_sectors",
        getattr(investor, "preferred_sectors", None),
    )
    if not industry:
        return _factor("sector", 25, None, "unknown", "Startup industry is missing.")
    if not preferences:
        return _factor("sector", 25, None, "unknown", "Investor sector preferences are missing.")
    unrestricted = any(value in {"any sector", "all sectors", "global"} for value in preferences)
    if unrestricted:
        return _factor("sector", 25, 1.0, "compatible", "Investor has an unrestricted sector preference.")
    if industry in preferences:
        return _factor("sector", 25, 1.0, "compatible", "Investor preferences include the startup's industry.")
    return _factor("sector", 25, 0.0, "incompatible", "Startup industry does not align with investor sector preferences.")


def stage_factor(startup: Any, investor: Any) -> dict:
    stage = normalize_funding_stage(getattr(startup, "funding_stage", None))
    preferences = parse_preference_values("preferred_stages", getattr(investor, "preferred_stages", None))
    if not stage:
        return _factor("funding_stage", 20, None, "unknown", "Startup funding stage is missing.")
    if not preferences:
        return _factor("funding_stage", 20, None, "unknown", "Investor preferred stages are missing.")
    unrestricted = any(value in {"all stages", "any stage", "all"} for value in preferences)
    if unrestricted:
        return _factor("funding_stage", 20, 1.0, "compatible", "Investor has an unrestricted stage preference.")
    if stage in preferences:
        return _factor("funding_stage", 20, 1.0, "compatible", "Startup funding stage aligns with investor preferred stages.")
    return _factor("funding_stage", 20, 0.0, "incompatible", "Startup funding stage does not align with investor preferred stages.")


def financial_factor(startup: Any, investor: Any) -> dict:
    funding = getattr(startup, "funding_required", None)
    funding_currency = getattr(startup, "funding_required_currency", None)
    minimum = getattr(investor, "min_investment", None)
    maximum = getattr(investor, "max_investment", None)
    minimum_currency = getattr(investor, "min_investment_currency", None)
    maximum_currency = getattr(investor, "max_investment_currency", None)

    if funding is None or funding_currency != "INR" or not isinstance(funding, Decimal) or not funding.is_finite():
        return _factor("financial", 20, None, "unknown", "Financial compatibility could not be assessed because startup funding currency is unverified or missing.")
    if funding == 0:
        return _factor("financial", 20, None, "unknown", "Zero funding requirement provides no positive financial compatibility evidence.")

    min_known = minimum is not None and minimum_currency == "INR" and isinstance(minimum, Decimal) and minimum.is_finite()
    max_known = maximum is not None and maximum_currency == "INR" and isinstance(maximum, Decimal) and maximum.is_finite()

    if min_known and minimum > funding:
        return _factor("financial", 20, 0.0, "incompatible", "Investor minimum investment exceeds the startup funding requirement.")
    if min_known and max_known:
        if maximum == 0:
            return _factor("financial", 20, 0.0, "incompatible", "Investor maximum investment is zero.")
        if maximum >= funding:
            return _factor("financial", 20, 1.0, "compatible", "Investor range can cover the startup funding requirement.")
        score = float(maximum / funding)
        return _factor("financial", 20, max(0.0, min(1.0, score)), "partial", "Investor maximum investment may contribute only a portion of requested funding.")
    if min_known:
        return _factor("financial", 20, None, "unknown", "A verified minimum is available, but the maximum investment is missing.")
    if max_known:
        if maximum == 0:
            return _factor("financial", 20, 0.0, "incompatible", "Investor maximum investment is zero.")
        if maximum < funding:
            return _factor("financial", 20, float(maximum / funding), "partial", "Investor maximum investment could contribute only part of the requested funding.")
    return _factor("financial", 20, None, "unknown", "Verified investment bounds are missing.")


def geography_factor(startup: Any, investor: Any) -> dict:
    location = normalize_geography(getattr(startup, "location", None))
    preferences = parse_preference_values("preferred_geography", getattr(investor, "preferred_geography", None))
    if not location:
        return _factor("geography", 10, None, "unknown", "Startup location is missing.")
    if not preferences:
        return _factor("geography", 10, None, "unknown", "Investor geography preferences are missing.")
    unrestricted = any(value in {"global", "worldwide", "any geography", "any location"} for value in preferences)
    if unrestricted:
        return _factor("geography", 10, 1.0, "compatible", "Investor has an unrestricted geography preference.")
    if location in preferences or "india" in preferences:
        return _factor("geography", 10, 1.0, "compatible", "Startup location aligns with investor geography preferences.")
    if any(preference in {"india", "southeast asia"} for preference in preferences):
        return _factor("geography", 10, None, "unknown", "Geographic compatibility cannot be established without finer location evidence.")
    return _factor("geography", 10, 0.0, "incompatible", "Startup location conflicts with investor geography restrictions.")
