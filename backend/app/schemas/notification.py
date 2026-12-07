from datetime import datetime

from pydantic import BaseModel


class NotificationResponse(BaseModel):
    id: int
    type: str
    title: str
    message: str
    is_read: bool
    connection_id: int | None
    created_at: datetime


class NotificationListResponse(BaseModel):
    unread_count: int
    total: int
    limit: int
    offset: int
    notifications: list[NotificationResponse]
