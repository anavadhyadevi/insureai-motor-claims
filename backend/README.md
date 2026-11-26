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

Register at `POST /api/auth/register` and phone-login at `POST /api/auth/login`; both return the JWT in the response body for SecureStore and `Authorization: Bearer <access_token>`. Dashboard login uses `POST /api/auth/dashboard-login`, sets an HttpOnly cookie, and returns a CSRF token and user without returning a JWT. Cookie-authenticated state-changing requests require `X-CSRF-Token`; a present Authorization header takes precedence and skips CSRF. `POST /api/auth/logout`, `POST /api/auth/logout-all`, and `GET /api/auth/sessions` manage/list the current user's sessions. Session responses contain no token or session secret. `GET /api/auth/me` returns the current account. Passwords use Argon2 hashes. Claimants can read and write only their own policies and claims; investigators and admins can access the review queue and claim records. Decisions and the admin summary have role gates. A claimant response never contains a fraud score or duplicate flag.

Sessions expire after the configured JWT lifetime or 30 minutes idle by default (`SESSION_IDLE_MINUTES`). Authenticated activity updates at most once per minute. Set `SESSION_COOKIE_SECURE=false` for local HTTP and `true` behind production HTTPS; `SESSION_COOKIE_SAMESITE` and `DASHBOARD_ORIGIN` configure cookie/CORS behavior. CORS origins remain an explicit comma-separated allowlist. Before the additive sessions/auth_events tables are created on an existing database, back up the database and verify the backup integrity. Login, logout, and forced revocation are written to `auth_events` without tokens or personal details.

## Security log

Security events are written to `logs/security.log` at the repository root as one JSON object per line. Each line contains a UTC ISO 8601 `timestamp`, `level`, `event`, `user_id`, `session_id`, `claim_id`, and `ip`; unavailable identifiers are `null`. The file rotates at 1 MB and keeps five backup files. The log deliberately excludes credentials, tokens, personal details, filenames, extracted text, and fraud values.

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
| `GET /api/claims/{id}/explanation`, `/timeline` | Evidence report and chronological audit events; claimant explanation includes a safe plain-language `system_assessment` and confirmed/possible finding status |
| `GET /api/location/nearest-police?lat=…&lon=…` | Authenticated; up to three nearby OSM police nodes; empty list plus message on lookup failure |
| `GET /api/review/summary` | Investigator only; aggregate case/status and scored fraud risk counts with recent case links |
| `GET /api/review/queue` | Investigator/admin only |
| `GET /api/review/{id}/decision` | Investigator/admin only; recommendation plus protected fraud assessment |
| `POST /api/review/{id}/decision` | Investigator/admin only; a reason is mandatory when a decision overrides the recommendation |
| `GET /api/notifications`; `POST /api/notifications/{id}/read` | Authenticated, own notifications only |
| `GET /api/reports/summary` | Admin only |
| `POST /api/assistant/ask` | Authenticated policy assistant; answers from the cached policy index |
| `GET /api/health` | Service/model-file readiness; no user data |

Legacy frontend compatibility routes:

- `POST /api/vision/analyse` accepts multipart `file`, returns unchanged `image/findings/summary/note` fields plus `damages[]` expected by the current screen. `estimated_cost` and `depreciation_note` are null; the screen's own fallback display text applies.
- `POST /api/fraud/score` is investigator/admin only. It preserves `score`, `flagged`, and `risk_factors`; supply `claim_id` to read its saved assessment.
- `POST /api/rag/ask` requires authentication and preserves `answer` and display-ready `sources` keys. Both assistant routes return a safe unavailable answer when the saved index or Groq configuration is unavailable.
- `POST /api/claims/submit` accepts the current screen's query fields only when an Authorization token identifies a claimant who owns the supplied `policyNumber`. It uses no client supplied name/email as identity. It cannot upload the selected photos; use the secured photo route.

## Remaining frontend workflow wiring

The current mobile session uses SecureStore and Bearer authentication. The remaining claim workflow wiring is:

1. Replace hard-coded `http://localhost:8000` with an Expo environment setting pointing to the laptop's Wi-Fi/LAN IP for physical devices (`localhost` is the phone itself). Add that origin to `CORS_ORIGINS`.
2. Create/use the user's policy through `/api/policies` and retain its `policy_id`; or use the legacy query submit only after ensuring the policy number belongs to the signed-in account. Do not use `fullName`/`email` query values as authenticated identity.
3. Upload selected photos after claim creation to `/api/claims/{claim_id}/photos` with multipart `file`. The current FileClaim screen collects photos but never sends them.
4. Hide the fraud score card when `available` is false (or display the response note). The current UI assumes a numeric score and would display a misleading zero for `null`.
5. The claim form has no claimed amount or coordinates; add those fields if they should be supplied to the canonical claim create route. Otherwise the current backend creates the legacy claim with amount zero and no location.

## Fraud model behavior

The existing artifact at `ml/03_fraud_model/final_fraud_outputs/final_fraud_scorer.joblib` is loaded once by the backend. Startup adds `ml/03_fraud_model` to `sys.path` so the saved `fraud_scoring.FraudScorer` class can be imported. The score is a 0–1 percentile rank against the training reference scores, not a probability that a claimant committed fraud. The displayed percent is `score * 100`.

`FRAUD_MEDIUM_CUTOFF` defaults to `0.60`; `FRAUD_HIGH_CUTOFF` defaults to `0.80`. Medium and High go to investigator review; High is marked priority. A Low score may auto-approve only after the duplicate check is clean, at least one finding exists, all findings are confirmed and do not need review, and the existing decision engine returns `proceed`. No route auto-rejects. Because the current extraction, inconsistency, and coverage modules report uncertainty, Low will continue through those existing review routes until those modules can establish certainty. When loading/scoring fails, the claim continues, its score is null, and the audit event records the step as `not run`; duplicate matching still runs.

The claim-to-model builder emits 29 features. It derives only incident/claim date parts and two policy/claim elapsed-day bands; unsupported data remains NaN. `Year` is always NaN because the Kaggle training years are 1994–1996. `Deductible` is always NaN because policy values are in rupees while the training scale is 300–700 USD. Month, weekday and ordered category strings follow the exact vocabularies in `fraud_scoring.py`. The backend passes missing nominal values to CatBoost with an explicit `__missing__` category because this saved estimator rejects null categories; the builder's values remain NaN. Due to these missing features and a different product population, treat the score as an advisory triage signal only. Scores, risk levels, and duplicate results are visible only to investigators/admins and in audit records; claimant submit, explanation, timeline, and notification responses are sanitized.

The already-present environment includes NumPy, pandas, joblib, scikit-learn and SciPy. The saved ensemble also requires `lightgbm` and `catboost`; they were not installed as part of this work. Once available in the environment, manually exercise the real artifact with:

```powershell
.\.venv\Scripts\python.exe -m backend.smoke_fraud
```

## Trustworthy AI behavior and remaining stubs

AI routes are advisory. The engine returns `human_review`, `request_documents`, or `proceed`; it never approves or rejects. Only an investigator decision can set Approved or Rejected, and all recommendations, decisions, and overrides are timestamped in `audit_log`. Config contains clearly marked placeholder values `FRAUD_SCORE_CUTOFF` and `FIELD_CONFIDENCE_CUTOFF`; validate them before relying on them.

- **Vision:** wired to existing trained models and the unchanged calibrated `analyse()` implementation. `damage_status` and `needs_review` are stored exactly as emitted and treated as authoritative.
- **Document extraction:** stub. Returns no fields and states that it is not connected.
- **Policy RAG / coverage:** stub. Coverage is always uncertain; no policy clauses are invented.
- **Fraud scoring:** existing ensemble is wired. Exact vehicle/date/amount matching and pHash duplicate checks (Hamming distance ≤5) work. Cross-document inconsistencies are stubbed. The score is not a probability and may be unavailable if the preinstalled model dependencies are missing.
- **RAG:** authenticated assistant routes use the saved hybrid policy retriever and Groq generation. The retriever is loaded lazily on the first assistant request; both `data/rag/processed/chunks.jsonl` and `rag_retriever.joblib` must be present. The backend does not parse PDFs or build the index, and missing RAG assets do not affect startup or claim processing. Configure `GROQ_API_KEY` and `GROQ_MODEL` in `.env`.
- **Assistant:** answers from public policy chunks through the authenticated RAG routes; claim coverage remains uncertain and is not wired to RAG.

## Tests and real model check

Pytest mocks vision analysis for repeatable tests:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

The real model integration was separately exercised once with both existing `.pt` files and a generated in-memory test image. It returned the expected `image`, `findings`, `summary`, and advisory note. No model file was changed. To exercise a real photo locally, upload it to the secured photo endpoint after creating a claim.
