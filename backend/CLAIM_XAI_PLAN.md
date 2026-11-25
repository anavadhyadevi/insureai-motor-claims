# Claimant-facing claim explanations: implementation plan

## What the explanation response contains today

`GET /api/claims/{claim_id}/explanation` in `backend/routers/evidence.py` returns:

- `claim_id` and `recommendation` (`route`, `reasoning`, `evidence`) when a recommendation exists. For claimants, `claimant_recommendation()` in `backend/services/privacy.py` replaces internal recommendation text with an allowlisted message. A request for documents can include safe document names. A human-review route is reduced to “Your claim is with an investigator for review.”
- `coverage`: rows with `coverage_status`, `explanation`, and `clause_ref`. Claimants receive the existing neutral coverage-confirmation text instead.
- `findings`: finding ID, vehicle part, damage type, severity, and a safe label/status for claimants. Claimant serialization strips confidence and `needs_review`. Although the database stores `document_id` and pixel `box` coordinates, the explanation endpoint currently omits both for claimants.
- `documents.received` and `documents.missing`, derived from `REQUIRED` in `backend/services/decision.py` (`claim_form`, `fir`, `rc`, `repair_estimate`, `photo`).
- Claimants also receive `decision` (`outcome`, `decided_by`, `decided_at`, `reason`), `next_steps`, and `system_assessment`. Investigators/admins instead receive `document_files` metadata (`document_id`, type, filename, content type, upload time) and, for final claims, investigator decision details.

`mobile/src/screens/ClaimDetailsScreen.js` renders claim decision/system assessment, document status and next steps, damage finding text, coverage, notifications, and the timeline. It currently displays no source photo or finding location. It fetches the explanation and timeline from `mobile/src/data/apiClient.js`.

The separate submit response is also already privacy-filtered for claimants. It includes `claim_id`, `route`, `reasoning`, `evidence`, and `module_notes`; it omits confidence. Repeated submission returns the existing recommendation.

## Counterfactual design and engine constraints

Add a pure helper that uses the real `recommend()` function from `backend/services/decision.py` for both the current inputs and candidate inputs. Build candidate inputs from copies of the stored documents/findings/field values; never edit ORM objects or saved recommendations. Use the persisted fraud result, coverage result, and inconsistencies unchanged. Do not call the fraud model again, alter a fraud value, or include fraud-derived data in the response.

Search candidate actions and keep only a candidate whose re-run actually changes the engine route. For missing required documents, try the missing document set and smaller subsets, then report only the smallest set that changes the route. For a finding needing review, simulate the finding becoming confirmed with review cleared; describe this conditionally as something a clearer photo could help establish, not as a promise that a new photo will do so. For a low-confidence extracted field, simulate verification at the configured cutoff only as an engine check; do not say that a claimant can raise a confidence value or that an upload will fix it. Where no user action maps to an engine input (coverage retrieval and document-comparison stubs), do not invent one.

There are two important limitations to make explicit in the implementation:

1. Duplicate/advisory checks run before missing-document and damage checks. If one of those earlier checks already sends the claim to review, adding a document or changing a finding does not change the route. The claimant-facing counterfactual must then say that no tested single change changes the next step; it must not hint at the hidden check.
2. The decision engine unconditionally adds a “cross-document inconsistency checks are not connected” evidence item once required documents are present. Coverage is also normally uncertain while policy-wording retrieval is disconnected. Either condition keeps the result at `human_review`, even if an individual finding or field is cleared. Therefore the current engine cannot honestly promise that a clearer photo or a more certain field would change the overall route. Report only route-changing simulations; never imply an approval. A missing-document set may change `request_documents` to `human_review`, which means the next step changes to review, not that the claim is approved.

The new claimant-facing value should be an additive safe field on the explanation response, such as `what_would_change: { message }` (or `null` when no route-changing candidate exists). Build its wording from the simulated item and the safe route labels. Do not return the simulation's raw `route`, `reasoning`, `evidence`, confidence, or `points_to` values. Never include fraud score, risk level, duplicate, or suspicion wording in this field. Keep the current generic safe review message when the engine remains in review.

## Damage location on the photo

Start with the detection boxes that already exist; do not install a visualization package. `backend/vision_service.py` emits each `box` as `[x1, y1, x2, y2]` in original-photo pixel coordinates. `backend/models.py` stores that box with the finding and links the finding to its photo document. Add only claimant-safe `document_id` and `box` fields to the existing finding serialization; do not expose confidence, `needs_review`, notes, or internal model details. The existing owner-scoped `GET /api/claims/{claim_id}/documents/{document_id}/file` endpoint can provide the private image.

In `ClaimDetailsScreen.js`, group findings by photo document, load each image with the existing authenticated API token, and draw simple absolutely positioned `View` borders and labels over the image. Use React Native's built-in `Image` and `View`; get intrinsic image dimensions from the image load event and convert pixel boxes into the displayed image rectangle, accounting for `contain` letterboxing. Use a distinct but theme-compatible border for “Possible” versus “Confirmed” and keep the text finding list. Verify portrait/landscape scaling and EXIF orientation so boxes line up with the displayed photo. Add an accessible text association for each box. Treat these as model locations, not proof of damage.

### Grad-CAM / EigenCAM (separate future option; no install planned)

A heatmap would require a compatible PyTorch model wrapper, a selected activation layer, preprocessing that matches the detector, and a target tied to a particular detection/finding. Grad-CAM additionally needs gradients for that target; EigenCAM uses activation principal components and is not class-discriminative. The upstream `pytorch-grad-cam` project documents both methods, target-layer selection, and object-detection usage: [project README](https://github.com/jacobgil/pytorch-grad-cam/blob/master/README.md?plain=1) and [YOLO CAM tutorial](https://jacobgil.github.io/pytorch-gradcam-book/EigenCAM%20for%20YOLO5.html).

The repository requirements currently do not declare PyTorch, Ultralytics, or a CAM package. Before considering a heatmap, audit model/runtime versions and deployment hardware, choose and validate the target layer and detection target for both the damage and parts models, and measure added latency and memory. Risks include framework/version incompatibility, extra CPU/GPU load, coarse or non-specific highlighting, and users mistaking saliency for proof. Validate explanations against annotated photos and retain the box overlay as the direct, lower-complexity explanation. No package addition is part of this plan.

## Files proposed for change

### Backend

- **Add `backend/services/claim_xai.py`**: pure counterfactual candidate generation/re-runs using the real decision engine and copied inputs; return only a route-changing candidate in a small internal structure.
- **Update `backend/routers/evidence.py`**: load the persisted inputs needed for re-runs, add the new safe explanation field for claimant responses only, and include stored finding `document_id`/`box` for the photo overlay.
- **Update `backend/services/privacy.py`**: extend the claimant finding allowlist only for `document_id` and `box`; provide a small formatter/allowlist for safe counterfactual messages and document/finding labels. Keep internal decision evidence out of that formatter.

### Mobile

- **Update `mobile/src/screens/ClaimDetailsScreen.js`**: show the safe counterfactual when present and render findings on their source photos with built-in image/box views.
- **Update `mobile/src/data/apiClient.js`**: expose a private image source helper using the existing token provider and owner-scoped file endpoint; keep JSON request behavior unchanged.
- **Add `mobile/src/data/claimFindingOverlay.js`**: pure pixel-box-to-rendered-image coordinate conversion, including `contain` offsets, to keep layout math isolated and testable.

No auth, navigation, `ml/`, model, or dependency files are in scope. The decision service's current route rules remain unchanged; the helper calls them as-is.

## Tests to add

- **`backend/tests/test_claim_xai.py`**: missing-document candidates change the route only when the real engine does; possible/review findings and low-confidence fields are re-run with one copied change; no candidate is reported when another current check keeps the route unchanged; input objects remain unmodified; raw internal evidence is never returned.
- **`backend/tests/test_claimant_view.py`**: the new explanation field appears only in claimant-safe form; test missing-FIR and no-route-change examples; assert its text and the claimant explanation contain none of `fraud_score`, risk-level wording, duplicate, or suspicion terms. Verify claimant findings gain only `document_id` and box coordinates, while confidence and `needs_review` remain absent. Existing response keys, safe recommendation fields, and investigator/admin response stay compatible.
- **`backend/tests/test_api.py`**: confirm the existing authenticated, claim-owner-scoped photo file endpoint serves the photo to its owner and still denies another claimant; no public file access is introduced.
- **`mobile/src/data/__tests__/claimFindingOverlay.test.mjs`**: exercise box placement for wide/tall photos, letterboxing, and image edges using Node's built-in test runner; no packages or runner config changes.

## Response compatibility requirements

Keep all current top-level explanation keys and meanings: `claim_id`, `recommendation`, `coverage`, `findings`, `documents`, and claimant-only `decision`, `next_steps`, and `system_assessment`; keep investigator/admin-only `document_files` and final `decision` behavior. Preserve recommendation keys and role-specific sanitization. Keep the existing submit response and idempotent resubmit behavior unchanged. New claimant fields (`what_would_change`, plus safe finding `document_id`/`box`) are additive. Do not remove or rename any field consumed by `ClaimDetailsScreen.js`, `MyClaimsScreen.js`, upload flows, or other API clients.
