from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class FeedbackUpsert(BaseModel):
    candidate_id: int = Field(gt=0)
    candidate_role: Literal["startup", "investor"]
    feedback_value: Literal["helpful", "not_helpful"]
    reason: Literal[
        "industry_mismatch",
        "funding_stage_mismatch",
        "investment_range_mismatch",
        "geographic_mismatch",
        "insufficient_information",
        "other",
    ] | None = None
    comment: str | None = Field(default=None, max_length=500)


class FeedbackResponse(BaseModel):
    id: int
    candidate_id: int
    feedback_value: Literal["helpful", "not_helpful"]
    reason: str | None
    comment: str | None
    scoring_version: str
    created_at: datetime
    updated_at: datetime
