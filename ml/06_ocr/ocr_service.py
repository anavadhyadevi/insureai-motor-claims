"""InsureAI OCR Service — text extraction and field parsing from claim documents.

Handles both digital PDFs (native text layer) and scanned images (OCR via pymupdf).
Extracts structured fields from common Indian motor insurance documents:
  - Claim forms (policy number, claimant name, vehicle number, dates, amounts)
  - FIR copies (FIR number, police station, date, description)
  - Registration certificates (vehicle number, owner, chassis/engine numbers)
  - Repair estimates / invoices (amounts, garage name, item lines)

Usage:
    from ocr_service import OCRService
    svc = OCRService()
    result = svc.extract("path/to/document.pdf", doc_type="claim_form")
    # result = {"raw_text": "...", "fields": {...}, "confidence": 0.85, "note": "..."}
"""
import re
from pathlib import Path

import pymupdf
from PIL import Image


# Regex patterns for Indian motor insurance fields
PATTERNS = {
    "policy_number": [
        re.compile(r"(?:policy\s*(?:no|number|#)[.:;\s]*)\s*([A-Z0-9/-]{5,25})", re.I),
        re.compile(r"\b(\d{4}/\d{4,8}/\d{2,6}/\d{2})\b"),
        re.compile(r"\b([A-Z]{2,4}[-/]\d{6,12})\b"),
    ],
    "vehicle_number": [
        re.compile(r"(?:vehicle\s*(?:no|number|reg)[.:;\s]*)\s*([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{1,4})", re.I),
        re.compile(r"\b([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{1,4})\b"),
    ],
    "date": [
        re.compile(r"(?:date\s*(?:of\s*(?:loss|accident|incident|claim))?[.:;\s]*)\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})", re.I),
        re.compile(r"\b(\d{1,2}[./-]\d{1,2}[./-]\d{4})\b"),
    ],
    "amount": [
        re.compile(r"(?:(?:total|amount|sum|estimate|claimed)[.:;\s]*)\s*(?:Rs\.?\s*|INR\s*)?(\d[\d,]*\.?\d*)", re.I),
        re.compile(r"(?:Rs\.?\s*|INR\s*)(\d[\d,]*\.?\d*)", re.I),
    ],
    "name": [
        re.compile(r"(?:(?:name|insured|claimant|complainant|owner|proposer)\s*(?:name)?[.:;\s]*)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})(?=\s*\n|\s*$|\s*(?:vehicle|address|age|dob|phone|mob|email|policy|father))", re.I | re.M),
        re.compile(r"(?:(?:name|insured|claimant|complainant|owner|proposer)[.:;\s]*)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})", re.I),
    ],
    "fir_number": [
        re.compile(r"(?:FIR\s*(?:no|number|#)?[.:;\s]*)\s*(\d{1,6}/\d{2,4})", re.I),
        re.compile(r"(?:FIR\s*(?:no|number|#)?[.:;\s]*)\s*([A-Z0-9/-]{3,20})", re.I),
    ],
    "police_station": [
        re.compile(r"(?:(?:police\s*station|P\.?S\.?|PS)[.:;\s]*)\s*([A-Za-z][A-Za-z\s]{2,40}?)(?:\s*(?:dist|city|state|date|fir)|\n|$)", re.I),
    ],
    "chassis_number": [
        re.compile(r"(?:chassis\s*(?:no|number)?[.:;\s]*)\s*([A-Z0-9]{10,17})", re.I),
    ],
    "engine_number": [
        re.compile(r"(?:engine\s*(?:no|number)?[.:;\s]*)\s*([A-Z0-9]{6,20})", re.I),
    ],
    "make_model": [
        re.compile(r"(?:(?:make\s*(?:&|and)?\s*model|make\s*of\s*vehicle|make)[.:;\s]*)\s*([A-Z][a-z]+(?:\s+[A-Za-z0-9]+){0,3})", re.I),
    ],
    "garage_name": [
        re.compile(r"(?:garage|workshop|service\s*(?:center|centre))[.:;\s]*\s*([A-Za-z][A-Za-z\s&.]{3,50}?)(?:\s*(?:addr|ph|tel|mob|contact)|\n|$)", re.I),
    ],
}

# Which fields to extract per document type
DOC_TYPE_FIELDS = {
    "claim_form": ["policy_number", "vehicle_number", "name", "date", "amount", "make_model"],
    "fir": ["fir_number", "police_station", "date", "name", "vehicle_number"],
    "rc": ["vehicle_number", "name", "chassis_number", "engine_number", "make_model"],
    "repair_estimate": ["amount", "garage_name", "vehicle_number", "date"],
    "invoice": ["amount", "garage_name", "vehicle_number", "date"],
}


class OCRService:
    """Extract text and structured fields from uploaded documents."""

    def extract_text_from_pdf(self, file_path: str) -> tuple[str, float]:
        """Extract text from a PDF. Returns (text, confidence).
        Uses native text layer first; falls back to OCR if text is sparse."""
        doc = pymupdf.open(file_path)
        pages_text = []
        for page in doc:
            text = page.get_text("text")
            pages_text.append(text)
        doc.close()
        full_text = "\n\n".join(pages_text).strip()

        if len(full_text) > 50:
            return full_text, 0.95

        # Sparse text — likely a scanned PDF, try OCR via pymupdf
        doc = pymupdf.open(file_path)
        ocr_pages = []
        for page in doc:
            pix = page.get_pixmap(dpi=300)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            ocr_text = self._ocr_image(img)
            ocr_pages.append(ocr_text)
        doc.close()
        ocr_full = "\n\n".join(ocr_pages).strip()

        if len(ocr_full) > len(full_text):
            return ocr_full, 0.70
        return full_text, 0.50

    def extract_text_from_image(self, file_path: str) -> tuple[str, float]:
        """Extract text from an image file (jpg, png)."""
        img = Image.open(file_path).convert("RGB")
        text = self._ocr_image(img)
        confidence = 0.75 if len(text) > 30 else 0.40
        return text, confidence

    def _ocr_image(self, img: Image.Image) -> str:
        """Run OCR on a PIL Image using pymupdf."""
        import io
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)
        doc = pymupdf.open(stream=buf.read(), filetype="png")
        page = doc[0]
        # pymupdf textpage extraction works on rasterized images
        text = page.get_text("text")
        doc.close()
        return text.strip()

    def parse_fields(self, text: str, doc_type: str) -> dict:
        """Extract structured fields from raw text using regex patterns."""
        fields = {}
        target_fields = DOC_TYPE_FIELDS.get(doc_type, list(PATTERNS.keys()))

        for field_name in target_fields:
            patterns = PATTERNS.get(field_name, [])
            for pat in patterns:
                match = pat.search(text)
                if match:
                    value = match.group(1).strip()
                    value = re.sub(r"\s+", " ", value)
                    if field_name == "amount":
                        value = value.replace(",", "")
                    if field_name == "vehicle_number":
                        value = value.upper().replace(" ", "")
                    if value and len(value) >= 2:
                        fields[field_name] = value
                        break
        return fields

    def extract(self, file_path: str, doc_type: str = "claim_form") -> dict:
        """Full pipeline: extract text → parse fields → return structured result."""
        path = Path(file_path)
        if not path.exists():
            return {"raw_text": "", "fields": {}, "confidence": 0.0,
                    "note": "File not found."}

        suffix = path.suffix.lower()

        if suffix == ".pdf":
            raw_text, confidence = self.extract_text_from_pdf(file_path)
        elif suffix in (".jpg", ".jpeg", ".png", ".bmp", ".tiff", ".tif"):
            raw_text, confidence = self.extract_text_from_image(file_path)
        else:
            return {"raw_text": "", "fields": {}, "confidence": 0.0,
                    "note": f"Unsupported file type: {suffix}"}

        if not raw_text:
            return {"raw_text": "", "fields": {}, "confidence": confidence,
                    "note": "No text could be extracted from this document."}

        fields = self.parse_fields(raw_text, doc_type)

        note = self._build_note(fields, doc_type, confidence)

        return {
            "raw_text": raw_text[:5000],
            "fields": fields,
            "confidence": round(confidence, 2),
            "note": note,
        }

    def _build_note(self, fields: dict, doc_type: str, confidence: float) -> str:
        expected = DOC_TYPE_FIELDS.get(doc_type, [])
        found = [f for f in expected if f in fields]
        missing = [f for f in expected if f not in fields]

        parts = []
        if found:
            parts.append(f"Extracted: {', '.join(f.replace('_', ' ') for f in found)}.")
        if missing:
            parts.append(f"Could not find: {', '.join(f.replace('_', ' ') for f in missing)}.")
        if confidence < 0.60:
            parts.append("Low confidence — document may be blurry or handwritten.")
        return " ".join(parts) if parts else "Document processed."


def extract_fields_from_file(file_path: str, doc_type: str = "claim_form") -> dict:
    """Convenience function matching the backend's extraction.py interface."""
    svc = OCRService()
    result = svc.extract(file_path, doc_type)
    return {"fields": result["fields"], "note": result["note"]}
