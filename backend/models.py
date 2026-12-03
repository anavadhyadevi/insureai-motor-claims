from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, JSON, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


def now_utc():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    user_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="claimant")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    policies: Mapped[list["Policy"]] = relationship(back_populates="user")
    documents: Mapped[list["UserDocument"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class UserSession(Base):
    __tablename__ = "sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(200), nullable=True)


class AuthEvent(Base):
    __tablename__ = "auth_events"
    event: Mapped[str] = mapped_column(String(30), primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True, default=now_utc)


class UserDocument(Base):
    __tablename__ = "user_documents"
    user_document_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id", ondelete="CASCADE"), index=True)
    label: Mapped[str] = mapped_column(String(40))
    file_path: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(String(100))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    user: Mapped[User] = relationship(back_populates="documents")


class Policy(Base):
    __tablename__ = "policies"
    policy_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id"), index=True)
    insurer: Mapped[str] = mapped_column(String(120))
    policy_number: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    vehicle_number: Mapped[str] = mapped_column(String(40))
    sum_insured: Mapped[float] = mapped_column(Float)
    deductible: Mapped[float] = mapped_column(Float, default=0)
    vehicle_registration_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    zero_depreciation: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    voluntary_deductible: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    voluntary_deductible_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    depreciation_schedule_key: Mapped[str | None] = mapped_column(String(120), nullable=True, default="irda-motor-tariff")
    valid_from: Mapped[date] = mapped_column(Date)
    valid_to: Mapped[date] = mapped_column(Date)
    user: Mapped[User] = relationship(back_populates="policies")
    claims: Mapped[list["Claim"]] = relationship(back_populates="policy")


class Claim(Base):
    __tablename__ = "claims"
    claim_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    policy_id: Mapped[int] = mapped_column(ForeignKey("policies.policy_id"), index=True)
    incident_date: Mapped[date] = mapped_column(Date)
    incident_description: Mapped[str] = mapped_column(Text)
    incident_latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    incident_longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    nearest_police_station: Mapped[str | None] = mapped_column(String(255), nullable=True)
    claimed_amount: Mapped[float] = mapped_column(Float, default=0)
    approved_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    approval_breakdown: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    expected_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    expected_breakdown: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="Submitted")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)
    policy: Mapped[Policy] = relationship(back_populates="claims")
    documents: Mapped[list["ClaimDocument"]] = relationship(back_populates="claim", cascade="all, delete-orphan")
    findings: Mapped[list["DamageFinding"]] = relationship(back_populates="claim", cascade="all, delete-orphan")


class ClaimDocument(Base):
    __tablename__ = "claim_documents"
    document_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    doc_type: Mapped[str] = mapped_column(String(30))
    file_path: Mapped[str] = mapped_column(Text)
    original_filename: Mapped[str | None] = mapped_column(Text, nullable=True)
    content_type: Mapped[str | None] = mapped_column(String(255), nullable=True)
    image_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    extracted_fields: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    claim: Mapped[Claim] = relationship(back_populates="documents")


class DepreciationRate(Base):
    __tablename__ = "depreciation_rates"
    rate_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    schedule_key: Mapped[str] = mapped_column(String(120), index=True)
    part_category: Mapped[str] = mapped_column(String(30))
    min_age: Mapped[Decimal] = mapped_column(Numeric(6, 3))
    max_age: Mapped[Decimal] = mapped_column(Numeric(6, 3))
    rate: Mapped[Decimal | None] = mapped_column(Numeric(6, 4), nullable=True)
    source_note: Mapped[str] = mapped_column(Text)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    effective_date: Mapped[date] = mapped_column(Date)


class DamageFinding(Base):
    __tablename__ = "damage_findings"
    finding_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("claim_documents.document_id"), index=True)
    part: Mapped[str] = mapped_column(String(100))
    damage_type: Mapped[str] = mapped_column(String(100))
    severity: Mapped[str | None] = mapped_column(String(30), nullable=True)
    confidence: Mapped[float] = mapped_column(Float)
    damage_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    damage_status: Mapped[str] = mapped_column(String(20))
    part_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    needs_review: Mapped[bool] = mapped_column(Boolean)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    box: Mapped[list[float]] = mapped_column(JSON)
    claim: Mapped[Claim] = relationship(back_populates="findings")


class CoverageResult(Base):
    __tablename__ = "coverage_results"
    result_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    clause_ref: Mapped[str | None] = mapped_column(String(100), nullable=True)
    clause_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation: Mapped[str] = mapped_column(Text)
    coverage_status: Mapped[str] = mapped_column(String(20), default="uncertain")
    similarity_score: Mapped[float | None] = mapped_column(Float, nullable=True)


class FraudResult(Base):
    __tablename__ = "fraud_results"
    result_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    fraud_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    duplicate_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    duplicate_of: Mapped[int | None] = mapped_column(ForeignKey("claims.claim_id"), nullable=True)
    inconsistencies: Mapped[list[Any]] = mapped_column(JSON, default=list)
    model_version: Mapped[str] = mapped_column(String(100), default="stub")
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Recommendation(Base):
    __tablename__ = "recommendations"
    recommendation_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    route: Mapped[str] = mapped_column(String(30))
    reasoning: Mapped[str] = mapped_column(Text)
    evidence: Mapped[list[Any]] = mapped_column(JSON, default=list)
    confidence: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Decision(Base):
    __tablename__ = "decisions"
    decision_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    recommendation_id: Mapped[int] = mapped_column(ForeignKey("recommendations.recommendation_id"))
    investigator_id: Mapped[int] = mapped_column(ForeignKey("users.user_id"))
    decision: Mapped[str] = mapped_column(String(30))
    overrides_ai: Mapped[bool] = mapped_column(Boolean)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Notification(Base):
    __tablename__ = "notifications"
    notification_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id"), index=True)
    claim_id: Mapped[int | None] = mapped_column(ForeignKey("claims.claim_id"), nullable=True)
    message: Mapped[str] = mapped_column(Text)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class AuditLog(Base):
    __tablename__ = "audit_log"
    log_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    actor_type: Mapped[str] = mapped_column(String(20))
    actor: Mapped[str] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(100))
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    logged_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
