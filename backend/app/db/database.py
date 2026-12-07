import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

database_url = os.getenv("DATABASE_URL")
if not database_url:
    raise RuntimeError("DATABASE_URL must be set in backend/.env")

engine = create_engine(database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_currency_columns() -> None:
    specifications = (
        (
            "startup_profiles",
            (
                ("funding_required_currency", "VARCHAR(3)"),
                ("annual_revenue_currency", "VARCHAR(3)"),
            ),
        ),
        (
            "investor_profiles",
            (
                ("min_investment_currency", "VARCHAR(3)"),
                ("max_investment_currency", "VARCHAR(3)"),
            ),
        ),
    )

    with engine.begin() as connection:
        inspector = inspect(connection)
        for table_name, columns in specifications:
            if not inspector.has_table(table_name):
                continue

            existing = {
                column["name"]
                for column in inspector.get_columns(table_name)
            }
            for column_name, column_type in columns:
                if column_name not in existing:
                    connection.execute(
                        text(
                            f"ALTER TABLE {table_name} "
                            f"ADD COLUMN {column_name} {column_type} NULL"
                        )
                    )


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
