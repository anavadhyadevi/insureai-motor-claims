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
