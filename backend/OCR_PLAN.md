# OCR Integration Plan

## Scope and constraints

This is an implementation plan only. No application code or tests have been changed or run. The OCR module at `ml/06_ocr/ocr_service.py` will remain read-only; extraction will be informational for investigators and will not affect routing or approve, reject, or flag a claim. No changes are planned in `ml/`, `data/`, auth, mobile, or navigation.

## Findings from the requested code review

- `ml/06_ocr/ocr_service.py` exposes `extract()` with `raw_text`, `fields`, `confidence`, and `note`. It imports PyMuPDF (`pymupdf`) and Pillow. Its confidence values (including 0.95, 0.70, and 0.75) are fixed module values, not measured accuracy. Its image path does not provide real OCR when it cannot obtain text.
- `backend/services/extraction.py` is currently a stub returning empty fields and “Document extraction is not connected.”
- `backend/routers/documents.py` saves the uploaded file and currently calls the extraction stub for every document type, including photos. It stores only the returned `fields` in `claim_documents.extracted_fields`.
- `backend/services/decision.py` currently examines whether `extracted_fields` is empty and can add a low-confidence evidence item. This means extraction can currently affect recommendation evidence/routing. The existing “Document extraction is not connected, so document fields have not been verified.” reason must remain present after integration, and the decision service must stop inspecting extracted fields entirely.
- `backend/routers/evidence.py` returns an investigator/admin-specific `document_files` list. Claimants receive a separate sanitized response, so extracted fields should be added only to the existing investigator/admin document payload.
- `dashboard/src/pages/ClaimDetail.jsx` reads `explanation.document_files` and renders the “Documents and photos” card through `ClaimFiles`. It is the natural location for a separate investigator “Extracted document fields” section. `ClaimFiles` already handles actual file previews and does not need OCR-specific changes.
- `backend/main.py` adds `ml/03_fraud_model` to `sys.path` before application imports. The OCR directory can be added alongside it using the same root-relative startup pattern.
- The OCR module imports `pymupdf` and Pillow. Pillow is already used by backend code. PyMuPDF was missing from the root `requirements.txt`, but version `2.1` is present in the existing virtual environment; implementation will declare `pymupdf==2.1` without installing it.
- The counterfactual helper `backend/services/claim_xai.py` also reads `extracted_fields` to simulate route changes from OCR confidence. That dependence must be removed along with the decision service's confidence logic.

## Proposed implementation

### Backend

1. `backend/main.py`: add the absolute root-relative `ml/06_ocr` directory to `sys.path` at startup, matching the fraud scorer pattern.
2. `backend/services/extraction.py`: replace the stub with a narrow wrapper around the read-only OCR service. Return a stable JSON-safe object with `fields`, a clearly named `text_layer_confidence` (copied from the module's fixed confidence value), and `note`. Do not store or return `raw_text`. Add one normalizer that accepts both legacy bare field maps and the structured shape.
3. For `claim_form`, `fir`, `rc`, `repair_estimate`, and `invoice`, invoke extraction after storage. Skip `photo` entirely and keep its extracted fields empty. Any OCR exception or unreadable non-empty file must be caught; create the document anyway with empty fields and a note explaining extraction failed. If an image produces no text/fields, store empty fields and the exact note `Image text extraction is not available`; never infer or fabricate field values.
4. `backend/routers/documents.py`: store the wrapper result in the existing `claim_documents.extracted_fields` JSON column as `{fields, text_layer_confidence, note}` (or the agreed equivalent). Keep the claimant upload response generic and do not include extracted values. Never log OCR text, extracted values, filenames, or personal data.
5. `backend/services/decision.py` and `backend/services/claim_xai.py`: remove all decision and counterfactual logic based on extracted field presence or confidence. Preserve the current “Document extraction is not connected, so document fields have not been verified.” evidence reason. No OCR result may influence a recommendation or simulated route.
6. `backend/routers/evidence.py`: include normalized extraction metadata only in the already investigator/admin-only `document_files` response. Accept both historical bare field mappings and the structured shape; do not add fields to claimant responses.

### Dashboard

7. `dashboard/src/pages/ClaimDetail.jsx`: add an “Extracted document fields” section, rendering extracted values grouped under each document. Prefix every displayed field with the exact label “Extracted automatically, needs checking”. Display the confidence as “Text-layer confidence” and show the extraction note. Do not display raw text. The dashboard is investigator-facing and uses its existing authenticated claim explanation request.

## Tests to add and run after approval

Add `backend/tests/test_ocr_extraction.py` using the existing backend test fixtures/patterns, with fake data only:

- Generate a small in-memory/sample PDF containing fake values; upload as an allowed document type and assert parsed fields plus the text-layer confidence label/value and note are persisted.
- Upload a corrupt but non-empty PDF and assert the upload still succeeds, fields are empty, and a failure note is stored.
- Request the claim explanation as the claimant and assert no extracted fields or extraction metadata are present; request it as an investigator and assert the document extraction payload is present.
- Assert a recommendation with/without extracted fields retains the same routing behavior and the existing “documents not verified” reason.

Run the focused test and the backend test suite requested for implementation; do not run lint or TypeScript checks.

## Planned file list

- `backend/OCR_PLAN.md` (this plan; create now)
- `backend/main.py`
- `backend/services/extraction.py`
- `backend/routers/documents.py`
- `backend/services/decision.py`
- `backend/services/claim_xai.py`
- `backend/routers/evidence.py`
- `requirements.txt` (declare the already-installed PyMuPDF version; do not install)
- `dashboard/src/pages/ClaimDetail.jsx`
- `backend/tests/test_ocr_extraction.py`

No changes are planned to `ml/`, `data/`, backend auth, mobile, or navigation. No model/table migration is expected because `claim_documents.extracted_fields` already exists.

## Risks and compatibility notes

- If PyMuPDF is missing from the runtime, extraction will consistently fail gracefully until the dependency is available; uploads will continue to succeed and show a failure note. The dependency manifest should be checked before implementation.
- Persisting extraction metadata under the existing JSON column changes its internal shape from a bare fields mapping to a structured record. All readers must be updated together; the decision engine will intentionally ignore it. Claimant response sanitization is mandatory.
- The dashboard should render untrusted extracted strings as ordinary React text, never as HTML.
- The OCR module's confidence values are not accuracy estimates. UI and API naming must call them “text-layer confidence” and must not describe them as accuracy.
