from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.db.database import get_db
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.schemas.investor import (
    InvestorProfileCreate,
    InvestorProfileResponse,
    InvestorProfileUpdate,
)
from app.schemas.startup import StartupInvestorDiscoveryResponse
from app.services.matching import SCORING_VERSION, aggregate_result
from app.services.semantic_matching import SemanticMatcher
from app.schemas.matching import MatchExplanationResponse, MatchResponse
from app.services.gemini_explanations import generate_explanation
from app.vector.embedding_store import embedding_store
from app.vector.synchronization import synchronize_profile

router = APIRouter()
semantic_matcher = SemanticMatcher()


def get_investor_user(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "investor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only investor users can access investor profiles",
        )
    return current_user


@router.get(
    "/startups",
    response_model=list[StartupInvestorDiscoveryResponse],
)
def list_discoverable_startups(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_investor_user),
) -> list[StartupInvestorDiscoveryResponse]:
    profiles = db.scalars(
        select(StartupProfile)
        .join(StartupProfile.user)
        .where(
            StartupProfile.is_discoverable.is_(True),
            User.is_active.is_(True),
        )
        .order_by(
            StartupProfile.created_at.desc(),
            StartupProfile.id.desc(),
        )
    ).all()
    return [
        StartupInvestorDiscoveryResponse.model_validate(profile)
        for profile in profiles
    ]


@router.post(
    "/profile",
    response_model=InvestorProfileResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_investor_profile(
    profile_data: InvestorProfileCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_investor_user),
) -> InvestorProfileResponse:
    existing_profile_id = db.scalar(
        select(InvestorProfile.id).where(InvestorProfile.user_id == current_user.id)
    )
    if existing_profile_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Investor profile already exists",
        )

    submitted = profile_data.model_dump(exclude_unset=True)
    submitted.pop("confirm_min_investment_inr", None)
    submitted.pop("confirm_max_investment_inr", None)
    if submitted.get("min_investment") is not None and profile_data.confirm_min_investment_inr:
        submitted["min_investment_currency"] = "INR"
    if submitted.get("max_investment") is not None and profile_data.confirm_max_investment_inr:
        submitted["max_investment_currency"] = "INR"
    profile = InvestorProfile(**submitted, user_id=current_user.id)
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing_profile_id = db.scalar(
            select(InvestorProfile.id).where(InvestorProfile.user_id == current_user.id)
        )
        if existing_profile_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Investor profile already exists",
            ) from None
        raise

    db.refresh(profile)
    synchronize_profile(db, profile)
    return InvestorProfileResponse.model_validate(profile)


@router.get("/profile", response_model=InvestorProfileResponse)
def get_investor_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_investor_user),
) -> InvestorProfileResponse:
    profile = db.scalar(
        select(InvestorProfile).where(InvestorProfile.user_id == current_user.id)
    )
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investor profile not found",
        )
    return InvestorProfileResponse.model_validate(profile)


@router.get("/matches", response_model=MatchResponse)
def get_investor_matches(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_investor_user),
):
    requester = db.scalar(
        select(InvestorProfile).where(InvestorProfile.user_id == current_user.id)
    )
    if requester is None:
        raise HTTPException(status_code=404, detail="Investor profile not found")

    candidates = db.scalars(
        select(StartupProfile)
        .join(StartupProfile.user)
        .where(
            StartupProfile.is_discoverable.is_(True),
            User.is_active.is_(True),
            User.role == "startup",
        )
    ).all()

    ranked = []
    for candidate in candidates:
        result = aggregate_result(
            candidate,
            requester,
            semantic_matcher,
            "investor_to_startup",
            embedding_store,
        )
        profile = {
            "id": candidate.id,
            "startup_name": candidate.startup_name,
            "description": candidate.description,
            "industry": candidate.industry,
            "business_model": candidate.business_model,
            "founded_year": candidate.founded_year,
            "location": candidate.location,
            "funding_stage": candidate.funding_stage,
            "funding_required": candidate.funding_required,
            "annual_revenue": candidate.annual_revenue,
            "funding_required_currency": candidate.funding_required_currency,
            "annual_revenue_currency": candidate.annual_revenue_currency,
            "traction_details": candidate.traction_details,
            "website": candidate.website,
        }
        ranked.append({
            "candidate": {"id": candidate.id, "profile": profile},
            **result,
            "compatibility_score": None if result["compatibility_score"] is None else round(result["compatibility_score"], 2),
            "evidence_coverage": round(result["evidence_coverage"], 2),
            "ranking_score": round(result["ranking_score"], 2),
        })

    ranked.sort(
        key=lambda item: (
            -(item["ranking_score"]),
            -(item["compatibility_score"] if item["compatibility_score"] is not None else -1),
            -item["evidence_coverage"],
            item["candidate"]["id"],
        )
    )
    paginated = ranked[offset:offset + limit]
    return {
        "scoring_version": SCORING_VERSION,
        "matching_mode": "hybrid" if semantic_matcher.available else "structured_only",
        "semantic_available": semantic_matcher.available,
        "total_candidates": len(ranked),
        "limit": limit,
        "offset": offset,
        "matches": paginated,
    }


@router.put("/profile", response_model=InvestorProfileResponse)
def update_investor_profile(
    profile_data: InvestorProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_investor_user),
) -> InvestorProfileResponse:
    profile = db.scalar(
        select(InvestorProfile).where(InvestorProfile.user_id == current_user.id)
    )
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investor profile not found",
        )

    submitted = profile_data.model_dump(exclude_unset=True)
    submitted.pop("confirm_min_investment_inr", None)
    submitted.pop("confirm_max_investment_inr", None)

    if "min_investment" in submitted or "max_investment" in submitted:
        effective_min = (
            submitted["min_investment"]
            if "min_investment" in submitted
            else profile.min_investment
        )
        effective_max = (
            submitted["max_investment"]
            if "max_investment" in submitted
            else profile.max_investment
        )

        if effective_min is not None:
            if not isinstance(effective_min, Decimal) or not effective_min.is_finite():
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=[
                        {
                            "loc": ["body", "min_investment"],
                            "msg": "Saved minimum investment is invalid and must be corrected or cleared.",
                            "type": "value_error",
                        }
                    ],
                )
        if effective_max is not None:
            if not isinstance(effective_max, Decimal) or not effective_max.is_finite():
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=[
                        {
                            "loc": ["body", "max_investment"],
                            "msg": "Saved maximum investment is invalid and must be corrected or cleared.",
                            "type": "value_error",
                        }
                    ],
                )

        if effective_min is not None and effective_max is not None:
            try:
                invalid_range = effective_min > effective_max
            except InvalidOperation:
                invalid_range = True
            if invalid_range:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=[
                        {
                            "loc": ["body", "max_investment"],
                            "msg": "Maximum investment must be greater than or equal to minimum investment.",
                            "type": "value_error",
                        }
                    ],
                )

    if "min_investment" in submitted:
        if submitted["min_investment"] is None:
            submitted["min_investment_currency"] = None
        elif profile_data.confirm_min_investment_inr:
            submitted["min_investment_currency"] = "INR"
        elif submitted["min_investment"] != profile.min_investment:
            submitted["min_investment_currency"] = None

    if "max_investment" in submitted:
        if submitted["max_investment"] is None:
            submitted["max_investment_currency"] = None
        elif profile_data.confirm_max_investment_inr:
            submitted["max_investment_currency"] = "INR"
        elif submitted["max_investment"] != profile.max_investment:
            submitted["max_investment_currency"] = None

    if (
        "confirm_min_investment_inr" in profile_data.model_fields_set
        and profile_data.confirm_min_investment_inr
        and "min_investment" not in submitted
        and profile.min_investment is not None
    ):
        submitted["min_investment_currency"] = "INR"
    if (
        "confirm_max_investment_inr" in profile_data.model_fields_set
        and profile_data.confirm_max_investment_inr
        and "max_investment" not in submitted
        and profile.max_investment is not None
    ):
        submitted["max_investment_currency"] = "INR"

    if not submitted:
        return InvestorProfileResponse.model_validate(profile)

    for field, value in submitted.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    synchronize_profile(db, profile)
    return InvestorProfileResponse.model_validate(profile)


@router.post(
    "/matches/{candidate_id}/explanation",
    response_model=MatchExplanationResponse,
)
def explain_investor_match(
    candidate_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_investor_user),
) -> MatchExplanationResponse:
    requester = db.scalar(
        select(InvestorProfile).where(InvestorProfile.user_id == current_user.id)
    )
    if requester is None:
        raise HTTPException(status_code=404, detail="Investor profile not found")

    candidate = db.scalar(
        select(StartupProfile)
        .join(StartupProfile.user)
        .where(
            StartupProfile.id == candidate_id,
            StartupProfile.is_discoverable.is_(True),
            User.is_active.is_(True),
            User.role == "startup",
        )
    )
    if candidate is None:
        raise HTTPException(status_code=404, detail="Candidate is not eligible")

    result = aggregate_result(
        candidate,
        requester,
        semantic_matcher,
        "investor_to_startup",
        embedding_store,
    )
    explanation = generate_explanation(
        requester.id,
        candidate.id,
        "investor",
        "startup",
        result,
    )
    explanation.pop("cached", None)
    return MatchExplanationResponse(
        candidate_id=candidate.id,
        generated_at=datetime.now(timezone.utc).isoformat(),
        **explanation,
    )
