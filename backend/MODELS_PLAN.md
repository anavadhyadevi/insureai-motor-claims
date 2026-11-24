# InsureAI model integration plan

## Scope

This phase wires **only** the existing fraud scorer into the backend. RAG is **pending**: leave its service, routes, configuration, and dependencies untouched. Do not modify `ml/`, `mobile/`, or authentication code. Reuse existing role and ownership dependencies without weakening them. No packages will be installed.

## Fraud model found

The saved scorer is `ml/03_fraud_model/final_fraud_outputs/final_fraud_scorer.joblib`; its loader and feature pipeline are in `ml/03_fraud_model/fraud_scoring.py`. It must be loaded once, with the existing module importable as `fraud_scoring` before `joblib.load()` because the pickle refers to `fraud_scoring.FraudScorer`.

`FraudScorer.score(one_row_dataframe)` returns a 0–1 percentile/rank against training out-of-fold scores. It is **not a probability of fraud**. Display the score as `score * 100` percent only on investigator/review endpoints. Do not call the Kaggle target a claimant verdict.

The scorer's helper drops `PolicyNumber`, `PolicyType`, `FraudFound_P` (the target), and `RepNumber`; the scorer requires the remaining 29 feature columns listed below. The serialized ensemble uses LightGBM, CatBoost, and scikit-learn estimators according to the artifact/config. The `.70` value in `final_config.json` is explicitly ignored for routing.

## Every scored Kaggle column and its proposed source

The builder will create a one-row DataFrame with exactly these 29 feature columns. Date parts and elapsed-day categories must follow the scorer's existing feature conventions. Missing/invalid values stay missing; do not infer them from claimant identity, registration number, free-text descriptions, or photos.

| Kaggle feature | Source and proposed value |
| --- | --- |
| `Month` | **Derived from claim:** month of `incident_date`. |
| `WeekOfMonth` | **Derived from claim:** week bucket for `incident_date`, following the training convention. |
| `DayOfWeek` | **Derived from claim:** weekday of `incident_date`. |
| `Make` | **NaN:** claim/policy has no make field; do not infer from vehicle number. |
| `AccidentArea` | **NaN:** no rural/urban classification is stored; do not infer from coordinates. |
| `DayOfWeekClaimed` | **Derived from database:** weekday of `claim.created_at` in UTC. |
| `MonthClaimed` | **Derived from database:** month of `claim.created_at` in UTC. |
| `WeekOfMonthClaimed` | **Derived from database:** week bucket of `claim.created_at` in UTC. |
| `Sex` | **NaN:** no field exists; never infer from name/email. |
| `MaritalStatus` | **NaN:** no field exists. |
| `Age` | **NaN:** no date of birth or age exists. |
| `Fault` | **NaN:** no structured fault field is persisted. |
| `VehicleCategory` | **NaN:** no vehicle category is stored. |
| `VehiclePrice` | **NaN:** no vehicle price is stored; `sum_insured` is not a safe proxy. |
| `Deductible` | **Always NaN:** training values use a 300–700 USD-scale; rupee policy values would trigger the scorer's high-deductible feature for every claim. |
| `DriverRating` | **NaN:** no driver rating exists. |
| `Days_Policy_Accident` | **Derived from policy and claim:** elapsed days from `policy.valid_from` to `claim.incident_date`, mapped only to exact labels in `fraud_scoring.ORDERED`; invalid or unrepresented values remain NaN. |
| `Days_Policy_Claim` | **Derived from claim and database:** elapsed days from incident date to `claim.created_at`, mapped only to exact labels in `fraud_scoring.ORDERED`; invalid or unrepresented values remain NaN. |
| `PastNumberOfClaims` | **Always NaN:** InsureAI cannot establish a complete prior-claim history across insurers. |
| `AgeOfVehicle` | **NaN:** no manufacture year/vehicle age is stored. |
| `AgeOfPolicyHolder` | **NaN:** no age or birth date exists. |
| `PoliceReportFiled` | **NaN:** no structured yes/no value is persisted; an uploaded FIR file alone is not proof of the model field. |
| `WitnessPresent` | **NaN:** no structured witness value is persisted. |
| `AgentType` | **NaN:** no agent field exists. |
| `NumberOfSuppliments` | **NaN:** no supplement count is stored or extracted. |
| `AddressChange_Claim` | **NaN:** no address history exists. |
| `NumberOfCars` | **Always NaN:** the claimant's InsureAI policy list cannot establish the full number of vehicles in the model's household/insurance context. |
| `Year` | **Always NaN:** Kaggle training data covers 1994–1996; current dates such as 2026 are out of range. |
| `BasePolicy` | **NaN:** the policy table does not store this Kaggle category. |

These are all 29 scored inputs. Month values must use the scorer's exact labels (`Jan`, etc.); weekdays must use exact labels (`Monday`, etc.); ordered categories must use the exact strings and order in `fraud_scoring.ORDERED`. Tests assert each emitted categorical value is in its scorer list or NaN. The four Kaggle raw columns named above are discarded by the existing scoring helper and will not be supplied as model inputs. The backend scoring adapter passes missing nominal values as an explicit `__missing__` category because the saved CatBoost estimator rejects null categories; the feature builder itself retains NaN, including for `Year`. NaNs and the sparse InsureAI feature profile mean this score is an advisory triage signal, not a calibrated probability for this product.

## Final routing rules

Add two environment-overridable settings (defaults shown):

- `FRAUD_MEDIUM_CUTOFF=0.60`
- `FRAUD_HIGH_CUTOFF=0.80`

Use the unrounded `scorer.score()` result for bands; calculate the displayed percentage as `score * 100`. Exactly `0.80` is High.

| Score | Level | Planned routing |
| --- | --- | --- |
| `< 0.60` | Low | May set claim status to `Approved` only if the duplicate check completed with no match, at least one damage finding exists, every finding has `damage_status == "confirmed"` and `needs_review == false`, and the existing decision engine returns `proceed` after its required-document and other uncertainty checks. Otherwise follow the existing decision-engine route. No automatic rejection. |
| `>= 0.60` and `< 0.80` | Medium | Route to investigator review (`human_review`). |
| `>= 0.80` | High | Route to investigator review as priority; mark the review item high priority. |

Duplicate matches always go to investigator review regardless of score. A low score alone cannot approve a claim. Auto-approval, when all gates pass, updates claim status and writes a timestamped AI audit event; it does not create a human `decisions` row or impersonate an investigator. This is the one planned change from the earlier advisory-only rule. It never auto-rejects. Because other checks (including currently disconnected extraction/coverage checks) may still return uncertainty, Low does not bypass them.

## Scorer load/score failure

The API process must start and claim processing must continue if the artifact or a scorer dependency is missing or scoring raises an error. Keep the existing deterministic duplicate check running. Persist a fraud result with `fraud_score = null` and a model version/status identifying that scoring was not run; add an audit event recording the fraud model step as **`not run`** and a non-sensitive failure category. Do not call this Low, do not apply either score cutoff, and continue with the existing decision engine using the duplicate-check result and the other claim evidence. Investigator responses may show the score as unavailable and the step as `not run`.

## Visibility and security plan

- Fraud score, percent, risk level, and duplicate result may appear only in investigator/admin review responses and the protected audit log. Use existing role/ownership dependencies; do not change auth implementation.
- Gate the legacy `POST /api/fraud/score` compatibility path to investigators/admins while preserving its response keys. Review queue/detail responses add score, percent, level, priority, duplicate fields, and model version.
- Never include score, level, duplicate fields, or fraud-related reasoning in a claimant response, notification, or explanation text. Sanitize the submit response and claimant explanation. Claimant timeline may return neutral event/action text but must omit the fraud audit event details and protected fields. Ensure `GET /api/review/{claim_id}/decision` is investigator/admin-only because it currently returns recommendation evidence to any authenticated owner.
- Keep recommendation/audit internals available to authorized reviewers. Record score, level, applied cutoff band, and status/timestamp in the audit log without personal data. A separate neutral claimant message may describe the claim status, never its fraud score or level.
- Add tests proving no fraud score/level/duplicate value appears through claimant submit, claim list/get, explanation, timeline, or notifications, and that protected review data is available only to investigator/admin roles.

## RAG status: pending

No RAG code, endpoint, configuration, data, or dependencies will be changed in this scope. Existing RAG stubs remain as they are and RAG integration will be planned separately.

## Dependencies to list; no installs in this phase

The current `requirements.txt` already has NumPy, pandas, joblib, scikit-learn, and SciPy. The model integration needs these additional packages listed before any later installation:

- `lightgbm` — imported by the existing scorer module and required to load/run the saved scorer.
- `catboost` — required to unpickle the selected CatBoost estimator.

No RAG packages, provider SDKs, dense embedding packages, or PyTorch are in scope. No packages will be installed now.

## Implementation and validation record

1. Added model path and settings (`FRAUD_MEDIUM_CUTOFF`, `FRAUD_HIGH_CUTOFF`); no packages installed.
2. Added a cached loader and a 29-column claim feature builder with exact categories and NaN defaults; pytest mocks the loader.
3. Added claim scoring, duplicate checks, audit records, configured routing, High priority, and gated Low auto-approval; no auto-rejection.
4. Added investigator-only assessment fields and sanitized claimant responses. Checked mobile submit, explanation, findings, timeline, and notification fields before preserving their response keys.
5. Updated `backend/README.md` with model limits, bands, failure handling, access, and required packages.
6. Focused pytest and the real-artifact smoke run pass (14 tests; four distinct scores printed).
7. Added `backend/smoke_fraud.py` for a synthetic sample and varied examples.
