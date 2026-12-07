from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.db.database import get_db
from app.models.connection import Connection
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User
from app.schemas.connection import (
    ConnectionCreate,
    ConnectionListResponse,
    ConnectionResponse,
    ConnectionStatusResponse,
)
from app.services.interactions import (
    active_pair,
    create_notification,
    profile_for_user,
    serialize_connection,
)

router = APIRouter(prefix="/api/connections", tags=["connections"])


def require_active_profile(current_user: User, db: Session):
    if not current_user.is_active:
        raise HTTPException(status_code=401, detail="Account is inactive")
    if current_user.role not in {"startup", "investor"}:
        raise HTTPException(status_code=403, detail="Admins cannot manage connections")
    profile = profile_for_user(db, current_user.role, current_user.id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Requester profile not found")
    return profile


@router.post("", response_model=ConnectionResponse, status_code=201)
def create_connection(
    data: ConnectionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionResponse:
    require_active_profile(current_user, db)
    if current_user.role == data.candidate_role:
        raise HTTPException(status_code=400, detail="Connections require opposite roles")

    if data.candidate_role == "startup":
        candidate_profile = db.scalar(select(StartupProfile).where(StartupProfile.id == data.candidate_id))
        if candidate_profile is None:
            raise HTTPException(status_code=404, detail="Candidate profile not found")
        candidate_user = db.get(User, candidate_profile.user_id)
    else:
        candidate_profile = db.scalar(select(InvestorProfile).where(InvestorProfile.id == data.candidate_id))
        if candidate_profile is None:
            raise HTTPException(status_code=404, detail="Candidate profile not found")
        candidate_user = db.get(User, candidate_profile.user_id)

    if candidate_user is None or not candidate_user.is_active:
        raise HTTPException(status_code=404, detail="Candidate account is unavailable")
    if candidate_user.role != data.candidate_role:
        raise HTTPException(status_code=400, detail="Candidate role is invalid")
    if not candidate_profile.is_discoverable:
        raise HTTPException(status_code=404, detail="Candidate profile is not discoverable")
    if candidate_user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot connect with your own account")

    startup_user_id = current_user.id if current_user.role == "startup" else candidate_user.id
    investor_user_id = current_user.id if current_user.role == "investor" else candidate_user.id
    existing = active_pair(db, startup_user_id, investor_user_id)
    if existing is not None:
        raise HTTPException(status_code=409, detail="An active connection already exists")

    message = data.request_message.strip() if data.request_message is not None else None
    connection = Connection(
        startup_user_id=startup_user_id,
        investor_user_id=investor_user_id,
        initiated_by_user_id=current_user.id,
        status="pending",
        request_message=message or None,
    )
    db.add(connection)
    try:
        db.flush()
        recipient_id = candidate_user.id
        create_notification(
            db,
            recipient_user_id=recipient_id,
            actor_user_id=current_user.id,
            connection_id=connection.id,
            notification_type="connection_request",
            title="New connection request",
            message="A SmartFund participant requested a connection.",
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An active connection already exists") from None
    db.refresh(connection)
    return ConnectionResponse.model_validate(
        serialize_connection(db, connection, current_user.id)
    )


def list_connections(
    db: Session,
    current_user: User,
    kind: str,
    limit: int,
    offset: int,
) -> ConnectionListResponse:
    if kind == "incoming":
        query = select(Connection).where(
            Connection.status == "pending",
            ((Connection.startup_user_id == current_user.id) | (Connection.investor_user_id == current_user.id)),
            Connection.initiated_by_user_id != current_user.id,
        )
    elif kind == "outgoing":
        query = select(Connection).where(
            Connection.status == "pending",
            Connection.initiated_by_user_id == current_user.id,
        )
    else:
        query = select(Connection).where(
            Connection.status == "accepted",
            ((Connection.startup_user_id == current_user.id) | (Connection.investor_user_id == current_user.id)),
        )
    count = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(Connection.updated_at.desc()).offset(offset).limit(limit)).all()
    return ConnectionListResponse(
        total=count,
        limit=limit,
        offset=offset,
        connections=[
            ConnectionResponse.model_validate(
                serialize_connection(db, row, current_user.id)
            )
            for row in rows
        ],
    )


@router.get("/incoming", response_model=ConnectionListResponse)
def incoming(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionListResponse:
    require_active_profile(current_user, db)
    return list_connections(db, current_user, "incoming", limit, offset)


@router.get("/outgoing", response_model=ConnectionListResponse)
def outgoing(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionListResponse:
    require_active_profile(current_user, db)
    return list_connections(db, current_user, "outgoing", limit, offset)


@router.get("/accepted", response_model=ConnectionListResponse)
def accepted(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionListResponse:
    require_active_profile(current_user, db)
    return list_connections(db, current_user, "accepted", limit, offset)


@router.get("/status")
def status_lookup(
    candidate_ids: list[int] = Query(default=[]),
    candidate_role: str = Query(),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ConnectionStatusResponse]:
    require_active_profile(current_user, db)
    if candidate_role not in {"startup", "investor"} or candidate_role == current_user.role:
        raise HTTPException(status_code=400, detail="Invalid candidate role")
    if len(candidate_ids) > 100:
        raise HTTPException(status_code=422, detail="Too many candidate IDs")
    results = []
    for candidate_id in candidate_ids:
        if candidate_id < 1:
            continue
        if candidate_role == "startup":
            profile = db.scalar(select(StartupProfile).where(StartupProfile.id == candidate_id))
        else:
            profile = db.scalar(select(InvestorProfile).where(InvestorProfile.id == candidate_id))
        if profile is None:
            results.append(ConnectionStatusResponse(candidate_id=candidate_id, status="none", direction=None, connection_id=None))
            continue
        if current_user.role == "startup":
            startup_id, investor_id = current_user.id, profile.user_id
        else:
            startup_id, investor_id = profile.user_id, current_user.id
        connection = db.scalar(
            select(Connection).where(
                Connection.startup_user_id == startup_id,
                Connection.investor_user_id == investor_id,
            ).order_by(Connection.updated_at.desc())
        )
        if connection is None:
            results.append(ConnectionStatusResponse(candidate_id=candidate_id, status="none", direction=None, connection_id=None))
        else:
            direction = "incoming" if connection.status == "pending" and connection.initiated_by_user_id != current_user.id else (
                "outgoing" if connection.status == "pending" else None
            )
            results.append(ConnectionStatusResponse(
                candidate_id=candidate_id,
                status=connection.status,
                direction=direction,
                connection_id=connection.id,
            ))
    return results


@router.get("/{connection_id}", response_model=ConnectionResponse)
def get_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionResponse:
    require_active_profile(current_user, db)
    connection = db.get(Connection, connection_id)
    if connection is None or current_user.id not in {connection.startup_user_id, connection.investor_user_id}:
        raise HTTPException(status_code=404, detail="Connection not found")
    counterpart_id = (
        connection.investor_user_id
        if current_user.id == connection.startup_user_id
        else connection.startup_user_id
    )
    counterpart = db.get(User, counterpart_id)
    if counterpart is None or not counterpart.is_active:
        raise HTTPException(status_code=409, detail="Connection participant is inactive")
    return ConnectionResponse.model_validate(
        serialize_connection(db, connection, current_user.id)
    )


def transition_connection(
    connection_id: int,
    db: Session,
    current_user: User,
) -> Connection:
    require_active_profile(current_user, db)
    connection = db.scalar(
        select(Connection)
        .where(Connection.id == connection_id)
        .with_for_update()
    )
    if connection is None or current_user.id not in {connection.startup_user_id, connection.investor_user_id}:
        raise HTTPException(status_code=404, detail="Connection not found")
    counterpart_id = (
        connection.investor_user_id
        if current_user.id == connection.startup_user_id
        else connection.startup_user_id
    )
    counterpart = db.get(User, counterpart_id)
    if counterpart is None or not counterpart.is_active:
        raise HTTPException(status_code=409, detail="Connection participant is inactive")
    return connection


@router.patch("/{connection_id}/accept", response_model=ConnectionResponse)
def accept_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionResponse:
    connection = transition_connection(connection_id, db, current_user)
    if connection.status != "pending":
        raise HTTPException(status_code=409, detail="Connection is not pending")
    if connection.initiated_by_user_id == current_user.id:
        raise HTTPException(status_code=403, detail="Only the recipient may accept")
    connection.status = "accepted"
    connection.responded_at = datetime.now(timezone.utc)
    connection.updated_at = datetime.now(timezone.utc)
    sender_id = connection.initiated_by_user_id
    create_notification(
        db,
        recipient_user_id=sender_id,
        actor_user_id=current_user.id,
        connection_id=connection.id,
        notification_type="connection_accepted",
        title="Connection accepted",
        message="Your SmartFund connection request was accepted.",
    )
    db.commit()
    db.refresh(connection)
    return ConnectionResponse.model_validate(serialize_connection(db, connection, current_user.id))


@router.patch("/{connection_id}/decline", response_model=ConnectionResponse)
def decline_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionResponse:
    connection = transition_connection(connection_id, db, current_user)
    if connection.status != "pending":
        raise HTTPException(status_code=409, detail="Connection is not pending")
    if connection.initiated_by_user_id == current_user.id:
        raise HTTPException(status_code=403, detail="Only the recipient may decline")
    connection.status = "declined"
    connection.responded_at = datetime.now(timezone.utc)
    connection.updated_at = datetime.now(timezone.utc)
    create_notification(
        db,
        recipient_user_id=connection.initiated_by_user_id,
        actor_user_id=current_user.id,
        connection_id=connection.id,
        notification_type="connection_declined",
        title="Connection declined",
        message="A SmartFund connection request was declined.",
    )
    db.commit()
    db.refresh(connection)
    return ConnectionResponse.model_validate(serialize_connection(db, connection, current_user.id))


@router.patch("/{connection_id}/withdraw", response_model=ConnectionResponse)
def withdraw_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionResponse:
    connection = transition_connection(connection_id, db, current_user)
    if connection.status != "pending":
        raise HTTPException(status_code=409, detail="Connection is not pending")
    if connection.initiated_by_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the sender may withdraw")
    recipient_id = connection.investor_user_id if current_user.id == connection.startup_user_id else connection.startup_user_id
    connection.status = "withdrawn"
    connection.responded_at = datetime.now(timezone.utc)
    connection.updated_at = datetime.now(timezone.utc)
    create_notification(
        db,
        recipient_user_id=recipient_id,
        actor_user_id=current_user.id,
        connection_id=connection.id,
        notification_type="connection_withdrawn",
        title="Connection request withdrawn",
        message="A pending SmartFund connection request was withdrawn.",
    )
    db.commit()
    db.refresh(connection)
    return ConnectionResponse.model_validate(serialize_connection(db, connection, current_user.id))


@router.patch("/{connection_id}/disconnect", response_model=ConnectionResponse)
def disconnect_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConnectionResponse:
    connection = transition_connection(connection_id, db, current_user)
    if connection.status != "accepted":
        raise HTTPException(status_code=409, detail="Only accepted connections can be disconnected")
    connection.status = "disconnected"
    connection.disconnected_at = datetime.now(timezone.utc)
    connection.updated_at = datetime.now(timezone.utc)
    recipient_id = connection.investor_user_id if current_user.id == connection.startup_user_id else connection.startup_user_id
    create_notification(
        db,
        recipient_user_id=recipient_id,
        actor_user_id=current_user.id,
        connection_id=connection.id,
        notification_type="connection_disconnected",
        title="Connection disconnected",
        message="A SmartFund connection was disconnected.",
    )
    db.commit()
    db.refresh(connection)
    return ConnectionResponse.model_validate(serialize_connection(db, connection, current_user.id))
