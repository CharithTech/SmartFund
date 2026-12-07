from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.investors import router as investors_router
from app.api.startups import router as startups_router
from app.db.database import ensure_currency_columns, get_db
from app.api.connections import router as connections_router
from app.api.feedback import router as feedback_router
from app.api.notifications import router as notifications_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_currency_columns()
    yield

app = FastAPI(
    title="SmartFund API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/auth", tags=["auth"])
app.include_router(startups_router, prefix="/api/startups", tags=["startups"])
app.include_router(investors_router, prefix="/api/investors", tags=["investors"])
app.include_router(admin_router)
app.include_router(connections_router)
app.include_router(feedback_router)
app.include_router(notifications_router)


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "SmartFund API is running"}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "healthy"}


@app.get("/db-check")
def db_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Database connection failed",
        ) from None
    return {"database": "connected"}
