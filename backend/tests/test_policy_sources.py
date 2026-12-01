from backend.routers import policies


def test_policy_source_serves_only_allowlisted_pdf_from_rag_corpus(client, tmp_path, monkeypatch):
    raw_root = tmp_path / "data" / "rag" / "raw"
    pdf = raw_root / "bajaj_allianz" / "bajaj_package_addons.pdf"
    pdf.parent.mkdir(parents=True)
    pdf.write_bytes(b"%PDF-1.4\npublic policy PDF")
    uploads = tmp_path / "backend" / "private_uploads" / "claimant.pdf"
    uploads.parent.mkdir(parents=True)
    uploads.write_bytes(b"claimant upload")
    monkeypatch.setattr(policies, "POLICY_PDF_ROOT", raw_root)

    response = client.get("/api/policies/source/bajaj_package_addons.pdf")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-1.4")
    assert "claimant" not in response.text.lower()


def test_policy_source_rejects_unknown_and_traversal_filenames(client):
    for filename in (
        "../../backend/private_uploads/claimant.pdf",
        "%2e%2e%2fbackend%2fprivate_uploads%2fclaimant.pdf",
        "claimant.pdf",
    ):
        response = client.get(f"/api/policies/source/{filename}")
        assert response.status_code == 404
