"""InsureAI API entry point. Run with `uvicorn backend.main:app --reload`."""
import io
import sys
from datetime import date
from pathlib import Path

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

# The saved pickle references fraud_scoring.FraudScorer by module name.
FRAUD_MODEL_DIR = Path(__file__).resolve().parents[1] / "ml" / "03_fraud_model"
if str(FRAUD_MODEL_DIR) not in sys.path:
    sys.path.insert(0, str(FRAUD_MODEL_DIR))
OCR_MODULE_DIR = Path(__file__).resolve().parents[1] / "ml" / "06_ocr"
if str(OCR_MODULE_DIR) not in sys.path:
    sys.path.insert(0, str(OCR_MODULE_DIR))

from backend.config import settings
from backend.database import (Base, engine, ensure_claim_document_metadata_columns,
                              ensure_user_phone_column, ensure_session_tables,
                              ensure_claim_approval_columns, get_db)
from backend.database import ensure_expected_amount_schema
from backend import models  # noqa: F401
from backend.models import AuditLog, Claim, Policy, User
from backend.routers import assistant, auth, claims, documents, evidence, location, model_explanations, notifications, policies, reports, review, user_documents
from backend.schemas import AskInput
from backend.security import COOKIE_NAME, csrf_token, current_user, require_roles
from backend.security_log import log_security_event
import jwt
from backend.services import rag
from backend.services.vision import analyse
from backend.services.fraud import MODEL_PATH

Base.metadata.create_all(bind=engine)
ensure_claim_document_metadata_columns()
ensure_user_phone_column()
ensure_session_tables()
ensure_claim_approval_columns()
ensure_expected_amount_schema()
app = FastAPI(title="InsureAI Motor Claims API", version="1.0.0")


@app.exception_handler(Exception)
async def unhandled_error(request: Request, _exc: Exception):
    context = getattr(request.state, "auth_context", None)
    log_security_event("unhandled_server_error",
                       user_id=context.user.user_id if context else None,
                       session_id=context.session.id if context else None,
                       ip=request.client.host if request.client else None, level=40)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.middleware("http")
async def cookie_csrf_protection(request: Request, call_next):
    state_changing = request.method.upper() in {"POST", "PUT", "PATCH", "DELETE"}
    has_authorization = request.headers.get("authorization") is not None
    cookie_token = request.cookies.get(COOKIE_NAME)
    if state_changing and cookie_token and not has_authorization:
        try:
            payload = jwt.decode(cookie_token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
            expected = csrf_token(str(payload["sid"]))
        except (jwt.InvalidTokenError, KeyError, TypeError):
            response = JSONResponse(status_code=401, content={"detail": "Invalid or expired session"})
            response.delete_cookie(COOKIE_NAME, path="/api", secure=settings.session_cookie_secure,
                                   httponly=True, samesite=settings.session_cookie_samesite)
            return response
        supplied = request.headers.get("x-csrf-token", "")
        import hmac
        if not supplied or not hmac.compare_digest(supplied, expected):
            return JSONResponse(status_code=403, content={"detail": "CSRF token required or invalid"})
    return await call_next(request)


app.add_middleware(CORSMiddleware, allow_origins=list(dict.fromkeys(settings.allowed_origins + [settings.dashboard_origin])),
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def dashboard_credentialed_cors(request: Request, call_next):
    response = await call_next(request)
    if request.headers.get("origin") == settings.dashboard_origin:
        response.headers["Access-Control-Allow-Credentials"] = "true"
    if response.status_code == 401 and request.cookies.get(COOKIE_NAME):
        response.delete_cookie(COOKIE_NAME, path="/api", secure=settings.session_cookie_secure,
                               httponly=True, samesite=settings.session_cookie_samesite)
    return response
for router in (auth.router, policies.router, claims.router, documents.router,
               evidence.router, review.router, location.router, notifications.router,
               reports.router, assistant.router, user_documents.router, model_explanations.router):
    app.include_router(router)


@app.get("/api/health")
def health():
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    return {"status": "ok", "vision_loaded": (root / "ml/models/cardd_best.pt").exists() and
            (root / "ml/models/parts_best.pt").exists(), "fraud_artifact_available": MODEL_PATH.is_file()}


@app.post("/api/vision/analyse")
async def compatibility_vision(file: UploadFile = File(...), _user: User = Depends(current_user)):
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
def compatibility_fraud_score(payload: dict, _user: User = Depends(require_roles("investigator", "admin")),
                              db: Session = Depends(get_db)):
    """Protected legacy adapter: reads a previously scored claim by claim_id."""
    claim_id = payload.get("claim_id")
    if not claim_id:
        return {"score": None, "flagged": False, "risk_factors": [], "available": False,
                "note": "Supply claim_id to read a claim assessment."}
    from backend.models import FraudResult
    from backend.services.fraud import risk_level
    result = db.scalar(select(FraudResult).where(FraudResult.claim_id == int(claim_id))
                       .order_by(FraudResult.checked_at.desc()))
    if result is None:
        raise HTTPException(404, "No fraud assessment is available for this claim")
    level = risk_level(result.fraud_score)
    return {"score": result.fraud_score, "score_percent": result.fraud_score * 100 if result.fraud_score is not None else None,
            "risk_level": level, "flagged": level in {"Medium", "High"},
            "duplicate_flag": result.duplicate_flag, "risk_factors": [],
            "available": result.fraud_score is not None, "note": result.model_version}


@app.post("/api/rag/ask")
def compatibility_rag(payload: AskInput, _user: User = Depends(current_user)):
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
