from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base

if TYPE_CHECKING:
    from app.models.user import User


class InvestorProfile(Base):
    __tablename__ = "investor_profiles"
    __table_args__ = (
        CheckConstraint(
            "investor_type IN ('Angel', 'VC', 'Corporate VC')",
            name="ck_investor_profiles_investor_type",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        unique=True,
    )
    investor_name: Mapped[str] = mapped_column(String(255), nullable=False)
    investor_type: Mapped[str] = mapped_column(String(50), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    preferred_sectors: Mapped[str | None] = mapped_column(Text, nullable=True)
    preferred_stages: Mapped[str | None] = mapped_column(Text, nullable=True)
    min_investment: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    min_investment_currency: Mapped[str | None] = mapped_column(String(3), nullable=True)
    max_investment: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    max_investment_currency: Mapped[str | None] = mapped_column(String(3), nullable=True)
    preferred_geography: Mapped[str | None] = mapped_column(String(255), nullable=True)
    portfolio_companies: Mapped[str | None] = mapped_column(Text, nullable=True)
    website: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    is_discoverable: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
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

    user: Mapped[User] = relationship(back_populates="investor_profile")
