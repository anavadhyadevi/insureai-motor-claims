from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Claim, User
from backend.security import require_roles
from backend.services.model_xai import explain_claim_fraud

router = APIRouter(prefix="/api/review", tags=["model explanations"])


@router.get("/{claim_id}/model-explanation")
def fraud_model_explanation(
    claim_id: int,
    _user: User = Depends(require_roles("investigator", "admin")),
    db: Session = Depends(get_db),
):
    claim = db.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(404, "Claim not found")
    try:
        return explain_claim_fraud(claim)
    except Exception:
        # Keep model inputs and explanation payloads out of error responses/logs.
        raise HTTPException(503, "Model explanation is unavailable.") from None
