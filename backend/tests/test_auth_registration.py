from unittest import TestCase

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.auth import get_current_user
from app.db.database import Base, get_db
from app.main import app
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User


class RegistrationApiTests(TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()

        def override_db():
            session = self.Session()
            try:
                yield session
            finally:
                session.close()

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides.pop(get_current_user, None)
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_startup_and_investor_accounts_can_be_created(self):
        for role in ("startup", "investor"):
            with self.subTest(role=role):
                response = self.client.post("/api/auth/register", json={
                    "full_name": f"Synthetic {role.title()}",
                    "email": f"synthetic.{role}@example.com",
                    "password": "isolated-password",
                    "role": role,
                })

                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["role"], role)
                self.assertTrue(response.json()["is_active"])
                self.assertNotIn("access_token", response.json())
                self.assertNotIn("hashed_password", response.json())

        self.assertEqual(
            self.db.scalar(select(func.count()).select_from(StartupProfile)),
            0,
        )
        self.assertEqual(
            self.db.scalar(select(func.count()).select_from(InvestorProfile)),
            0,
        )

    def test_duplicate_email_is_rejected(self):
        payload = {
            "full_name": "Synthetic Startup",
            "email": "duplicate@example.com",
            "password": "isolated-password",
            "role": "startup",
        }
        self.assertEqual(
            self.client.post("/api/auth/register", json=payload).status_code,
            201,
        )
        duplicate = self.client.post(
            "/api/auth/register",
            json={**payload, "role": "investor"},
        )

        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(duplicate.json()["detail"], "Email already registered")
        self.assertEqual(self.db.scalar(select(func.count()).select_from(User)), 1)

    def test_invalid_email_empty_fields_short_password_and_admin_are_rejected(self):
        payload = {
            "full_name": "Synthetic Account",
            "email": "synthetic@example.com",
            "password": "isolated-password",
            "role": "startup",
        }
        requests = (
            {},
            {**payload, "email": "not-an-email"},
            {**payload, "full_name": "A" * 256},
            {**payload, "password": "1234567"},
            {**payload, "role": "admin"},
        )

        for request in requests:
            with self.subTest(request=request):
                response = self.client.post("/api/auth/register", json=request)
                self.assertEqual(response.status_code, 422)

        self.assertEqual(self.db.scalar(select(func.count()).select_from(User)), 0)

    def test_new_account_can_sign_in_and_missing_profile_remains_uncreated(self):
        registration = self.client.post("/api/auth/register", json={
            "full_name": "Synthetic Founder",
            "email": "founder@example.com",
            "password": "isolated-password",
            "role": "startup",
        })
        self.assertEqual(registration.status_code, 201)

        login = self.client.post("/api/auth/login", json={
            "email": "founder@example.com",
            "password": "isolated-password",
        })
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]
        current_user = self.client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(current_user.status_code, 200)
        self.assertEqual(current_user.json()["role"], "startup")

        profile = self.client.get(
            "/api/startups/profile",
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(profile.status_code, 404)
        self.assertEqual(
            self.db.scalar(select(func.count()).select_from(StartupProfile)),
            0,
        )
