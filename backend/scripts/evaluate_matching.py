from __future__ import annotations

import json
import math
import sys
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.matching import (  # noqa: E402
    SCORING_VERSION,
    aggregate_result,
    cosine_similarity,
)
from app.services.semantic_matching import (  # noqa: E402
    MODEL_NAME,
    SemanticMatcher,
    prepare_investor_text,
    prepare_startup_text,
)
from app.services.structured_matching import (  # noqa: E402
    financial_factor,
    geography_factor,
    sector_factor,
    stage_factor,
)


ROOT = Path(__file__).resolve().parents[2]
DATASET_PATH = ROOT / "docs" / "evaluation" / "synthetic_matching_dataset_v2.json"
RESULTS_PATH = ROOT / "docs" / "evaluation" / "synthetic_matching_results_v2.json"
RELEVANCE_RUBRIC = {
    0: "Incompatible: an explicit sector, stage, financial, or geographic conflict outweighs semantic wording.",
    1: "Plausible but incomplete/partial: no decisive contradiction, but funding coverage or required evidence is partial or unverified.",
    2: "Strong business fit: verified sector, stage, geographic, and financial alignment; semantic text is not used to assign the label.",
}

SCENARIOS = [
    {
        "scenario_id": 1,
        "direction": "startup-to-investor",
        "requester": {
            "industry": "FinTech",
            "description": "Mobile payments and fraud detection for regional banks.",
            "business_model": "B2B SaaS",
            "funding_stage": "Seed",
            "traction_details": "Growing transaction volume across small banks.",
            "location": "India",
            "funding_required": "1200000",
            "funding_required_currency": "INR",
        },
    },
    {
        "scenario_id": 2,
        "direction": "investor-to-startup",
        "requester": {
            "investor_type": "VC",
            "description": "HealthTech investor funding clinical workflow and diagnostics businesses.",
            "preferred_sectors": "HealthTech",
            "preferred_stages": "Series A",
            "preferred_geography": "United States",
            "min_investment": "1000000",
            "min_investment_currency": "INR",
            "max_investment": "5000000",
            "max_investment_currency": "INR",
        },
    },
    {
        "scenario_id": 3,
        "direction": "startup-to-investor",
        "requester": {
            "industry": "EdTech",
            "description": "Adaptive learning tools for rural secondary schools.",
            "business_model": "Annual school licensing",
            "funding_stage": "Pre-Seed",
            "traction_details": "Pilot classrooms show improved course completion.",
            "location": "United States",
            "funding_required": "650000",
            "funding_required_currency": "INR",
        },
    },
    {
        "scenario_id": 4,
        "direction": "investor-to-startup",
        "requester": {
            "investor_type": "Angel",
            "description": "AgriTech investor interested in precision irrigation and crop analytics.",
            "preferred_sectors": "AgriTech",
            "preferred_stages": "Seed",
            "preferred_geography": "Singapore",
            "min_investment": "400000",
            "min_investment_currency": "INR",
            "max_investment": "6000000",
            "max_investment_currency": "INR",
        },
    },
    {
        "scenario_id": 5,
        "direction": "startup-to-investor",
        "requester": {
            "industry": "SaaS",
            "description": "Cloud workflow automation for logistics operators.",
            "business_model": "Subscription",
            "funding_stage": "Series A",
            "traction_details": "Recurring revenue from multi-country customers.",
            "location": "Singapore",
            "funding_required": "3200000",
            "funding_required_currency": "INR",
        },
    },
    {
        "scenario_id": 6,
        "direction": "investor-to-startup",
        "requester": {
            "investor_type": "VC",
            "description": "FinTech fund backing credit infrastructure and business payments.",
            "preferred_sectors": "FinTech",
            "preferred_stages": "Series B",
            "preferred_geography": "Canada",
            "min_investment": "5000000",
            "min_investment_currency": "INR",
            "max_investment": "15000000",
            "max_investment_currency": "INR",
        },
    },
    {
        "scenario_id": 7,
        "direction": "startup-to-investor",
        "requester": {
            "industry": "HealthTech",
            "description": "Remote monitoring for chronic care clinics.",
            "business_model": "Clinic subscription",
            "funding_stage": "Seed",
            "traction_details": "Clinical pilots across several care networks.",
            "location": "India",
            "funding_required": "2400000",
            "funding_required_currency": "INR",
        },
    },
    {
        "scenario_id": 8,
        "direction": "investor-to-startup",
        "requester": {
            "investor_type": "Corporate VC",
            "description": "EdTech investor focused on personalized tutoring and classroom tools.",
            "preferred_sectors": "EdTech",
            "preferred_stages": "Pre-Seed",
            "preferred_geography": "United States",
            "min_investment": "200000",
            "min_investment_currency": "INR",
            "max_investment": "1200000",
            "max_investment_currency": "INR",
        },
    },
    {
        "scenario_id": 9,
        "direction": "startup-to-investor",
        "requester": {
            "industry": "AgriTech",
            "description": "Crop health intelligence using satellite and field sensor data.",
            "business_model": "Farm analytics subscription",
            "funding_stage": "Series A",
            "traction_details": "Commercial pilots with large growers.",
            "location": "Singapore",
            "funding_required": "7800000",
            "funding_required_currency": "INR",
        },
    },
    {
        "scenario_id": 10,
        "direction": "investor-to-startup",
        "requester": {
            "investor_type": "VC",
            "description": "SaaS fund investing in developer productivity and workflow platforms.",
            "preferred_sectors": "SaaS",
            "preferred_stages": "Seed",
            "preferred_geography": "Canada",
            "min_investment": "500000",
            "min_investment_currency": "INR",
            "max_investment": "4000000",
            "max_investment_currency": "INR",
        },
    },
]

CANDIDATE_CASES = (
    "strong_overall",
    "partial_funding",
    "sector_mismatch",
    "stage_mismatch",
    "financial_incompatibility",
    "geographic_mismatch",
    "missing_optional_evidence",
    "unverified_currency",
    "strong_semantic_weak_structured",
    "strong_structured_weak_semantic",
)

CASE_JUDGMENTS = {
    "strong_overall": (
        2,
        "Verified sector, stage, location, and funding range all align with the requester.",
    ),
    "partial_funding": (
        1,
        "Sector, stage, and geography align; the verified maximum can fund only part of the need.",
    ),
    "sector_mismatch": (
        0,
        "The candidate's explicit sector focus conflicts with the requester's sector.",
    ),
    "stage_mismatch": (
        0,
        "The candidate's explicit stage focus conflicts with the requester's stage.",
    ),
    "financial_incompatibility": (
        0,
        "Verified minimum/maximum bounds cannot support the requested amount.",
    ),
    "geographic_mismatch": (
        0,
        "The candidate explicitly restricts geography away from the requester.",
    ),
    "missing_optional_evidence": (
        1,
        "No explicit fit conflict exists, but optional profile/preferences are absent, so confidence is limited.",
    ),
    "unverified_currency": (
        1,
        "Other fit dimensions align, but currency is unverified, so financial fit cannot be confirmed.",
    ),
    "strong_semantic_weak_structured": (
        0,
        "Description echoes the request, but the explicit sector preference conflicts; narrative similarity cannot override that conflict.",
    ),
    "strong_structured_weak_semantic": (
        2,
        "Verified sector, stage, geography, and funding fit; an unrelated description is not itself a business incompatibility.",
    ),
}


def _decimal(value: str | Decimal) -> Decimal:
    return value if isinstance(value, Decimal) else Decimal(str(value))


def _money(value: Decimal) -> str:
    return format(value.quantize(Decimal("0.01")), "f")


def _other_stage(stage: str) -> str:
    return next(value for value in ("Pre-Seed", "Seed", "Series A", "Series B", "Growth") if value != stage)


def _counterpart_profile(scenario: dict, case: str) -> dict:
    direction = scenario["direction"]
    requester = scenario["requester"]
    if direction == "startup-to-investor":
        sector = requester["industry"]
        stage = requester["funding_stage"]
        geography = requester["location"]
        funding = _decimal(requester["funding_required"])
        minimum = max(Decimal("1000"), funding * Decimal("0.20"))
        maximum = funding * Decimal("1.50")
        description = (
            f"Investor for {sector} teams at {stage}, supporting "
            f"{requester['description']} in {geography}."
        )
        candidate = {
            "investor_type": "VC",
            "description": description,
            "preferred_sectors": sector,
            "preferred_stages": stage,
            "preferred_geography": geography,
            "min_investment": _money(minimum),
            "min_investment_currency": "INR",
            "max_investment": _money(maximum),
            "max_investment_currency": "INR",
        }
        if case == "partial_funding":
            candidate["min_investment"] = _money(max(Decimal("1000"), funding * Decimal("0.10")))
            candidate["max_investment"] = _money(funding * Decimal("0.60"))
        elif case == "sector_mismatch":
            candidate["preferred_sectors"] = "Retail"
        elif case == "stage_mismatch":
            candidate["preferred_stages"] = _other_stage(stage)
        elif case == "financial_incompatibility":
            candidate["min_investment"] = _money(funding * Decimal("1.50"))
            candidate["max_investment"] = _money(funding * Decimal("2.00"))
        elif case == "geographic_mismatch":
            candidate["preferred_geography"] = "United Kingdom"
        elif case == "missing_optional_evidence":
            candidate["preferred_sectors"] = None
            candidate["preferred_stages"] = None
            candidate["preferred_geography"] = None
        elif case == "unverified_currency":
            candidate["min_investment_currency"] = None
            candidate["max_investment_currency"] = None
        elif case == "strong_semantic_weak_structured":
            candidate["preferred_sectors"] = "Retail"
            candidate["description"] = (
                f"Backing {sector} founders building {requester['description']} "
                f"at the {stage} stage in {geography}."
            )
        elif case == "strong_structured_weak_semantic":
            candidate["description"] = (
                "Asset financing for municipal water pumps, industrial valves, "
                "and bulk materials equipment leasing."
            )
        return candidate

    sector = requester["preferred_sectors"]
    stage = requester["preferred_stages"]
    geography = requester["preferred_geography"]
    minimum = _decimal(requester["min_investment"])
    maximum = _decimal(requester["max_investment"])
    funding = (minimum + maximum) / 2
    description = (
        f"{sector} company building products for {requester['description']} "
        f"customers in {geography}."
    )
    candidate = {
        "industry": sector,
        "description": description,
        "business_model": "B2B subscription",
        "funding_stage": stage,
        "traction_details": f"Early customer adoption in {sector}.",
        "location": geography,
        "funding_required": _money(funding),
        "funding_required_currency": "INR",
    }
    if case == "partial_funding":
        candidate["funding_required"] = _money(maximum * Decimal("1.25"))
    elif case == "sector_mismatch":
        candidate["industry"] = "Retail"
    elif case == "stage_mismatch":
        candidate["funding_stage"] = _other_stage(stage)
    elif case == "financial_incompatibility":
        candidate["funding_required"] = _money(minimum * Decimal("0.50"))
    elif case == "geographic_mismatch":
        candidate["location"] = "United Kingdom"
    elif case == "missing_optional_evidence":
        candidate["business_model"] = None
        candidate["traction_details"] = None
    elif case == "unverified_currency":
        candidate["funding_required_currency"] = None
    elif case == "strong_semantic_weak_structured":
        candidate["industry"] = "Retail"
        candidate["description"] = (
            f"{sector} platform for {requester['description']} "
            f"customers, using modern data tools."
        )
    elif case == "strong_structured_weak_semantic":
        candidate["description"] = (
            "Industrial fastener inventory and municipal pump maintenance "
            "software for heavy equipment depots."
        )
    return candidate


def _serialize_profile(profile: dict) -> dict:
    return {
        key: _money(value) if isinstance(value, Decimal) else value
        for key, value in profile.items()
    }


def build_dataset() -> dict:
    scenarios = []
    for spec in SCENARIOS:
        candidate_records = []
        for case_index, case in enumerate(CANDIDATE_CASES, start=1):
            relevance, rationale = CASE_JUDGMENTS[case]
            candidate_records.append(
                {
                    "candidate_id": (spec["scenario_id"] - 1) * 10 + case_index,
                    "case": case,
                    "profile": _serialize_profile(_counterpart_profile(spec, case)),
                    "relevance": relevance,
                    "relevance_rationale": rationale,
                }
            )
        scenarios.append(
            {
                "scenario_id": spec["scenario_id"],
                "direction": spec["direction"],
                "requester": spec["requester"],
                "candidates": candidate_records,
            }
        )
    return {
        "dataset_version": 2,
        "model": MODEL_NAME,
        "label_method": (
            "Authored before ranking from the explicit business-fit rubric; "
            "labels do not use model scores or matching-engine outputs."
        ),
        "label_rubric": {str(key): value for key, value in RELEVANCE_RUBRIC.items()},
        "limitations": (
            "Synthetic, authored profiles are diagnostic examples, not real-world "
            "ground truth or a statistically representative sample."
        ),
        "scenarios": scenarios,
    }


def validate_dataset(dataset: dict) -> dict:
    scenarios = dataset["scenarios"]
    requester_profiles = {
        json.dumps(scenario["requester"], sort_keys=True) for scenario in scenarios
    }
    candidate_profiles = {
        json.dumps(candidate["profile"], sort_keys=True)
        for scenario in scenarios
        for candidate in scenario["candidates"]
    }
    directions = {
        direction: sum(scenario["direction"] == direction for scenario in scenarios)
        for direction in ("startup-to-investor", "investor-to-startup")
    }
    sectors = {
        scenario["requester"].get("industry")
        or scenario["requester"].get("preferred_sectors")
        for scenario in scenarios
    }
    stages = {
        scenario["requester"].get("funding_stage")
        or scenario["requester"].get("preferred_stages")
        for scenario in scenarios
    }
    geographies = {
        scenario["requester"].get("location")
        or scenario["requester"].get("preferred_geography")
        for scenario in scenarios
    }
    ids = [
        candidate["candidate_id"]
        for scenario in scenarios
        for candidate in scenario["candidates"]
    ]
    if len(scenarios) < 10 or len(requester_profiles) != len(scenarios):
        raise ValueError("Dataset must contain at least ten distinct requester scenarios")
    if any(len(scenario["candidates"]) != 10 for scenario in scenarios):
        raise ValueError("Every scenario must contain exactly ten candidates")
    if len(candidate_profiles) != len(ids) or len(set(ids)) != len(ids):
        raise ValueError("Candidate configurations and IDs must be unique")
    if any(
        {candidate["case"] for candidate in scenario["candidates"]}
        != set(CANDIDATE_CASES)
        for scenario in scenarios
    ):
        raise ValueError("Every scenario must contain each authored business-fit case")
    if min(directions.values()) < 1:
        raise ValueError("Both requester/candidate directions must be represented")
    if not {"FinTech", "HealthTech", "EdTech", "AgriTech", "SaaS"}.issubset(sectors):
        raise ValueError("Dataset must cover FinTech, HealthTech, EdTech, AgriTech and SaaS")
    if len(stages) < 4 or len(geographies) < 3:
        raise ValueError("Requester stages and geographic preferences must vary")
    if any(candidate["relevance"] not in (0, 1, 2) for scenario in scenarios for candidate in scenario["candidates"]):
        raise ValueError("Relevance grades must be in the range 0..2")
    grade_counts = {
        str(grade): sum(
            candidate["relevance"] == grade
            for scenario in scenarios
            for candidate in scenario["candidates"]
        )
        for grade in (0, 1, 2)
    }
    return {
        "scenario_count": len(scenarios),
        "distinct_requesters": len(requester_profiles),
        "candidate_count": len(ids),
        "distinct_candidate_profiles": len(candidate_profiles),
        "direction_counts": directions,
        "requester_sector_coverage": sorted(sectors),
        "requester_stage_coverage": sorted(stages),
        "requester_geography_coverage": sorted(geographies),
        "relevance_grade_counts": grade_counts,
        "relevant_candidate_count": int(grade_counts["1"]) + int(grade_counts["2"]),
    }


def deserialise_profile(profile: dict) -> SimpleNamespace:
    values = dict(profile)
    for key in ("funding_required", "min_investment", "max_investment"):
        if key in values and values[key] is not None:
            values[key] = Decimal(str(values[key]))
    return SimpleNamespace(**values)


def structured_rank(requester, candidate, direction: str) -> float:
    if direction == "startup_to_investor":
        factors = [
            sector_factor(requester, candidate),
            stage_factor(requester, candidate),
            financial_factor(requester, candidate),
            geography_factor(requester, candidate),
        ]
    else:
        factors = [
            sector_factor(candidate, requester),
            stage_factor(candidate, requester),
            financial_factor(candidate, requester),
            geography_factor(candidate, requester),
        ]
    known = sum(factor["weight"] for factor in factors if factor["score"] is not None)
    weighted = sum(
        factor["weight"] * factor["score"]
        for factor in factors
        if factor["score"] is not None
    )
    total = sum(factor["weight"] for factor in factors)
    return 100.0 * weighted / total if known else 0.0


def ndcg_at_k(ranked_candidate_ids: list[int], labels: dict[int, int], k: int) -> float:
    def gain(relevance: int) -> int:
        return 2**relevance - 1

    dcg = sum(
        gain(labels.get(candidate_id, 0)) / math.log2(position + 2)
        for position, candidate_id in enumerate(ranked_candidate_ids[:k])
    )
    ideal_labels = sorted(labels.values(), reverse=True)[:k]
    idcg = sum(
        gain(relevance) / math.log2(position + 2)
        for position, relevance in enumerate(ideal_labels)
    )
    return dcg / idcg if idcg else 0.0


def calculate_metrics(ranked_candidate_ids: list[int], labels: dict[int, int]) -> dict:
    candidate_count = len(labels)
    relevant_count = sum(relevance > 0 for relevance in labels.values())
    metrics = {
        "candidate_count": candidate_count,
        "relevant_candidate_count": relevant_count,
    }
    for k in (1, 3, 5):
        hits = sum(labels.get(candidate_id, 0) > 0 for candidate_id in ranked_candidate_ids[:k])
        metrics[f"precision_at_{k}"] = hits / k
        if k in (3, 5):
            metrics[f"recall_at_{k}"] = hits / relevant_count if relevant_count else 0.0
        metrics[f"ndcg_at_{k}"] = ndcg_at_k(ranked_candidate_ids, labels, k)
    first_relevant_rank = next(
        (
            position
            for position, candidate_id in enumerate(ranked_candidate_ids, start=1)
            if labels.get(candidate_id, 0) > 0
        ),
        None,
    )
    metrics["mrr"] = 1 / first_relevant_rank if first_relevant_rank else 0.0
    return metrics


def rank_candidates(method: str, candidates: list[dict]) -> list[dict]:
    if method == "hybrid":
        return sorted(
            candidates,
            key=lambda item: (
                -round(item["ranking_score"], 2),
                -(
                    round(item["compatibility_score"], 2)
                    if item["compatibility_score"] is not None
                    else -1
                ),
                -round(item["evidence_coverage"], 2),
                item["candidate_id"],
            ),
        )
    return sorted(candidates, key=lambda item: (-item["score"], item["candidate_id"]))


class _MemoizedSemanticMatcher:
    def __init__(self, matcher: SemanticMatcher):
        self._matcher = matcher
        self._embeddings: dict[str, list[float] | None] = {}

    @property
    def available(self) -> bool:
        return self._matcher.available

    def embed(self, text: str) -> list[float] | None:
        if text not in self._embeddings:
            self._embeddings[text] = self._matcher.embed(text)
        return self._embeddings[text]


def run() -> dict:
    dataset = build_dataset()
    dataset_summary = validate_dataset(dataset)
    DATASET_PATH.write_text(json.dumps(dataset, indent=2), encoding="utf-8")

    base_matcher = SemanticMatcher()
    if not base_matcher.available:
        raise RuntimeError("Local Sentence Transformer model unavailable")
    semantic = _MemoizedSemanticMatcher(base_matcher)

    per_scenario = []
    aggregate: dict[str, list[dict]] = {
        "structured": [],
        "semantic": [],
        "hybrid": [],
    }
    for scenario in dataset["scenarios"]:
        direction = (
            "startup_to_investor"
            if scenario["direction"] == "startup-to-investor"
            else "investor_to_startup"
        )
        requester = deserialise_profile(scenario["requester"])
        ranked_candidates: dict[str, list[dict]] = {
            method: [] for method in aggregate
        }
        candidate_scores = []
        labels = {}
        requester_text = (
            prepare_startup_text(requester)
            if direction == "startup_to_investor"
            else prepare_investor_text(requester)
        )
        requester_embedding = semantic.embed(requester_text)
        for record in scenario["candidates"]:
            candidate_id = record["candidate_id"]
            labels[candidate_id] = record["relevance"]
            candidate = deserialise_profile(record["profile"])
            hybrid = aggregate_result(candidate, requester, semantic, direction)
            candidate_text = (
                prepare_investor_text(candidate)
                if direction == "startup_to_investor"
                else prepare_startup_text(candidate)
            )
            candidate_embedding = semantic.embed(candidate_text)
            semantic_score = (
                cosine_similarity(requester_embedding, candidate_embedding)
                if requester_embedding and candidate_embedding
                else 0.0
            )
            structured_score = structured_rank(requester, candidate, direction)
            candidate_scores.append(
                {
                    "candidate_id": candidate_id,
                    "case": record["case"],
                    "relevance": record["relevance"],
                    "structured_score": structured_score,
                    "semantic_score": semantic_score,
                    "compatibility_score": hybrid["compatibility_score"],
                    "evidence_coverage": hybrid["evidence_coverage"],
                    "hybrid_score": hybrid["ranking_score"],
                }
            )
            ranked_candidates["structured"].append(
                {
                    "candidate_id": candidate_id,
                    "score": structured_score,
                }
            )
            ranked_candidates["semantic"].append(
                {"candidate_id": candidate_id, "score": semantic_score}
            )
            ranked_candidates["hybrid"].append(
                {
                    "candidate_id": candidate_id,
                    "score": hybrid["ranking_score"],
                    "ranking_score": hybrid["ranking_score"],
                    "compatibility_score": hybrid["compatibility_score"],
                    "evidence_coverage": hybrid["evidence_coverage"],
                }
            )

        scenario_result = {
            "scenario_id": scenario["scenario_id"],
            "direction": scenario["direction"],
            "candidate_count": len(labels),
            "relevant_candidate_count": sum(value > 0 for value in labels.values()),
            "candidate_scores": candidate_scores,
            "methods": {},
        }
        for method, candidates in ranked_candidates.items():
            ranked = rank_candidates(method, candidates)
            method_metrics = calculate_metrics(
                [item["candidate_id"] for item in ranked],
                labels,
            )
            scenario_result["methods"][method] = {
                "metrics": method_metrics,
                "ranked_candidate_ids": [item["candidate_id"] for item in ranked],
            }
            aggregate[method].append(method_metrics)
        per_scenario.append(scenario_result)

    metric_names = (
        "precision_at_1",
        "precision_at_3",
        "precision_at_5",
        "recall_at_3",
        "recall_at_5",
        "ndcg_at_3",
        "ndcg_at_5",
        "mrr",
    )
    aggregate_metrics = {
        method: {
            name: sum(item[name] for item in scenarios) / len(scenarios)
            for name in metric_names
        }
        for method, scenarios in aggregate.items()
    }
    results = {
        "dataset_version": 2,
        "model": MODEL_NAME,
        "scoring_version": SCORING_VERSION,
        "dataset": str(DATASET_PATH.relative_to(ROOT)).replace("\\", "/"),
        "scenario_count": dataset_summary["scenario_count"],
        "candidate_count_per_scenario": 10,
        "dataset_summary": dataset_summary,
        "metric_method": (
            "Macro-average across scenarios. Binary P/R/MRR treat relevance > 0 "
            "as relevant; graded NDCG uses gain 2^relevance-1. IDCG is computed "
            "from every scenario label, sorted and truncated at K."
        ),
        "hybrid_tie_break": (
            "Production API order: rounded ranking score descending, rounded "
            "compatibility descending, rounded evidence coverage descending, "
            "candidate ID ascending."
        ),
        "per_scenario": per_scenario,
        "aggregate": aggregate_metrics,
        "limitations": dataset["limitations"],
    }
    RESULTS_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    return results


if __name__ == "__main__":
    run()
