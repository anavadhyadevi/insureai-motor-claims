from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Policy, User
from backend.schemas import PolicyCreate, PolicyOut
from backend.security import current_user

router = APIRouter(prefix="/api/policies", tags=["policies"])


@router.get("", response_model=list[PolicyOut])
def list_policies(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return list(db.scalars(select(Policy).where(Policy.user_id == user.user_id)))


@router.post("", response_model=PolicyOut, status_code=201)
def create_policy(payload: PolicyCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if payload.valid_to < payload.valid_from:
        raise HTTPException(422, "valid_to must not be before valid_from")
    if db.scalar(select(Policy).where(Policy.policy_number == payload.policy_number)):
        raise HTTPException(409, "Policy number already exists")
    policy = Policy(**payload.model_dump(), user_id=user.user_id)
    db.add(policy); db.commit(); db.refresh(policy)
    return policy


@router.get("/{policy_id}", response_model=PolicyOut)
def get_policy(policy_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    policy = db.get(Policy, policy_id)
    if not policy or (user.role == "claimant" and policy.user_id != user.user_id):
        raise HTTPException(404, "Policy not found")
    return policy
