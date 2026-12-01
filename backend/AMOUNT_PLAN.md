# Expected claim amount plan

Scope: plan only. Do not implement until approved. Keep the existing approval flow, recommendation/decision routing, and final-decision 409 guard unchanged. Expected amount is an informational calculation only: it must never read or depend on fraud scores, duplicate signals, or the recommendation route, and it must not overwrite the investigator's approved amount.

## 1. Vehicle details currently collected and stored

### Mobile collection

- `mobile/src/screens/RegisterVehicleScreen.js` collects manufacturer, model, registration year, registration number, fuel type, and color. `handleSubmit` sends them to `addVehicle()` in `mobile/src/data/authStore.js`.
- `authStore.js` holds those registered vehicles only in the in-memory `localVehicles` React state. There is no vehicle API or persistent vehicle table, so these details disappear when the app state/session is reset.
- `mobile/src/screens/FileClaimScreen.js` separately collects a make and broad vehicle category. Its claim-create request sends the policy ID, incident details, coordinates, and claimed amount only; the make/category values are not sent or saved.
- `mobile/src/screens/AddPolicyScreen.js` collects insurer, policy number, vehicle registration number, sum insured, one generic deductible, and policy dates. It does not collect registration year, make/model, or add-on/deductible flags.

### Backend storage

- `Policy` stores `vehicle_number`, sum insured, one `deductible`, and validity dates. It has no make, model, registration year, zero-depreciation flag, voluntary-deductible flag, or separate voluntary deductible amount.
- `Claim` has no vehicle attributes. Vehicle age and make/model from the mobile forms never reach the backend.
- The current expected/approved amount calculation can use an investigator-reviewed estimate/invoice amount, the policy's generic deductible, and sum insured. It cannot derive vehicle age or verify which depreciation schedule/add-ons apply.

**What is missing for depreciation:** a persisted registration year to calculate age at the incident date; a selected depreciation schedule tied to the policy wording/product; explicit zero-depreciation status; and a separate voluntary deductible amount/status. Make/model are collected in one mobile path but are not persisted. They are not inputs to the proposed category-rate arithmetic, so avoid adding them to the calculation unless a verified schedule requires them.

## 2. Smallest additions and schema

### Policy inputs

Add nullable policy fields so legacy rows remain explicitly unknown rather than being treated as “no add-on”:

- `vehicle_registration_year`: nullable integer, validated against a reasonable year range and not later than the incident year when calculating.
- `zero_depreciation`: nullable boolean. New policy entry asks yes/no; null is legacy/unknown.
- `voluntary_deductible`: nullable boolean. New policy entry asks yes/no; null is legacy/unknown.
- `voluntary_deductible_amount`: nullable `Numeric(12,2)`. A flag alone cannot calculate a voluntary deductible. Require a non-negative amount when enabled and treat it as zero when explicitly disabled.
- `depreciation_schedule_key`: nullable string identifying the insurer/product/policy wording schedule. The current `Policy` model has insurer but no product/version identifier. Do not apply one insurer/product's rates to another. If a verified universal schedule is later established, this key can be simplified.

Keep the existing generic `Policy.deductible` as the compulsory deductible only after confirming that is how the saved values are populated. If current records combine compulsory and voluntary deductibles, do not silently subtract both; resolve the field meaning before migration and UI labels.

### Expected calculation snapshot

Add two nullable `Claim` columns:

- `expected_amount NUMERIC(12,2)`
- `expected_breakdown JSON`

The breakdown snapshot stores the investigator-entered source document ID, the four entered amounts (metal, rubber/plastic, glass, labour), registration year and age at incident, schedule key and rate/source-note snapshot by part category, zero-depreciation and deductible flags, each depreciation amount, each deductible, amount before/after deductibles, sum-insured cap, expected amount, calculation timestamp, and a clear verified/illustrative state. Store money in the JSON as fixed two-place decimal strings; calculate with Python `Decimal` and a documented `ROUND_HALF_UP` cent-rounding rule. No extra override table is needed.

### One depreciation-rate config table

Add one `depreciation_rates` table with a schedule key, part category (`metal`, `rubber_plastic`, `glass`), minimum/maximum vehicle age band, nullable rate, source note, verification flag, and effective date. Enforce one rate per schedule/category/age band and prevent overlapping bands for the same schedule/category. Labour has no depreciation line/rate.

Every rate row must carry a source note. Seed rate rows as **unverified placeholders** with a note such as “Placeholder only; verify against the applicable policy wording.” Do not invent real-world percentages. A calculation using an unverified/missing rate must be clearly marked illustrative/unverified; do not present it as a policy entitlement or use it to change approval. The rate rows must be verified against the actual insurer/product wording before they are treated as operational amounts. Snapshot the selected rates and notes so later config edits cannot rewrite old calculations.

## 3. Calculation contract

Use only investigator-entered documented amounts and persisted policy/vehicle fields. Do not call an LLM, fraud service, duplicate detector, or recommendation engine.

At incident date, derive whole vehicle age from registration year. Resolve one exact schedule key, then one age-band rate for each part category. If the year, schedule, or required rate is missing, return a controlled “Expected amount unavailable” state with the missing input; do not guess or use a different product's rate.

For each depreciable category:

- `depreciation = documented category amount × category rate`, rounded to cents with `ROUND_HALF_UP`
- `net category amount = documented amount − depreciation`
- If zero-depreciation is explicitly true, set category depreciation to `0.00`; retain the configured rates in the snapshot for transparency. If the flag is null/unknown, mark the expected result unavailable pending confirmation rather than assuming either add-on state.

Then calculate:

- `parts and labour after depreciation = net metal + net rubber/plastic + net glass + labour`
- `deductible total = compulsory deductible + voluntary deductible amount when the voluntary flag is true`
- `after deductibles = max(parts and labour after depreciation − deductible total, 0.00)`
- `expected amount = min(after deductibles, sum insured)`

All operands and results use `Decimal` with two-place monetary precision. No float arithmetic or float values in the expected breakdown. The existing float-backed policy/claimed fields remain an interface limitation unless a separately approved migration changes them; convert them at the boundary with `Decimal(str(value))`, quantize to cents, and never do calculations with the float. Do not migrate those existing columns as part of this additive feature plan.

### Compare against claimed and approved amounts

Build deterministic plain-language comparisons from the stored expected breakdown plus the stored `claimed_amount` and `approved_amount`. No LLM and no fraud-derived text. For example:

- “The expected amount is ₹17,250.00, which is ₹2,750.00 lower than the claimed amount of ₹20,000.00.”
- “The expected amount is ₹17,250.00, which is ₹1,250.00 higher than the approved amount of ₹16,000.00.”

Generate each sentence only when both values exist; if values match, say they match. Format positive/negative differences explicitly and retain the numeric operands. Keep `approved_amount` authoritative and show the expected and approved values as distinct amounts. Do not imply that the expected amount is a guaranteed settlement.

## 4. Workflow and display

Add a separate investigator action to save/recalculate the expected amount snapshot. It must not alter claim status, recommendation, approval amount, or decision state. It can only update expected calculations while the claim is decidable; after Approved/Rejected, keep the snapshot read-only. The existing approval form may display the latest saved expected calculation, but expected calculation availability must not silently alter the existing decision route or final-decision 409 behavior.

- `dashboard/src/pages/ClaimDetail.jsx`: show policy year/schedule/add-on inputs; add investigator-entered source document and metal, rubber/plastic, glass, and labour amounts; preview the deterministic calculation and verification state; provide a separate save action. Show the stored line-by-line snapshot and comparisons on the final decision card. Keep the current approved-amount input and approval action distinct and intact.
- `mobile/src/screens/AddPolicyScreen.js`: collect registration year and explicit yes/no zero-depreciation and voluntary-deductible selections, plus the voluntary deductible amount when enabled. Clearly mark policy details as user-entered pending document verification.
- `mobile/src/screens/RegisterVehicleScreen.js` / `mobile/src/data/authStore.js`: reuse the locally entered year when it is associated with a saved policy if that association can be made reliably; otherwise have Add Policy collect the persisted year. Do not treat local vehicle state as backend data.
- `mobile/src/screens/ClaimDetailsScreen.js`: add expected breakdown rows and the expected-vs-claimed / expected-vs-approved sentences to the decision card. Show “Expected amount unavailable” plus a plain reason when legacy policy details, a schedule, or an investigator split is missing. Show “Illustrative only—depreciation rates are unverified” when placeholder rates were used.
- `backend/routers/policies.py`, `backend/schemas.py`, and `backend/models.py`: accept/validate and persist the new policy data; keep legacy fields nullable and do not infer old add-on flags.
- `backend/services/expected_amount.py` (new): Decimal-only calculation, rate lookup, snapshot generation, and deterministic comparison sentence builder. Keep this service independent of `backend/services/fraud.py` and `backend/services/decision.py`.
- `backend/routers/review.py`: add the investigator-only expected-calculation read/write contract and return persisted values to the dashboard. Do not change `POST /api/review/{claim_id}/decision`, its routing behavior, or final-decision 409 guard.
- `backend/routers/evidence.py`: include only the safe stored expected breakdown and deterministic comparisons in claimant explanation responses; do not expose fraud or internal recommendation evidence as part of the amount explanation.
- `backend/database.py` and `backend/main.py`: call an idempotent additive migration for the nullable policy/claim fields and the rate table. No schema-version framework is needed.

## 5. Migration and backup approach

Before implementation against the configured SQLite database, use Python's `sqlite3.Connection.backup()` API to create a timestamped backup. Open the backup read-only, run `PRAGMA integrity_check`, and verify the existing tables/claim rows can be read before migrating. First restore a copy and test the migration there. Then add only the new nullable policy/claim columns and create/seed `depreciation_rates`; make the migration idempotent by checking columns/table/rate keys. Keep existing registration years and add-on flags null, keep expected snapshots null, and do not backfill invented values. Apply to the live database only after the backup and restored-copy checks succeed. Document the backup path and verification result when implementation runs.

## 6. Files and tests

Expected files to change:

- `backend/models.py`, `backend/schemas.py`, `backend/database.py`, `backend/main.py`
- `backend/services/expected_amount.py` (new)
- `backend/routers/policies.py`, `backend/routers/review.py`, `backend/routers/evidence.py`
- `mobile/src/screens/AddPolicyScreen.js`, `mobile/src/screens/RegisterVehicleScreen.js` and/or `mobile/src/data/authStore.js`, `mobile/src/screens/ClaimDetailsScreen.js`
- `dashboard/src/pages/ClaimDetail.jsx` and `dashboard/src/index.css`
- `backend/tests/test_expected_amount.py` (new), `backend/tests/test_database.py`, `backend/tests/test_api.py`
- Dashboard/mobile UI tests if the existing test harness supports them; do not add dependencies solely for these tests.

Test cases:

- Mobile vehicle registration year is persisted to the selected policy; local-only make/model are not mistaken for backend data.
- Legacy policy year/flags remain null; explicit false and true states round-trip; voluntary amount is required only when its flag is true.
- Migration makes the exact nullable additions, creates the rate table/placeholder notes, preserves old rows, and succeeds on a second run.
- Decimal arithmetic and cent rounding for every category; labour receives no depreciation; age-band rate selection; zero-depreciation behavior; voluntary deductible on/off; deductible floor at zero; sum-insured cap.
- Unknown year, unknown flags, missing schedule/rate, overlapping age bands, or wrong source document return clear errors/unavailable states rather than guessed numbers.
- Stored snapshot includes every input/rate/note/result; later config edits do not alter it.
- Comparison sentences for expected vs claimed/approved when expected is higher, lower, or equal; no sentence uses LLM output.
- Claimant explanation and investigator dashboard show the same stored breakdown and comparison values, including legacy/unverified states.
- Existing approval behavior, recommendation route, and decided-claim 409 behavior remain unchanged. Changing fraud score or duplicate fields leaves expected amount calculation byte-for-byte unchanged.

## 7. Risks and unresolved inputs

- Current policy deductible semantics are not explicit about compulsory versus voluntary portions. Confirm the meaning before subtracting both.
- Exact depreciation rates, age bands, add-on effects, and applicable source wording are not supplied. Seed only visibly unverified placeholders; no production calculation should be presented as contractual until source wording is checked for the policy's insurer/product.
- A policy-product/schedule key is needed because insurer alone may not identify the applicable wording. If this cannot be collected reliably, return unavailable rather than choose a schedule by guess.
- Registration year can be wrong or missing; derive vehicle age at incident, validate it, and show the year used to claimant/investigator.
- Investigator-entered part splits can be incomplete or not reconcile to the uploaded estimate/invoice. Record source document ID and all entries; display them as investigator-entered amounts, not verified OCR facts.
- Expected amount may differ from approved amount because the investigator may use evidence or terms outside this simple depreciation calculation. Show both separately and do not auto-correct either.
- Historical decisions have no calculation inputs; show expected amount unavailable until a new investigator snapshot is saved.
- Fraud/duplicate signals must remain entirely outside the calculation inputs, comparison wording, audit snapshot, and claimant-facing expected amount response.
