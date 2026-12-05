# InsureAI backend

FastAPI service for claimant, investigator, and administrator workflows. Run the app as `backend.main:app` from the repository root. The separate legacy `backend.api:app` is not the application wired by the current frontend or documented OpenAPI routes.

## Setup and run

The backend targets Python 3.11. From PowerShell at the repository root:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env before starting; set a random JWT_SECRET of at least 32 characters.
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Open `http://localhost:8000/docs` for the OpenAPI interface and `http://localhost:8000/api/health` for model-file readiness. The investigator dashboard uses Vite on port **3000** (`cd dashboard; npm run dev -- --host 0.0.0.0`). The Expo mobile app uses port **8081** (`cd mobile; npm start`). Those frontend commands require their frontend dependencies to have already been set up.

Backend settings are read from `.env` (unknown keys are ignored):

| Key | Meaning / default |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy URL; defaults to SQLite at `backend/insureai.db`. |
| `JWT_SECRET` | Signing key; use a random secret with at least 32 characters. |
| `JWT_ALGORITHM` | JWT algorithm; default `HS256`. |
| `JWT_EXPIRE_MINUTES` | Absolute session lifetime and cookie max age; default `1440` (24 hours). |
| `SESSION_IDLE_MINUTES` | Idle timeout; default `30`. |
| `SESSION_COOKIE_SECURE` | Secure-cookie flag; default `false` for local HTTP, set `true` behind HTTPS. |
| `SESSION_COOKIE_SAMESITE` | SameSite cookie setting; default `lax`. |
| `CORS_ORIGINS` | Comma-separated explicit origins. Defaults include localhost ports 3000 and 8081, and Expo's 19006. Wildcards are rejected. |
| `DASHBOARD_ORIGIN` | Credentialed dashboard origin. Set to `http://localhost:3000` for this repository's Vite port. |
| `UPLOAD_DIR` | Private upload root; defaults to `backend/private_uploads/`. |
| `FRAUD_MEDIUM_CUTOFF`, `FRAUD_HIGH_CUTOFF` | Advisory score bands; defaults `0.60` and `0.80`. High must be at least Medium. |
| `FIELD_CONFIDENCE_CUTOFF` | Configured field-confidence cutoff, default `0.70`; extraction does not currently use it to validate or route claims. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Groq credentials and model for policy Q&A; both must be configured for generated answers. |

The backend default and `.env.example` set `DASHBOARD_ORIGIN` to `http://localhost:3000`, matching `dashboard/vite.config.js`; the backend adds this origin to the CORS allowlist with credentials enabled.

For a local demonstration account and policy, run `.\.venv\Scripts\python.exe -m backend.seed_dev` once. It creates claimant and investigator accounts and a demo policy if absent; credentials are printed by the script. This is development-only data, not a production account workflow. Normal registration always creates a claimant.

## Authentication, sessions, and roles

Login credentials are **email and password**. A phone number is an optional profile field; there is no phone-number login in the current schema. Passwords are stored as Argon2 hashes.

- The mobile/client flow uses the access token returned by `POST /api/auth/register` or `POST /api/auth/login` as `Authorization: Bearer <access_token>`.
- Investigator/admin dashboard login uses `POST /api/auth/dashboard-login`. It sets the `insureai_session` HttpOnly cookie and returns the user plus a CSRF token, but no token in the response body. Dashboard state-changing requests using the cookie must send `X-CSRF-Token`. `GET /api/auth/csrf` returns a token for an authenticated session.
- When an `Authorization` header is present it takes precedence over the cookie, even if that header is invalid, and cookie CSRF validation is skipped for that request.
- Each session has an absolute JWT expiry set at creation (`JWT_EXPIRE_MINUTES`, 24 hours by default) and an idle timeout (`SESSION_IDLE_MINUTES`, 30 minutes by default). Authenticated activity updates `last_seen_at` at most once per minute; it does not extend the absolute expiry.
- `POST /api/auth/logout` revokes the current session. `POST /api/auth/logout-all` revokes all active sessions for that user. `GET /api/auth/sessions` lists that user's session metadata without tokens or session secrets.

Claimants are scoped to their own policies, claims, documents, notifications, and personal files on the respective routes. Investigator/admin routes are called out below. The dashboard login itself permits investigator and admin roles. Claimant-facing explanations and timelines are sanitized: fraud assessments and photo-match audit events are omitted, extracted document fields are not returned, and unsafe investigator reasons are suppressed.

## OpenAPI endpoint access table

This lists the routes registered in `backend.main:app` and exposed in OpenAPI. “Authenticated” means a valid Bearer token or session cookie. Claimant ownership is checked for claim resources; staff access follows the role requirements shown.

| Method | Path | Access and behavior |
| --- | --- | --- |
| `GET` | `/` | Public service name and docs link. |
| `GET` | `/api/health` | Public readiness flags for model files. |
| `POST` | `/api/auth/register` | Public; creates a claimant and session. |
| `POST` | `/api/auth/login` | Public email/password login; returns a Bearer token. |
| `POST` | `/api/auth/dashboard-login` | Public login form; investigator/admin only; sets HttpOnly cookie and returns CSRF token. |
| `POST` | `/api/auth/logout` | Authenticated; revokes current session and clears cookie. |
| `POST` | `/api/auth/logout-all` | Authenticated; revokes all sessions for current user and clears cookie. |
| `GET` | `/api/auth/sessions` | Authenticated; current user's sessions only. |
| `GET` | `/api/auth/csrf` | Authenticated; returns current session's CSRF token. |
| `GET` | `/api/auth/me` | Authenticated; current account. |
| `PATCH` | `/api/auth/me` | Authenticated; updates allowed profile fields. |
| `GET` | `/api/policies` | Authenticated; returns current user's policies. |
| `POST` | `/api/policies` | Authenticated; creates a policy for current user; new/null schedule keys default to `irda-motor-tariff`. |
| `GET` | `/api/policies/{policy_id}` | Authenticated; claimant must own the policy; staff may read by ID. |
| `POST` | `/api/claims` | Authenticated; a claimant must own the selected policy. Claimants with an active claim receive `409`. The handler does not explicitly block staff roles from creating claims. |
| `GET` | `/api/claims` | Authenticated; claimants see their claims, staff see all claims. |
| `GET` | `/api/claims/{claim_id}` | Authenticated; claimant owner-scoped; staff may read any claim. |
| `PATCH` | `/api/claims/{claim_id}` | Owning claimant only; edits only the nonblank incident description (up to 2,000 characters) while status is `Documents requested`. |
| `POST` | `/api/claims/{claim_id}/resubmit` | Owning claimant only; only in `Documents requested`; returns claim to `Under review` and records additions in the audit log. |
| `POST` | `/api/claims/{claim_id}/submit` | Authenticated; claimant owner-scoped; creates the saved recommendation once, then returns it on repeat calls. The handler does not explicitly restrict non-claimant roles. |
| `POST` | `/api/claims/{claim_id}/documents` | Authenticated and claim-scoped; accepts a `doc_type` and file during first submission before a recommendation or while documents are requested. |
| `POST` | `/api/claims/{claim_id}/photos` | Same access/status rules as claim document upload; photo analysis and findings are stored. |
| `GET` | `/api/claims/{claim_id}/documents/{document_id}/file` | Authenticated and claim-scoped; streams the private file. |
| `GET` | `/api/claims/{claim_id}/documents/{document_id}/heatmap` | Investigator/admin only; stored photo for the claim only; private, no-store response. |
| `GET` | `/api/claims/{claim_id}/explanation` | Authenticated and claim-scoped; sanitized claimant explanation, or investigator evidence and extraction details. |
| `GET` | `/api/claims/{claim_id}/timeline` | Authenticated and claim-scoped; sanitized claimant timeline, or investigator timeline with summaries. |
| `GET` | `/api/review/summary` | Investigator only; claim/status and scored risk aggregates. |
| `GET` | `/api/review/queue` | Investigator/admin; active review claims and staff-only score metadata. |
| `GET` | `/api/review/{claim_id}/decision` | Investigator/admin; saved recommendation and protected review metadata. |
| `GET` | `/api/review/{claim_id}/expected-amount` | Investigator/admin; saved expected-amount snapshot. |
| `POST` | `/api/review/{claim_id}/expected-amount` | Investigator/admin; calculate and save snapshot before a final decision. |
| `POST` | `/api/review/{claim_id}/decision` | Investigator/admin; approve, reject, or request documents; final/second decisions receive `409`. |
| `GET` | `/api/review/{claim_id}/model-explanation` | Investigator/admin only; fraud-model explanation; unavailable model explanation returns `503`. |
| `GET` | `/api/location/nearest-police?lat=…&lon=…` | Authenticated; returns up to three nearby OpenStreetMap results, or an unavailable message. |
| `GET` | `/api/notifications` | Authenticated; current user's notifications only. |
| `POST` | `/api/notifications/{notification_id}/read` | Authenticated; marks current user's notification read. |
| `GET` | `/api/reports/summary` | Admin only; total claims by status. |
| `POST` | `/api/assistant/ask` | Authenticated policy Q&A; returns answer and citations/source passages. |
| `GET` | `/api/user-documents` | Authenticated; current user's personal documents only. |
| `POST` | `/api/user-documents` | Authenticated; stores a JPEG/PNG personal document for current user. |
| `GET` | `/api/user-documents/{document_id}/file` | Authenticated; owner only; streams private file. |
| `DELETE` | `/api/user-documents/{document_id}` | Authenticated; owner only; removes the database row and private file. |
| `POST` | `/api/vision/analyse` | Public compatibility endpoint; multipart image, calibrated findings and legacy response fields. |
| `POST` | `/api/fraud/score` | Investigator/admin compatibility endpoint; reads a stored assessment by `claim_id`; it does not accept arbitrary model features. |
| `POST` | `/api/rag/ask` | Authenticated compatibility endpoint for policy Q&A. |
| `POST` | `/api/claims/submit` | Authenticated claimant only; legacy query parameters; supplied policy number must belong to current user. Creates a claim with amount zero and does not upload photos. |

`GET /api/policies/source/{filename}` is also registered, but deliberately has `include_in_schema=False`, so it is not an OpenAPI route. It serves public policy PDFs from the fixed `POLICY_PDF_FILES` allowlist without authentication; it does not serve private uploads.

## Claim lifecycle and decisions

A claimant may have one active claim across all their policies. Any status other than `Approved` or `Rejected` is active. A new claim is refused with `409` and the existing claim number until that claim reaches a final status. Existing claims remain viewable.

When an investigator requests documents, the claimant may update only `incident_description`, add documents/photos, and resubmit. Uploads are otherwise limited to the initial `Submitted` period before a recommendation exists. Resubmission moves status to `Under review` and records the description change and added document/photo IDs in `audit_log`; file contents are not put into that event. Newly added photos are checked for perceptual-hash matches, which are recorded for investigators and hidden from claimant timelines. Other statuses reject editing/uploads. `Approved` and `Rejected` are final. A second decision, including a concurrent second attempt, returns `409`.

Only investigator/admin users can decide through the review route. A rejection needs a written reason; an override of a mapped recommendation (`proceed` or `request_documents`) needs a reason; and an approval needs a reason if the amount differs from the claimed amount or an adjustment is applied. Reasons containing fraud/risk/duplicate/suspicious terms are refused because the reason is claimant-visible. The investigator must save the AI recommendation before deciding.

Approval amounts are validated server-side using `Decimal` arithmetic. With a saved expected-amount snapshot, calculation starts at that snapshot's post-depreciation/post-deductible expected amount, caps it at sum insured, applies the investigator adjustment, then caps the result again at sum insured and floors it at zero. Without a usable snapshot, the breakdown explicitly says `No depreciation applied: save an expected amount snapshot first`; the base is reviewed source amount minus the compulsory deductible (floor zero), followed by the same cap/adjustment/cap order. The selected source must be this claim's invoice or repair estimate. The investigator must enter an amount equal to the calculated figure. The claimant sees the stored approval breakdown after a decision.

The recommendation engine is separate from the amount calculation. It considers the stored fraud/duplicate assessment, required documents, damage finding review flags, and coverage uncertainty. It can recommend `human_review`, `request_documents`, or `proceed`; the `/submit` path can auto-approve only when the saved route is `proceed`, risk is Low, no duplicate is flagged, and at least one finding exists with all findings confirmed and not needing review. It does not auto-reject. Current decision rules also explicitly flag document extraction, cross-document comparison, and policy coverage as uncertain, so a clean automatic approval is generally prevented by those checks.

## OCR and document handling

Claim documents are kept under `UPLOAD_DIR` and are not mounted as public static files. Claim upload types are `claim_form`, `fir`, `rc`, `repair_estimate`, `invoice`, and `photo`; user profile documents accept JPEG/PNG. Claim uploads have a 20 MB limit.

For non-photo claim documents, the backend calls the read-only extraction wrapper. The OCR module first reads native PDF text; sparse PDFs trigger a PyMuPDF image-text attempt. It also attempts supported image files, although the backend wrapper clears image fields when no text is returned. Regexes parse a limited set of fields by document type. Photos use the vision pipeline instead. The current API exposes normalized extracted fields only to investigators; claimant views say the document was received without exposing extracted fields. The review response labels contents as not verified.

The extraction “confidence” is a heuristic for text extraction (for example, native PDF text over a length threshold gets `0.95`); it is **not a measured accuracy rate** for extracted fields or proof that document contents are correct. OCR/regex parsing does not independently validate an extracted value against an insurer or government record. The configured `FIELD_CONFIDENCE_CUTOFF` is not currently used by this code path.

## Policy Q&A (RAG)

`POST /api/assistant/ask` and the compatibility `POST /api/rag/ask` retrieve policy passages and ask Groq to answer using those passages. The RAG index is loaded lazily. Both files must exist:

- `data/rag/processed/chunks.jsonl` — chunk text with source/page/section metadata, produced by the corpus inspection and chunking workflow (`ml/02_rag_model/01_corpus_inspection.ipynb` and `02_chunking.ipynb`) from `data/rag/raw/`.
- `data/rag/processed/rag_retriever.joblib` — hybrid retrieval index built from the chunks.

After updating the corpus or chunks, rebuild both artifacts. The chunking notebook writes `chunks.jsonl`; then the `RAGRetriever` API in `ml/02_rag_model/rag_service.py` rebuilds and saves the joblib file. From the repository root, after regenerating chunks:

```powershell
.\.venv\Scripts\python.exe -c "import sys; sys.path.insert(0, 'ml/02_rag_model'); from rag_service import RAGRetriever; RAGRetriever.build('data/rag/processed/chunks.jsonl').save('data/rag/processed/rag_retriever.joblib')"
```

The retriever combines BM25/metadata and TF-IDF signals. Groq generates the answer when `GROQ_API_KEY` and `GROQ_MODEL` are set. The prompt requests `[Source N]` citations; the response's `sources` array contains insurer, filename, page range, and the retrieved passage. Missing index or Groq configuration/failure returns a safe unavailable message. Claim coverage assessment is still a separate stub that returns `uncertain`; the Q&A response does not decide claim coverage.

## Fraud assessment and model explanations

The saved ensemble in `ml/03_fraud_model/final_fraud_outputs/final_fraud_scorer.joblib` is an advisory proxy. Its score is an average of model percentile ranks against its training reference scores, **not a probability of fraud**. Medium/High thresholds are configurable; high is marked priority. The model explanation route is investigator/admin only. Claimant response helpers suppress fraud scores, risk labels, duplicate results, and explanation wording.

The feature builder supplies 29 model columns, but many are unavailable in claim records. It derives some incident/claim calendar values and elapsed-day bands; it does not infer unsupported personal, vehicle, or claim-history values. It also leaves deductible missing because the claim's rupee value is not mapped to the model's training scale. Explanations exclude unprovided source inputs from driver lists. The count shown by the model explanation is calculated from the provided inputs for that claim; it is not a fixed count.

The fraud explanation uses TreeSHAP for each saved model, checks per-model additivity in that model's raw output space, and marks contributions approximate or unavailable when the check fails. Because final scoring averages percentiles from different models, their raw SHAP values cannot be added as though they were contributions to the final percentile score. The optional one-input scenarios rescore the ensemble and are hypothetical, non-causal comparisons. Explanations are informational and never decide or route a claim.

## Expected amount, approval amount, and depreciation schedule

Expected-amount calculations use `Decimal` for money arithmetic and save a breakdown snapshot. Investigators enter metal, rubber/plastic, glass, fibreglass, and labour values from the chosen invoice or repair estimate; the selected file is not itself automatically reconciled to every entered line. Vehicle age is calculated from the registration year, with January 1 assumed because only the year is collected. The same fractional age is used for display and rate-band selection; each lower bound is inclusive and each upper bound is exclusive. Category parts are depreciated by the selected age-band rate; labour is added without depreciation. Compulsory and applicable voluntary deductibles are subtracted, the amount is floored at zero, and expected amount is capped by sum insured. Zero-depreciation waives scheduled part depreciation and is stated in each line.

New and null-key policies use `irda-motor-tariff`. The seeded rows are:

| Category | Vehicle age band (lower inclusive, upper exclusive) | Rate |
| --- | --- | ---: |
| Metal | under 0.5 years | 0% |
| Metal | 0.5 to under 1 year | 5% |
| Metal | 1 to under 2 years | 10% |
| Metal | 2 to under 3 years | 15% |
| Metal | 3 to under 4 years | 25% |
| Metal | 4 to under 5 years | 35% |
| Metal | 5 to under 10 years | 40% |
| Metal | 10 years and older | 50% |
| Rubber/plastic | all configured ages | 50% |
| Glass | all configured ages | 0% |
| Fibreglass | all configured ages | 30% |

Every tariff row has `verified=false` and the source note `IRDAI motor tariff depreciation schedule; pending verification against insurer policy wording`. The dashboard/claimant wording marks these rates as **Pending verification** and says they are not verified against the policy wording. This is an illustrative configured schedule, not confirmation of an insurer's terms. The older `unverified-default` schedule remains in the table for compatibility but is not the default. If a policy key is null or has no rate rows, expected-amount resolution falls back to the default tariff schedule and marks that fallback in the breakdown.

## Explainability (XAI)

“XAI” here refers to the model-level and evidence-level explanation features, not every deterministic rule:

- **Damage model:** on-demand 8×8 occlusion sensitivity. Each neutral-grey patch is sent through the existing detector wrapper; the map records the decrease in the best detection confidence, is normalized, and is cached privately. The investigator-only dashboard heatmap caption explains that it shows what covering a region did to model confidence, not proof that damage is present.
- **Fraud model:** investigator/admin-only per-model TreeSHAP explanation, with exact/approximate/unavailable status and one-input ensemble rescoring scenarios as described above.
- **Claim evidence checklist:** stored document, finding, duplicate-check, and coverage values are turned into fixed sentences. “What would change this?” reruns the existing decision engine with selected missing evidence/finding states changed in memory; it does not update database rows.
- **Transparent rules, not XAI:** the claim decision engine, approval/expected-amount formulas, and policy quiz point calculations are deterministic rules. They should be explained as rules/calculations rather than presented as model explainability.

## Privacy, audit, migrations, and backups

- Claim and personal-document files are stored under the private upload root. Routes resolve files under that root and stream them only after authentication and ownership/role checks; uploads are not served from a public static directory.
- Claimants see only their own claim/policy/profile documents and notifications. Claimant explanation/timeline responses omit fraud assessment and photo-duplicate wording, hide extracted document fields and suppress unsafe decision reasons. The fraud explanation and heatmap routes require investigator/admin access.
- `audit_log` stores claim workflow actions with actor and structured details (recommendations, decisions, resubmissions, and photo-match outcomes). Claimant timeline formatting removes raw details and sensitive event types. `sessions` and `auth_events` store session state and login/logout/revocation events.
- `logs/security.log` is JSON Lines with UTC timestamp, level, event, user/session/claim IDs, and IP. It rotates at 1 MiB and keeps five backups. Its formatter omits credentials, tokens, personal details, filenames, extracted text, and model feature values.
- There is no Alembic migration history. `backend.main` runs `Base.metadata.create_all()` and conditional/idempotent schema helpers at startup for upload metadata, phone, session/auth-event tables, approval snapshots, expected-amount columns, and depreciation rates. Some older database changes run automatically as the app starts.
- Back up the database **before starting the app against an existing database**, because startup can modify its schema. The repository has no backup API or automatic backup job. For the default SQLite database, stop the backend and copy `backend/insureai.db` to a separate protected location; verify the copy can be read before relying on it. Use the database provider's backup method for other SQLAlchemy databases. Do not store database backups in public/static or source-control locations.

## Tests

Run the backend tests from the repository root with the project's Python environment:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

The tests use an in-memory SQLite database and mock the saved fraud scorer by default. They cover API/auth/session behavior, claimant privacy, claim lifecycle and 409 conflicts, amount calculations, idempotent schema changes, OCR parsing/visibility, RAG fallback/source shape, explanation formatting, heatmap access/cache behavior, and audit logging. This suite does not prove production credentials, live Groq availability, insurer wording, model accuracy, or deployment security settings.

## Known limitations

- Document extraction and regex matching do not verify document contents. Cross-document inconsistency checking is not connected.
- Policy wording retrieval for claim coverage is not connected to the decision path; coverage remains uncertain. RAG Q&A is a separate assistant feature.
- The fraud signal is a dataset/product-mismatched advisory proxy with missing inputs; it is not a probability, an accusation, or a claim decision.
- The depreciation schedule is explicitly pending verification against each policy's wording.
- The damage detector and heatmap are model outputs, not proof that a part is damaged. Heatmap sensitivity can reflect detector confidence changes and may not align with human judgments.
- The location helper depends on the public Overpass/OpenStreetMap service and can return an unavailable result.
- No automatic database backup/restore workflow is implemented in this backend.

## Claims not verified from the repository

- The provided fraud-model input count varies by claim and is read from the fraud explanation response; it is not a fixed count. The model explanation caption reports that count against the 29 model inputs.
- Python 3.11 is the requested setup version, but the repository has no `requires-python` declaration that makes it a code-enforced minimum or exclusive version.
- “Phone Bearer login” is not a supported description of the credential. Bearer tokens are supported for the mobile client, but the login schema requires email and password; phone is optional profile data.
- That the configured rates match current IRDAI rules or any particular insurer's policy wording is not verified by the implementation. The rate rows themselves say pending verification.
- OCR being limited to digital PDFs is not supported by the implementation: scanned PDFs and image files are also attempted. Extraction confidence values do not establish recognition accuracy.
- Training provenance such as “trained on US data” is stated by the model-explanation caption, but the source code and saved artifact do not independently verify that provenance.
- Production CORS, HTTPS, secret management, database durability, backup integrity, and live Groq access depend on deployment settings and were not verified from source code.
