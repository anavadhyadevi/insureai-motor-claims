from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile

from backend.config import settings

ALLOWED_TYPES = {"claim_form", "fir", "rc", "repair_estimate", "invoice", "photo"}
MAX_UPLOAD_BYTES = 20 * 1024 * 1024


def _size_limit_label(limit: int) -> str:
    mib = 1024 * 1024
    return f"{limit // mib} MB" if limit % mib == 0 else f"{limit} bytes"


async def save_upload(claim_id: int, upload: UploadFile) -> Path:
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    safe_ext = Path(upload.filename or "upload.bin").suffix.lower()[:10]
    target = settings.upload_dir / f"claim_{claim_id}_{uuid4().hex}{safe_ext}"
    contents = await upload.read()
    if not contents:
        raise HTTPException(422, "Uploaded file is empty")
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File exceeds the {_size_limit_label(MAX_UPLOAD_BYTES)} upload limit")
    target.write_bytes(contents)
    return target


def save_user_document_bytes(contents: bytes, suffix: str) -> Path:
    directory = settings.upload_dir / "user_documents"
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / f"{uuid4().hex}{suffix}"
    target.write_bytes(contents)
    return target


def resolve_private_path(value: str) -> Path:
    path = Path(value).resolve()
    if settings.upload_dir.resolve() not in path.parents:
        raise HTTPException(404, "File not found")
    if not path.is_file():
        raise HTTPException(404, "File not found")
    return path


def delete_private_upload(value: str) -> None:
    path = Path(value).resolve()
    if settings.upload_dir.resolve() not in path.parents:
        raise HTTPException(404, "File not found")
    path.unlink(missing_ok=True)
