from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from decimal import Decimal
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.db.database import Base, get_db
from app.api.auth import get_current_user
from app.models.user import User
from app.models.startup import StartupProfile
from app.models.investor import InvestorProfile

from app.services.matching import aggregate_result, cosine_similarity
from app.services.semantic_matching import SemanticMatcher
from app.services.structured_matching import (
    financial_factor,
    geography_factor,
    sector_factor,
    stage_factor,
)


class MockSemanticMatcher:
    def embed(self, text):
        if not text:
            return None
        return [1.0, 0.0]


class CurrencySchemaTests(TestCase):
    def test_startup_confirmation_fields(self):
        from app.schemas.startup import StartupProfileCreate, StartupProfileUpdate
        base = {
            "startup_name": "A",
            "description": "D",
            "industry": "FinTech",
            "funding_stage": "Seed",
        }
        create = StartupProfileCreate(
            **base,
            funding_required="500000",
            confirm_funding_required_inr=True,
        )
        self.assertTrue(create.confirm_funding_required_inr)
        update = StartupProfileUpdate(
            funding_required="500000",
            confirm_funding_required_inr=True,
        )
        self.assertEqual(update.model_dump(exclude_unset=True)["funding_required_currency"] if "funding_required_currency" in update.model_dump(exclude_unset=True) else update.funding_required, Decimal("500000"))


class StructuredMatchingTests(TestCase):
    def startup(self, **overrides):
        values = {
            "industry": "FinTech",
            "funding_stage": "Seed",
            "location": "Hyderabad",
            "funding_required": Decimal("1000000"),
            "funding_required_currency": "INR",
        }
        values.update(overrides)
        return SimpleNamespace(**values)

    def investor(self, **overrides):
        values = {
            "preferred_sectors": "FinTech, SaaS",
            "preferred_stages": "Seed",
            "preferred_geography": "India",
            "min_investment": Decimal("500000"),
            "min_investment_currency": "INR",
            "max_investment": Decimal("2000000"),
            "max_investment_currency": "INR",
        }
        values.update(overrides)
        return SimpleNamespace(**values)

    def test_sector_alias_and_unrestricted(self):
        self.assertEqual(sector_factor(self.startup(), self.investor())["score"], 1.0)
        unrestricted = self.investor(preferred_sectors="Any sector")
        self.assertEqual(sector_factor(self.startup(), unrestricted)["score"], 1.0)

    def test_full_and_partial_financial(self):
        self.assertEqual(financial_factor(self.startup(), self.investor())["status"], "compatible")
        partial = self.investor(max_investment=Decimal("400000"), max_investment_currency="INR")
        self.assertEqual(financial_factor(self.startup(), partial)["status"], "partial")

    def test_unverified_and_zero_funding(self):
        unverified = self.startup(funding_required_currency=None)
        self.assertIsNone(financial_factor(unverified, self.investor())["score"])
        zero = self.startup(funding_required=Decimal("0"))
        self.assertIsNone(financial_factor(zero, self.investor())["score"])

    def test_missing_and_geography(self):
        self.assertIsNone(stage_factor(self.startup(), self.investor(preferred_stages=None))["score"])
        self.assertEqual(geography_factor(self.startup(), self.investor())["score"], 1.0)


class HybridMatchingTests(TestCase):
    def test_cosine_similarity(self):
        self.assertEqual(cosine_similarity([1.0, 0.0], [1.0, 0.0]), 1.0)

    def test_all_unknown_exposes_no_score(self):
        startup = SimpleNamespace(
            industry=None,
            funding_stage=None,
            location=None,
            funding_required=None,
            funding_required_currency=None,
            description="",
            business_model=None,
            traction_details=None,
        )
        investor = SimpleNamespace(
            preferred_sectors=None,
            preferred_stages=None,
            preferred_geography=None,
            min_investment=None,
            min_investment_currency=None,
            max_investment=None,
            max_investment_currency=None,
            investor_type=None,
            description="",
        )
        result = aggregate_result(investor, startup, MockSemanticMatcher(), "investor_to_startup")
        self.assertIsNone(result["compatibility_score"])
        self.assertEqual(result["evidence_coverage"], 0.0)


class RealSemanticSmokeTests(TestCase):
    def test_real_model_if_available(self):
        matcher = SemanticMatcher()
        if not matcher.available:
            self.skipTest("Pretrained model unavailable")
        first = matcher.embed("FinTech startup for digital payments")
        second = matcher.embed("FinTech startup for digital payments")
        self.assertIsNotNone(first)
        self.assertIsNotNone(second)
        self.assertEqual(len(first), len(second))
        self.assertTrue(all(isinstance(value, float) for value in first))
        self.assertGreater(cosine_similarity(first, second), 0.99)


class IsolatedApiIntegrationTests(TestCase):
    def setUp(self):
        self.api_embedding_store_patches = [
            patch("app.api.startups.embedding_store", None),
            patch("app.api.investors.embedding_store", None),
            patch("app.api.startups.synchronize_profile", return_value=True),
            patch("app.api.investors.synchronize_profile", return_value=True),
        ]
        for patcher in self.api_embedding_store_patches:
            patcher.start()
            self.addCleanup(patcher.stop)

        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()

        self.startup_user = User(
            full_name="Startup", email="startup@example.test",
            hashed_password="x", role="startup", is_active=True,
        )
        self.investor_user = User(
            full_name="Investor", email="investor@example.test",
            hashed_password="x", role="investor", is_active=True,
        )
        self.inactive_user = User(
            full_name="Inactive", email="inactive@example.test",
            hashed_password="x", role="investor", is_active=False,
        )
        self.db.add_all([self.startup_user, self.investor_user, self.inactive_user])
        self.db.commit()

        self.startup_profile = StartupProfile(
            user_id=self.startup_user.id,
            startup_name="FinTech Co",
            description="Digital payments platform",
            industry="FinTech",
            funding_stage="Seed",
            location="Hyderabad",
            funding_required=Decimal("1000000"),
            funding_required_currency="INR",
            annual_revenue=Decimal("100000"),
            annual_revenue_currency=None,
            is_discoverable=False,
        )
        self.investor_profile = InvestorProfile(
            user_id=self.investor_user.id,
            investor_name="Seed Fund",
            investor_type="VC",
            description="FinTech seed investor",
            preferred_sectors="FinTech",
            preferred_stages="Seed",
            preferred_geography="India",
            min_investment=Decimal("500000"),
            min_investment_currency="INR",
            max_investment=Decimal("2000000"),
            max_investment_currency="INR",
            is_discoverable=True,
        )
        self.db.add_all([self.startup_profile, self.investor_profile])
        self.db.commit()

        def override_db():
            session = self.Session()
            try:
                yield session
            finally:
                session.close()

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_current_user] = lambda: self.startup_user
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_startup_matches_private_requester(self):
        response = self.client.get("/api/startups/matches")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn(body["matching_mode"], {"hybrid", "structured_only"})
        self.assertEqual(body["semantic_available"], body["matching_mode"] == "hybrid")
        self.assertEqual(body["total_candidates"], 1)
        self.assertIn("candidate", body["matches"][0])
        serialized = response.text
        self.assertNotIn("hashed_password", serialized)
        self.assertNotIn("user_id", serialized)
        self.assertNotIn("email", serialized)

    def test_missing_profile_returns_404(self):
        user_without_profile = User(
            full_name="No Profile", email="none@example.test",
            hashed_password="x", role="startup", is_active=True,
        )
        self.db.add(user_without_profile)
        self.db.commit()
        app.dependency_overrides[get_current_user] = lambda: user_without_profile
        response = self.client.get("/api/startups/matches")
        self.assertEqual(response.status_code, 404)

    def test_incorrect_role_returns_403(self):
        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        response = self.client.get("/api/startups/matches")
        self.assertEqual(response.status_code, 403)

    def test_empty_and_inactive_candidate_results(self):
        app.dependency_overrides[get_current_user] = lambda: self.startup_user
        self.investor_profile.is_discoverable = False
        self.db.commit()
        response = self.client.get("/api/startups/matches")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["matches"], [])

    def test_missing_authentication_returns_401(self):
        app.dependency_overrides.pop(get_current_user, None)
        response = self.client.get("/api/startups/matches")
        self.assertEqual(response.status_code, 401)

    def test_deterministic_explanation_endpoint_rejects_ineligible_candidate(self):
        from app.core.config import settings
        old_enabled = settings.gemini_enabled
        old_key = settings.gemini_api_key
        settings.gemini_enabled = False
        settings.gemini_api_key = ""
        try:
            response = self.client.post(
                f"/api/startups/matches/{self.investor_profile.id}/explanation"
            )
            self.assertEqual(response.status_code, 200)
            body = response.json()
            self.assertEqual(body["explanation_source"], "deterministic")
            self.assertEqual(body["candidate_id"], self.investor_profile.id)

            self.investor_profile.is_discoverable = False
            self.db.commit()
            response = self.client.post(
                f"/api/startups/matches/{self.investor_profile.id}/explanation"
            )
            self.assertEqual(response.status_code, 404)
        finally:
            settings.gemini_enabled = old_enabled
            settings.gemini_api_key = old_key

    def test_investor_matches_endpoint_and_private_requester(self):
        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        self.startup_profile.is_discoverable = True
        self.investor_profile.is_discoverable = False
        self.db.commit()
        response = self.client.get("/api/investors/matches")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn(body["matching_mode"], {"hybrid", "structured_only"})
        self.assertEqual(body["total_candidates"], 1)

    def test_startup_currency_confirmation_and_null_clearing(self):
        app.dependency_overrides[get_current_user] = lambda: self.startup_user

        confirmation = self.client.put(
            "/api/startups/profile",
            json={"confirm_funding_required_inr": True},
        )
        self.assertEqual(confirmation.status_code, 200)
        self.db.expire_all()
        saved = self.db.get(StartupProfile, self.startup_profile.id)
        self.assertEqual(saved.funding_required_currency, "INR")

        unrelated = self.client.put(
            "/api/startups/profile",
            json={"business_model": "Updated model"},
        )
        self.assertEqual(unrelated.status_code, 200)
        self.db.expire_all()
        saved = self.db.get(StartupProfile, self.startup_profile.id)
        self.assertEqual(saved.funding_required_currency, "INR")

        cleared = self.client.put(
            "/api/startups/profile",
            json={"funding_required": None},
        )
        self.assertEqual(cleared.status_code, 200)
        self.db.expire_all()
        saved = self.db.get(StartupProfile, self.startup_profile.id)
        self.assertIsNone(saved.funding_required)
        self.assertIsNone(saved.funding_required_currency)

    def test_investor_currency_confirmation_and_unconfirmed_change(self):
        app.dependency_overrides[get_current_user] = lambda: self.investor_user

        confirmation = self.client.put(
            "/api/investors/profile",
            json={"confirm_min_investment_inr": True},
        )
        self.assertEqual(confirmation.status_code, 200)

        changed = self.client.put(
            "/api/investors/profile",
            json={"min_investment": "600000"},
        )
        self.assertEqual(changed.status_code, 200)
        self.db.expire_all()
        saved = self.db.get(InvestorProfile, self.investor_profile.id)
        self.assertEqual(saved.min_investment, Decimal("600000"))
        self.assertIsNone(saved.min_investment_currency)
