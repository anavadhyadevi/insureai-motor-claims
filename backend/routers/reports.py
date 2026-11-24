from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Claim, User
from backend.security import require_roles

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/summary")
def summary(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    counts = db.execute(select(Claim.status, func.count(Claim.claim_id)).group_by(Claim.status)).all()
    return {"total_claims": db.scalar(select(func.count(Claim.claim_id))) or 0,
            "by_status": {status: count for status, count in counts}}
