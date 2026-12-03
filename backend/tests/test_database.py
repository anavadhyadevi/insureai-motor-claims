from datetime import date
from decimal import Decimal
import json

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session

from backend.database import Base
from backend import models  # noqa: F401
from backend.models import Claim, DepreciationRate, Policy, User


def test_schema_has_required_tables_and_columns():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    inspector = inspect(engine)
    expected = {
        "users", "policies", "claims", "claim_documents", "damage_findings",
        "coverage_results", "fraud_results", "recommendations", "decisions",
        "notifications", "audit_log", "user_documents",
        "sessions", "auth_events", "depreciation_rates",
    }
    assert set(inspector.get_table_names()) == expected
    assert {c["name"] for c in inspector.get_columns("damage_findings")} >= {
        "damage_status", "needs_review", "box", "document_id",
    }
    assert {c["name"] for c in inspector.get_columns("claim_documents")} >= {
        "original_filename", "content_type",
    }
    assert "phone" in {c["name"] for c in inspector.get_columns("users")}
    assert {c["name"] for c in inspector.get_columns("user_documents")} >= {
        "user_document_id", "user_id", "label", "file_path", "content_type", "uploaded_at",
    }
    assert {c["name"] for c in inspector.get_columns("policies")} >= {
        "vehicle_registration_year", "zero_depreciation", "voluntary_deductible",
        "voluntary_deductible_amount", "depreciation_schedule_key",
    }
    assert {c["name"] for c in inspector.get_columns("claims")} >= {"expected_amount", "expected_breakdown"}


def test_expected_amount_migration_is_nullable_and_idempotent():
    from backend.database import ensure_expected_amount_schema
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add(DepreciationRate(schedule_key="unverified-default", part_category="metal",
                                     min_age=0, max_age=100, rate=Decimal("0.1234"),
                                     source_note="Preserve me", verified=False,
                                     effective_date=date(2026, 1, 1)))
        user = User(name="Legacy", email="legacy@example.test", password_hash="unused")
        session.add(user)
        session.flush()
        policy = Policy(user_id=user.user_id, insurer="Legacy", policy_number="LEGACY-1",
                        vehicle_number="KA01AA0001", sum_insured=50000, deductible=0,
                        vehicle_registration_year=2023, zero_depreciation=True,
                        voluntary_deductible=False, voluntary_deductible_amount=0,
                        depreciation_schedule_key=None, valid_from=date(2026, 1, 1),
                        valid_to=date(2027, 1, 1))
        session.add(policy)
        session.flush()
        claim = Claim(policy_id=policy.policy_id, incident_date=date(2026, 12, 2),
                      incident_description="Legacy", claimed_amount=20000, expected_amount=18000,
                      expected_breakdown={"available": True, "vehicle_age_at_incident": 3,
                          "lines": [{"category": "metal", "amount": "20000.00", "rate": "0.1000",
                                     "depreciation": "0.00", "net_amount": "20000.00",
                                     "source_note": "old", "verified": False,
                                     "sentence": "Metal parts ₹20,000 reduced by 10%."}]})
        session.add(claim)
        session.commit()
        policy_id, claim_id = policy.policy_id, claim.claim_id
    ensure_expected_amount_schema(engine)
    ensure_expected_amount_schema(engine)
    with engine.connect() as connection:
        policy_columns = {column["name"]: column for column in inspect(connection).get_columns("policies")}
        claim_columns = {column["name"]: column for column in inspect(connection).get_columns("claims")}
    with engine.connect() as connection:
        old_count = connection.execute(text("SELECT COUNT(*) FROM depreciation_rates WHERE schedule_key='unverified-default'")).scalar()
        original_row = connection.execute(text("SELECT rate, source_note FROM depreciation_rates WHERE schedule_key='unverified-default' AND part_category='metal' AND min_age=0 AND max_age=100")).one()
        tariff_rows = connection.execute(text("SELECT part_category, min_age, max_age, rate, source_note, verified FROM depreciation_rates WHERE schedule_key='irda-motor-tariff'")).all()
        policy_key = connection.execute(text("SELECT depreciation_schedule_key FROM policies WHERE policy_id=:id"), {"id": policy_id}).scalar()
        claim_snapshot = json.loads(connection.execute(text("SELECT expected_breakdown FROM claims WHERE claim_id=:id"), {"id": claim_id}).scalar())
    assert old_count == 3
    assert original_row == (0.1234, "Preserve me")
    assert policy_key == "irda-motor-tariff"
    assert claim_snapshot["zero_depreciation"] is True
    assert "zero-depreciation applies" in claim_snapshot["lines"][0]["sentence"]
    assert claim_snapshot["lines"][0]["depreciation"] == "0.00"
    assert claim_snapshot["lines"][0]["net_amount"] == "20000.00"
    assert len(tariff_rows) == 11
    assert all(row[4] == "IRDAI motor tariff depreciation schedule; pending verification against insurer policy wording" and row[5] == 0 for row in tariff_rows)
    assert policy_columns["vehicle_registration_year"]["nullable"]
    assert claim_columns["expected_amount"]["nullable"] and claim_columns["expected_breakdown"]["nullable"]
    engine.dispose()


def test_phone_migration_adds_nullable_column_to_existing_users_table():
    from backend.database import ensure_user_phone_column

    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE users (user_id INTEGER PRIMARY KEY, name TEXT NOT NULL)"))
        connection.execute(text("INSERT INTO users (user_id, name) VALUES (1, 'Existing User')"))
    ensure_user_phone_column(engine)
    ensure_user_phone_column(engine)
    with engine.connect() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("users")}
        existing = connection.execute(text("SELECT name, phone FROM users WHERE user_id = 1")).one()
    assert "phone" in columns
    assert existing == ("Existing User", None)
    engine.dispose()


def test_approval_migration_adds_only_nullable_columns_idempotently():
    from backend.database import ensure_claim_approval_columns

    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE claims (claim_id INTEGER PRIMARY KEY, status TEXT NOT NULL)"))
        connection.execute(text("INSERT INTO claims (claim_id, status) VALUES (1, 'Approved')"))
    ensure_claim_approval_columns(engine)
    ensure_claim_approval_columns(engine)
    with engine.connect() as connection:
        columns = {column["name"]: column for column in inspect(connection).get_columns("claims")}
        row = connection.execute(text(
            "SELECT status, approved_amount, approval_breakdown FROM claims WHERE claim_id = 1"
        )).one()
    assert set(columns) == {"claim_id", "status", "approved_amount", "approval_breakdown"}
    assert columns["approved_amount"]["nullable"] and columns["approval_breakdown"]["nullable"]
    assert row == ("Approved", None, None)
    engine.dispose()
