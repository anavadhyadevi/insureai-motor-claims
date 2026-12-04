from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend.routers import documents as document_routes
from backend.security import require_roles
from backend.services import model_xai


def test_heatmap_role_guard_rejects_claimants():
    guard = require_roles("investigator", "admin")
    request = SimpleNamespace(state=SimpleNamespace(), client=None)
    with pytest.raises(HTTPException) as error:
        guard(request, user=SimpleNamespace(role="claimant", user_id=12))
    assert error.value.status_code == 403


def test_heatmap_cache_path_is_private_and_keyed_by_photo_and_model(tmp_path, monkeypatch):
    monkeypatch.setattr(model_xai.settings, "upload_dir", tmp_path)
    photo = tmp_path / "stored-photo.jpg"
    photo.write_bytes(b"stored photo bytes")
    weights = tmp_path / "cardd_best.pt"
    weights.write_bytes(b"model weights")

    first = model_xai.heatmap_cache_path(44, photo, weights)
    repeated = model_xai.heatmap_cache_path(44, photo, weights)
    assert first == repeated
    assert first.is_relative_to((tmp_path / "model_explanations" / "heatmaps").resolve())
    assert "stored-photo" not in str(first)

    photo.write_bytes(b"different stored photo")
    assert model_xai.heatmap_cache_path(44, photo, weights) != first


def test_heatmap_route_uses_only_owned_stored_photo_and_private_response(tmp_path, monkeypatch):
    monkeypatch.setattr(document_routes, "owned_claim", lambda claim_id, user, db: SimpleNamespace(claim_id=claim_id))
    source = tmp_path / "source.jpg"
    source.write_bytes(b"private source")
    response_path = tmp_path / "private-heatmap.jpg"
    response_path.write_bytes(b"overlay")
    monkeypatch.setattr(document_routes, "resolve_private_path", lambda path: Path(path))
    monkeypatch.setattr(document_routes, "generate_damage_heatmap", lambda path, document_id: response_path)

    class FakeDb:
        def scalar(self, _query):
            return SimpleNamespace(document_id=9, claim_id=3, doc_type="photo", file_path=str(source))

    result = document_routes.get_damage_heatmap(3, 9, SimpleNamespace(role="investigator"), FakeDb())
    assert Path(result.path) == response_path
    assert result.headers["cache-control"] == "private, no-store"
    assert result.headers["x-heatmap-caption"] == model_xai.HEATMAP_CAPTION
