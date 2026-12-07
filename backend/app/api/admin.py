from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.api.auth import get_current_user, require_role
from app.db.database import get_db
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.schemas.admin import AdminDashboardStatsResponse
from app.schemas.investor import InvestorProfileResponse
from app.schemas.startup import StartupProfileResponse
from app.schemas.user import UserResponse
from app.core.config import settings
from app.services.semantic_matching import MODEL_NAME
from app.vector.embedding_store import embedding_store
from app.vector.synchronization import reconcile_profiles, synchronize_profile

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_role("admin"))],
)


@router.get("/users", response_model=list[UserResponse])
def list_users(db: Session = Depends(get_db)) -> list[UserResponse]:
    users = db.scalars(select(User)).all()
    return [UserResponse.model_validate(user) for user in users]


@router.patch("/users/{user_id}/deactivate", response_model=UserResponse)
def deactivate_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_user),
) -> UserResponse:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if user.id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account",
        )

    user.is_active = False
    db.commit()
    db.refresh(user)
    profile = user.startup_profile or user.investor_profile
    if profile is not None:
        synchronize_profile(db, profile)
    return UserResponse.model_validate(user)


@router.patch("/users/{user_id}/activate", response_model=UserResponse)
def activate_user(user_id: int, db: Session = Depends(get_db)) -> UserResponse:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    user.is_active = True
    db.commit()
    db.refresh(user)
    profile = user.startup_profile or user.investor_profile
    if profile is not None:
        synchronize_profile(db, profile)
    return UserResponse.model_validate(user)


@router.get("/startups", response_model=list[StartupProfileResponse])
def list_startups(db: Session = Depends(get_db)) -> list[StartupProfileResponse]:
    startups = db.scalars(select(StartupProfile)).all()
    return [StartupProfileResponse.model_validate(startup) for startup in startups]


@router.get("/investors", response_model=list[InvestorProfileResponse])
def list_investors(db: Session = Depends(get_db)) -> list[InvestorProfileResponse]:
    investors = db.scalars(select(InvestorProfile)).all()
    return [InvestorProfileResponse.model_validate(investor) for investor in investors]


@router.get("/vector/diagnostics")
def vector_diagnostics(db: Session = Depends(get_db)) -> dict:
    return {
        "chroma_available": embedding_store.available,
        "startup_indexed": embedding_store.count("startup"),
        "investor_indexed": embedding_store.count("investor"),
        "embedding_model": MODEL_NAME,
        "gemini_configured": settings.gemini_enabled and bool(settings.gemini_api_key.strip()),
        "gemini_model": settings.gemini_model,
        "semantic_fallback": "structured_only" if not embedding_store.available else "hybrid_available",
    }


@router.post("/vector/reconcile")
def reconcile_vector_index(db: Session = Depends(get_db)) -> dict:
    return reconcile_profiles(db)


@router.get("/dashboard/stats", response_model=AdminDashboardStatsResponse)
def get_dashboard_stats(
    db: Session = Depends(get_db),
) -> AdminDashboardStatsResponse:
    user_counts = db.execute(
        select(
            func.count(User.id).label("total_users"),
            func.count(case((User.role == "startup", 1))).label(
                "total_startup_users"
            ),
            func.count(case((User.role == "investor", 1))).label(
                "total_investor_users"
            ),
            func.count(case((User.is_active.is_(True), 1))).label("active_users"),
            func.count(case((User.is_active.is_(False), 1))).label("inactive_users"),
        )
    ).one()

    total_startup_profiles = db.execute(
        select(func.count(StartupProfile.id))
    ).scalar_one()
    total_investor_profiles = db.execute(
        select(func.count(InvestorProfile.id))
    ).scalar_one()

    return AdminDashboardStatsResponse(
        total_users=user_counts.total_users,
        total_startup_users=user_counts.total_startup_users,
        total_investor_users=user_counts.total_investor_users,
        total_startup_profiles=total_startup_profiles,
        total_investor_profiles=total_investor_profiles,
        active_users=user_counts.active_users,
        inactive_users=user_counts.inactive_users,
    )
