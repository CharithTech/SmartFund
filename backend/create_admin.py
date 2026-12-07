from getpass import getpass

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.database import SessionLocal
from app.models import User


def create_admin_user(db: Session, full_name: str, email: str, password: str) -> User:
    existing_user_id = db.scalar(select(User.id).where(User.email == email))
    if existing_user_id is not None:
        raise ValueError("An account with this email already exists.")

    admin = User(
        full_name=full_name,
        email=email,
        hashed_password=hash_password(password),
        role="admin",
    )
    db.add(admin)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing_user_id = db.scalar(select(User.id).where(User.email == email))
        if existing_user_id is not None:
            raise ValueError("An account with this email already exists.") from None
        raise

    db.refresh(admin)
    return admin


def main() -> None:
    full_name = input("Admin name: ").strip()
    if not full_name or len(full_name) > 255:
        raise SystemExit("Admin name must be between 1 and 255 characters.")

    email_input = input("Admin email: ").strip()
    try:
        email = str(TypeAdapter(EmailStr).validate_python(email_input))
    except ValidationError:
        raise SystemExit("Enter a valid email address.") from None

    password = getpass("Admin password (minimum 8 characters): ")
    confirmation = getpass("Confirm admin password: ")
    if len(password) < 8:
        raise SystemExit("Password must be at least 8 characters.")
    if password != confirmation:
        raise SystemExit("Passwords do not match.")

    db = SessionLocal()
    try:
        admin = create_admin_user(db, full_name, email, password)
    except ValueError as error:
        raise SystemExit(str(error)) from None
    finally:
        db.close()

    print(f"Admin account created for {admin.email} (user id {admin.id}).")


if __name__ == "__main__":
    main()
