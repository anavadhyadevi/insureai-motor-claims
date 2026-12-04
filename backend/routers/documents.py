import hashlib
import io
import mimetypes

import imagehash
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import ClaimDocument, DamageFinding, Recommendation, User
from backend.security import current_user, owned_claim, require_roles
from backend.services.extraction import extract_fields
from backend.services.storage import ALLOWED_TYPES, resolve_private_path, save_upload
from backend.services.vision import analyse
from backend.services.privacy import claimant_findings
from backend.services.audit import record
from backend.services.fraud import find_photo_duplicate_matches
from backend.services.model_xai import generate_damage_heatmap, HEATMAP_CAPTION

router = APIRouter(prefix="/api/claims", tags=["documents"])


async def _upload(claim_id: int, doc_type: str, file: UploadFile, user: User, db: Session):
    if doc_type not in ALLOWED_TYPES:
        raise HTTPException(422, "Unsupported doc_type")
    claim = owned_claim(claim_id, user, db)
    # Preserve first-filing uploads before the existing /submit assessment runs.
    initial_submission = claim.status == "Submitted" and db.scalar(
        select(Recommendation.recommendation_id).where(Recommendation.claim_id == claim_id).limit(1)
    ) is None
    if claim.status != "Documents requested" and not initial_submission:
        raise HTTPException(409, "Documents can only be added when documents are requested.")
    path = await save_upload(claim_id, file)
    digest = None
    if doc_type == "photo":
        try:
            image = Image.open(path).convert("RGB")
        except (UnidentifiedImageError, OSError):
            path.unlink(missing_ok=True)
            raise HTTPException(422, "Photo is not a valid image")
        digest = str(imagehash.phash(image))
    extraction = ({"fields": {}, "text_layer_confidence": None, "note": "Photo received."}
                  if doc_type == "photo" else extract_fields(str(path), doc_type=doc_type))
    original_filename = (file.filename or "upload.bin").replace("\\", "/").rsplit("/", 1)[-1] or "upload.bin"
    document = ClaimDocument(claim_id=claim_id, doc_type=doc_type, file_path=str(path),
                             original_filename=original_filename, content_type=file.content_type,
                             image_hash=digest,
                             extracted_fields=extraction)
    db.add(document); db.flush()
    if user.role == "claimant":
        record(db, claim, "claimant", str(user.user_id), "claimant_evidence_added",
               {"document_id": document.document_id, "doc_type": doc_type})
        if doc_type == "photo" and claim.status == "Documents requested":
            matches = find_photo_duplicate_matches(db, claim_id, [document])
            record(db, claim, "system", "photo-duplicate-check", "photo_duplicate_check",
                   {"phase": "upload", "checked_photo_ids": [document.document_id], "matches": matches})
    if doc_type == "photo":
        result = analyse(image)
        for finding in result.get("findings", []):
            db.add(DamageFinding(claim_id=claim_id, document_id=document.document_id,
                                 part=finding["part"], damage_type=finding["damage"], severity=finding.get("severity"),
                                 confidence=finding["confidence"], damage_confidence=finding.get("damage_confidence"),
                                 damage_status=finding["damage_status"], part_confidence=finding.get("part_confidence"),
                                 needs_review=bool(finding["needs_review"]), note=finding.get("note"), box=finding["box"]))
    db.commit(); db.refresh(document)
    response_findings = result.get("findings", []) if doc_type == "photo" else []
    extraction_note = extraction["note"]
    if user.role == "claimant":
        response_findings = claimant_findings(response_findings)
        extraction_note = "Document received."
    return {"document_id": document.document_id, "claim_id": claim_id, "doc_type": doc_type,
            "image_hash": digest, "extraction_note": extraction_note, "findings": response_findings}


@router.post("/{claim_id}/documents", status_code=201)
async def upload_document(claim_id: int, doc_type: str = Form(...), file: UploadFile = File(...),
                          user: User = Depends(current_user), db: Session = Depends(get_db)):
    return await _upload(claim_id, doc_type, file, user, db)


@router.post("/{claim_id}/photos", status_code=201)
async def upload_photo(claim_id: int, file: UploadFile = File(...),
                       user: User = Depends(current_user), db: Session = Depends(get_db)):
    return await _upload(claim_id, "photo", file, user, db)


@router.get("/{claim_id}/documents/{document_id}/file")
def get_file(claim_id: int, document_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owned_claim(claim_id, user, db)
    doc = db.scalar(select(ClaimDocument).where(ClaimDocument.document_id == document_id,
                                                ClaimDocument.claim_id == claim_id))
    if not doc:
        raise HTTPException(404, "Document not found")
    content_type = (doc.content_type or
                    mimetypes.guess_type(doc.original_filename or doc.file_path)[0] or
                    "application/octet-stream")
    return FileResponse(resolve_private_path(doc.file_path), media_type=content_type,
                        filename=doc.original_filename or f"document-{doc.document_id}",
                        headers={"X-Content-Type-Options": "nosniff"})


@router.get("/{claim_id}/documents/{document_id}/heatmap")
def get_damage_heatmap(
    claim_id: int,
    document_id: int,
    _user: User = Depends(require_roles("investigator", "admin")),
    db: Session = Depends(get_db),
):
    """Serve an on-demand heatmap only to investigator/admin dashboard users."""
    owned_claim(claim_id, _user, db)
    doc = db.scalar(select(ClaimDocument).where(
        ClaimDocument.document_id == document_id,
        ClaimDocument.claim_id == claim_id,
        ClaimDocument.doc_type == "photo",
    ))
    if doc is None:
        raise HTTPException(404, "Photo not found")
    source_path = resolve_private_path(doc.file_path)
    try:
        heatmap_path = generate_damage_heatmap(source_path, doc.document_id)
    except Exception:
        # Avoid returning exception detail that could include private paths or data.
        raise HTTPException(503, "Damage heatmap is unavailable.") from None
    return FileResponse(
        heatmap_path,
        media_type="image/jpeg",
        filename=f"photo-{doc.document_id}-heatmap.jpg",
        content_disposition_type="inline",
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
            "X-Heatmap-Caption": HEATMAP_CAPTION,
        },
    )
