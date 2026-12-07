import sys
from decimal import Decimal
from getpass import getpass
from typing import Literal

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.database import SessionLocal
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.schemas.investor import InvestorProfileCreate
from app.schemas.startup import StartupProfileCreate
from app.schemas.user import UserRegisterRequest


STARTUP_DEMO_DATA: tuple[tuple[str, str, dict[str, object]], ...] = (
    (
        "GreenCart Demo User",
        "demo.startup.greencart@smartfund.demo",
        {
            "startup_name": "GreenCart",
            "description": (
                "A digital marketplace connecting neighborhood shoppers with "
                "local grocery stores and independent food producers."
            ),
            "industry": "E-commerce",
            "funding_stage": "Pre-seed",
            "business_model": "Commission-based local marketplace",
            "founded_year": 2024,
            "location": "Hyderabad",
            "funding_required": Decimal("25000000.00"),
            "annual_revenue": Decimal("1800000.00"),
            "traction_details": (
                "Piloting with independent grocers and building repeat ordering "
                "in two Hyderabad neighborhoods."
            ),
            "website": "https://greencart.example",
        },
    ),
    (
        "MediBridge Demo User",
        "demo.startup.medibridge@smartfund.demo",
        {
            "startup_name": "MediBridge",
            "description": (
                "A care-coordination platform helping clinics connect patients "
                "with follow-up services and verified local providers."
            ),
            "industry": "HealthTech",
            "funding_stage": "Seed",
            "business_model": "Clinic subscriptions and care-service fees",
            "founded_year": 2022,
            "location": "Bengaluru",
            "funding_required": Decimal("60000000.00"),
            "annual_revenue": Decimal("9500000.00"),
            "traction_details": (
                "Working with a small network of clinics on appointment follow-up "
                "and patient engagement."
            ),
            "website": "https://medibridge.example",
        },
    ),
    (
        "AgroConnect Demo User",
        "demo.startup.agroconnect@smartfund.demo",
        {
            "startup_name": "AgroConnect",
            "description": (
                "A farm-to-business supply platform that helps growers coordinate "
                "produce availability, quality checks, and delivery schedules."
            ),
            "industry": "AgriTech",
            "funding_stage": "Series A",
            "business_model": "Transaction fees and supply-chain services",
            "founded_year": 2020,
            "location": "Pune",
            "funding_required": Decimal("180000000.00"),
            "annual_revenue": Decimal("42000000.00"),
            "traction_details": (
                "Expanding regional sourcing relationships and recurring orders "
                "from food-service buyers."
            ),
            "website": "https://agroconnect.example",
        },
    ),
    (
        "LearnSphere Demo User",
        "demo.startup.learnsphere@smartfund.demo",
        {
            "startup_name": "LearnSphere",
            "description": (
                "A self-paced learning platform offering practical digital "
                "courses for students and early-career professionals."
            ),
            "industry": "EdTech",
            "funding_stage": "Bootstrapped",
            "business_model": None,
            "founded_year": 2019,
            "location": "Chennai",
            "funding_required": None,
            "annual_revenue": Decimal("16500000.00"),
            "traction_details": None,
            "website": None,
        },
    ),
)

INVESTOR_DEMO_DATA: tuple[tuple[str, str, dict[str, object]], ...] = (
    (
        "Rahul Mehta",
        "demo.investor.rahul.mehta@smartfund.demo",
        {
            "investor_name": "Rahul Mehta",
            "investor_type": "Angel",
            "description": (
                "A fictional early-stage operator-investor backing practical "
                "consumer and commerce businesses."
            ),
            "preferred_sectors": "E-commerce, Consumer, Food systems",
            "preferred_stages": "Pre-seed, Seed",
            "min_investment": Decimal("5000000.00"),
            "max_investment": None,
            "preferred_geography": "India",
            "portfolio_companies": "Sample Pantry, LocalLoop",
            "website": "https://rahulmehta.example",
            "is_discoverable": True,
        },
    ),
    (
        "Horizon Ventures Demo User",
        "demo.investor.horizon.ventures@smartfund.demo",
        {
            "investor_name": "Horizon Ventures",
            "investor_type": "VC",
            "description": (
                "A fictional seed fund focused on technology-enabled businesses "
                "with clear customer value and disciplined expansion."
            ),
            "preferred_sectors": "HealthTech, SaaS, Climate",
            "preferred_stages": "Seed, Series A",
            "min_investment": None,
            "max_investment": Decimal("100000000.00"),
            "preferred_geography": "India, Southeast Asia",
            "portfolio_companies": "CarePath Labs, Northstar Cloud",
            "website": "https://horizonventures.example",
            "is_discoverable": True,
        },
    ),
    (
        "TechGrowth Capital Demo User",
        "demo.investor.techgrowth.capital@smartfund.demo",
        {
            "investor_name": "TechGrowth Capital",
            "investor_type": "Corporate VC",
            "description": (
                "A fictional corporate investment team partnering with "
                "technology companies serving growing business markets."
            ),
            "preferred_sectors": "Enterprise software, AI, FinTech",
            "preferred_stages": "Series A, Series B",
            "min_investment": Decimal("25000000.00"),
            "max_investment": Decimal("250000000.00"),
            "preferred_geography": "India",
            "portfolio_companies": "LedgerSpring, MetricForge",
            "website": "https://techgrowth.example",
            "is_discoverable": True,
        },
    ),
    (
        "Ananya Rao",
        "demo.investor.ananya.rao@smartfund.demo",
        {
            "investor_name": "Ananya Rao",
            "investor_type": "Angel",
            "description": (
                "A fictional angel investor interested in inclusive products "
                "and founder-led early-stage teams."
            ),
            "preferred_sectors": "Education, HealthTech, Consumer",
            "preferred_stages": "Pre-seed, Seed",
            "min_investment": None,
            "max_investment": None,
            "preferred_geography": None,
            "portfolio_companies": None,
            "website": "",
            "is_discoverable": False,
        },
    ),
    (
        "Elevate Partners Demo User",
        "demo.investor.elevate.partners@smartfund.demo",
        {
            "investor_name": "Elevate Partners",
            "investor_type": "VC",
            "description": (
                "A fictional venture partnership investing in capital-efficient "
                "companies with evidence of repeat customer demand."
            ),
            "preferred_sectors": "AgriTech, Logistics, Future of work",
            "preferred_stages": "Seed, Series A",
            "min_investment": Decimal("10000000.00"),
            "max_investment": Decimal("75000000.00"),
            "preferred_geography": "India",
            "portfolio_companies": "Fieldwise, RouteCraft",
            "website": "https://elevatepartners.example",
            "is_discoverable": True,
        },
    ),
    (
        "FutureWorks Capital Demo User",
        "demo.investor.futureworks.capital@smartfund.demo",
        {
            "investor_name": "FutureWorks Capital",
            "investor_type": "Corporate VC",
            "description": (
                "A fictional strategic investment group exploring emerging "
                "platforms and partnerships for long-term industry innovation."
            ),
            "preferred_sectors": "Advanced manufacturing, Climate, Mobility",
            "preferred_stages": "Series A, Series B",
            "min_investment": Decimal("50000000.00"),
            "max_investment": Decimal("300000000.00"),
            "preferred_geography": None,
            "portfolio_companies": None,
            "website": None,
            "is_discoverable": False,
        },
    ),
)


def validate_demo_records(
    records: tuple[tuple[str, str, dict[str, object]], ...],
    role: Literal["startup", "investor"],
    password: str,
    profile_schema: type[StartupProfileCreate] | type[InvestorProfileCreate],
) -> list[tuple[dict[str, str], dict[str, object]]]:
    validated_records = []
    for full_name, email, profile_data in records:
        user_data = UserRegisterRequest(
            full_name=full_name,
            email=email,
            password=password,
            role=role,
        )
        profile = profile_schema.model_validate(profile_data)
        validated_records.append(
            (
                {
                    "full_name": user_data.full_name,
                    "email": str(user_data.email),
                    "role": user_data.role,
                },
                profile.model_dump(),
            )
        )
    return validated_records


def seed_records(
    db: Session,
    records: list[tuple[dict[str, str], dict[str, object]]],
    role: Literal["startup", "investor"],
    profile_model: type[StartupProfile] | type[InvestorProfile],
    profile_created_key: str,
    profile_skipped_key: str,
    password: str,
    counts: dict[str, int],
    conflicts: list[tuple[str, str, str]],
) -> None:
    for user_data, profile_data in records:
        user = db.scalar(select(User).where(User.email == user_data["email"]))
        if user is not None and user.role != role:
            counts["accounts_skipped"] += 1
            counts[profile_skipped_key] += 1
            conflicts.append((user_data["email"], user.role, role))
            continue

        if user is None:
            user = User(
                full_name=user_data["full_name"],
                email=user_data["email"],
                hashed_password=hash_password(password),
                role=role,
                is_active=True,
            )
            db.add(user)
            db.flush()
            counts["accounts_created"] += 1
        else:
            counts["accounts_skipped"] += 1

        existing_profile_id = db.scalar(
            select(profile_model.id).where(profile_model.user_id == user.id)
        )
        if existing_profile_id is not None:
            counts[profile_skipped_key] += 1
            continue

        db.add(profile_model(user_id=user.id, **profile_data))
        counts[profile_created_key] += 1


def seed_demo_data(password: str) -> tuple[dict[str, int], list[tuple[str, str, str]]]:
    startup_records = validate_demo_records(
        STARTUP_DEMO_DATA,
        "startup",
        password,
        StartupProfileCreate,
    )
    investor_records = validate_demo_records(
        INVESTOR_DEMO_DATA,
        "investor",
        password,
        InvestorProfileCreate,
    )

    counts = {
        "accounts_created": 0,
        "accounts_skipped": 0,
        "startup_profiles_created": 0,
        "startup_profiles_skipped": 0,
        "investor_profiles_created": 0,
        "investor_profiles_skipped": 0,
    }
    conflicts: list[tuple[str, str, str]] = []

    with SessionLocal() as db:
        with db.begin():
            seed_records(
                db,
                startup_records,
                "startup",
                StartupProfile,
                "startup_profiles_created",
                "startup_profiles_skipped",
                password,
                counts,
                conflicts,
            )
            seed_records(
                db,
                investor_records,
                "investor",
                InvestorProfile,
                "investor_profiles_created",
                "investor_profiles_skipped",
                password,
                counts,
                conflicts,
            )

    return counts, conflicts


def main() -> int:
    password = getpass("Development-only demo password (minimum 8 characters): ")
    if len(password) < 8:
        print("The demo password must be at least 8 characters.", file=sys.stderr)
        return 1

    try:
        counts, conflicts = seed_demo_data(password)
    except ValidationError:
        print(
            "Demo data failed schema validation; no database changes were made.",
            file=sys.stderr,
        )
        return 1
    except SQLAlchemyError:
        print(
            "Database operation failed; all changes were rolled back.",
            file=sys.stderr,
        )
        return 1

    print("Demo data seeding completed.")
    print(
        f"Accounts: {counts['accounts_created']} created, "
        f"{counts['accounts_skipped']} skipped."
    )
    print(
        f"Startup profiles: {counts['startup_profiles_created']} created, "
        f"{counts['startup_profiles_skipped']} skipped."
    )
    print(
        f"Investor profiles: {counts['investor_profiles_created']} created, "
        f"{counts['investor_profiles_skipped']} skipped."
    )
    for email, existing_role, requested_role in conflicts:
        print(
            f"Conflict: {email} has role '{existing_role}', expected "
            f"'{requested_role}'; account and profile were skipped."
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
