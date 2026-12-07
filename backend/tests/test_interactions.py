from decimal import Decimal
from unittest import TestCase

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.auth import get_current_user
from app.db.database import Base, get_db
from app.main import app
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User


class InteractionApiTests(TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()

        self.startup_user = User(
            full_name="Synthetic Startup",
            email="synthetic.startup@example.test",
            hashed_password="x",
            role="startup",
            is_active=True,
        )
        self.investor_user = User(
            full_name="Synthetic Investor",
            email="synthetic.investor@example.test",
            hashed_password="x",
            role="investor",
            is_active=True,
        )
        self.hidden_investor_user = User(
            full_name="Hidden Investor",
            email="hidden.investor@example.test",
            hashed_password="x",
            role="investor",
            is_active=True,
        )
        self.inactive_investor_user = User(
            full_name="Inactive Investor",
            email="inactive.investor@example.test",
            hashed_password="x",
            role="investor",
            is_active=False,
        )
        self.db.add_all([
            self.startup_user,
            self.investor_user,
            self.hidden_investor_user,
            self.inactive_investor_user,
        ])
        self.db.commit()

        self.startup_profile = StartupProfile(
            user_id=self.startup_user.id,
            startup_name="Synthetic Startup Co",
            description="Synthetic matching evidence",
            industry="Software",
            funding_stage="Seed",
            is_discoverable=True,
        )
        self.investor_profile = InvestorProfile(
            user_id=self.investor_user.id,
            investor_name="Synthetic Investor Fund",
            investor_type="VC",
            description="Synthetic investment evidence",
            preferred_sectors="Software",
            preferred_stages="Seed",
            is_discoverable=True,
        )
        self.hidden_profile = InvestorProfile(
            user_id=self.hidden_investor_user.id,
            investor_name="Hidden Investor Fund",
            investor_type="Angel",
            description="Hidden evidence",
            is_discoverable=False,
        )
        self.inactive_profile = InvestorProfile(
            user_id=self.inactive_investor_user.id,
            investor_name="Inactive Investor Fund",
            investor_type="Angel",
            description="Inactive evidence",
            is_discoverable=True,
        )
        self.db.add_all([
            self.startup_profile,
            self.investor_profile,
            self.hidden_profile,
            self.inactive_profile,
        ])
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

    def test_create_duplicate_and_accept_authorization(self):
        first = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
            "request_message": "  Synthetic introduction  ",
        })
        self.assertEqual(first.status_code, 201)
        connection_id = first.json()["id"]
        self.assertEqual(first.json()["request_message"], "Synthetic introduction")

        duplicate = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
        })
        self.assertEqual(duplicate.status_code, 409)

        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        accepted = self.client.patch(f"/api/connections/{connection_id}/accept")
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(accepted.json()["status"], "accepted")

    def test_hidden_inactive_and_same_role_targets_rejected(self):
        hidden = self.client.post("/api/connections", json={
            "candidate_id": self.hidden_profile.id,
            "candidate_role": "investor",
        })
        self.assertEqual(hidden.status_code, 404)

        inactive = self.client.post("/api/connections", json={
            "candidate_id": self.inactive_profile.id,
            "candidate_role": "investor",
        })
        self.assertEqual(inactive.status_code, 404)

        same_role = self.client.post("/api/connections", json={
            "candidate_id": self.startup_profile.id,
            "candidate_role": "startup",
        })
        self.assertEqual(same_role.status_code, 400)

    def test_public_registration_rejects_admin_and_repeated_accept_is_safe(self):
        forbidden = self.client.post("/api/auth/register", json={
            "full_name": "Forbidden Admin",
            "email": "forbidden-admin@example.test",
            "password": "Synthetic!Stage6",
            "role": "admin",
        })
        self.assertEqual(forbidden.status_code, 422)

        created = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
        })
        connection_id = created.json()["id"]
        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        accepted = self.client.patch(f"/api/connections/{connection_id}/accept")
        repeated = self.client.patch(f"/api/connections/{connection_id}/accept")
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(repeated.status_code, 409)

    def test_transition_rejects_inactive_counterpart(self):
        created = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
        })
        connection_id = created.json()["id"]
        self.startup_user.is_active = False
        self.db.commit()
        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        response = self.client.patch(f"/api/connections/{connection_id}/accept")
        self.assertEqual(response.status_code, 409)

    def test_only_recipient_accepts_only_sender_withdraws(self):
        created = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
        })
        connection_id = created.json()["id"]

        forbidden_accept = self.client.patch(f"/api/connections/{connection_id}/accept")
        self.assertEqual(forbidden_accept.status_code, 403)

        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        forbidden_withdraw = self.client.patch(f"/api/connections/{connection_id}/withdraw")
        self.assertEqual(forbidden_withdraw.status_code, 403)

    def test_unrelated_user_cannot_read_connection(self):
        created = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
        })
        connection_id = created.json()["id"]
        unrelated = User(
            full_name="Unrelated",
            email="unrelated@example.test",
            hashed_password="x",
            role="startup",
            is_active=True,
        )
        self.db.add(unrelated)
        self.db.commit()
        app.dependency_overrides[get_current_user] = lambda: unrelated
        response = self.client.get(f"/api/connections/{connection_id}")
        self.assertEqual(response.status_code, 404)

    def test_feedback_create_update_and_notification_recipient_isolation(self):
        app.dependency_overrides[get_current_user] = lambda: self.startup_user
        created = self.client.put(
            f"/api/matches/{self.investor_profile.id}/feedback",
            json={
                "candidate_id": self.investor_profile.id,
                "candidate_role": "investor",
                "feedback_value": "not_helpful",
                "reason": "industry_mismatch",
                "comment": "Synthetic feedback",
            },
        )
        self.assertEqual(created.status_code, 200)

        updated = self.client.put(
            f"/api/matches/{self.investor_profile.id}/feedback",
            json={
                "candidate_id": self.investor_profile.id,
                "candidate_role": "investor",
                "feedback_value": "helpful",
                "reason": None,
                "comment": None,
            },
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["feedback_value"], "helpful")

        connection = self.client.post("/api/connections", json={
            "candidate_id": self.investor_profile.id,
            "candidate_role": "investor",
        })
        self.assertEqual(connection.status_code, 201)
        app.dependency_overrides[get_current_user] = lambda: self.investor_user
        notifications = self.client.get("/api/notifications")
        self.assertEqual(notifications.status_code, 200)
        self.assertGreaterEqual(notifications.json()["unread_count"], 1)
