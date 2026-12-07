from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.db.database import get_db
from app.models.feedback import RecommendationFeedback
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.schemas.feedback import FeedbackResponse, FeedbackUpsert
from app.services.matching import SCORING_VERSION

router = APIRouter(prefix="/api/matches", tags=["match-feedback"])


@router.put("/{candidate_id}/feedback", response_model=FeedbackResponse)
def upsert_feedback(
    candidate_id: int,
    data: FeedbackUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FeedbackResponse:
    if not current_user.is_active:
        raise HTTPException(status_code=401, detail="Account is inactive")
    if current_user.role not in {"startup", "investor"}:
        raise HTTPException(status_code=403, detail="Admins cannot submit match feedback")
    if data.candidate_id != candidate_id:
        raise HTTPException(status_code=422, detail="Candidate ID mismatch")
    if data.candidate_role == current_user.role:
        raise HTTPException(status_code=400, detail="Candidate must have the opposite role")

    if data.candidate_role == "startup":
        candidate_profile = db.scalar(select(StartupProfile).where(StartupProfile.id == candidate_id))
        candidate_role = "startup"
    else:
        candidate_profile = db.scalar(select(InvestorProfile).where(InvestorProfile.id == candidate_id))
        candidate_role = "investor"
    if candidate_profile is None:
        raise HTTPException(status_code=404, detail="Candidate profile not found")
    candidate_user = db.get(User, candidate_profile.user_id)
    if (
        candidate_user is None
        or not candidate_user.is_active
        or candidate_user.role != candidate_role
        or not candidate_profile.is_discoverable
    ):
        raise HTTPException(status_code=404, detail="Candidate is not eligible for feedback")

    requester_profile = (
        db.scalar(select(StartupProfile).where(StartupProfile.user_id == current_user.id))
        if current_user.role == "startup"
        else db.scalar(select(InvestorProfile).where(InvestorProfile.user_id == current_user.id))
    )
    if requester_profile is None:
        raise HTTPException(status_code=404, detail="Requester profile not found")

    comment = data.comment.strip() if data.comment is not None else None
    feedback = db.scalar(
        select(RecommendationFeedback).where(
            RecommendationFeedback.requester_user_id == current_user.id,
            RecommendationFeedback.candidate_user_id == candidate_user.id,
        )
    )
    if feedback is None:
        feedback = RecommendationFeedback(
            requester_user_id=current_user.id,
            candidate_user_id=candidate_user.id,
            candidate_profile_id=candidate_id,
            feedback_value=data.feedback_value,
            reason=data.reason,
            comment=comment or None,
            scoring_version=SCORING_VERSION,
        )
        db.add(feedback)
    else:
        feedback.candidate_profile_id = candidate_id
        feedback.feedback_value = data.feedback_value
        feedback.reason = data.reason
        feedback.comment = comment or None
        feedback.scoring_version = SCORING_VERSION
        feedback.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(feedback)
    return FeedbackResponse(
        id=feedback.id,
        candidate_id=candidate_id,
        feedback_value=feedback.feedback_value,
        reason=feedback.reason,
        comment=feedback.comment,
        scoring_version=feedback.scoring_version,
        created_at=feedback.created_at,
        updated_at=feedback.updated_at,
    )


@router.get("/{candidate_id}/feedback", response_model=FeedbackResponse | None)
def get_feedback(
    candidate_id: int,
    candidate_role: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FeedbackResponse | None:
    if candidate_role not in {"startup", "investor"}:
        raise HTTPException(status_code=400, detail="Invalid candidate role")
    if candidate_role == "startup":
        candidate_profile = db.scalar(select(StartupProfile).where(StartupProfile.id == candidate_id))
    else:
        candidate_profile = db.scalar(select(InvestorProfile).where(InvestorProfile.id == candidate_id))
    if candidate_profile is None:
        return None
    feedback = db.scalar(
        select(RecommendationFeedback).where(
            RecommendationFeedback.requester_user_id == current_user.id,
            RecommendationFeedback.candidate_user_id == candidate_profile.user_id,
        )
    )
    if feedback is None:
        return None
    return FeedbackResponse(
        id=feedback.id,
        candidate_id=candidate_id,
        feedback_value=feedback.feedback_value,
        reason=feedback.reason,
        comment=feedback.comment,
        scoring_version=feedback.scoring_version,
        created_at=feedback.created_at,
        updated_at=feedback.updated_at,
    )
