from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Policy, User
from backend.schemas import PolicyCreate, PolicyOut
from backend.security import current_user

router = APIRouter(prefix="/api/policies", tags=["policies"])

POLICY_PDF_ROOT = Path(__file__).resolve().parents[2] / "data" / "rag" / "raw"
POLICY_PDF_FILES = {
    "bajaj_package_addons.pdf": "bajaj_allianz/bajaj_package_addons.pdf",
    "bajaj_package_3yr_wording.pdf": "bajaj_allianz/bajaj_package_3yr_wording.pdf",
    "icici_package_wording.pdf": "icici_lombard/icici_package_wording.pdf",
    "icici_package_prospectus.pdf": "icici_lombard/icici_package_prospectus.pdf",
    "icici_bundled_prospectus.pdf": "icici_lombard/icici_bundled_prospectus.pdf",
    "sbi_package_wording.pdf": "sbi_general/sbi_package_wording.pdf",
    "sbi_package_cis.pdf": "sbi_general/sbi_package_cis.pdf",
}


# Public by design: this serves policy PDFs from the fixed allowlist above only.
@router.get("/source/{filename}", include_in_schema=False)
def get_policy_source(filename: str):
    """Serve only reviewed policy PDFs from the public RAG corpus."""
    relative_path = POLICY_PDF_FILES.get(filename)
    if relative_path is None:
        raise HTTPException(404, "Policy source not found")

    raw_root = POLICY_PDF_ROOT.resolve()
    source_path = (raw_root / relative_path).resolve()
    try:
        source_path.relative_to(raw_root)
    except ValueError:
        raise HTTPException(404, "Policy source not found")
    if source_path.suffix.lower() != ".pdf" or not source_path.is_file():
        raise HTTPException(404, "Policy source not found")
    return FileResponse(source_path, media_type="application/pdf", filename=filename,
                        content_disposition_type="inline")


@router.get("", response_model=list[PolicyOut])
def list_policies(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return list(db.scalars(select(Policy).where(Policy.user_id == user.user_id)))


@router.post("", response_model=PolicyOut, status_code=201)
def create_policy(payload: PolicyCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if payload.valid_to < payload.valid_from:
        raise HTTPException(422, "valid_to must not be before valid_from")
    if db.scalar(select(Policy).where(Policy.policy_number == payload.policy_number)):
        raise HTTPException(409, "Policy number already exists")
    policy_values = payload.model_dump()
    policy_values["depreciation_schedule_key"] = policy_values.get("depreciation_schedule_key") or "irda-motor-tariff"
    policy = Policy(**policy_values, user_id=user.user_id)
    db.add(policy); db.commit(); db.refresh(policy)
    return policy


@router.get("/{policy_id}", response_model=PolicyOut)
def get_policy(policy_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    policy = db.get(Policy, policy_id)
    if not policy or (user.role == "claimant" and policy.user_id != user.user_id):
        raise HTTPException(404, "Policy not found")
    return policy
