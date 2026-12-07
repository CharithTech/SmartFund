from __future__ import annotations

import hashlib
import json
import threading
import time
from collections import OrderedDict

from pydantic import BaseModel, Field, ValidationError

from app.core.config import settings
from app.services.matching import SCORING_VERSION

PROMPT_VERSION = "gemini-evidence-v1"
ALLOWED_FACTORS = {"sector", "stage", "financial", "geography", "semantic"}
ALLOWED_STATUSES = {"compatible", "incompatible", "unknown", "partial"}


class GeminiExplanation(BaseModel):
    summary: str = Field(min_length=1, max_length=500)
    strengths: list[str] = Field(default_factory=list, max_length=4)
    limitations: list[str] = Field(default_factory=list, max_length=4)
    suggested_questions: list[str] = Field(default_factory=list, max_length=4)


class ExplanationCache:
    def __init__(self, max_entries: int = 64, ttl_seconds: int = 900) -> None:
        self._items: OrderedDict[str, tuple[float, dict]] = OrderedDict()
        self._max_entries = max_entries
        self._ttl_seconds = ttl_seconds
        self._lock = threading.Lock()

    def get(self, key: str) -> dict | None:
        with self._lock:
            item = self._items.get(key)
            if item is None:
                return None
            expires_at, value = item
            if expires_at <= time.monotonic():
                self._items.pop(key, None)
                return None
            self._items.move_to_end(key)
            return value

    def put(self, key: str, value: dict) -> None:
        with self._lock:
            self._items[key] = (time.monotonic() + self._ttl_seconds, value)
            self._items.move_to_end(key)
            while len(self._items) > self._max_entries:
                self._items.popitem(last=False)


explanation_cache = ExplanationCache()


def sanitize_evidence(requester_role: str, candidate_role: str, result: dict) -> dict:
    factors = []
    for factor in result.get("factors", []):
        factor_id = factor.get("factor")
        if factor_id not in ALLOWED_FACTORS:
            continue
        status = factor.get("status")
        if status not in ALLOWED_STATUSES:
            continue
        score = factor.get("score")
        if isinstance(score, (int, float)):
            score = max(0.0, min(1.0, float(score)))
        else:
            score = None
        factors.append({
            "factor": factor_id,
            "status": status,
            "score": score,
        })
    return {
        "requester_role": requester_role,
        "candidate_role": candidate_role,
        "factors": factors[:5],
        "evidence_coverage": max(
            0.0,
            min(100.0, float(result.get("evidence_coverage") or 0.0)),
        ),
    }


def evidence_fingerprint(payload: dict) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def deterministic_explanation(payload: dict) -> dict:
    strengths = []
    limitations = []
    questions = []
    for factor in payload["factors"]:
        factor_id = factor["factor"].replace("_", " ")
        if factor["status"] == "compatible":
            strengths.append(f"The {factor_id} factor is compatible.")
        elif factor["status"] == "partial":
            strengths.append(f"The {factor_id} factor is partially compatible.")
        elif factor["status"] == "incompatible":
            limitations.append(f"The {factor_id} factor is not currently compatible.")
        else:
            limitations.append(f"Information for the {factor_id} factor is missing.")
            questions.append(f"Could you clarify the {factor_id} details?")

    if not strengths:
        strengths = ["No factors are confirmed compatible from the available evidence."]
    if not limitations:
        limitations = ["This comparison is based only on the factors with available evidence."]
    if not questions:
        questions = ["Which profile details would you like to confirm directly?"]

    return {
        "explanation_source": "deterministic",
        "summary": "Deterministic factor-based match summary",
        "strengths": strengths[:4],
        "limitations": limitations[:4],
        "suggested_questions": questions[:4],
    }


def validate_gemini_output(output, payload: dict) -> GeminiExplanation | None:
    try:
        explanation = GeminiExplanation.model_validate(output)
    except ValidationError:
        return None
    text = " ".join([
        explanation.summary,
        *explanation.strengths,
        *explanation.limitations,
        *explanation.suggested_questions,
    ]).strip()
    if not text:
        return None
    allowed_factors = {item["factor"].replace("_", " ").lower() for item in payload["factors"]}
    unknown_terms = []
    for evidence in explanation.strengths + explanation.limitations:
        lower = evidence.lower()
        if "sector" in lower or "stage" in lower or "financial" in lower or "geography" in lower or "semantic" in lower:
            if not any(term in lower for term in allowed_factors):
                unknown_terms.append(evidence)
    if unknown_terms:
        return None
    return explanation


def generate_explanation(
    requester_id: int,
    candidate_id: int,
    requester_role: str,
    candidate_role: str,
    result: dict,
) -> dict:
    payload = sanitize_evidence(requester_role, candidate_role, result)
    evidence_hash = evidence_fingerprint(payload)
    cache_key = "|".join([
        str(requester_id),
        str(candidate_id),
        evidence_hash,
        SCORING_VERSION,
        PROMPT_VERSION,
        settings.gemini_model,
    ])
    cached = explanation_cache.get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    fallback = deterministic_explanation(payload)
    if not settings.gemini_enabled or not settings.gemini_api_key.strip():
        return {**fallback, "cached": False}

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options=types.HttpOptions(
                timeout=max(1, int(settings.gemini_timeout_seconds * 1000)),
            ),
        )
        prompt = (
            "Explain this matching evidence as concise plain text. "
            "Use only the supplied factor identifiers and statuses. "
            "Do not invent facts or guarantees. "
            "Do not claim investment success or financial advice.\n"
            + json.dumps(payload, separators=(",", ":"))
        )
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=GeminiExplanation,
            ),
        )
        parsed = getattr(response, "parsed", None)
        if parsed is None:
            import json as json_module
            parsed = json_module.loads(response.text)
        validated = validate_gemini_output(parsed, payload)
        if validated is None:
            return {**fallback, "cached": False}
        result_payload = {
            "explanation_source": "gemini",
            "summary": validated.summary,
            "strengths": validated.strengths,
            "limitations": validated.limitations,
            "suggested_questions": validated.suggested_questions,
        }
        explanation_cache.put(cache_key, result_payload)
        return {**result_payload, "cached": False}
    except Exception:
        return {**fallback, "cached": False}
