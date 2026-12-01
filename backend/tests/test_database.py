from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase

from backend.database import Base
from backend import models  # noqa: F401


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
    ensure_expected_amount_schema(engine)
    ensure_expected_amount_schema(engine)
    with engine.connect() as connection:
        rates = connection.execute(text("SELECT COUNT(*), MIN(source_note), MIN(verified) FROM depreciation_rates")).one()
        policy_columns = {column["name"]: column for column in inspect(connection).get_columns("policies")}
        claim_columns = {column["name"]: column for column in inspect(connection).get_columns("claims")}
    assert rates[0] == 3 and "Unverified placeholder" in rates[1] and rates[2] == 0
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
