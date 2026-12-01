# Feedback feature plan

Scope: plan only. No implementation is included here. Preserve the current recommendation and decision routing; none of these changes should alter `backend/services/decision.py`, recommendation generation, or automatic routing. Do not weaken authentication or ownership checks. Do not change/install anything under `ml/`.

## 1. AI Chat citations open policy PDFs

### Current flow

`POST /api/assistant/ask` calls `backend/services/rag.py`. The RAG wrapper currently turns chunks into display strings, losing structured filename/page/passage metadata. Raw source documents are in `data/rag/raw`; the checked-in corpus currently has these PDF basenames: `bajaj_package_addons.pdf`, `bajaj_package_3yr_wording.pdf`, `icici_package_wording.pdf`, `icici_package_prospectus.pdf`, `icici_bundled_prospectus.pdf`, `sbi_package_wording.pdf`, and `sbi_package_cis.pdf`. Keep the supplementary FAQ Markdown source non-clickable or link it to a separate FAQ destination; do not serve it from the PDF route.

### Planned changes

- `backend/services/rag.py`: return structured source objects alongside the existing answer, retaining citation number, insurer, exact allow-listed filename, page start/end, and the matching chunk's passage text. Keep source ordering aligned with `[Source N]` references in the answer. Continue to return no sources for fallback/error answers. Filenames must be basenames looked up from a fixed allow-list; never trust a path supplied by a client or chunk metadata as a filesystem path.
- `backend/routers/assistant.py` (or a focused `backend/routers/policy_files.py`): add an authenticated `GET /api/policies/source/{filename}` route. Resolve only an exact allow-listed filename to a server-owned path under `data/rag/raw`, verify it is a regular PDF contained under the raw root, and return `application/pdf` with a safe inline filename. Unknown names and traversal-like inputs return 404. Preserve normal auth dependency; no public file access.
- `mobile/src/data/apiClient.js`: provide an authenticated source-open helper that fetches the allow-listed PDF using the existing API base URL and auth token. Use the app's existing document/link handling capabilities where available; do not assume Android honors a `#page=N` URL fragment.
- `mobile/src/data/chatText.mjs` and `mobile/src/screens/ChatScreen.js`: adapt the message source model and render each cited source as an accessible tap target. Request page start (and use `#page=<n>` only as a best-effort hint). Show each cited source's passage text under the answer, so the evidence remains visible if the PDF viewer ignores page navigation. Clearly label source and page range; handle unavailable source/open errors without losing the answer or passage.
- `backend/tests/test_rag.py` plus a focused policy-source route test (new `backend/tests/test_policy_sources.py`): assert citation-order metadata, correct passage/page fields, known filenames served with PDF media type, unknown filename rejected, traversal/separator attempts rejected, and path containment. `mobile/src/data/chatText.test.mjs`: cover source mapping/ordering and passage display data.

### Risks

- Android PDF handlers vary and may ignore fragments; inline passage text is the reliable fallback, not page jumping.
- A filename allow-list can become stale when the corpus changes. Keep the allow-list synchronized with known corpus entries and explicitly reviewed additions.
- Passage text is untrusted extracted policy content; display as plain text, never HTML.
- Returning full policy files should be restricted to known public corpus files and authenticated users; do not expose claimant uploads via this endpoint.

## 2. One active claim per person; claimant edits after document request

### Rules and behavior

- A claimant may have at most one claim whose status is not `Approved` or `Rejected`, across all of their policies. Reject a new claim with HTTP 409 and a clear message such as: “You already have an active claim (#123). Please continue that claim.” Enforce this server-side, including under concurrent requests; the mobile UI check is only an early explanation.
- For an owned claim in exactly `Documents requested`, allow the claimant to edit `incident_description`, append documents, and append photos. Do not permit changing policy, incident date/location, or claimed amount under this feature unless specifically added to the approved scope. The existing document/photo upload endpoints should retain ownership checks and add the status gate.
- Add a claimant resubmit action. It reuses the same claim, changes status to `Under review`, and writes an `AuditLog` event recording resubmission (including actor and which editable fields/documents were added, without copying file contents). The claim's decision/recommendation pipeline is not run or rerouted by this action. New evidence is simply available for investigator review.
- Other claim statuses remain read-only to the claimant. Rejected remains final in this implementation.

### Planned changes

- `backend/routers/claims.py`: check for an existing active claim before insert; use a transaction/row-lock or database-supported concurrency-safe strategy appropriate to the configured SQLite/PostgreSQL deployment. Add an ownership-checked edit endpoint constrained to `Documents requested`, plus a resubmit endpoint constrained to that same state. Do not change the `/submit` recommendation route behavior.
- `backend/schemas.py`: add a strict patch schema permitting only the incident description (nonblank, bounded); keep existing claim create fields and status types explicit.
- `backend/routers/documents.py`: allow claimant uploads only for active claims in `Documents requested`; preserve existing investigator access rules and file validation. Record upload audit events as useful for traceability.
- `backend/services/privacy.py` and `backend/routers/evidence.py`: ensure timeline wording communicates “Documents resubmitted” / “Claim resubmitted” without exposing internal evidence or routing details.
- `mobile/src/data/apiClient.js`: add patch and resubmit calls.
- `mobile/src/screens/FileClaimScreen.js` and `mobile/src/screens/MyClaimsScreen.js`: block/guide new-claim entry when an active claim exists and link to it; surface server 409 details. Add an edit/resubmit path for a `Documents requested` claim, limited to description and new documents/photos.
- `mobile/src/screens/ClaimDetailsScreen.js`: present an Edit and resubmit action only for `Documents requested`, and refresh claim/timeline after success.
- Tests: `backend/tests/test_api.py` (one-active-claim across two policies, approved/rejected allow new claim, active conflict message, patch ownership/status/field restrictions, uploads permitted only in requested state, resubmit status and audit row, repeated/invalid resubmit conflicts); add or extend mobile data/screen tests for status gating and server conflict behavior where existing test setup supports it.

### Rejected-claim reopen options (list only; do not build)

1. Investigator-only “Reopen” action on a Rejected claim, requiring a non-empty written reason and producing an immutable audit event; transition to `Under review` and preserve the original decision history.
2. A dedicated second-look workflow with explicit reopen status/flag, assigned investigator, written reason, and a separate follow-up decision linked to the original rejection.
3. An admin-only reopen endpoint with two-person review for the reopen request, then investigator reassessment.

Any option should preserve the original rejection and its reason in history, notify the claimant, record actor/time/reason, and avoid overwriting the original decision. None is included in the implementation scope of this plan.

### Risks

- “Per person” means all policies attached to the same authenticated user, not one active claim per policy. Existing user identity is account-based, so duplicate accounts for one human cannot be detected without a separate identity policy.
- A simple check before insert is race-prone. SQLite and PostgreSQL need deliberate concurrency behavior; a partial unique index on status is awkward because Approved/Rejected are terminal and active status is a string. Consider a claimant-level transaction lock/advisory lock or a normalized active-claim slot if the database supports the deployment target.
- Restricting edits to description and additive files avoids silently changing claim financial/incident facts after filing; investigator-visible audit detail is essential.

## 3. Investigator-approved amount and explainable numeric breakdown

### Calculation contract

Use real persisted numbers only; no LLM or model-generated amount. The investigator reviews and may edit the extracted repair estimate or invoice amount. Select one source amount (invoice when explicitly selected/available, otherwise estimate; record the selected source and document). Then compute:

`gross after deductible = max(selected estimate/invoice amount - policy deductible, 0)`

`capped payable before adjustment = min(gross after deductible, policy sum insured)`

`approved amount = min(max(capped payable before adjustment + investigator adjustment, 0), policy sum insured)`

Persist every operand, cap result, final approved amount, source selection, and adjustment reason as a snapshot with the decision. If adjustment is non-zero, require a written adjustment reason. Require investigator-entered `approved_amount` on approval and require a written decision reason when it differs from `claimed_amount`. Validate that the entered amount matches the computed breakdown (within a currency rounding rule); do not silently override the investigator's entered amount. Define currency precision/rounding consistently (two decimal places) before implementation.

### Planned schema/database change

Add nullable `Claim.approved_amount` (numeric fixed precision, not binary float) and nullable `Claim.approval_breakdown` (JSON) to hold a decision-time snapshot, e.g. selected source/document ID, editable source amount, deductible, sum insured, amount after deductible, capped amount, adjustment, adjustment reason, and final amount. Nullable values keep existing unapproved and historical claims readable. Add editable investigator-reviewed amount fields to the claim document extracted-fields JSON or, preferably, a dedicated typed override field/table that records document ID, source amount, editing investigator, timestamp, and optional correction note. The final decision snapshot must not depend on later changes to extraction or policy values. Store amounts as `Numeric(12,2)` (or a precision sized to the product's currency/limits); backfill existing rows as null because no trustworthy approved amount can be reconstructed from prior decisions.

### Planned changes

- `backend/models.py`: claim approved amount and immutable approval breakdown snapshot; if a dedicated review override table is chosen, model it with a foreign key to claim/document and investigator audit metadata.
- `backend/schemas.py`: approval input requiring `approved_amount`; optional selected source/document, investigator-reviewed estimate/invoice amount, adjustment, adjustment reason, and decision reason. Reject non-finite, negative, over-limit, or inconsistent values. Keep existing reject/request-document contracts unchanged.
- `backend/routers/review.py`: only on `approve`, validate the source amount, deductible, sum insured, adjustment, entered amount, and required reasons; persist final snapshot with the Decision and AuditLog in the same transaction. Approval missing amount fails with a clear 422 and does not alter status. Other decision branches and routing remain unchanged.
- `backend/routers/evidence.py`: include the approved amount and safe line-item breakdown in the claimant explanation/decision data; expose the investigator-reviewed inputs to investigator view only.
- `dashboard/src/pages/ClaimDetail.jsx`: show extracted estimate/invoice fields with investigator-editable amount/source selection; show a preview of the arithmetic; require entered approved amount and conditional reasons before enabling approval. Show persisted line-by-line breakdown in final decision details.
- `dashboard/src/pages/Overview.jsx` and `dashboard/src/pages/Claims.jsx`: show approved amount from real API response for approved/recent claims, with blank/“Not recorded” for legacy rows. Update summary/queue APIs only as needed to include this field; do not put placeholder or calculated mock amounts in live views.
- `mobile/src/screens/ClaimDetailsScreen.js`: show claimant-facing decision card rows for selected estimate/invoice, deductible, amount after deductible, sum-insured cap, investigator adjustment and reason (if any), and approved amount. Keep the claimed amount distinct from approved amount.
- Tests: `backend/tests/test_api.py` and new focused approval calculation tests: missing approved amount, differing-from-claim amount reason required, adjustment reason required, estimate/invoice selection and editable override, deductible floor at zero, sum insured cap, adjustment and final cap, decimal rounding, snapshot persistence, audit record, non-approval decisions unaffected, claimant/investigator field exposure. Dashboard coverage should verify conditional validation and display; mobile coverage should verify all lines and missing legacy breakdown behavior.

### Migration and backup plan

There is no Alembic migration setup today. Before implementation against an existing database, make a timestamped, consistent backup of the configured database and verify that it can be opened/restored. For the local SQLite database, use SQLite's backup API (or `VACUUM INTO`) rather than copying a live database file; retain the backup outside any cleanup path and record its path and verification result. For PostgreSQL deployments, use a matching `pg_dump` backup and verify the dump before migration.

Implement a versioned additive migration (new migration module/runner and schema-version table) that adds nullable approval columns and any new override table/indexes. Make it transactional where supported, idempotent, and compatible with existing startup behavior; do not rely on `create_all` to alter existing tables. Run the migration against a restored copy first, verify old claims remain readable and new columns/tables exist, then apply to the live database with rollback/restore instructions documented. Keep legacy rows null and avoid guessed backfills. Update startup migration wiring only after the migration path is reviewed. A verified pre-migration backup is the recovery path if rollback is needed.

### Risks

- Estimate/invoice extraction may be absent, malformed, or disagree; approval must be blocked until an investigator selects and verifies a usable amount.
- Deductible/cap/adjustment ordering and currency rounding affect payouts. Confirm that the specified ordering is accepted before coding and snapshot the exact operands used.
- A JSON snapshot is flexible but weaker for analytics; typed columns or a normalized breakdown table may be preferable if amounts will be queried extensively. Preserve the final amount as a typed numeric column either way.
- Historical approved claims have no auditable calculation inputs; display them as “Breakdown unavailable for this decision” rather than inventing a breakdown.
- The dashboard and claimant mobile view need matching currency formatting and must distinguish claimed, source estimate/invoice, and approved amounts.

## Cross-feature acceptance checks

- No decision-routing changes, ML changes, or auth weakening.
- Claimant ownership checks remain on claim edits, uploads, resubmission, and policy-PDF access.
- Citation links resolve only corpus PDFs from the fixed allow-list and passage text remains visible on Android.
- A claimant can have only one nonterminal claim and can modify/resubmit only `Documents requested` claims.
- Approval amount, calculation snapshot, final status, decision row, and audit event commit atomically.
- Existing database rows remain readable after a tested additive migration and verified backup.
