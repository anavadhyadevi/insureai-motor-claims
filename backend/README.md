# InsureAI backend

FastAPI API for the existing mobile app and the secured claim workflow. The calibrated `vision_service.analyse(PIL.Image)` function is imported through `backend.services.vision`; the vision module and its model weights are unchanged.

## Setup and run (Windows PowerShell)

From the repository root:

```powershell
Copy-Item .env.example .env
# Edit .env: set a long random JWT_SECRET and add your Expo/dev origins.
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Open `http://127.0.0.1:8000/docs` for the interactive API. `DATABASE_URL` defaults to SQLite at `backend/insureai.db`; PostgreSQL can be selected with a SQLAlchemy PostgreSQL URL and the corresponding driver. `UPLOAD_DIR` defaults to the private, gitignored `backend/private_uploads/` directory. Uploaded content is never mounted as static/public content.

For an optional local demonstration account and policy, run once from the repository root:

```powershell
.\.venv\Scripts\python.exe -m backend.seed_dev
```

The demo credentials are printed by the script and are for local development only. Registration always creates a claimant. The seed script is the only route to create an investigator in a fresh development database; do not use demo credentials outside local development.

## Authentication and role scope

Register at `POST /api/auth/register`, log in at `POST /api/auth/login`, and pass the returned token as `Authorization: Bearer <access_token>`. `GET /api/auth/me` returns the current account. Passwords use Argon2 hashes. Claimants can read and write only their own policies and claims; investigators and admins can access the review queue and claim records. Decisions and the admin summary have role gates. A claimant response never contains a fraud score or duplicate flag.

## Endpoints

| Method and path | Purpose / access |
| --- | --- |
| `POST /api/auth/register`, `/login`; `GET /api/auth/me` | Claimant registration, login, current account |
| `GET/POST /api/policies`, `GET /api/policies/{id}` | Authenticated, owner scoped |
| `POST/GET /api/claims`, `GET /api/claims/{id}` | Create/list/read claims; claim create requires owned `policy_id` |
| `POST /api/claims/{id}/documents` | Multipart `doc_type` and `file`; supported types claim_form, fir, rc, repair_estimate, invoice, photo |
| `POST /api/claims/{id}/photos` | Multipart `file`; private store, pHash, calibrated vision analysis, persisted findings |
| `GET /api/claims/{id}/documents/{document_id}/file` | Authenticated, owner scoped private file download |
| `POST /api/claims/{id}/submit` | Run the advisory recommendation engine; creates recommendation and audit event |
| `GET /api/claims/{id}/explanation`, `/timeline` | Evidence report and chronological audit events |
| `GET /api/location/nearest-police?lat=…&lon=…` | Authenticated; up to three nearby OSM police nodes; empty list plus message on lookup failure |
| `GET /api/review/queue` | Investigator/admin only |
| `POST /api/review/{id}/decision` | Investigator/admin only; a reason is mandatory when a decision overrides the recommendation |
| `GET /api/notifications`; `POST /api/notifications/{id}/read` | Authenticated, own notifications only |
| `GET /api/reports/summary` | Admin only |
| `POST /api/assistant/ask` | Assistant stub |
| `GET /api/health` | Service/model-file readiness; no user data |

Legacy frontend compatibility routes:

- `POST /api/vision/analyse` accepts multipart `file`, returns unchanged `image/findings/summary/note` fields plus `damages[]` expected by the current screen. `estimated_cost` and `depreciation_note` are null; the screen's own fallback display text applies.
- `POST /api/fraud/score` preserves `score`, `flagged`, and `risk_factors` keys but explicitly returns `score: null`, `available: false`, and a stub note. No prediction is made.
- `POST /api/rag/ask` preserves `answer` and `sources` keys and explicitly identifies the disconnected knowledge base.
- `POST /api/claims/submit` accepts the current screen's query fields only when an Authorization token identifies a claimant who owns the supplied `policyNumber`. It uses no client supplied name/email as identity. It cannot upload the selected photos; use the secured photo route.

## Frontend changes still needed

The UI design can stay as it is. The mobile app needs these API wiring changes before the claim workflow is usable end to end:

1. Replace hard-coded `http://localhost:8000` with an Expo environment setting pointing to the laptop's Wi-Fi/LAN IP for physical devices (`localhost` is the phone itself). Add that origin to `CORS_ORIGINS`.
2. Add register/login calls and securely store the JWT (for example with Expo SecureStore); attach `Authorization: Bearer <token>` to every secured request. The current helper sends no auth header.
3. Create/use the user's policy through `/api/policies` and retain its `policy_id`; or use the legacy query submit only after adding auth and ensuring the policy number belongs to the signed-in account. Do not use `fullName`/`email` query values as authenticated identity.
4. Upload selected photos after claim creation to `/api/claims/{claim_id}/photos` with multipart `file`. The current FileClaim screen collects photos but never sends them.
5. Hide the fraud score card when `available` is false (or display the response note). The current UI assumes a numeric score and would display a misleading zero for `null`.
6. The claim form has no claimed amount or coordinates; add those fields if they should be supplied to the canonical claim create route. Otherwise the current backend creates the legacy claim with amount zero and no location.

## Trustworthy AI behavior and remaining stubs

AI routes are advisory. The engine returns `human_review`, `request_documents`, or `proceed`; it never approves or rejects. Only an investigator decision can set Approved or Rejected, and all recommendations, decisions, and overrides are timestamped in `audit_log`. Config contains clearly marked placeholder values `FRAUD_SCORE_CUTOFF` and `FIELD_CONFIDENCE_CUTOFF`; validate them before relying on them.

- **Vision:** wired to existing trained models and the unchanged calibrated `analyse()` implementation. `damage_status` and `needs_review` are stored exactly as emitted and treated as authoritative.
- **Document extraction:** stub. Returns no fields and states that it is not connected.
- **Policy RAG / coverage:** stub. Coverage is always uncertain; no policy clauses are invented.
- **Fraud scoring:** stub (`fraud_score: null`, `model_version: stub`). Exact vehicle/date/amount matching and pHash duplicate checks (Hamming distance ≤5) work. Cross-document inconsistencies are stubbed.
- **Assistant:** stub; does not answer from a fabricated knowledge base.

## Tests and real model check

Pytest mocks vision analysis for repeatable tests:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

The real model integration was separately exercised once with both existing `.pt` files and a generated in-memory test image. It returned the expected `image`, `findings`, `summary`, and advisory note. No model file was changed. To exercise a real photo locally, upload it to the secured photo endpoint after creating a claim.
