"""Deterministic normalization helpers for future matching preparation."""

from __future__ import annotations

import re
import unicodedata
from decimal import Decimal, InvalidOperation
from typing import Any


SECTOR_ALIASES = {
    "fintech": "fintech",
    "financial technology": "fintech",
    "healthtech": "healthtech",
    "health technology": "healthtech",
    "edtech": "edtech",
    "education technology": "edtech",
    "agritech": "agritech",
    "agricultural technology": "agritech",
    "artificial intelligence": "artificial intelligence",
    "ai": "artificial intelligence",
    "e-commerce": "ecommerce",
    "e commerce": "ecommerce",
    "ecommerce": "ecommerce",
}

FUNDING_STAGE_ALIASES = {
    "pre seed": "pre-seed",
    "pre-seed": "pre-seed",
    "seed": "seed",
    "seed stage": "seed",
    "series a": "series-a",
    "series-a": "series-a",
    "series b": "series-b",
    "series-b": "series-b",
    "bootstrapped": "bootstrapped",
}

GEOGRAPHY_ALIASES = {
    "bangalore": "bengaluru",
    "bengaluru": "bengaluru",
    "bombay": "mumbai",
    "mumbai": "mumbai",
    "hyderabad": "hyderabad",
    "india": "india",
}


def normalize_text(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        return None
    normalized = unicodedata.normalize("NFKC", value)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    if not normalized:
        return None
    normalized = normalized.replace("\u2011", "-").replace("\u2013", "-").replace("\u2014", "-")
    normalized = normalized.replace("/", " ")
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized.casefold()


def normalize_sector(value: Any) -> str | None:
    normalized = normalize_text(value)
    if normalized is None:
        return None
    normalized = normalized.replace("-", " ")
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return SECTOR_ALIASES.get(normalized, normalized)


def normalize_funding_stage(value: Any) -> str | None:
    normalized = normalize_text(value)
    if normalized is None:
        return None
    normalized = normalized.replace("_", "-")
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return FUNDING_STAGE_ALIASES.get(normalized, normalized)


def normalize_geography(value: Any) -> str | None:
    normalized = normalize_text(value)
    if normalized is None:
        return None
    return GEOGRAPHY_ALIASES.get(normalized, normalized)


def parse_preference_values(field_name: str, value: Any) -> list[str] | None:
    if value is None or not isinstance(value, str):
        return None
    normalized_text = normalize_text(value)
    if normalized_text is None:
        return None

    if field_name == "preferred_geography":
        geography_text = re.sub(r"\s*;\s*", "; ", value).strip()
        geography_values = re.split(r"[;\n]+", geography_text)
        values: list[str] = []
        for part in geography_values:
            normalized_part = normalize_geography(normalize_text(part) or "")
            if normalized_part and normalized_part not in values:
                values.append(normalized_part)
        return values or None

    parts = re.split(r"[,;\n]+", value)
    values: list[str] = []
    for part in parts:
        normalized_part = normalize_text(part)
        if not normalized_part:
            continue
        if field_name == "preferred_sectors":
            normalized_part = normalize_sector(normalized_part) or normalized_part
        elif field_name == "preferred_stages":
            normalized_part = normalize_funding_stage(normalized_part) or normalized_part
        if normalized_part not in values:
            values.append(normalized_part)
    return values or None
