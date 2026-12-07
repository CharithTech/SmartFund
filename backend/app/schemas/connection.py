from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


ConnectionStatus = Literal[
    "pending",
    "accepted",
    "declined",
    "withdrawn",
    "disconnected",
]


class ConnectionCreate(BaseModel):
    candidate_id: int = Field(gt=0)
    candidate_role: Literal["startup", "investor"]
    request_message: str | None = Field(default=None, max_length=500)


class ConnectionProfile(BaseModel):
    id: int
    name: str
    role: Literal["startup", "investor"]
    description: str
    industry_or_type: str | None = None
    location_or_geography: str | None = None
    website: str | None = None


class ConnectionResponse(BaseModel):
    id: int
    status: ConnectionStatus
    initiated_by_user_id: int
    request_message: str | None
    created_at: datetime
    updated_at: datetime
    responded_at: datetime | None
    disconnected_at: datetime | None
    counterpart: ConnectionProfile
    direction: Literal["incoming", "outgoing", "accepted"]


class ConnectionListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    connections: list[ConnectionResponse]


class ConnectionStatusResponse(BaseModel):
    candidate_id: int
    status: Literal["none", "pending", "accepted", "declined", "withdrawn", "disconnected"]
    direction: Literal["none", "incoming", "outgoing"] | None
    connection_id: int | None
