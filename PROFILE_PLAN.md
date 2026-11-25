# Profile Tab Implementation Plan

## Scope

Make Personal Details, Documents, and Payment Methods reflect real, authenticated user data. Preserve the current visual style and use the shared `Fonts` theme values. Keep all existing authentication checks; every new read or write remains tied to `current_user`. No changes to `ml/`, navigation, or dependencies are planned for the initial implementation.

## 1. Personal details

### Current state

- `GET /api/auth/me` already returns the logged-in user, but its `UserOut` schema contains only `user_id`, `name`, `email`, and `role`.
- The `users` table has no phone column and the API has no profile update endpoint.
- The registration screen collects a phone number, but `authStore.register` currently sends only name, email, and password.
- `PersonalDetailsScreen` edits local component state only and includes placeholder address and identity values that are not stored by the backend.

### Proposed behavior and backend changes

- Add optional `phone` to `User` and to the existing user response schema. Keep it nullable for existing accounts.
- Add an authenticated `PATCH /api/auth/me` endpoint that accepts only name, email, and phone. It must use the existing `current_user` dependency, validate name/email/phone, preserve unique-email behavior, and never accept or return password fields.
- Persist the phone already collected during registration by adding an optional phone field to the registration input and passing it through `RegisterScreen` and `authStore.register`.
- `GET /api/auth/me` remains the source of truth. Add a profile update action to `authStore` that calls the update endpoint and replaces its current user state with the response. This lets the existing Profile tab summary refresh after edits without changing token/session handling.
- Make `PersonalDetailsScreen` load the context values, edit and save name/email/phone, and show only fields the backend supports. Remove the fabricated address, city, pincode, PAN, Aadhaar, and licence values instead of implying they were saved.

### Existing SQLite database requirement

`Base.metadata.create_all()` creates missing tables but does **not** add columns to an existing SQLite table. Add an idempotent `ensure_user_phone_column()` migration alongside the existing database compatibility helper. It should inspect `users` and run `ALTER TABLE users ADD COLUMN phone VARCHAR(30)` only when the column is missing. Existing accounts will receive `NULL` and can fill it in from Personal Details. The migration runs at backend startup; the deployed database should be backed up before the first startup with this change.

## 2. User documents

### Proposed data and endpoints

Add a `UserDocument` model mapped to `user_documents` with:

- `user_document_id` primary key
- `user_id` owner foreign key and index
- `label` (a small allowlist such as Driving licence, Vehicle RC, Identity document, and Other)
- `file_path`, `original_filename`, and `content_type`
- `uploaded_at` UTC timestamp

The new table will be created automatically by the existing `Base.metadata.create_all()` call when the backend starts. Unlike the phone column, no existing table needs alteration.

Add authenticated endpoints under `/api/user-documents`:

- `GET /api/user-documents` — list the current user’s document metadata.
- `POST /api/user-documents` — upload a file and label it.
- `GET /api/user-documents/{document_id}/file` — return the file only when it belongs to the current user.
- `DELETE /api/user-documents/{document_id}` — remove only the current user’s record and private file.

Store files under a dedicated `user_documents` subdirectory inside the configured private upload directory, using generated filenames. Reuse the claim upload limits: reject empty files and files over 20 MB. For this first version, accept validated JPEG/PNG document photos only, matching the camera/gallery flow and avoiding a new PDF viewer dependency. Check actual image content with Pillow as well as the declared type. Opening a document will fetch its bytes with the app’s existing Authorization header and display the returned image in an in-app preview. Do not construct unauthenticated file URLs or expose private filesystem paths.

### Mobile behavior

Replace the static rows in `DocumentsScreen` with real list state and upload actions using the already installed `expo-image-picker` (camera and gallery). Ask for a label before upload; show each saved label and upload date; tap a row to open its image preview; offer delete with a confirmation step. Keep loading, empty, validation, and API error states in the current screen style.

## 3. Payment methods

Use a clear **Coming soon** state in `PaymentMethodsScreen`. Remove the example UPI ID, mock debit card, and nonfunctional add-method rows. Do not save UPI IDs, card numbers, CVV, or bank details. There is no payment processor or tokenization integration in this app, and even a UPI ID is a payment identifier; collecting it now would create sensitive data without a real payment feature. This first version needs no payment table or endpoint.

## Files planned

### Backend

- `backend/models.py` — optional `User.phone`; add `UserDocument` and its owner relationship.
- `backend/schemas.py` — profile update and document response schemas; optional phone in registration/user output.
- `backend/routers/auth.py` — authenticated profile update using `current_user`; preserve existing login/register security.
- `backend/database.py` — idempotent phone-column migration helper.
- `backend/services/storage.py` — isolated private user-document save/resolve/delete helpers using the 20 MB and non-empty checks without changing claim upload behavior.
- `backend/routers/user_documents.py` — list, upload, owner-only file response, and owner-only delete.
- `backend/main.py` — call the phone migration and register the new document router. `create_all()` will create `user_documents` automatically.
- `backend/tests/test_profile.py` — authenticated profile reads/updates, validation, duplicate email, unauthenticated access, and existing-account phone behavior.
- `backend/tests/test_user_documents.py` — isolated storage, type/empty/size rejection, owner-only list/file/delete, private path checks, and file cleanup.
- `backend/tests/test_database.py` — verify the phone migration against a legacy SQLite `users` table and that it is safe to run twice; verify new-table creation.

### Mobile

- `mobile/src/data/apiClient.js` — authenticated profile update and user-document list/upload/file/delete helpers.
- `mobile/src/data/authStore.js` — pass the registration phone and expose a profile update action that refreshes the logged-in user state; do not change token handling.
- `mobile/src/screens/RegisterScreen.js` — pass the phone already collected by the form.
- `mobile/src/screens/PersonalDetailsScreen.js` — replace local-only editing and unsupported placeholder fields with backend-backed name/email/phone.
- `mobile/src/screens/DocumentsScreen.js` — replace hardcoded documents with upload/list/preview/delete flows.
- `mobile/src/screens/PaymentMethodsScreen.js` — replace mock payment entries with Coming soon.

`ProfileScreen.js` already reads the user from `authStore`; it should reflect saved name/email after the store update and is not expected to need changes. `AppNavigator.js` already registers all three destination screens, so no navigation changes are needed.

## Compatibility risks and checks

- Existing SQLite databases need the explicit phone-column migration; `create_all()` alone is insufficient. Existing rows stay valid with `phone = NULL`.
- Registration and user responses gain an optional phone field. Existing mobile consumers ignore unknown fields; tests should lock down that existing name/email/token behavior remains unchanged.
- Profile email changes can collide with the unique email index. Return a clear conflict response and keep the old email intact.
- User-document upload must not alter claim-document ownership or claim analysis. Keep the new model, storage names, and routes separate from `ClaimDocument` and its claim-scoped endpoints.
- Validate ownership on every document endpoint, including file reads and deletion, and verify resolved paths remain inside private storage.
- Existing document-picker PDFs will not be accepted in this image-only first version. If PDF upload/preview is required, scope a separate viewer/dependency decision before implementation.
- Camera/gallery permissions may be denied; the screen must offer a clear recovery message and still allow already uploaded documents to be listed/opened/deleted.
- Payment Methods will no longer show illustrative saved methods. This is intentional because those values are mock data, not account payment records.
- Keep existing theme colors, spacing, and `Fonts` typography; do not alter navigation or authentication rules.

## Test plan after approval

- Run focused backend pytest coverage for profile endpoints, document ownership and validation, and the SQLite migration.
- Exercise the mobile flow with two claimant accounts: edit profile and confirm the Profile tab refreshes; upload through camera and gallery; reopen and delete; confirm the second account cannot list, open, or delete the first account’s files.
- Verify empty/over-limit/unsupported uploads fail cleanly, and verify Payment Methods shows only the Coming soon state.
- No tests or implementation changes have been run as part of writing this plan.
