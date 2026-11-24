"""InsureAI API entry point. Run with `uvicorn backend.main:app --reload`."""
import io
from datetime import date

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import Base, engine, get_db
from backend import models  # noqa: F401
from backend.models import AuditLog, Claim, Policy, User
from backend.routers import assistant, auth, claims, documents, evidence, location, notifications, policies, reports, review
from backend.schemas import AskInput
from backend.security import current_user
from backend.services import rag
from backend.services.vision import analyse

Base.metadata.create_all(bind=engine)
app = FastAPI(title="InsureAI Motor Claims API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins,
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
for router in (auth.router, policies.router, claims.router, documents.router,
               evidence.router, review.router, location.router, notifications.router,
               reports.router, assistant.router):
    app.include_router(router)


@app.get("/api/health")
def health():
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    return {"status": "ok", "vision_loaded": (root / "ml/models/cardd_best.pt").exists() and
            (root / "ml/models/parts_best.pt").exists(), "fraud_loaded": False,
            "fraud_note": "Fraud scoring model is not connected."}


@app.post("/api/vision/analyse")
async def compatibility_vision(file: UploadFile = File(...)):
    """Legacy mobile response adapter over the unchanged calibrated result."""
    try:
        image = Image.open(io.BytesIO(await file.read())).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(422, "Could not read upload as an image")
    result = analyse(image)
    damages = [{"label": f"{f['damage']} on {f['part']}", "class": f["damage"],
                "part": f["part"], "severity": (f["severity"] or "moderate").capitalize(),
                "confidence": f["confidence"], "damage_status": f["damage_status"],
                "needs_review": f["needs_review"], "box": f["box"]}
               for f in result["findings"]]
    return {**result, "damages": damages,
            "recommendation": "AI findings are advisory and require human review.",
            "estimated_cost": None, "depreciation_note": None}


@app.post("/api/fraud/score")
def compatibility_fraud_score(_payload: dict):
    # Preserve the mobile response keys without inventing a score.
    return {"score": None, "flagged": False, "risk_factors": [],
            "available": False, "note": "Fraud scoring model is not connected."}


@app.post("/api/rag/ask")
def compatibility_rag(payload: AskInput):
    return rag.ask(payload.question)


@app.post("/api/claims/submit")
def compatibility_claim_submit(
    user: User = Depends(current_user), db: Session = Depends(get_db),
    fullName: str = "", email: str = "", phone: str = "", policyNumber: str = "",
    make: str = "", vehicleCategory: str = "", basePolicy: str = "",
    accidentDate: str = "", accidentArea: str = "", fault: str = "",
    description: str = "", policeReport: str = "No", witnessPresent: str = "No",
):
    """Legacy query format is supported only for an authenticated policy owner."""
    if user.role != "claimant":
        raise HTTPException(403, "Claim submission is only available to claimants")
    policy = db.scalar(select(Policy).where(Policy.policy_number == policyNumber,
                                            Policy.user_id == user.user_id))
    if not policy:
        raise HTTPException(404, "Policy not found for the authenticated user")
    try:
        incident_date = date.fromisoformat(accidentDate)
    except ValueError:
        raise HTTPException(422, "accidentDate must be YYYY-MM-DD")
    claim = Claim(policy_id=policy.policy_id, incident_date=incident_date,
                  incident_description=description, claimed_amount=0, status="Submitted")
    db.add(claim); db.flush()
    db.add(AuditLog(claim_id=claim.claim_id, actor_type="claimant", actor=str(user.user_id),
                    action="claim_submitted", details={"source": "legacy-mobile"}))
    db.commit()
    return {"status": "received", "message": "Claim submitted for review.", "claim_id": str(claim.claim_id)}


@app.get("/")
def root():
    return {"name": "InsureAI Motor Claims API", "docs": "/docs"}
