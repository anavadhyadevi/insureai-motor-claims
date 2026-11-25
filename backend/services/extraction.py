"""Document field extraction using the OCR service."""
import logging
import sys
from pathlib import Path

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ml" / "06_ocr"))

_ocr_loaded = False
_ocr_service = None

try:
    from ocr_service import OCRService
    _ocr_service = OCRService()
    _ocr_loaded = True
except Exception as e:
    logger.warning("OCR service not available: %s", e)


def extract_fields(file_path: str, doc_type: str = "claim_form") -> dict:
    if not _ocr_loaded or _ocr_service is None:
        return {"fields": {}, "note": "OCR service not available."}
    try:
        result = _ocr_service.extract(file_path, doc_type)
        return {"fields": result["fields"], "note": result["note"]}
    except Exception as e:
        logger.exception("OCR extraction failed for %s", file_path)
        return {"fields": {}, "note": f"Extraction error: {str(e)[:100]}"}
