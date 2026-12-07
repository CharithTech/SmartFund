from datetime import datetime
from decimal import Decimal
from typing import Annotated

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


class StartupProfileBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    startup_name: str = Field(min_length=1, max_length=255)
    description: str
    industry: str = Field(min_length=1, max_length=255)
    business_model: str | None = Field(default=None, max_length=255)
    founded_year: int | None = None
    location: str | None = Field(default=None, max_length=255)
    funding_stage: str = Field(min_length=1, max_length=100)
    funding_required: Decimal | None = None
    funding_required_currency: str | None = None
    annual_revenue: Decimal | None = None
    annual_revenue_currency: str | None = None
    traction_details: str | None = None
    website: str | None = Field(default=None, max_length=2048)
    is_discoverable: bool = False


class StartupProfileCreate(StartupProfileBase):
    funding_required: FinancialAmount = None
    confirm_funding_required_inr: bool = False
    annual_revenue: FinancialAmount = None
    confirm_annual_revenue_inr: bool = False

    @model_validator(mode="after")
    def validate_currency_confirmations(self):
        for amount_field, confirmation_field in (
            ("funding_required", "confirm_funding_required_inr"),
            ("annual_revenue", "confirm_annual_revenue_inr"),
        ):
            if getattr(self, confirmation_field) and getattr(self, amount_field) is None:
                raise ValueError(f"{confirmation_field} requires a non-null {amount_field}")
        return self


class StartupProfileUpdate(StartupProfileBase):
    startup_name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    industry: str | None = Field(default=None, min_length=1, max_length=255)
    funding_stage: str | None = Field(default=None, min_length=1, max_length=100)
    funding_required: FinancialAmount = None
    confirm_funding_required_inr: bool = False
    annual_revenue: FinancialAmount = None
    confirm_annual_revenue_inr: bool = False

    @model_validator(mode="after")
    def reject_null_required_fields(self):
        for field in ("startup_name", "description", "industry", "funding_stage"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        for amount_field, confirmation_field in (
            ("funding_required", "confirm_funding_required_inr"),
            ("annual_revenue", "confirm_annual_revenue_inr"),
        ):
            if (
                getattr(self, confirmation_field)
                and amount_field in self.model_fields_set
                and getattr(self, amount_field) is None
            ):
                raise ValueError(f"{confirmation_field} requires a non-null {amount_field}")
        return self


class StartupProfileResponse(StartupProfileBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class StartupInvestorDiscoveryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    startup_name: str
    description: str
    industry: str
    business_model: str | None = None
    founded_year: int | None = None
    location: str | None = None
    funding_stage: str
    funding_required: Decimal | None = None
    funding_required_currency: str | None = None
    annual_revenue: Decimal | None = None
    annual_revenue_currency: str | None = None
    traction_details: str | None = None
    website: str | None = None
    created_at: datetime
    updated_at: datetime
