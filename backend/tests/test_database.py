from sqlalchemy import create_engine, inspect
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
        "notifications", "audit_log",
    }
    assert set(inspector.get_table_names()) == expected
    assert {c["name"] for c in inspector.get_columns("damage_findings")} >= {
        "damage_status", "needs_review", "box", "document_id",
    }
    assert {c["name"] for c in inspector.get_columns("claim_documents")} >= {
        "original_filename", "content_type",
    }
