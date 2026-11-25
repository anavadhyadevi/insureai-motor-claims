from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import User, UserDocument
from backend.schemas import UserDocumentOut
from backend.security import current_user
from backend.services.storage import (
    MAX_UPLOAD_BYTES,
    delete_private_upload,
    resolve_private_path,
    save_user_document_bytes,
)

router = APIRouter(prefix="/api/user-documents", tags=["user documents"])
ALLOWED_LABELS = {"driving_licence", "vehicle_rc", "identity_document", "other"}
IMAGE_TYPES = {"JPEG": (".jpg", "image/jpeg"), "PNG": (".png", "image/png")}


@router.get("", response_model=list[UserDocumentOut])
def list_user_documents(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return db.scalars(select(UserDocument).where(UserDocument.user_id == user.user_id)
                      .order_by(UserDocument.uploaded_at.desc())).all()


@router.post("", response_model=UserDocumentOut, status_code=201)
async def upload_user_document(
    label: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if label not in ALLOWED_LABELS:
        raise HTTPException(422, "Unsupported document label")
    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if not contents:
        raise HTTPException(422, "Uploaded file is empty")
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File exceeds the 20 MB upload limit")
    try:
        image = Image.open(BytesIO(contents))
        image_format = image.format
        image.verify()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Upload a valid JPEG or PNG image") from exc
    if image_format not in IMAGE_TYPES:
        raise HTTPException(422, "Upload a valid JPEG or PNG image")

    suffix, content_type = IMAGE_TYPES[image_format]
    path = save_user_document_bytes(contents, suffix)
    document = UserDocument(user_id=user.user_id, label=label, file_path=str(path), content_type=content_type)
    try:
        db.add(document)
        db.commit()
        db.refresh(document)
    except Exception:
        db.rollback()
        delete_private_upload(str(path))
        raise
    return document


@router.get("/{document_id}/file")
def get_user_document_file(
    document_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    document = db.scalar(select(UserDocument).where(
        UserDocument.user_document_id == document_id,
        UserDocument.user_id == user.user_id,
    ))
    if not document:
        raise HTTPException(404, "Document not found")
    path = resolve_private_path(document.file_path)
    return FileResponse(path, media_type=document.content_type,
                        headers={"X-Content-Type-Options": "nosniff"})


@router.delete("/{document_id}", status_code=204)
def delete_user_document(
    document_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    document = db.scalar(select(UserDocument).where(
        UserDocument.user_document_id == document_id,
        UserDocument.user_id == user.user_id,
    ))
    if not document:
        raise HTTPException(404, "Document not found")
    path = document.file_path
    db.delete(document)
    db.commit()
    delete_private_upload(path)
