from datetime import date, datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    user_id: int
    name: str
    email: EmailStr
    role: str


class PolicyCreate(BaseModel):
    insurer: str
    policy_number: str
    vehicle_number: str
    sum_insured: float = Field(gt=0)
    deductible: float = Field(default=0, ge=0)
    valid_from: date
    valid_to: date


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
    claimed_amount: float = Field(default=0, ge=0)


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


class AskInput(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


class JsonResponse(BaseModel):
    data: dict[str, Any]
