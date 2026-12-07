from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.services.semantic_matching import (
    MODEL_NAME,
    prepare_investor_text,
    prepare_startup_text,
)
from app.vector.embedding_store import embedding_store


def profile_is_eligible(profile, db: Session) -> bool:
    user = db.get(User, profile.user_id)
    if user is None or not user.is_active:
        return False
    expected_role = "startup" if isinstance(profile, StartupProfile) else "investor"
    return user.role == expected_role and bool(profile.is_discoverable)


def synchronize_profile(db: Session, profile) -> bool:
    from app.services.semantic_matching import SemanticMatcher

    if isinstance(profile, StartupProfile):
        profile_type = "startup"
        text = prepare_startup_text(profile)
    else:
        profile_type = "investor"
        text = prepare_investor_text(profile)

    if not profile_is_eligible(profile, db) or not text.strip():
        return embedding_store.delete(profile_type, profile.id)

    existing = embedding_store.get(profile_type, profile.id, text)
    if existing is not None:
        return True
    embedding = SemanticMatcher().embed(text)
    if embedding is None:
        return False
    return embedding_store.upsert(profile_type, profile.id, text, embedding)


def reconcile_profiles(db: Session, batch_size: int = 100) -> dict:
    eligible_ids = {"startup": set(), "investor": set()}
    missing_or_stale = 0
    ineligible_removed = 0

    startup_count = db.scalar(select(func.count(StartupProfile.id))) or 0
    for offset in range(0, startup_count, batch_size):
        profiles = db.scalars(select(StartupProfile).offset(offset).limit(batch_size)).all()
        for profile in profiles:
            if profile_is_eligible(profile, db):
                eligible_ids["startup"].add(profile.id)
                if not synchronize_profile(db, profile):
                    missing_or_stale += 1
            elif embedding_store.delete("startup", profile.id):
                ineligible_removed += 1

    investor_count = db.scalar(select(func.count(InvestorProfile.id))) or 0
    for offset in range(0, investor_count, batch_size):
        profiles = db.scalars(select(InvestorProfile).offset(offset).limit(batch_size)).all()
        for profile in profiles:
            if profile_is_eligible(profile, db):
                eligible_ids["investor"].add(profile.id)
                if not synchronize_profile(db, profile):
                    missing_or_stale += 1
            elif embedding_store.delete("investor", profile.id):
                ineligible_removed += 1

    orphaned_removed = 0
    for profile_type in ("startup", "investor"):
        collection = embedding_store._collection(profile_type)
        if collection is None:
            continue
        try:
            data = collection.get(include=["metadatas"])
            for index, identifier in enumerate(data["ids"]):
                metadata = (data["metadatas"] or [None])[index]
                if not metadata:
                    collection.delete(ids=[identifier])
                    orphaned_removed += 1
                    continue
                profile_id = int(metadata.get("profile_id", "-1"))
                if profile_id not in eligible_ids[profile_type]:
                    collection.delete(ids=[identifier])
                    orphaned_removed += 1
        except Exception:
            pass

    return {
        "startup_indexed": embedding_store.count("startup"),
        "investor_indexed": embedding_store.count("investor"),
        "missing_or_stale": missing_or_stale,
        "ineligible_removed": ineligible_removed,
        "orphaned_removed": orphaned_removed,
        "chroma_available": embedding_store.available,
        "embedding_model": MODEL_NAME,
    }
