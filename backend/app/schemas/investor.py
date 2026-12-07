from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


FinancialAmount = Annotated[
    Decimal | None,
    Field(
        ge=Decimal("0"),
        le=Decimal("9999999999999999.99"),
        max_digits=18,
        decimal_places=2,
        allow_inf_nan=False,
    ),
]


class InvestorProfileBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    investor_name: str = Field(min_length=1, max_length=255)
    investor_type: Literal["Angel", "VC", "Corporate VC"]
    description: str
    preferred_sectors: str | None = None
    preferred_stages: str | None = None
    min_investment: Decimal | None = None
    min_investment_currency: str | None = None
    max_investment: Decimal | None = None
    max_investment_currency: str | None = None
    preferred_geography: str | None = Field(default=None, max_length=255)
    portfolio_companies: str | None = None
    website: str | None = Field(default=None, max_length=2048)
    is_discoverable: bool = False


class InvestorProfileCreate(InvestorProfileBase):
    min_investment: FinancialAmount = None
    confirm_min_investment_inr: bool = False
    max_investment: FinancialAmount = None
    confirm_max_investment_inr: bool = False

    @model_validator(mode="after")
    def validate_currency_confirmations(self):
        for amount_field, confirmation_field in (
            ("min_investment", "confirm_min_investment_inr"),
            ("max_investment", "confirm_max_investment_inr"),
        ):
            if getattr(self, confirmation_field) and getattr(self, amount_field) is None:
                raise ValueError(f"{confirmation_field} requires a non-null {amount_field}")
        return self

    @model_validator(mode="after")
    def validate_investment_range(self):
        if (
            self.min_investment is not None
            and self.max_investment is not None
            and self.min_investment > self.max_investment
        ):
            raise ValueError(
                "Maximum investment must be greater than or equal to minimum investment."
            )
        return self


class InvestorProfileUpdate(InvestorProfileBase):
    investor_name: str | None = Field(default=None, min_length=1, max_length=255)
    investor_type: Literal["Angel", "VC", "Corporate VC"] | None = None
    description: str | None = None
    min_investment: FinancialAmount = None
    confirm_min_investment_inr: bool = False
    max_investment: FinancialAmount = None
    confirm_max_investment_inr: bool = False

    @model_validator(mode="after")
    def reject_null_required_fields(self):
        for field in ("investor_name", "investor_type", "description"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        for amount_field, confirmation_field in (
            ("min_investment", "confirm_min_investment_inr"),
            ("max_investment", "confirm_max_investment_inr"),
        ):
            if (
                getattr(self, confirmation_field)
                and amount_field in self.model_fields_set
                and getattr(self, amount_field) is None
            ):
                raise ValueError(f"{confirmation_field} requires a non-null {amount_field}")
        return self


class InvestorProfileResponse(InvestorProfileBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class StartupInvestorDiscoveryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    investor_name: str
    investor_type: Literal["Angel", "VC", "Corporate VC"]
    description: str
    preferred_sectors: str | None = None
    preferred_stages: str | None = None
    min_investment: Decimal | None = None
    min_investment_currency: str | None = None
    max_investment: Decimal | None = None
    max_investment_currency: str | None = None
    preferred_geography: str | None = Field(default=None, max_length=255)
    portfolio_companies: str | None = None
    website: str | None = Field(default=None, max_length=2048)
    created_at: datetime
    updated_at: datetime
