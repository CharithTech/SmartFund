from __future__ import annotations

from math import sqrt
from typing import Iterable

from app.services.semantic_matching import (
    SemanticMatcher,
    prepare_investor_text,
    prepare_startup_text,
)
from app.services.structured_matching import (
    WEIGHTS,
    financial_factor,
    geography_factor,
    sector_factor,
    stage_factor,
)


SCORING_VERSION = "hybrid-v1"
SEMANTIC_WEIGHT = 25


def cosine_similarity(left: list[float], right: list[float]) -> float:
    if not left or not right or len(left) != len(right):
        return 0.0
    dot = sum(a * b for a, b in zip(left, right))
    left_norm = sqrt(sum(a * a for a in left))
    right_norm = sqrt(sum(b * b for b in right))
    if left_norm == 0 or right_norm == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (left_norm * right_norm)))


def startup_text(profile) -> str:
    return prepare_startup_text(profile)


def investor_text(profile) -> str:
    return prepare_investor_text(profile)


def aggregate_result(
    candidate_profile,
    requester_profile,
    semantic: SemanticMatcher,
    direction: str,
    embedding_store=None,
) -> dict:
    if direction == "startup_to_investor":
        factors = [
            sector_factor(requester_profile, candidate_profile),
            stage_factor(requester_profile, candidate_profile),
            financial_factor(requester_profile, candidate_profile),
            geography_factor(requester_profile, candidate_profile),
        ]
        left_text = startup_text(requester_profile)
        right_text = investor_text(candidate_profile)
    else:
        factors = [
            sector_factor(candidate_profile, requester_profile),
            stage_factor(candidate_profile, requester_profile),
            financial_factor(candidate_profile, requester_profile),
            geography_factor(candidate_profile, requester_profile),
        ]
        left_text = investor_text(requester_profile)
        right_text = startup_text(candidate_profile)

    if left_text.strip() and right_text.strip():
        left_embedding = semantic.embed(left_text)
        right_embedding = None
        if embedding_store is not None:
            if direction == "startup_to_investor":
                candidate_type = "investor"
            else:
                candidate_type = "startup"
            right_embedding = embedding_store.get(
                candidate_type,
                getattr(candidate_profile, "id", -1),
                right_text,
            )
        if right_embedding is None:
            right_embedding = semantic.embed(right_text)
            if embedding_store is not None and right_embedding is not None:
                candidate_type = "investor" if direction == "startup_to_investor" else "startup"
                embedding_store.upsert(
                    candidate_type,
                    getattr(candidate_profile, "id", -1),
                    right_text,
                    right_embedding,
                )
        if left_embedding is not None and right_embedding is not None:
            score = cosine_similarity(left_embedding, right_embedding)
            factors.append({
                "factor": "semantic",
                "weight": SEMANTIC_WEIGHT,
                "score": score,
                "status": "compatible" if score >= 0.5 else "partial",
                "explanation": "Semantic profile relevance contributed to this score.",
            })
        else:
            factors.append({
                "factor": "semantic",
                "weight": SEMANTIC_WEIGHT,
                "score": None,
                "status": "unknown",
                "explanation": "Semantic embeddings are unavailable.",
            })
    else:
        factors.append({
            "factor": "semantic",
            "weight": SEMANTIC_WEIGHT,
            "score": None,
            "status": "unknown",
            "explanation": "Insufficient profile text is available for semantic matching.",
        })

    known_weights = sum(f["weight"] for f in factors if f["score"] is not None)
    weighted_sum = sum(f["weight"] * f["score"] for f in factors if f["score"] is not None)
    total_weight = sum(f["weight"] for f in factors)
    compatibility = None if known_weights == 0 else 100.0 * weighted_sum / known_weights
    coverage = 100.0 * known_weights / total_weight
    ranking = 0.0 if compatibility is None else compatibility * coverage / 100.0

    reasons = [
        f["explanation"] for f in factors
        if f["score"] is not None and f["status"] in {"compatible", "partial"} and f["score"] > 0
    ]
    limitations = [
        f["explanation"] for f in factors
        if f["score"] is not None and f["status"] == "incompatible"
    ]
    limitations.extend(f["explanation"] for f in factors if f["status"] == "unknown")

    return {
        "compatibility_score": compatibility,
        "evidence_coverage": coverage,
        "ranking_score": ranking,
        "insufficient_evidence": coverage < 40.0,
        "factors": factors,
        "reasons": reasons,
        "limitations": limitations,
    }
