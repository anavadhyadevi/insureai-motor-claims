"""Create one local demo claimant, investigator, and policy (no claims or fake history)."""
from datetime import date, timedelta

from sqlalchemy import select

from backend.database import Base, SessionLocal, engine
from backend.models import Policy, User
from backend.security import hash_password


def ensure_user(db, name, email, password, role):
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(name=name, email=email, password_hash=hash_password(password), role=role)
        db.add(user); db.flush()
    return user


def main():
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        claimant = ensure_user(db, "Demo Claimant", "claimant@example.com", "ClaimantDemo!234", "claimant")
        ensure_user(db, "Demo Investigator", "investigator@example.com", "InvestigatorDemo!234", "investigator")
        if db.scalar(select(Policy).where(Policy.policy_number == "DEMO-POLICY-001")) is None:
            db.add(Policy(user_id=claimant.user_id, insurer="Demo Insurer", policy_number="DEMO-POLICY-001",
                          vehicle_number="KA01AB1234", sum_insured=500000, deductible=1000,
                          valid_from=date.today(), valid_to=date.today() + timedelta(days=365)))
        db.commit()
    print("Development seed ready: claimant@example.com / ClaimantDemo!234; investigator@example.com / InvestigatorDemo!234")


if __name__ == "__main__":
    main()
