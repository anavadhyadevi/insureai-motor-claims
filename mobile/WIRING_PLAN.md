# InsureAI mobile to backend wiring plan

## Goal and constraints

Connect the current Expo Go app to the secured backend at `http://192.168.1.3:8000`, preserving the existing visual design: no changes to existing colours, typography, spacing, component styling, or screen layout. Keep the existing React Navigation structure. New policy/claim detail flows will reuse the existing theme values and screen patterns. Do not modify `backend/` or `ml/`.

The mobile app is Expo SDK 58. Before implementation, check the SDK 58 versioned Expo documentation for SecureStore, Location, and DocumentPicker, and use `npx expo install` to select compatible packages.

## Screen and module map

| Screen/module | Current state | Planned behavior and backend calls |
| --- | --- | --- |
| `src/data/apiClient.js` | Hard-coded localhost, no auth header, JSON-only response handling | Use `EXPO_PUBLIC_API_URL` with one `.env` value. Add typed-by-convention wrappers for auth, policies, claims, uploads, explanation, timeline, and notifications. Attach `Authorization: Bearer <token>` to every authenticated call. Preserve multipart boundaries for file uploads. On HTTP 401, clear auth state and route to Login. Keep login/register calls unauthenticated as required by the API. |
| `src/data/authStore.js` / `AppNavigator.js` | Mock-account state; Welcome is always initial route | Replace mock identity with API user/token state. Restore token from SecureStore, validate with `GET /api/auth/me`, and load owned policies with `GET /api/policies`. Login calls `POST /api/auth/login`; registration calls `POST /api/auth/register`; logout deletes the token and returns to the existing Welcome/Login flow. On unauthorized expiry, show Login. Keep the current navigation and component styling. |
| `LoginScreen.js` | Form plus mock quick-sign-in accounts | Keep the manual form's visual design and connect it to login. Mock quick-sign-in cannot authenticate against the backend; remove its mock-account behavior and avoid shipping hard-coded credentials. Preserve the existing form's labels, theme, and spacing; do not change visual styling. |
| `RegisterScreen.js` | Adds a local mock account without calling the API | Connect name, email, password to `POST /api/auth/register`, retain password confirmation/terms validation, and handle backend errors in the existing error presentation. Phone remains local only because the backend registration schema does not accept it. |
| Policy selection / new `AddPolicyScreen` | `ChoosePolicyScreen` writes local mock records; backend needs an owned policy | On entering claim filing, use the policies already loaded from `GET /api/policies`. If none exist, guide to a new themed Add Policy form. If any exist, let the claimant select one; allow adding another using insurer, policy number, vehicle number, sum insured, deductible, valid-from, and valid-to. Submit with `POST /api/policies`, refresh the owned list, and use `policy_id` for claim creation. Preserve existing presentation styles. |
| `FileClaimScreen.js` | Collects claim fields/photos, then calls unauthed legacy claim and fraud APIs; does not send photos or documents. The existing form has **no claimed-amount field**. | Submit `POST /api/claims` with `policy_id`, ISO incident date, description, latitude/longitude, and `claimed_amount: 0`. This zero amount is a documented limitation until the form gains an amount input. Get foreground GPS location with Expo Location; if permission or GPS fails, still allow filing with null coordinates and communicate the omission using existing error/message styles. Upload every selected photo via multipart `POST /api/claims/{id}/photos`; upload each selected claim document via multipart `POST /api/claims/{id}/documents` with its `doc_type`. Add document selection for `claim_form`, `fir`, `rc`, `repair_estimate`, and optional `invoice`, using DocumentPicker. Call `POST /api/claims/{id}/submit` only after uploads succeed; show the returned route/reasoning and navigate to claim detail. Do not call `/api/fraud/score` or display a fraud/duplicate result. |
| New `ClaimDetailScreen` | No claim evidence/timeline screen exists | Fetch `GET /api/claims/{id}/explanation`, `GET /api/claims/{id}/timeline`, and `GET /api/notifications` using the authenticated client. Show each finding's part, damage type, severity, confidence, and status label: `Confirmed`, `Possible (sent for review)`, or an appropriate review-needed label for `unknown`. Show the advisory explanation/recommendation and timeline, with no fraud score or duplicate fields. Reuse existing colors, fonts, spacing, and card patterns. |
| `DamageResultScreen.js` | Calls legacy vision endpoint without auth; current view omits calibrated status fields | Keep analysis request authenticated through the shared client. Display each backend finding's part, damage type, severity, confidence, and `damage_status` label. Show the backend explanation/advisory note and avoid presenting default/fallback damage facts as if the backend detected them. Keep the same layout and styling. |
| `NotificationsScreen.js` and `HomeScreen.js` | Use static mock notifications and unread count | Load notifications from `GET /api/notifications`; mark an item read with `POST /api/notifications/{notification_id}/read`. Derive the home badge from authenticated server notifications. Preserve existing notification card designs and styles. |
| `DocumentsScreen.js` | Shows static mock vehicle/insurance/identity document statuses | The backend has no user-wide document-list endpoint, so this screen cannot truthfully show per-claim uploaded files without a backend change. Keep its current informational layout/data separate from claim filing. Select and upload claim documents in the FileClaim flow, where each selected `doc_type` and upload result are known. |
| `ProfileScreen.js` | Logout clears only mock context | Keep its existing logout control and appearance; call auth context logout so the SecureStore token is removed and the existing welcome/login navigation is reset. |
| `PoliciesScreen.js`, `PolicyDetailScreen.js`, policy/vehicle context consumers | Read demo mock policy and vehicle records | Feed the existing screens the authenticated `/api/policies` list through the auth/data context. Map only backend fields that exist. Do not fabricate premium, add-ons, NCB, or other fields absent from the backend; use display-safe empty values where the current design expects those fields. Keep the current Explore/catalog content separate from the user's owned policy records. |
| Investigator workflow | No investigator screen or investigator navigation entry exists | Do not add an investigator UI. Report that review queue/decision actions remain available through API/docs only. |

| Nearest police station | No mobile screen currently asks for or displays a nearest police station | Skip `GET /api/location/nearest-police`; the claim form will send GPS coordinates to claim creation only. |

## API call sequence for filing a claim

1. Ensure the current user has a policy. List with `GET /api/policies`; create if needed with `POST /api/policies`.
2. Capture the incident date/details and request current coordinates with Expo Location.
3. Create the claim with `POST /api/claims` using the selected `policy_id`, incident fields, and coordinates.
4. Upload all selected images to `POST /api/claims/{claim_id}/photos` (multipart field `file`), then upload each selected document to `POST /api/claims/{claim_id}/documents` (multipart fields `doc_type` and `file`). Keep all requests authenticated.
5. Submit with `POST /api/claims/{claim_id}/submit`; then load explanation and timeline, and refresh notifications. Keep the resulting claim ID for the detail view.

If an upload fails after claim creation, keep the claim ID and report the upload failure so the user can retry; do not silently mark the claim submitted. Backend-required document types are claim form, FIR, RC, repair estimate, and at least one photo; missing items produce a `request_documents` recommendation.

## Known form limitation

The current claim form has no claimed-amount input. As requested, send `claimed_amount: 0`; this can make duplicate matching less discriminating until the UI adds an amount field.

## Environment and dependency changes

- Add `mobile/.env.example` and `mobile/.env` configuration with `EXPO_PUBLIC_API_URL=http://192.168.1.3:8000`. `.env` must remain untracked; verify the existing ignore rules and add only this mobile env ignore entry if needed.
- Add only the Expo Go compatible packages required for the requested features: `expo-secure-store` (JWT persistence), `expo-location` (GPS), and `expo-document-picker` (claim file selection). Install with `npx expo install` after checking SDK 58 docs. `expo-image-picker` is already installed and will continue handling photos.
- Do not add an investigator screen or any fraud-scoring dependency.

## Validation after approval

Implement in small steps. After each step, run the mobile linter and type check as instructed by `mobile/AGENTS.md`. Then test login/register, policy creation/listing, claim creation, photo/document uploads, claim submission, explanation/timeline, and notification read behavior against the running backend using the development seed accounts. Confirm Expo Go can reach `192.168.1.3:8000` over Wi-Fi and that claimants never see a fraud score or duplicate result.

## Implementation verification note

The seeded claimant email `claimant@example.test` receives HTTP 422 at login because the backend email validator rejects the reserved `.test` domain. The backend was left unchanged as requested. Authenticated read calls were instead checked with a separately registered integration account. The physical Expo Go device and the complete claim upload/submit flow still need an on-device run with a valid account and real claim documents.
