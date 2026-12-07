from pydantic import BaseModel


class AdminDashboardStatsResponse(BaseModel):
    total_users: int
    total_startup_users: int
    total_investor_users: int
    total_startup_profiles: int
    total_investor_profiles: int
    active_users: int
    inactive_users: int
