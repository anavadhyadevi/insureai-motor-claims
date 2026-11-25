from io import BytesIO
from pathlib import Path

from PIL import Image
import pytest
from sqlalchemy import select

from backend.models import UserDocument
from backend.services import storage
from backend.tests.test_api import headers, register


@pytest.fixture(autouse=True)
def fast_password_hash(monkeypatch):
    from backend.routers import auth
    monkeypatch.setattr(auth, "hash_password", lambda _password: "test-hash")


def image_bytes(image_format="JPEG"):
    output = BytesIO()
    Image.new("RGB", (12, 12), color="blue").save(output, format=image_format)
    return output.getvalue()


def test_user_documents_are_private_uploadable_openable_and_deletable(client, db_session, monkeypatch, tmp_path):
    monkeypatch.setattr(storage.settings, "upload_dir", tmp_path)
    owner_token = register(client, "docowner@example.com")
    other_token = register(client, "docother@example.com")
    owner = headers(owner_token)
    other = headers(other_token)
    payload = {"label": (None, "driving_licence"), "file": ("personal.jpg", image_bytes(), "image/jpeg")}

    assert client.get("/api/user-documents").status_code == 401
    uploaded = client.post("/api/user-documents", headers=owner, files=payload)
    assert uploaded.status_code == 201, uploaded.text
    document = uploaded.json()
    assert set(document) == {"user_document_id", "label", "content_type", "uploaded_at"}
    assert client.get("/api/user-documents", headers=owner).json()[0]["label"] == "driving_licence"
    assert client.get("/api/user-documents", headers=other).json() == []

    file_response = client.get(f"/api/user-documents/{document['user_document_id']}/file", headers=owner)
    assert file_response.status_code == 200
    assert file_response.content == image_bytes()
    assert client.get(f"/api/user-documents/{document['user_document_id']}/file", headers=other).status_code == 404
    assert client.delete(f"/api/user-documents/{document['user_document_id']}", headers=other).status_code == 404

    saved_path = db_session.scalar(select(UserDocument)).file_path
    assert storage.resolve_private_path(saved_path).is_file()
    deleted = client.delete(f"/api/user-documents/{document['user_document_id']}", headers=owner)
    assert deleted.status_code == 204
    assert not Path(saved_path).exists()
    assert client.get("/api/user-documents", headers=owner).json() == []


def test_user_document_validation_rejects_bad_label_empty_unsupported_and_oversize(client, monkeypatch, tmp_path):
    monkeypatch.setattr(storage.settings, "upload_dir", tmp_path)
    owner = headers(register(client, "docvalidation@example.com"))
    valid_image = image_bytes()

    assert client.post("/api/user-documents", headers=owner, files={
        "label": (None, "passport"), "file": ("doc.jpg", valid_image, "image/jpeg"),
    }).status_code == 422
    assert client.post("/api/user-documents", headers=owner, files={
        "label": (None, "other"), "file": ("empty.jpg", b"", "image/jpeg"),
    }).status_code == 422
    assert client.post("/api/user-documents", headers=owner, files={
        "label": (None, "other"), "file": ("fake.pdf", b"%PDF-not-an-image", "application/pdf"),
    }).status_code == 422

    from backend.routers import user_documents
    monkeypatch.setattr(user_documents, "MAX_UPLOAD_BYTES", 4)
    response = client.post("/api/user-documents", headers=owner, files={
        "label": (None, "other"), "file": ("large.jpg", valid_image, "image/jpeg"),
    })
    assert response.status_code == 413
    assert list(tmp_path.rglob("*")) == []
