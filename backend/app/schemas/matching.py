from typing import Literal

from pydantic import BaseModel


class MatchFactor(BaseModel):
    factor: str
    weight: int
    score: float | None
    status: Literal["compatible", "incompatible", "unknown", "partial"]
    explanation: str


class MatchCandidate(BaseModel):
    id: int
    profile: dict


class MatchResult(BaseModel):
    candidate: MatchCandidate
    compatibility_score: float | None
    evidence_coverage: float
    ranking_score: float
    insufficient_evidence: bool
    factors: list[MatchFactor]
    reasons: list[str]
    limitations: list[str]


class MatchResponse(BaseModel):
    scoring_version: str = "hybrid-v1"
    matching_mode: Literal["hybrid", "structured_only"]
    semantic_available: bool
    total_candidates: int
    limit: int
    offset: int
    matches: list[MatchResult]


class MatchExplanationResponse(BaseModel):
    candidate_id: int
    explanation_source: Literal["gemini", "deterministic"]
    summary: str
    strengths: list[str]
    limitations: list[str]
    suggested_questions: list[str]
    generated_at: str
