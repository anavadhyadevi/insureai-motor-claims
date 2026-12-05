# Model-level explainable AI plan

**Status: plan only. No implementation has started.**

## Scope and boundaries

- Explain only the learned damage detector and the learned fraud ensemble.
- Do not explain or label as XAI the rule-based claim decision engine, expected/approved amounts, or policy quiz. Those remain deterministic application rules and should retain their existing descriptions.
- Do not change calibrated damage thresholds, damage/part merging, finding statuses, fraud scoring, decision routing, authentication, or amounts.
- Do not inspect, cite, or reuse teammate SHAP notebooks. This proposal was derived from the model-loading, feature-building, and scoring code and official package documentation.
- Model explanations are supplemental visualizations for inspection. They do not establish that a detection or claim outcome is correct.

## Feasibility

### Damage detector heatmap

`backend/vision_service.py` loads `ml/models/cardd_best.pt` through `ultralytics.YOLO`; Ultralytics exposes the underlying PyTorch `torch.nn.Module`. EigenCAM is feasible for this model family because it obtains a spatial activation map from a selected convolutional layer and does not require a classification-only output target. The `grad-cam` package documents support for object detection, and its EigenCAM method is class-agnostic. Ultralytics documents custom `.pt` detection models and exposes the PyTorch model underneath its wrapper. [Ultralytics model API](https://docs.ultralytics.com/reference/engine/model), [Grad-CAM package](https://pypi.org/project/grad-cam/), [Grad-CAM repository](https://github.com/jacobgil/pytorch-grad-cam)

This is a feasible integration, not yet verified against these exact weights. Before enabling it, test that the selected YOLOv8 feature layer produces a 4-D spatial activation and that the CAM input uses the same resize/letterbox and normalization as the detector. The detector's existing confidence thresholds and `analyse()` result must remain untouched. EigenCAM is a class-agnostic activation visualization; it cannot say which detection caused a highlighted area. A detection-specific Grad-CAM would require a custom scalar target for the selected box/class and a backward pass, making the adapter more model-version-sensitive. Start with EigenCAM unless validation shows its output is unusable.

Generate the overlay only when requested for a stored photo. Cache the generated JPEG privately under `settings.upload_dir/model_explanations/`, keyed by photo document ID, the damage-weight file hash, and CAM method/layer settings. Store only the rendered overlay and cache metadata; never make the cache directory public. A later request may reuse a matching artifact. A model or CAM configuration change naturally creates a new cache key.

Serve overlays through a new authenticated endpoint such as `GET /api/claims/{claim_id}/documents/{document_id}/heatmap`. It must load the claim through the existing `owned_claim` guard, verify that the document belongs to that claim and is a photo, resolve storage paths beneath the private upload root, and return a private/no-store image response. Claimants can retrieve it only for a claim they own; investigators/admins retain the existing claim access. Do not expose a filesystem path or unauthenticated static URL.

The image caption in both clients is: **“This heatmap shows where the model looked; it is not proof that a finding is correct.”** Show the original photo and detection boxes alongside a separate heatmap view (or a clear toggle between them), rather than replacing the source image or boxes.

### Fraud ensemble explanation (investigator/admin only)

`backend/services/fraud.py` already loads the saved `FraudScorer`. Its three component estimators are LightGBM, CatBoost, and HistGBM (as identified by `final_config.json`). `FraudScorer.score()` gets a prediction from each model, maps each prediction to its own out-of-fold reference percentile, then averages those three percentiles. The displayed 0–1 output is therefore a percentile-rank score, not a fraud probability.

Use `shap.TreeExplainer` on each estimator obtained from the existing loaded scorer and the exact transformed row used by `FraudScorer`. SHAP's current TreeExplainer supports LightGBM, CatBoost, and most tree-based scikit-learn models; its documentation/release history includes HistGradientBoosting support. Pin/test the chosen SHAP version against all three serialized estimators. [TreeExplainer docs](https://shap.readthedocs.io/en/stable/generated/shap.TreeExplainer.html), [HistGradientBoosting support notes](https://shap.readthedocs.io/en/stable/release_notes.html)

For each model, show a separate local contribution list (or waterfall) in that model's raw output space. Check `base value + sum(SHAP values) == that model's raw output` and report the model's raw output space explicitly. Do **not** sum or average the three TreeSHAP vectors and label the result an exact explanation of the final ensemble score: percentile conversion is nonlinear, uses a separate reference distribution per model, and is followed by an average. SHAP additivity is exact per supported estimator/output space, but an aggregate back to the ensemble rank score is not.

Show the final scorer output separately as **“Ensemble rank score (average of three model percentiles; not a probability)”**. If a cross-model driver comparison is useful, label it **approximate** and use one-input-at-a-time rescoring of the complete scorer, not a fabricated additive SHAP total. The exact ensemble-score difference for each tested hypothetical input is the scorer's observed output difference; the hypothetical comparison itself is not a causal explanation or a decision recommendation.

Build the explanation row using the existing feature builder and scorer transformations. Maintain source-input provenance for each of the 29 model columns. Display unavailable source inputs as **“not provided”** and exclude them from SHAP driver lists and counterfactual changes. Distinguish genuinely supplied values from sentinel values, defaults, and derived values. When a supplied source input is changed, rebuild its dependent engineered columns together and change no other source input. Use only valid, allowlisted alternate values/ranges; if no defensible alternate exists, show no counterfactual for that input. Never imply the hypothetical is likely, recommended, or a path to claim approval.

The investigator fraud explanation caption must use the provided-input count from the fraud explanation response, with 29 as the total input count: **“Proxy model trained on US data, using about {provided_input_count} of 29 inputs. Information only; it does not decide the claim.”** The endpoint must require investigator/admin roles and return 403 to claimants. Do not write feature values, transformed values, SHAP values, or counterfactual values to application logs, audit rows, exception messages, or persistent explanation records. Log only non-sensitive operational metadata such as request ID, claim ID, duration, and success/failure category.

## Proposed files

### Backend

- **Add `backend/services/model_xai.py`**: cached explainers over the existing loaded scorer; per-model TreeSHAP, additivity checks, source-input provenance, and copied-row one-source-input-at-a-time rescoring. Add CAM overlay generation for the existing YOLOv8 damage weights, with model/config-keyed caching in private upload storage. Do not edit `backend/vision_service.py` or `ml/`.
- **Add `backend/routers/model_explanations.py`**: authenticated heatmap and investigator-only fraud explanation endpoints. Reuse `owned_claim`, `require_roles`, existing `ClaimDocument` records and private storage constraints. The heatmap route is claimant-owner scoped; the fraud route is never claimant accessible.
- **Update `backend/main.py`**: register the new router only.
- **Add `backend/tests/test_model_explanations.py`**: heatmap route ownership/role and non-photo checks; fraud 403 for claimant; per-model TreeSHAP additivity or explicit approximate label; missing feature values excluded from drivers; one-input counterfactual changes the rescored ensemble output; no feature values written to logs/audit; private heatmap paths and cache behavior.

### Dashboard

- **Update `dashboard/src/pages/ClaimDetail.jsx`**: add heatmap display next to source photos/detection boxes with the required caption; add an investigator-only per-claim fraud explanation panel with three separate model contributions, the percentile-average score note, and one-input rescoring scenarios.
- **Update `dashboard/src/components/ClaimFiles.jsx`** (or add a focused photo explanation component): load the authenticated heatmap image and handle loading/unavailable states without exposing private URLs.
- **Update `dashboard/src/api.js`** only if its existing authenticated blob helper needs a heatmap-specific call wrapper.

### Mobile claimant screen

- **Update `mobile/src/data/apiClient.js`**: add an authenticated heatmap image-source helper following the existing claim-photo fetch pattern.
- **Update `mobile/src/screens/ClaimDetailsScreen.js`**: show each photo's heatmap beside its source photo and finding boxes, with the required caption. Do not include fraud score, SHAP, fraud counterfactual, or fraud-specific strings in claimant payloads or UI.

No changes to model files, calibration files, `backend/vision_service.py`, decision routing, auth implementation, amount logic, or policy quiz are planned.

## Packages to install

New packages needed for the proposed implementation:

- `shap==0.54.1` for TreeSHAP. Current PyPI lists 0.54.1; TreeExplainer supports the three estimator families, subject to a local compatibility/additivity check against the saved objects. [SHAP on PyPI](https://pypi.org/project/shap/)
- `grad-cam==1.5.7` for EigenCAM and optional Grad-CAM adapters. Its import namespace is `pytorch_grad_cam`. [grad-cam on PyPI](https://pypi.org/project/grad-cam/)

The current project virtual environment already has `torch`, `torchvision`, and `ultralytics` installed (versions observed: 2.14.1, 0.29.1, and 8.4.190). The root requirements also list NumPy, OpenCV, Pillow, LightGBM, CatBoost, and scikit-learn. No package was installed for this plan. Confirm Torch/Torchvision compatibility with the deployment device before installing anything; do not replace those packages just to add XAI.

## Performance cost per request

No timings have been measured yet; these are workload expectations to validate before release.

- **First CAM request for a process/model:** loading/caching the damage detector may dominate and can cost seconds. This is a cold-start cost, not the steady-state per-photo cost.
- **EigenCAM after the detector is warm:** one extra damage-model forward/activation capture plus projection, image resize, and JPEG write. Expect roughly one additional detector pass; CPU may take hundreds of milliseconds to a few seconds, and GPU should generally be faster. Actual latency depends on photo resolution, device, and YOLO input size.
- **Grad-CAM alternative:** one forward and backward pass for a selected detection, plus overlay; materially slower and more memory-intensive than EigenCAM. It is not the initial choice.
- **Fraud TreeSHAP:** one transformed row evaluated by three explainers. TreeSHAP is usually fast for one row, but serialized tree count and CPU load determine latency. Cache explainer objects, not explanations for different claim rows.
- **One-input counterfactuals:** requires repeated scoring of a copied row for each allowed alternate of each actually provided source input. Bound the number of alternatives and changed inputs; use batch scoring where the scorer permits. This will be the most variable part of the fraud request and should have a measured time budget and graceful “not available” response.

Benchmark warm and cold paths on the deployment CPU/GPU with representative image sizes and real saved estimators. Record elapsed time only; do not record features or explanation values. Add a configured maximum workload so unusually large image dimensions or counterfactual grids cannot monopolize a request worker.

## Risks and safeguards

- **Heatmap meaning:** EigenCAM is class-agnostic and can emphasize salient background regions. It is not a probability map, box confidence, evidence of damage, or proof that the model used a region causally. Keep the caption next to the image in both clients.
- **Model compatibility:** the `.pt` file is accessed through Ultralytics' PyTorch wrapper; the actual target layer and direct-forward output shape can vary by checkpoint/library version. Confirm the weight hash, layer, preprocessing equivalence, RGB orientation, and overlay alignment before serving results. Fail closed with a clear unavailable state and leave detector output unchanged.
- **Added inference cost:** CAM generation is on demand, cached privately, bounded to one stored photo at a time, and should not run during claim submission or detection processing.
- **SHAP output space:** exact per-model additivity applies only to the chosen model output and explainer settings. Do not imply the raw model-space contribution is an additive percent change in the ensemble rank score.
- **Approximate comparisons:** individual feature changes may break real-world correlations, especially among incident/claim date fields and engineered features. Rebuild derived columns for a single changed source input, label these as hypothetical rescores, and do not call them causal drivers.
- **Missing values:** existing scorer transformations use missing values and sentinels. Track whether a source was actually present so a default or `__missing__` representation never becomes a displayed driver.
- **Data population:** the fraud ensemble explanation uses the per-claim provided-input count from the fraud feature builder. Explanations do not improve model validity for Indian claims.
- **Sensitive data:** never log or persist fraud feature values or explanation payloads. Enforce investigator-only role checks on the fraud endpoint and owner scoping for claimant heatmaps; use private/no-store responses.
- **Private artifacts:** derive the cache location from a server-side document ID and model/config hash, normalize and constrain it under the upload root, and re-check claim/document ownership before serving. Do not accept a filesystem path from clients.
- **Client privacy:** mobile must fetch only its owned claim photo explanation. No fraud endpoint, score, per-model contribution, or fraud counterfactual is returned to claimant role.
- **Operational failure:** unavailable dependency, unsupported estimator, corrupt image, missing weights, or failed CAM should return an unavailable/error state without affecting the saved detection, claim status, or decision flow.

## Acceptance checks after approval

- A representative `cardd_best.pt` photo produces an aligned EigenCAM overlay without changing the existing finding objects or calibrated decisions.
- Heatmap requests require authentication, reject wrong claim ownership/non-photo IDs, and never serve an external filesystem path; the claimant can access only their own photo heatmaps.
- The fraud endpoint returns 403 for claimants and works only for investigator/admin roles.
- For LightGBM, CatBoost, and HistGBM individually, TreeSHAP base plus contributions reproduces the documented raw output within numerical tolerance; any model that fails is explicitly marked approximate or unavailable.
- Final ensemble rank score is displayed separately from raw model contributions; no aggregate is falsely described as additive.
- Counterfactual cases change one provided source input at a time, re-run the existing scorer on a copy, and report the changed final ensemble rank score. Missing/unprovided inputs never appear as drivers.
- Tests confirm fraud details never appear in claimant explanation responses, and logs contain no input or explanation values.
- Dashboard and claimant screen place the heatmap beside the corresponding source photo/detection boxes with the caption visible in light/dark themes and an accessible unavailable state.
- Cold/warm latency and peak memory are recorded on the intended deployment hardware before enabling the feature by default.
