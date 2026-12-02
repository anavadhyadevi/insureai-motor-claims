from decimal import Decimal

from sqlalchemy import create_engine, inspect, select, text, update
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
            part_category VARCHAR(30) NOT NULL, min_age NUMERIC(6, 3) NOT NULL, max_age NUMERIC(6, 3) NOT NULL,
            rate NUMERIC(6, 4), source_note TEXT NOT NULL, verified BOOLEAN NOT NULL DEFAULT 0,
            effective_date DATE NOT NULL, UNIQUE(schedule_key, part_category, min_age, max_age))"""))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_depreciation_rates_schedule_key ON depreciation_rates(schedule_key)"))
        # Preserve the original placeholder schedule; seed it only when it does not exist.
        note = "Unverified placeholder rate (15%); not taken from policy wording. Verify before use."
        for part in ("metal", "rubber_plastic", "glass"):
            connection.execute(text("""INSERT INTO depreciation_rates
                (schedule_key, part_category, min_age, max_age, rate, source_note, verified, effective_date)
                SELECT 'unverified-default', :part, 0, 100, 0.1500, :note, 0, :effective
                WHERE NOT EXISTS (SELECT 1 FROM depreciation_rates WHERE schedule_key='unverified-default'
                AND part_category=:part AND min_age=0 AND max_age=100)"""),
                {"part": part, "note": note, "effective": date.today().isoformat()})
        if database_engine.dialect.name == "postgresql":
            for column in ("min_age", "max_age"):
                column_info = next(c for c in inspect(connection).get_columns("depreciation_rates") if c["name"] == column)
                if column_info["type"].__class__.__name__.upper() == "INTEGER":
                    connection.execute(text(
                        f"ALTER TABLE depreciation_rates ALTER COLUMN {column} TYPE NUMERIC(6, 3) USING {column}::NUMERIC(6, 3)"))
        connection.execute(text("""UPDATE policies SET depreciation_schedule_key='irda-motor-tariff'
            WHERE depreciation_schedule_key IS NULL"""))

        tariff_note = "IRDAI motor tariff depreciation schedule; pending verification against insurer policy wording"
        tariff_rows = []
        metal_bands = ((Decimal("0"), Decimal("0.5"), Decimal("0")),
                       (Decimal("0.5"), Decimal("1"), Decimal("0.05")),
                       (Decimal("1"), Decimal("2"), Decimal("0.10")),
                       (Decimal("2"), Decimal("3"), Decimal("0.15")),
                       (Decimal("3"), Decimal("4"), Decimal("0.25")),
                       (Decimal("4"), Decimal("5"), Decimal("0.35")),
                       (Decimal("5"), Decimal("10"), Decimal("0.40")),
                       (Decimal("10"), Decimal("1000"), Decimal("0.50")))
        tariff_rows.extend(("metal", lower, upper, rate) for lower, upper, rate in metal_bands)
        tariff_rows.extend((category, Decimal("0"), Decimal("1000"), rate) for category, rate in (
            ("rubber_plastic", Decimal("0.50")), ("glass", Decimal("0.00")),
            ("fibreglass", Decimal("0.30"))))
        for category, lower, upper, rate in tariff_rows:
            connection.execute(text("""INSERT INTO depreciation_rates
                (schedule_key, part_category, min_age, max_age, rate, source_note, verified, effective_date)
                SELECT 'irda-motor-tariff', :category, :lower, :upper, :rate, :note, 0, :effective
                WHERE NOT EXISTS (SELECT 1 FROM depreciation_rates WHERE schedule_key='irda-motor-tariff'
                AND part_category=:category AND min_age=:lower AND max_age=:upper)"""),
                {"category": category, "lower": str(lower), "upper": str(upper), "rate": str(rate),
                 "note": tariff_note, "effective": date.today().isoformat()})

        # Repair the old zero-depreciation wording in stored snapshots without changing amounts or rates.
        from backend.models import Claim, Policy
        from backend.services.expected_amount import line_sentence, money
        rows = connection.execute(select(Claim.claim_id, Claim.expected_breakdown,
                                        Policy.zero_depreciation)
                                  .join(Policy, Claim.policy_id == Policy.policy_id)
                                  .where(Claim.expected_breakdown.is_not(None))).all()
        for claim_id, stored, zero_depreciation in rows:
            if not isinstance(stored, dict) or not stored.get("available") or zero_depreciation is None:
                continue
            updated = dict(stored)
            lines = []
            changed = updated.get("zero_depreciation") is not zero_depreciation
            for stored_line in updated.get("lines", []):
                line = dict(stored_line)
                amount = money(line["amount"])
                rate = Decimal(str(line["rate"]))
                depreciation = money(line["depreciation"])
                net_amount = money(line["net_amount"])
                age = Decimal(str(updated.get("vehicle_age_at_incident", 0)))
                sentence = line_sentence(category=line["category"], amount=amount, rate=rate,
                                         depreciation=depreciation, net_amount=net_amount, age=age,
                                         zero_depreciation=zero_depreciation)
                if line.get("sentence") != sentence:
                    line["sentence"] = sentence
                    changed = True
                lines.append(line)
            if changed:
                updated["zero_depreciation"] = bool(zero_depreciation)
                updated["lines"] = lines
                connection.execute(update(Claim).where(Claim.claim_id == claim_id)
                                   .values(expected_breakdown=updated))
