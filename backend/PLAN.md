# InsureAI backend plan

## Frontend API calls found

The mobile app centralizes its requests in `mobile/src/data/apiClient.js`. The base URL is hard-coded as `http://localhost:8000`; on a physical phone, `localhost` refers to the phone, so the teammate will need a configurable laptop LAN IP for device testing. No request sends an Authorization header. The shared request helper expects successful responses to be JSON and throws only `HTTP <status>` for non-2xx responses.

| Call | Request | Frontend response expectations |
| --- | --- | --- |
| `GET /api/health` | No body or auth | No specific shape consumed; existing backend returns status and model-loaded flags. |
| `POST /api/vision/analyse` | Multipart form field `file` containing an image; 30-second timeout | `DamageResultScreen` reads `damages[]` entries with `label` or `class`, `severity`, and `confidence`, plus optional `estimated_cost`, `recommendation`, `depreciation_note`. The calibrated service instead returns `image`, `findings[]`, `summary`, and `note`. |
| `POST /api/fraud/score` | JSON from `FileClaimScreen`: `Make`, `VehicleCategory`, `BasePolicy`, `AccidentArea`, `Fault`, `PoliceReportFiled`, `WitnessPresent` | UI reads `flagged`, numeric `score`, and `risk_factors[]`. Requested privacy policy says claimants must not see fraud scores, so this legacy UI call conflicts with the new authenticated design. |
| `POST /api/claims/submit` | URL query parameters from `submitClaim(form)`: `fullName`, `email`, `phone`, `policyNumber`, `make`, `vehicleCategory`, `basePolicy`, `accidentDate`, `accidentArea`, `fault`, `description`, `policeReport`, `witnessPresent`. No request body or auth. | UI reads `claim_id`; success message/status are not used. Chosen photos are not sent in this call. |
| `POST /api/rag/ask` | JSON `{ "question": string }` | UI reads `answer` and optional `sources[]`. |

## Mismatches and assumptions

- The mobile frontend has no register, login, token storage, Authorization header, policy CRUD, claim detail, document upload, explanation, timeline, location, review, decision, or notification calls yet. I will implement the requested secured API alongside the existing `/api/*` compatibility calls.
- The requested app startup command is `uvicorn backend.main:app ...`; the repository currently has a legacy `backend/api.py`, which exposes the four `/api/*` paths above but uses a different vision API and unconnected fraud scorer. `main.py` will be the new application entry point.
- I will retain `/api/vision/analyse` as a compatibility endpoint and return the calibrated vision payload unchanged, with an additional `damages[]` adapter for the current screen. It will not alter model outputs or thresholds.
- `/api/fraud/score` cannot return a predictive score because the requested fraud module is a stub. It will return `score: null`, `flagged: false`, and a clear unconnected-model explanation. Claimant-facing claim APIs will omit fraud internals.
- For the old query-based `/api/claims/submit`, I will create a minimal claim only when the supplied policy number maps to an existing authenticated user's policy. The current frontend has no auth and no policy creation flow, so it cannot complete a secure claim through this legacy path until those calls are wired in. New canonical claims routes will enforce JWT ownership.
- `localhost` is suitable for simulator/emulator setups only in some environments; physical-phone access needs the laptop's Wi-Fi IP. The API will honor configurable CORS origins from `.env`.
- Uploads will be kept under a private backend storage directory and accessed through authenticated routes. No claim or identity values will be invented; only the explicitly permitted development seed script may create sample records.

## Build plan after approval

1. Add configuration, database setup, SQLAlchemy models, schemas, and private storage paths; append required packages without removing existing requirements.
2. Add JWT registration/login/current-user and role/ownership dependencies; then policy and claim endpoints.
3. Add authenticated document/photo upload, extraction stub, vision wrapper, persisted findings, and duplicate-photo hash checks.
4. Add nearest-police lookup, advisory decision engine with clearly marked cutoff placeholders, recommendation and audit trail.
5. Add investigator queue and decision routes, notifications, admin reports, and assistant/RAG compatibility stub.
6. Add TestClient pytest coverage with `analyse()` mocked, then document endpoints, run instructions, assumptions, and remaining stubs in `backend/README.md`.

## Explicit stubs

Document extraction, policy wording retrieval/coverage evaluation, fraud scoring, and cross-document inconsistency detection are not connected. Duplicate checks will be implemented from photo perceptual hashes and matching vehicle/date/amount data.
