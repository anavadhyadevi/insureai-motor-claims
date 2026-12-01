from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from backend.config import settings

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_claim_document_metadata_columns():
    """Add nullable upload metadata fields to databases created before they existed."""
    with engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("claim_documents")}
        if "original_filename" not in columns:
            connection.execute(text("ALTER TABLE claim_documents ADD COLUMN original_filename TEXT"))
        if "content_type" not in columns:
            connection.execute(text("ALTER TABLE claim_documents ADD COLUMN content_type VARCHAR(255)"))


def ensure_user_phone_column(database_engine=engine):
    """Add phone to legacy user tables after backing up the SQLite database file."""
    # Back up backend/insureai.db before running this migration against an existing database.
    with database_engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("users")}
        if "phone" not in columns:
            connection.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR(30)"))


def ensure_session_tables(database_engine=engine):
    """Create the additive authentication session and event tables."""
    from backend.models import AuthEvent, UserSession
    Base.metadata.create_all(bind=database_engine, tables=[UserSession.__table__, AuthEvent.__table__])


def ensure_claim_approval_columns(database_engine=engine):
    """Idempotently add the two nullable approval snapshot columns."""
    with database_engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("claims")}
        if "approved_amount" not in columns:
            connection.execute(text("ALTER TABLE claims ADD COLUMN approved_amount NUMERIC(12, 2)"))
        if "approval_breakdown" not in columns:
            connection.execute(text("ALTER TABLE claims ADD COLUMN approval_breakdown JSON"))


def ensure_expected_amount_schema(database_engine=engine):
    """Add the optional expected amount snapshot and one sourced rate configuration table."""
    from datetime import date
    with database_engine.begin() as connection:
        for table, additions in {
            "policies": {
                "vehicle_registration_year": "INTEGER",
                "zero_depreciation": "BOOLEAN",
                "voluntary_deductible": "BOOLEAN",
                "voluntary_deductible_amount": "NUMERIC(12, 2)",
                "depreciation_schedule_key": "VARCHAR(120)",
            },
            "claims": {"expected_amount": "NUMERIC(12, 2)", "expected_breakdown": "JSON"},
        }.items():
            columns = {column["name"] for column in inspect(connection).get_columns(table)}
            for name, sql_type in additions.items():
                if name not in columns:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {sql_type}"))
        connection.execute(text("""CREATE TABLE IF NOT EXISTS depreciation_rates (
            rate_id INTEGER PRIMARY KEY, schedule_key VARCHAR(120) NOT NULL,
            part_category VARCHAR(30) NOT NULL, min_age INTEGER NOT NULL, max_age INTEGER NOT NULL,
            rate NUMERIC(6, 4), source_note TEXT NOT NULL, verified BOOLEAN NOT NULL DEFAULT 0,
            effective_date DATE NOT NULL, UNIQUE(schedule_key, part_category, min_age, max_age))"""))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_depreciation_rates_schedule_key ON depreciation_rates(schedule_key)"))
        # These illustrative values are explicitly unverified and never affect approval decisions.
        note = "Unverified placeholder rate (15%); not taken from policy wording. Verify before use."
        for part in ("metal", "rubber_plastic", "glass"):
            connection.execute(text("""INSERT INTO depreciation_rates
                (schedule_key, part_category, min_age, max_age, rate, source_note, verified, effective_date)
                SELECT 'unverified-default', :part, 0, 100, 0.1500, :note, 0, :effective
                WHERE NOT EXISTS (SELECT 1 FROM depreciation_rates WHERE schedule_key='unverified-default'
                AND part_category=:part AND min_age=0 AND max_age=100)"""),
                {"part": part, "note": note, "effective": date.today().isoformat()})
        connection.execute(text("""UPDATE depreciation_rates
            SET rate=0.1500, source_note=:note
            WHERE schedule_key='unverified-default' AND verified=0 AND rate IS NULL"""), {"note": note})
