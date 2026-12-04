# Human-readable explanations upgrade

**Status: approved and implemented.**

## Goals and boundaries

- Replace repeated evidence text with distinct, factual explanations built only from stored claim, document, finding, audit, fraud, coverage, and policy-quiz values.
- Keep Sreya's current dashboard and mobile layouts, theme, component structure, and styling conventions. Add disclosure and glossary controls using existing components and styles where possible.
- Do not use an LLM, add packages, or invent confidence values or claims about outcomes.
- Do not change decision routing, auth or ownership checks, `ml/`, approval amounts, expected amounts, or the data used to calculate them. Explanations are presentation only.
- Claimant responses and copy must never contain fraud, risk, duplicate, or suspicious wording. Claimants must not receive raw audit JSON or internal signals. Unsafe investigator reasons are rejected and claimant serialization independently suppresses them.
- Investigator decision reasons are shown to claimants: the dashboard says so below the input and rejects internal signal wording.
- The investigator signal caption states: “Proxy model trained on US data, using about 10 of 29 inputs. Information only; it does not decide the claim.”

## Current behavior

- `GET /api/claims/{id}/explanation` provides received/missing documents, findings, a decision, claimant next steps/system assessment and an existing claimant-safe `what_would_change` string. Investigator responses include finding confidence and document file metadata. The deterministic helper in `backend/services/claim_xai.py` already re-runs `recommend()` against copied inputs and reports only a candidate that changes the route.
- The dashboard's Explainability (XAI) card in `dashboard/src/pages/ClaimDetail.jsx` shows `explanation.counterfactuals` when present, otherwise repeats `recommendation.evidence`; the explanation endpoint does not currently provide that `counterfactuals` field. The dashboard timeline renders `event.details` as raw JSON in a `<pre>`.
- The mobile decision card in `mobile/src/screens/ClaimDetailsScreen.js` puts status, reason, amount details, system assessment, findings, documents, and next steps in a long card without the four requested plain-language headings or a glossary.
- `mobile/src/data/policyAdvisorScoring.js` already calculates separate answer contributions for Comprehensive and Third-Party Only. `PolicyAdvisorScreen.js` currently hides those contributions behind a “For reviewers” disclosure and shows paired points only after opening it. The weights and winner selection are existing hand-set rules.

## Proposed experience and templates

### Dashboard timeline

Show one deterministic sentence per known audit action, followed by the stored event time. Keep the event's raw `details` object available only inside a collapsed **Technical details** disclosure. Do not stringify details into the main sentence. Do not use unknown fields as prose; unknown actions receive a neutral fallback sentence and retain their details in the disclosure.

Templates use the event action and its documented `details` keys; `{...}` values are selected from stored values and allowlisted labels:

| Event action | Plain sentence template |
| --- | --- |
| `claim_submitted` | “Claim #{claim_id} was filed.” |
| `fraud_model_assessment` | “The automated review signal is {Low / Medium / High / unavailable}.” Use the stored assessment status to distinguish unavailable from scored. |
| `recommendation_created` | “The initial checks sent this claim to {investigator review / a request for more documents / the next assessment step}.” Never translate `proceed` into “approved.” |
| `ai_auto_approved` | “The claim was approved automatically after the existing checks.” |
| `human_decision` | “The investigator {approved / rejected / requested more documents}.” Append “Reason: {reason}” only when a stored reason is present. Do not add amounts to this event sentence. |
| `decision_refused` | “A second decision was blocked; the claim remained {current_status}.” |
| `claimant_claim_edited` | “The claimant updated the incident description.” If the stored field list is empty, use “The claimant saved the claim details.” |
| `claimant_evidence_added` | “The claimant added {allowlisted document label}.” |
| `claimant_resubmitted` | “The claimant resubmitted the claim for review.” |
| `photo_duplicate_check` | With a match: “The added photo resembles a photo already attached to claim #{matched_claim_id}.” With no matches: “No similar photo was found among the claims checked.” Keep this internal investigator-only wording out of claimant serialization. |
| Any unrecognized action | “The claim record was updated.” |

The dashboard timeline is investigator-facing, so it may show investigator-only signal wording. The claimant timeline formatter must omit `fraud_model_assessment` and `photo_duplicate_check`, keep the existing allowlisted action wording, and return empty `details`; it must not pass raw event JSON through.

### Dashboard XAI checklist

Replace the repeated evidence list with a checklist assembled from the existing explanation and reviewer response. Each item states the observed value, not a conclusion beyond it:

1. **Documents:** “Received: {labels}.” / “Still needed: {labels}.” Use `documents.received` and `documents.missing` and the required-document label map. If no items are missing, say “All required document types are present.”
2. **Photo check:** “A similar photo was found in claim #{id}.” or “No similar photo was found in the checks completed.” or “No photo comparison has been recorded.” Source this from the persisted duplicate result or the `photo_duplicate_check` audit event. Do not treat “not run” as “no match.”
3. **Damage findings:** one sentence per finding, using the stored `damage_status` words only: “The photo review marked {part} as Confirmed.”; “The photo review marked {part} as Possible and it needs another look.”; or “The finding for {part} needs another look.” Do not translate a numeric confidence into a new band or claim certainty beyond its stored label.
4. **Automated review signal:** “The stored review signal is {Low / Medium / High}.” If unscored, say “No automated review signal is available for this claim.” Do not call the score a probability. Show the investigator caption above.
5. **Start here:** Select one deterministic next action in this order: first missing required document; then a Possible/needs-review finding; then a recorded photo match; otherwise “Review the source documents and coverage details before deciding.” This is a navigation hint, not a rule or decision.
6. **What would change this?:** show the counterfactual sentence described below, or a clear unavailable/no-tested-change sentence.

Do not render the same `recommendation.evidence` item under multiple checklist headings. Keep the current Explainability card position, DetailCard shell, typography, colors, and spacing; rebuild its contents in that shell.

### Counterfactual computation

Reuse `find_claim_counterfactual()` in `backend/services/claim_xai.py` and the existing `recommend()` function without changing either rule set. For an active claim:

1. Load the same persisted claim documents, findings, current fraud result, coverage result, inconsistencies, and saved recommendation already used by the explanation/review APIs.
2. Copy document/finding inputs in memory. For missing required documents, try the smallest set of missing document types as present. For an eligible uncertain finding, try the existing helper's hypothetical confirmed state. Do not mutate ORM rows, create documents, save recommendations, or rerun the fraud model.
3. Compare the current engine route with each hypothetical route and report only a candidate that changes the route. Format only the candidate action and safe route labels into a sentence, for example: “If you add the FIR and repair estimate, the next step would change from a document request to investigator review.” If the changed route is `proceed`, say “the checks would allow the claim to move to the next assessment step,” never “approved.”
4. If the current saved recommendation no longer matches the route from current stored inputs, say “The claim evidence has changed since the saved assessment; refresh the assessment before comparing next steps.” Do not silently compare against stale evidence. For final decisions, say the hypothetical is not applicable to the completed decision.
5. If no tested candidate changes the route, say “No tested document or finding change alters the next step under the current checks.” Do not imply that a photo, amount, or other claimant action will secure approval.

The calculation remains in-memory and informational. It must not persist a new recommendation, trigger a route, edit claim status, read or modify any approved/expected amount, or claim that a counterfactual guarantees an outcome. Existing `claim_xai.py` notes explain why missing evidence can change a request to investigator review while uncertainty in other checks may still keep a claim in review; preserve that distinction.

### Claimant decision card

Keep the current card, colors, text styles, and content order where they fit, but divide its contents into four short headings:

- **What happened:** a deterministic sentence for the stored claim status and decision date. Example: “Your claim is with an investigator for review.”
- **Why:** use an allowlisted, claimant-safe status explanation, received/missing document labels, and the investigator's written reason when it can be shown safely. If the reason contains internal signal terms, do not display it verbatim; use a neutral status template such as “The investigator requested more information to continue the review.” Do not attempt to paraphrase arbitrary free text.
- **How sure we are:** explain each finding by its persisted Confirmed/Possible/needs-another-look label. Do not show raw confidence numbers or an overall certainty score unless one is explicitly stored and validated for claimant use. If no finding can be described, say “There is not enough information to describe a damage finding yet.”
- **What you can do next:** use the existing `next_steps`, missing document labels, and current status. Avoid suggesting that uploading something ensures approval.

Add small accessible tap targets for the glossary, using static definitions built into the mobile screen:

- **Possible:** “The photo check found a possible sign of damage; it needs another look.”
- **Confirmed:** “On our CarDD test photos, findings marked Confirmed were right about 8 in 10 times. These were test photos, not Indian claims, so this result may not apply to your claim.” Do not show raw confidence numbers to claimants.
- **Expected amount:** “An estimate from the saved repair amounts and policy deductions. It is informational and may differ from the final approved amount.”

The claimant card and glossary must not show fraud, risk, duplicate, or suspicious wording. Because investigator reasons are free text, reject unsafe reasons at decision time and suppress them during claimant serialization as a second safeguard; never rewrite them with a language model. Continue to keep raw timeline `details` and investigator-only checklist fields out of the claimant response.

### Policy quiz contributions

Use the existing `scoring.contributions` values without changing `POLICY_ADVISOR_WEIGHTS`, selection logic, premium ranges, or add-on logic. Replace the “For reviewers” framing with a plain “How each answer contributes” section. For each answered question show the stored answer and both contributions in clear columns/labels: “Comprehensive: +{points} points” and “Third-Party Only: +{points} points.” State that points come from the quiz's hand-set guidance rules and are not a coverage guarantee. Keep the current result card and theme.

## Files proposed for change

### Backend

- **Add `backend/services/readable_xai.py`**: deterministic investigator checklist sentence/value builders and safe decision-status labels. Keep checklist data separate from decision inputs.
- **Update `backend/routers/evidence.py`**: add investigator-only checklist fields and the `what_would_change` sentence by reusing existing stored inputs and `find_claim_counterfactual`; preserve claimant output allowlists and current response fields.
- **Update `backend/services/privacy.py`**: preserve claimant timeline filtering and add/centralize safe claimant card text formatting. Suppress arbitrary reasons containing forbidden internal signal terms; do not expose internal event details.
- **Add `backend/tests/test_readable_xai.py`**: extract exact `record()` action strings from backend router code and prove every written action has a template; prove unknown actions use a neutral fallback; check claimant serialization contains no forbidden terms; prove counterfactual generation leaves every database row unchanged.
- Existing `backend/tests/test_claimant_view.py` and `backend/tests/test_claim_xai.py` continue to cover claimant timelines and counterfactual route behavior; new privacy and no-row-mutation assertions are in `test_readable_xai.py`.

### Dashboard

- **Update `dashboard/src/pages/ClaimDetail.jsx`**: render backend-generated per-action prose, add a collapsed Technical details disclosure for raw JSON, rebuild the existing XAI card as the checklist/counterfactual view, and add the claimant-visibility note plus a client-side unsafe-reason check.
- **Update `backend/routers/review.py`**: reject unsafe decision reasons server-side; the backend timeline templates are tested in `backend/tests/test_readable_xai.py`, so no dashboard test runner or dependency is needed.

### Mobile

- **Update `mobile/src/screens/ClaimDetailsScreen.js`**: restructure the existing decision card into the four headings and add accessible static glossary disclosures while keeping its current theme and layout.
- **Update `mobile/src/screens/PolicyAdvisorScreen.js`**: show each answer's two policy contributions in the results area using the existing score output.
- Existing `mobile/src/data/__tests__/policyAdvisorScoring.test.mjs` already checks contributions for both policies sum to their totals across all answer combinations; no weights or scoring helper changed.

No changes are planned to decision routes, auth, `ml/`, amount services/snapshots, model weights, or package manifests.

## Acceptance tests and manual checks

- Each timeline action above has a distinct sentence from stored fields; unrecognized actions remain understandable; raw JSON is available only after expanding Technical details.
- The XAI checklist independently reports documents, duplicate-check state, damage finding labels, stored fraud-signal band, Start here, and what-would-change. An unavailable check is never described as a clean result.
- Counterfactual unit tests cover a missing-document route change, no route change, stale saved recommendation, and unchanged ORM values; there is no database write or model invocation.
- Claimant serialization and mobile copy contain no forbidden internal signal words for normal content and for hostile/free-text investigator reasons. Raw event JSON and investigator checklist fields are never returned to claimants.
- Glossary taps are accessible, dismissible, and describe terms without implying that a finding is an approved decision or that an expected amount is guaranteed.
- A claimant-facing Confirmed glossary entry reports about 8 in 10 correct on CarDD test photos and explicitly says those were not Indian claims. No raw confidence value is sent to claimant copy.
- Unsafe decision reasons are rejected; the claimant serializer suppresses the same terms independently. Focused tests also scan claimant-safe serialization for the forbidden words.
- The investigator signal line includes the required US-data/proxy limitation caption. Signal labels use Low, Medium, and High.
- Counterfactual execution changes no database row, and the audit-template coverage test derives written actions from source code.
- Quiz rows show both policy contributions for every answer, while totals, winner, alternative, premium estimate, and add-on selection remain exactly as before.
- Manually review the dashboard and mobile cards in light and dark themes, long document lists, missing data, and legacy claims. Confirm no line overflows or displaces the existing decision/amount controls.

## Risks and limitations

- Existing model confidence values and `damage_status` labels are not a calibrated claim-level probability. The plan uses words from the stored status and avoids creating a numeric or overall certainty measure.
- Investigator-written reasons are unstructured and may contain terms that are not safe for claimants. Suppressing some reasons is safer than trying to rewrite them, but can reduce explanation detail.
- `find_claim_counterfactual()` depends on current engine behavior, which includes checks that can keep a claim in investigator review even after a document or finding changes. “What would change this?” must describe a changed next step only when the real re-run shows one; it must not imply approval.
- Fraud and duplicate data are investigator-only. A future shared formatter could accidentally leak audit details through the claimant timeline; explicit privacy tests are required.
- Dashboard has no existing test runner. Timeline template coverage runs against the backend action map; React rendering and theme behavior still need manual review.
- The CarDD “about 8 in 10” result comes from test photos, not Indian claims. It is a limited dataset result and must not be described as claim-level accuracy or a guarantee.
- The quiz uses policy points that are hand-set guidance weights, not probabilities or insurer underwriting rules. Label them as quiz points and avoid framing the winning policy as objectively best.
- Existing expected/approved amount text is adjacent to the claimant decision card. Keep its current data and calculation contract untouched while rearranging sections.
