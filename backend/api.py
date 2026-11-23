"""Unified FastAPI backend that wires the frontend to the ML models.

Run from the repo root:
    pip install fastapi uvicorn python-multipart pillow
    uvicorn backend.api:app --port 8000 --reload

The frontend dev server (Vite) proxies /api/* to localhost:8000.
"""
import sys
from pathlib import Path

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "ml"))

app = FastAPI(title="InsureAI Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://localhost:8081", "http://localhost:19006"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Vision endpoints (delegates to ml/vision_service.py)
# ---------------------------------------------------------------------------
vision_loaded = False
try:
    from vision_service import analyse_photo, _annotate, _read_image
    import base64, io
    vision_loaded = True
except Exception:
    pass


@app.post("/api/vision/analyse")
async def vision_analyse(file: UploadFile = File(...)):
    if not vision_loaded:
        raise HTTPException(503, "Vision models not loaded. Install ultralytics and check model weights.")
    image = await _read_image(file)
    return analyse_photo(image)


@app.post("/api/vision/preview")
async def vision_preview(file: UploadFile = File(...)):
    if not vision_loaded:
        raise HTTPException(503, "Vision models not loaded. Install ultralytics and check model weights.")
    image = await _read_image(file)
    result = analyse_photo(image)
    buf = io.BytesIO()
    _annotate(image, result["damages"]).save(buf, format="JPEG", quality=88)
    encoded = base64.b64encode(buf.getvalue()).decode()
    return {**result, "annotated_image": "data:image/jpeg;base64," + encoded}


# ---------------------------------------------------------------------------
# Fraud scoring endpoints
# ---------------------------------------------------------------------------
fraud_scorer = None
try:
    from fraud_scoring import load_scorer
    scorer_path = ROOT / "ml" / "03_fraud_model" / "final_fraud_outputs" / "final_fraud_scorer.joblib"
    if scorer_path.exists():
        fraud_scorer = load_scorer(str(scorer_path))
except Exception:
    pass


class FraudRequest(BaseModel):
    class Config:
        extra = "allow"


@app.post("/api/fraud/score")
async def fraud_score(req: FraudRequest):
    if fraud_scorer is None:
        raise HTTPException(503, "Fraud model not loaded. Check joblib file and dependencies (lightgbm).")
    import pandas as pd
    df = pd.DataFrame([req.model_dump()])
    for col in ["WeekOfMonth", "WeekOfMonthClaimed", "Age", "Deductible", "DriverRating"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    score = float(fraud_scorer.score(df)[0])
    flagged = bool(score >= (fraud_scorer.threshold or 0.5))
    risk_factors = []
    data = req.model_dump()
    if data.get("PoliceReportFiled") == "No" and data.get("WitnessPresent") == "No":
        risk_factors.append("No police report and no witness present")
    if data.get("Fault") == "Policy Holder":
        risk_factors.append("Policyholder at fault")
    if data.get("AgentType") == "External":
        risk_factors.append("External agent type")
    if data.get("PastNumberOfClaims") in ("2 to 4", "more than 4"):
        risk_factors.append("History of multiple past claims")
    return {"score": round(score, 4), "flagged": flagged, "risk_factors": risk_factors}


# ---------------------------------------------------------------------------
# RAG / Q&A endpoints
# ---------------------------------------------------------------------------
class QARequest(BaseModel):
    question: str


FAQ_ANSWERS = {
    "ncb": "The No Claim Bonus (NCB) is a discount on OD premium for claim-free years: 20% after 1 year, 25% after 2, 35% after 3, 45% after 4, and 50% after 5+ years. NCB belongs to the policyholder and is portable across insurers.",
    "windshield": "Windshield and glass damage is covered under Own Damage. Glass parts have 0% depreciation. Compulsory deductible still applies (typically Rs 1,000).",
    "expire": "If your policy expires without renewal: you lose all coverage, NCB resets after 90-day grace period, vehicle inspection may be required, and driving without insurance is punishable under the Motor Vehicles Act.",
    "comprehensive": "Third-Party Only covers third-party liability only (mandatory). Comprehensive covers OD + TP + PA: accidents, theft, fire, natural calamities, riot, terrorism, and transit damage. Add-ons only available with comprehensive.",
    "claim": "Claim process: Intimation, FIR (if needed), Surveyor Inspection, Document Submission, Processing, Settlement. Cashless: 3-7 days at network garage. Reimbursement: 15-30 days at any garage.",
    "exclusion": "General exclusions: use outside India, contractual liability, misuse of vehicle, unlicensed driver, nuclear contamination, war, consequential loss, drunk driving, and overloading.",
}


@app.post("/api/rag/ask")
async def rag_ask(req: QARequest):
    q = req.question.lower()
    for key, answer in FAQ_ANSWERS.items():
        if key in q:
            return {"answer": answer, "sources": ["InsureAI FAQ knowledge base"]}
    return {
        "answer": "I can answer questions about motor insurance policies from Bajaj Allianz, ICICI Lombard, and SBI General. Try asking about NCB, windshield coverage, policy expiry, comprehensive vs third-party, claim process, or exclusions.",
        "sources": ["System"],
    }


# ---------------------------------------------------------------------------
# Claims submission endpoint
# ---------------------------------------------------------------------------
@app.post("/api/claims/submit")
async def submit_claim(
    fullName: str = "",
    email: str = "",
    phone: str = "",
    policyNumber: str = "",
    make: str = "",
    vehicleCategory: str = "",
    basePolicy: str = "",
    accidentDate: str = "",
    accidentArea: str = "",
    fault: str = "",
    description: str = "",
    policeReport: str = "No",
    witnessPresent: str = "No",
):
    return {
        "status": "received",
        "message": f"Claim for policy {policyNumber} received. It will be processed shortly.",
        "claim_id": f"CLM-{abs(hash(policyNumber + email)) % 100000:05d}",
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "vision_loaded": vision_loaded,
        "fraud_loaded": fraud_scorer is not None,
    }
