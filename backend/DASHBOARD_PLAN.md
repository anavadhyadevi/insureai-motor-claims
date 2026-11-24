# Investigator dashboard plan

## Existing dashboard and branch search

An investigator-labeled web dashboard already exists in `dashboard/` on the checked local and remote branches. Its main files are `dashboard/src/App.jsx`, `dashboard/src/pages/Claims.jsx`, `dashboard/src/pages/ClaimDetail.jsx`, `dashboard/src/pages/Overview.jsx`, `dashboard/src/pages/Analytics.jsx`, and `dashboard/src/data/mockData.js`.

It is currently a static insurer demo, not a working investigator client. The dashboard source makes **no API calls**. Claims, customer and vehicle details, fraud assessments, documents, recommendations, and timelines come from `mockData.js`. Claim detail's Approve, Reject, and Assign Surveyor buttons have no handlers; notes are held only in local component state. The displayed mock fraud/timeline data also includes claims and fraud details which must not be treated as real or exposed to claimant-facing UI.

The dashboard's existing React/Vite layout, sidebar, cards, tables, badges, and styles are suitable to reuse. Replace the insurer selector and analytics/demo content with the authenticated review queue and review workflow; do not use the mock claims as fallback data.

## Contract comparison

The current dashboard has no API calls to compare field-by-field. Relevant backend routes and their actual contracts are:

| Use | API contract | Dashboard work needed |
| --- | --- | --- |
| Sign in | `POST /api/auth/login` takes `{email, password}` and returns `{access_token, token_type, user}`; `user.role` is supplied. | Add login; accept only `user.role === "investigator"` in this UI before storing/using the token. Do not offer registration or elevate roles. Send the returned bearer token on protected calls. A claimant or admin must not enter this investigator UI. Backend role checks remain authoritative. |
| Review queue | `GET /api/review/queue` returns an array of claims with `claim_id`, `status`, `incident_date`, `claimed_amount`, `vehicle_number`, `fraud_score`, `score_percent`, `risk_level`, `priority`, duplicate fields, `model_version`, and `fraud_status`. It is investigator/admin protected. | Render actual queue results and sort `priority: true` first, with remaining claims in a stable order. Handle null/unavailable score as unavailable, not zero. Do not use claimant claim-list routes to obtain review data. |
| Claim record | `GET /api/claims/{claim_id}` returns `ClaimOut` fields including claim/policy IDs, incident details, amount, status, and timestamps. It is authenticated; investigators are not restricted to claimant ownership. | Fetch when opening a claim for incident description and claim metadata absent from the queue. |
| Findings, recommendation, documents | `GET /api/claims/{claim_id}/explanation` returns recommendation, coverage, and findings. Reviewer recommendation includes `route`, `reasoning`, and `evidence`; findings include `part`, `damage_type`, `severity`, `damage_status`, `needs_review`, and `confidence`. **Mismatch:** the endpoint currently adds `documents.received` and `documents.missing` only for claimants, whose recommendation/findings are sanitized. | Use this endpoint for reviewer findings and recommendation. Small backend change needed: also include the received/missing document inventory in investigator responses, retaining claimant sanitization and omitting protected fraud data from claimant responses. Display `damage_status` as Confirmed/Possible. |
| Fraud assessment | The reviewer-only `GET /api/review/{claim_id}/decision` returns recommendation reasoning/evidence and protected `fraud_score`, `score_percent`, `risk_level`, priority, duplicate assessment, and model version. It returns 404 if no recommendation exists yet. | Call for the protected fraud card and reviewer recommendation. Show unavailable when the score is null or the route returns 404; do not fabricate a score. Keep this view behind the investigator login and never put the score in claimant-facing pages, shared components, or claimant responses. |
| Timeline | `GET /api/claims/{claim_id}/timeline` returns chronological audit events to authenticated users; claimant output is sanitized, reviewer output includes event details. Investigators can access claims without ownership restriction. | Fetch and render the chronological event list. Treat reviewer-only details as restricted UI data. |
| Record decision | `POST /api/review/{claim_id}/decision` accepts `{decision: "approve" | "reject" | "request_documents", reason?: string}` and returns decision ID, claim ID, status, and override flag. It is investigator/admin protected. | Wire the three actions to this route, show pending/error/success states, then refresh queue/detail/timeline. Require a non-empty written reason for every rejection in the UI. Backend already enforces this and also requires a reason for an override. |

The reviewer data endpoints accept the investigator bearer token. The `GET /api/claims/{id}/explanation` and `/timeline` routes use `current_user` plus `owned_claim`; that helper allows investigators through and only applies ownership checks to claimants. Do not weaken these or the role checks on `/api/review/*`.

## Smallest implementation plan

1. Reuse the existing `dashboard/` React/Vite app and visual language. Remove static insurer/demo claim data from the investigator workflow, replace the insurer navigation with a Review Queue, and keep the existing shell/card/table styling.
2. Add a small dashboard API helper using a configurable API base URL and a single bearer-token header helper. Add login/logout and session state. Store the token only after checking `user.role === "investigator"`; clear it on logout or 401. Do not add claimant registration or admin access to this UI.
3. Build the queue from `GET /api/review/queue`, with priority claims first and a visible loading, empty, and error state. Make the queue the default signed-in screen.
4. On claim open, load `GET /api/claims/{id}`, `GET /api/claims/{id}/explanation`, `GET /api/review/{id}/decision`, and `GET /api/claims/{id}/timeline`. Show findings with Confirmed/Possible labels; received and missing documents; AI route, reasoning, and evidence; protected fraud score and risk level (including an explicit unavailable state); and the timestamped claim timeline. A missing recommendation should have a clear no-recommendation state; decisions are unavailable until the backend has a recommendation, as enforced by the POST route.
5. Add Approve, Reject, and Request Documents actions posting the exact `decision` values above. Require a written rejection reason in the form and send it as `reason`. Surface server validation errors; after success, refresh relevant reviewer data and return/update the queue status.
6. Minimal backend change: adjust the explanation response to include received/missing document lists for authenticated investigators too, while leaving claimant response sanitization and fraud privacy unchanged. No auth/role changes are needed.
7. CORS: `backend/main.py` already installs `CORSMiddleware` from configured `CORS_ORIGINS`. The dashboard's Vite origin is `http://localhost:3000`, and this workspace's `.env` already includes it. Keep the exact origin in deployment configuration; do not broaden or wildcard allowed origins.

## Scope and safeguards

- Do not touch `ml/`, install packages, weaken authorization/role checks, or expose fraud score/risk to claimant-facing screens or responses.
- Keep the mock dashboard records out of the live review flow; never silently fall back to them on API failure.
- The dashboard only allows the investigator role even though backend review endpoints also allow admins.
- Rejection reason is required by both the UI and existing backend validation. Keep backend checks as the final enforcement.
- Implementation status: the dashboard now uses the authenticated API review workflow; mock pages/data and the insurer selector have been removed. Investigator explanation responses include received/missing document inventory while claimant output remains sanitized. A regression assertion covers both roles. A direct endpoint smoke check passed; the pytest TestClient run stalled during Windows asyncio portal startup in this environment.
