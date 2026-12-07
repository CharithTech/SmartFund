from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class Connection(Base):
    __tablename__ = "connections"
    __table_args__ = (
        CheckConstraint(
            "startup_user_id <> investor_user_id",
            name="ck_connections_distinct_participants",
        ),
        CheckConstraint(
            "initiated_by_user_id IN (startup_user_id, investor_user_id)",
            name="ck_connections_initiator_is_participant",
        ),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'declined', 'withdrawn', 'disconnected')",
            name="ck_connections_status",
        ),
        Index(
            "uq_connections_active_pair",
            "startup_user_id",
            "investor_user_id",
            unique=True,
            postgresql_where=__import__("sqlalchemy").text("status IN ('pending', 'accepted')"),
        ),
        Index("ix_connections_investor_status", "investor_user_id", "status"),
        Index("ix_connections_startup_status", "startup_user_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    startup_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    investor_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    initiated_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    request_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    disconnected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
