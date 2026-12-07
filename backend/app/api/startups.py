from fastapi import APIRouter, Depends, HTTPException, Query, status
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.db.database import get_db
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.schemas.investor import StartupInvestorDiscoveryResponse
from app.schemas.startup import (
    StartupProfileCreate,
    StartupProfileResponse,
    StartupProfileUpdate,
)
from app.services.matching import SCORING_VERSION, aggregate_result
from app.services.semantic_matching import SemanticMatcher
from app.schemas.matching import MatchExplanationResponse, MatchResponse
from app.services.gemini_explanations import generate_explanation
from app.vector.embedding_store import embedding_store
from app.vector.synchronization import synchronize_profile

router = APIRouter()
semantic_matcher = SemanticMatcher()


def get_startup_user(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "startup":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only startup users can access startup profiles",
        )
    return current_user


@router.get(
    "/investors",
    response_model=list[StartupInvestorDiscoveryResponse],
)
def list_discoverable_investors(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_startup_user),
) -> list[StartupInvestorDiscoveryResponse]:
    profiles = db.scalars(
        select(InvestorProfile)
        .join(InvestorProfile.user)
        .where(
            InvestorProfile.is_discoverable.is_(True),
            User.is_active.is_(True),
        )
    ).all()
    return [
        StartupInvestorDiscoveryResponse.model_validate(profile)
        for profile in profiles
    ]


@router.post(
    "/profile",
    response_model=StartupProfileResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_startup_profile(
    profile_data: StartupProfileCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_startup_user),
) -> StartupProfileResponse:
    existing_profile_id = db.scalar(
        select(StartupProfile.id).where(StartupProfile.user_id == current_user.id)
    )
    if existing_profile_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Startup profile already exists",
        )

    submitted = profile_data.model_dump(exclude_unset=True)
    submitted.pop("confirm_funding_required_inr", None)
    submitted.pop("confirm_annual_revenue_inr", None)
    if submitted.get("funding_required") is not None and profile_data.confirm_funding_required_inr:
        submitted["funding_required_currency"] = "INR"
    if submitted.get("annual_revenue") is not None and profile_data.confirm_annual_revenue_inr:
        submitted["annual_revenue_currency"] = "INR"
    profile = StartupProfile(**submitted, user_id=current_user.id)
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing_profile_id = db.scalar(
            select(StartupProfile.id).where(StartupProfile.user_id == current_user.id)
        )
        if existing_profile_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Startup profile already exists",
            ) from None
        raise

    db.refresh(profile)
    synchronize_profile(db, profile)
    return StartupProfileResponse.model_validate(profile)


@router.get("/profile", response_model=StartupProfileResponse)
def get_startup_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_startup_user),
) -> StartupProfileResponse:
    profile = db.scalar(
        select(StartupProfile).where(StartupProfile.user_id == current_user.id)
    )
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Startup profile not found",
        )
    return StartupProfileResponse.model_validate(profile)


@router.get("/matches", response_model=MatchResponse)
def get_startup_matches(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_startup_user),
):
    requester = db.scalar(
        select(StartupProfile).where(StartupProfile.user_id == current_user.id)
    )
    if requester is None:
        raise HTTPException(status_code=404, detail="Startup profile not found")

    candidates = db.scalars(
        select(InvestorProfile)
        .join(InvestorProfile.user)
        .where(
            InvestorProfile.is_discoverable.is_(True),
            User.is_active.is_(True),
            User.role == "investor",
        )
    ).all()

    ranked = []
    for candidate in candidates:
        result = aggregate_result(
            candidate,
            requester,
            semantic_matcher,
            "startup_to_investor",
            embedding_store,
        )
        profile = {
            "id": candidate.id,
            "investor_name": candidate.investor_name,
            "investor_type": candidate.investor_type,
            "description": candidate.description,
            "preferred_sectors": candidate.preferred_sectors,
            "preferred_stages": candidate.preferred_stages,
            "min_investment": candidate.min_investment,
            "max_investment": candidate.max_investment,
            "min_investment_currency": candidate.min_investment_currency,
            "max_investment_currency": candidate.max_investment_currency,
            "preferred_geography": candidate.preferred_geography,
            "portfolio_companies": candidate.portfolio_companies,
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


@router.put("/profile", response_model=StartupProfileResponse)
def update_startup_profile(
    profile_data: StartupProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_startup_user),
) -> StartupProfileResponse:
    profile = db.scalar(
        select(StartupProfile).where(StartupProfile.user_id == current_user.id)
    )
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Startup profile not found",
        )

    submitted = profile_data.model_dump(exclude_unset=True)
    submitted.pop("confirm_funding_required_inr", None)
    submitted.pop("confirm_annual_revenue_inr", None)

    if "funding_required" in submitted:
        if submitted["funding_required"] is None:
            submitted["funding_required_currency"] = None
        elif profile_data.confirm_funding_required_inr:
            submitted["funding_required_currency"] = "INR"
        elif submitted["funding_required"] != profile.funding_required:
            submitted["funding_required_currency"] = None

    if "annual_revenue" in submitted:
        if submitted["annual_revenue"] is None:
            submitted["annual_revenue_currency"] = None
        elif profile_data.confirm_annual_revenue_inr:
            submitted["annual_revenue_currency"] = "INR"
        elif submitted["annual_revenue"] != profile.annual_revenue:
            submitted["annual_revenue_currency"] = None

    if (
        "confirm_funding_required_inr" in profile_data.model_fields_set
        and profile_data.confirm_funding_required_inr
        and "funding_required" not in submitted
        and profile.funding_required is not None
    ):
        submitted["funding_required_currency"] = "INR"
    if (
        "confirm_annual_revenue_inr" in profile_data.model_fields_set
        and profile_data.confirm_annual_revenue_inr
        and "annual_revenue" not in submitted
        and profile.annual_revenue is not None
    ):
        submitted["annual_revenue_currency"] = "INR"

    if not submitted:
        return StartupProfileResponse.model_validate(profile)

    for field, value in submitted.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    synchronize_profile(db, profile)
    return StartupProfileResponse.model_validate(profile)


@router.post(
    "/matches/{candidate_id}/explanation",
    response_model=MatchExplanationResponse,
)
def explain_startup_match(
    candidate_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_startup_user),
) -> MatchExplanationResponse:
    requester = db.scalar(
        select(StartupProfile).where(StartupProfile.user_id == current_user.id)
    )
    if requester is None:
        raise HTTPException(status_code=404, detail="Startup profile not found")

    candidate = db.scalar(
        select(InvestorProfile)
        .join(InvestorProfile.user)
        .where(
            InvestorProfile.id == candidate_id,
            InvestorProfile.is_discoverable.is_(True),
            User.is_active.is_(True),
            User.role == "investor",
        )
    )
    if candidate is None:
        raise HTTPException(status_code=404, detail="Candidate is not eligible")

    result = aggregate_result(
        candidate,
        requester,
        semantic_matcher,
        "startup_to_investor",
        embedding_store,
    )
    explanation = generate_explanation(
        requester.id,
        candidate.id,
        "startup",
        "investor",
        result,
    )
    explanation.pop("cached", None)
    return MatchExplanationResponse(
        candidate_id=candidate.id,
        generated_at=datetime.now(timezone.utc).isoformat(),
        **explanation,
    )
