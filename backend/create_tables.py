from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

from app.db.database import Base, engine
from app.models.investor import InvestorProfile
from app.models.startup import StartupProfile
from app.models.user import User


def ensure_investor_discoverability_column(bind: Engine) -> None:
    with bind.begin() as connection:
        inspector = inspect(connection)
        if not inspector.has_table("investor_profiles"):
            return

        column_names = {
            column["name"]
            for column in inspector.get_columns("investor_profiles")
        }
        if "is_discoverable" not in column_names:
            connection.execute(
                text(
                    "ALTER TABLE investor_profiles "
                    "ADD COLUMN is_discoverable BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )


def ensure_startup_discoverability_column(bind: Engine) -> None:
    with bind.begin() as connection:
        inspector = inspect(connection)
        if not inspector.has_table("startup_profiles"):
            return

        column_names = {
            column["name"]
            for column in inspector.get_columns("startup_profiles")
        }
        if "is_discoverable" not in column_names:
            connection.execute(
                text(
                    "ALTER TABLE startup_profiles "
                    "ADD COLUMN is_discoverable BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )


def ensure_currency_columns(bind: Engine) -> None:
    specifications = (
        ("startup_profiles", (
            ("funding_required_currency", "VARCHAR(3)"),
            ("annual_revenue_currency", "VARCHAR(3)"),
        )),
        ("investor_profiles", (
            ("min_investment_currency", "VARCHAR(3)"),
            ("max_investment_currency", "VARCHAR(3)"),
        )),
    )
    with bind.begin() as connection:
        inspector = inspect(connection)
        for table_name, columns in specifications:
            if not inspector.has_table(table_name):
                continue
            existing = {column["name"] for column in inspector.get_columns(table_name)}
            for column_name, column_type in columns:
                if column_name not in existing:
                    connection.execute(
                        text(
                            f"ALTER TABLE {table_name} "
                            f"ADD COLUMN {column_name} {column_type} NULL"
                        )
                    )


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    ensure_investor_discoverability_column(engine)
    ensure_startup_discoverability_column(engine)
    ensure_currency_columns(engine)
