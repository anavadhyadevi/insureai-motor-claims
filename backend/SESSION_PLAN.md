# Session and cookie management plan

Approved and implemented. The live SQLite database was backed up and the backup verified before the additive session tables were initialized. The full backend suite passes (46 tests).

## Current behavior

- **Logout:** There is no backend logout endpoint. Mobile `logout()` only clears React auth state and deletes `insureai_access_token` from Expo SecureStore. The dashboard's `logout()` only removes its two `sessionStorage` entries and clears React state; it does not contact the server.
- **Dashboard token storage:** `dashboard/src/App.jsx` stores the JWT in browser `sessionStorage` under `insureai-investigator-token`; the user JSON is stored under `insureai-investigator-user`. `dashboard/src/api.js` sends the JWT as a Bearer header.
- **JWT lifetime:** `backend/config.py` sets `jwt_expire_minutes` to `60 * 24` (24 hours) by default. `backend/security.py:create_token` encodes `exp` from this setting.
- **State-changing routes in the `backend.main:app` application:** `POST /api/auth/register`, `POST /api/auth/login`, `PATCH /api/auth/me`, `POST /api/claims`, `POST /api/claims/{claim_id}/submit`, `POST /api/policies`, `POST /api/claims/{claim_id}/documents`, `POST /api/claims/{claim_id}/photos`, `POST /api/review/{claim_id}/decision`, `POST /api/notifications/{notification_id}/read`, `POST /api/assistant/ask`, `POST /api/user-documents`, `DELETE /api/user-documents/{document_id}`, `POST /api/auth/logout` (planned), and `POST /api/auth/logout-all` (planned). The dashboard currently makes state-changing calls for login and investigator decision. `backend/api.py` and `backend/vision_service.py` also declare legacy/standalone mutation routes, but they are not included by `backend.main:app`; I will preserve their present application wiring.
- Existing authorization dependencies and ownership/role checks are in `backend/security.py` and the routers. They must remain in force.

## Proposed changes

1. **Database and migration:** Add a `Session` model/table with `id`, `user_id`, `created_at`, `last_seen_at`, `expires_at`, `revoked_at`, and `user_agent`, plus indexes/foreign key. Add a configurable idle timeout defaulting to 30 minutes. Before any migration against an existing database, make and verify a database backup; document the backup path and outcome before applying it. The project currently runs `create_all` plus additive SQLite column helpers during startup, so implement a safe additive session-table migration compatible with that startup path and existing PostgreSQL/SQLite configuration. Existing tokens without a session id will fail with a controlled 401.
2. **Authentication:** Login creates a server-side session and signs its id into the JWT. Authenticated requests accept either the existing Bearer token or the dashboard cookie, validate token and session status/absolute and idle expiry, and update `last_seen_at`. Preserve existing `current_user` consumers and all role/ownership gates. Define deterministic precedence if a request sends both credentials.
3. **Auth endpoints and audit:** Add `POST /api/auth/logout` to revoke only the caller's current session, `POST /api/auth/logout-all` to revoke all active sessions for the caller, and `GET /api/auth/sessions` scoped to the caller. Login, logout, and forced revocation create audit entries containing only action, actor/user id, and session identifier as appropriate—never tokens, credentials, email, name, or other personal details. The existing claim audit table requires `claim_id`; plan an additive authentication audit representation or a safe extension that supports account events without fabricating a claim association.
4. **Dashboard cookie and CSRF:** On dashboard login, return/set the JWT in an HttpOnly cookie with configurable SameSite and Secure attributes (Secure off for local HTTP and on in production); do not expose or persist the JWT in dashboard JavaScript storage. Send credentials on dashboard API calls. Protect cookie-authenticated state-changing requests with a CSRF token/header check, including logout, while preserving Bearer mobile calls. Reject invalid/missing CSRF credentials clearly.
5. **CORS:** Keep an explicit origin allowlist. Configure credentialed CORS for the dashboard origin only; do not use wildcard origins. Keep mobile's Bearer flow working for its configured origins.
6. **Mobile:** Add the logout endpoint call before deleting the SecureStore token. Handle a 401 caused by revoked, idle-expired, or legacy session-less tokens by clearing local session and returning to login with a clear session-expired/revoked message. Preserve Authorization Bearer headers.
7. **Files expected to change:**
   - `backend/config.py` — idle timeout, cookie security/SameSite, dashboard CORS origin and session settings.
   - `backend/models.py` — session and account-auth audit representation.
   - `backend/database.py` and `backend/main.py` — safe session-table migration/initialization after a verified backup.
   - `backend/security.py` — session issuance and active-session validation for cookie and Bearer auth.
   - `backend/routers/auth.py` — login cookie behavior, logout/logout-all/session listing, revocation auditing.
   - `backend/services/audit.py` (or a focused auth-audit service) — privacy-minimal auth events.
   - `backend/main.py` — CSRF enforcement/middleware and credentialed explicit-origin CORS configuration.
   - `dashboard/src/api.js`, `dashboard/src/App.jsx`, and dashboard API consumers as needed — cookie credentials, CSRF header acquisition/use, and server-backed logout without token storage.
   - `mobile/src/data/apiClient.js`, `mobile/src/data/authStore.js`, and `mobile/src/navigation/AppNavigator.js` (or relevant message surface) — logout request and clear session-expiry message.
   - `backend/tests/test_sessions.py` (new) and narrowly adjusted existing auth/dashboard-facing tests — requested coverage.
   - `backend/README.md` and `.env.example` — configuration, cookie/CORS behavior, migration backup procedure, and endpoint documentation.

## Verification after approval

- Logout revokes a session and the old token receives 401.
- Idle timeout is enforced; a revoked session receives 401.
- A claimant can list only their own sessions.
- Cookie-authenticated state-changing dashboard request without valid CSRF proof is rejected.
- Existing Bearer authenticated flow succeeds with a valid active session.
- Pre-change JWTs without session ids fail cleanly with 401.
- Preserve investigator role checks, claimant ownership checks, and all existing endpoint gates.

No lint or TypeScript checks will be run. No packages will be installed. No files under `ml/` or visual design files will be changed.
