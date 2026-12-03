from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal
import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


PHONE_PATTERN = re.compile(r"^(?:\d{10,15}|\+\d{9,14})$")


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=15)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be blank")
        return value

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is not None and not PHONE_PATTERN.fullmatch(value):
            raise ValueError("Phone must be 10 to 15 characters of digits with an optional leading +")
        return value


class UserProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=15)

    @model_validator(mode="after")
    def validate_fields(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one profile field")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Name cannot be blank")
        if "email" in self.model_fields_set and self.email is None:
            raise ValueError("Email cannot be blank")
        if self.name is not None and not self.name.strip():
            raise ValueError("Name cannot be blank")
        return self

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is not None and not PHONE_PATTERN.fullmatch(value):
            raise ValueError("Phone must be 10 to 15 characters of digits with an optional leading +")
        return value


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    user_id: int
    name: str
    email: EmailStr
    role: str
    phone: str | None = None


class UserDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    user_document_id: int
    label: str
    content_type: str
    uploaded_at: datetime


class PolicyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    insurer: str
    policy_number: str
    vehicle_number: str
    sum_insured: float = Field(gt=0)
    deductible: float = Field(default=0, ge=0)
    valid_from: date
    valid_to: date
    vehicle_registration_year: int | None = Field(default=None, ge=1950, le=2100)
    zero_depreciation: bool | None = None
    voluntary_deductible: bool | None = None
    voluntary_deductible_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    depreciation_schedule_key: str | None = Field(default="irda-motor-tariff", max_length=120)

    @model_validator(mode="after")
    def voluntary_amount_required(self):
        if self.voluntary_deductible is True and self.voluntary_deductible_amount is None:
            raise ValueError("voluntary_deductible_amount is required when voluntary_deductible is true")
        if self.voluntary_deductible is False and self.voluntary_deductible_amount not in (None, Decimal("0")):
            raise ValueError("voluntary_deductible_amount must be zero when voluntary_deductible is false")
        return self


class ExpectedAmountInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source_document_id: int = Field(gt=0)
    metal_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    rubber_plastic_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    glass_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    fibreglass_amount: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    labour_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class PolicyOut(PolicyCreate):
    model_config = ConfigDict(from_attributes=True)
    policy_id: int


class ClaimCreate(BaseModel):
    policy_id: int
    incident_date: date
    incident_description: str
    incident_latitude: float | None = Field(default=None, ge=-90, le=90)
    incident_longitude: float | None = Field(default=None, ge=-180, le=180)
    nearest_police_station: str | None = None
    claimed_amount: float = Field(gt=0, le=100_000_000, allow_inf_nan=False)


class ClaimEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    incident_description: str = Field(min_length=1, max_length=2000)

    @field_validator("incident_description")
    @classmethod
    def description_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Incident description cannot be blank")
        return value


class ClaimOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    claim_id: int
    policy_id: int
    incident_date: date
    incident_description: str
    incident_latitude: float | None
    incident_longitude: float | None
    nearest_police_station: str | None
    claimed_amount: float
    status: str
    created_at: datetime
    updated_at: datetime


class DecisionInput(BaseModel):
    decision: Literal["approve", "reject", "request_documents"]
    reason: str | None = None
    approved_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2,
                                             allow_inf_nan=False)
    source_document_id: int | None = Field(default=None, gt=0)
    source_amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2,
                                           allow_inf_nan=False)
    adjustment_amount: Decimal = Field(default=Decimal("0.00"), max_digits=12,
                                       decimal_places=2, allow_inf_nan=False)


class AskInput(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


class JsonResponse(BaseModel):
    data: dict[str, Any]
