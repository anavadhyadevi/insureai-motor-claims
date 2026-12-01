"""Safe wrapper around the read-only OCR module."""
from pathlib import Path


def normalize_extracted_fields(value) -> dict:
    """Normalize both legacy bare field maps and the current stored shape."""
    if not isinstance(value, dict):
        return {"fields": {}, "text_layer_confidence": None, "note": ""}
    if "fields" in value and isinstance(value.get("fields"), dict) and (
        "text_layer_confidence" in value or "note" in value
    ):
        return {
            "fields": value.get("fields") or {},
            "text_layer_confidence": value.get("text_layer_confidence"),
            "note": value.get("note") or "",
        }
    return {"fields": value, "text_layer_confidence": None, "note": ""}


def extract_fields(file_path: str, doc_type: str = "claim_form") -> dict:
    """Return structured extracted fields without exposing the OCR text layer."""
    try:
        from ocr_service import OCRService

        result = OCRService().extract(file_path, doc_type=doc_type)
        fields = result.get("fields") if isinstance(result, dict) else None
        fields = fields if isinstance(fields, dict) else {}
        note = result.get("note", "") if isinstance(result, dict) else ""
        if Path(file_path).suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".tiff", ".tif"}:
            if not result.get("raw_text"):
                note = "Image text extraction is not available"
                fields = {}
        return {
            "fields": fields,
            "text_layer_confidence": result.get("confidence") if isinstance(result, dict) else None,
            "note": note or "No text could be extracted from this document.",
        }
    except Exception:
        # The upload path must not depend on OCR readability or availability.
        return {"fields": {}, "text_layer_confidence": None,
                "note": "Text extraction failed; the document was received."}
