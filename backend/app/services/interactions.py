from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.connection import Connection
from app.models.investor import InvestorProfile
from app.models.notification import Notification
from app.models.startup import StartupProfile
from app.models.user import User


def profile_for_user(db: Session, role: str, user_id: int):
    if role == "startup":
        return db.scalar(select(StartupProfile).where(StartupProfile.user_id == user_id))
    return db.scalar(select(InvestorProfile).where(InvestorProfile.user_id == user_id))


def active_pair(db: Session, startup_user_id: int, investor_user_id: int) -> Connection | None:
    return db.scalar(
        select(Connection).where(
            Connection.startup_user_id == startup_user_id,
            Connection.investor_user_id == investor_user_id,
            Connection.status.in_(("pending", "accepted")),
        )
    )


def public_counterpart(db: Session, connection: Connection, requester_id: int) -> dict:
    if connection.status not in {"pending", "accepted"}:
        unavailable_role = "investor" if requester_id == connection.startup_user_id else "startup"
        return {
            "id": 0,
            "name": "Unavailable profile",
            "role": unavailable_role,
            "description": "Profile details are unavailable.",
            "industry_or_type": None,
            "location_or_geography": None,
            "website": None,
        }
    if requester_id == connection.startup_user_id:
        profile = db.scalar(
            select(InvestorProfile).where(InvestorProfile.user_id == connection.investor_user_id)
        )
        counterpart_user = db.get(User, connection.investor_user_id)
        unavailable_role = "investor"
        if profile is not None and counterpart_user is not None and counterpart_user.is_active:
            return {
                "id": profile.id,
                "name": profile.investor_name,
                "role": "investor",
                "description": profile.description,
                "industry_or_type": profile.investor_type,
                "location_or_geography": profile.preferred_geography,
                "website": profile.website,
            }
    else:
        profile = db.scalar(
            select(StartupProfile).where(StartupProfile.user_id == connection.startup_user_id)
        )
        counterpart_user = db.get(User, connection.startup_user_id)
        unavailable_role = "startup"
        if profile is not None and counterpart_user is not None and counterpart_user.is_active:
            return {
                "id": profile.id,
                "name": profile.startup_name,
                "role": "startup",
                "description": profile.description,
                "industry_or_type": profile.industry,
                "location_or_geography": profile.location,
                "website": profile.website,
            }
    return {
        "id": 0,
        "name": "Unavailable profile",
        "role": unavailable_role,
        "description": "Profile details are unavailable.",
        "industry_or_type": None,
        "location_or_geography": None,
        "website": None,
    }


def connection_direction(connection: Connection, requester_id: int) -> str:
    if connection.status == "accepted":
        return "accepted"
    if connection.initiated_by_user_id == requester_id:
        return "outgoing"
    return "incoming"


def serialize_connection(db: Session, connection: Connection, requester_id: int) -> dict:
    return {
        "id": connection.id,
        "status": connection.status,
        "initiated_by_user_id": connection.initiated_by_user_id,
        "request_message": connection.request_message,
        "created_at": connection.created_at,
        "updated_at": connection.updated_at,
        "responded_at": connection.responded_at,
        "disconnected_at": connection.disconnected_at,
        "counterpart": public_counterpart(db, connection, requester_id),
        "direction": connection_direction(connection, requester_id),
    }


def create_notification(
    db: Session,
    *,
    recipient_user_id: int,
    actor_user_id: int,
    connection_id: int,
    notification_type: str,
    title: str,
    message: str,
) -> Notification:
    notification = Notification(
        recipient_user_id=recipient_user_id,
        actor_user_id=actor_user_id,
        connection_id=connection_id,
        type=notification_type,
        title=title,
        message=message,
    )
    db.add(notification)
    return notification
