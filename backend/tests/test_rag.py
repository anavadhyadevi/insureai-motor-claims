import pandas as pd

from backend.services import rag


def _retriever(answer="Grounded answer"):
    class FakeRetriever:
        chunks = pd.DataFrame([{
            "chunk_id": "chunk-1",
            "source_file": "bajaj_package_addons",
            "text": "The policy covers the listed add-on subject to its terms.",
        }])

        def answer(self, _question, llm_fn, k=5):
            text = llm_fn("policy-only prompt")
            return {
                "answer": text or answer,
                "sources": [{
                    "chunk_id": "chunk-1", "insurer": "Bajaj Allianz",
                    "page_start": 12, "page_end": 13,
                }],
            }

    return FakeRetriever()


def _token(client):
    response = client.post("/api/auth/register", json={
        "name": "RAG Test", "email": "rag-test@example.com", "password": "safe-password-123",
    })
    assert response.status_code == 201
    return response.json()["access_token"]


def _headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_rag_key_missing_returns_clear_message(client, monkeypatch):
    monkeypatch.setattr(rag, "_load_retriever", lambda: _retriever())
    monkeypatch.setattr(rag.settings, "groq_api_key", None)
    monkeypatch.setattr(rag.settings, "groq_model", "test-model")
    response = client.post("/api/assistant/ask", headers=_headers(_token(client)),
                           json={"question": "What is covered?"})
    assert response.status_code == 200
    assert "configuration is missing" in response.json()["answer"]
    assert response.json()["sources"] == []


def test_rag_groq_error_returns_safe_message(client, monkeypatch):
    monkeypatch.setattr(rag, "_load_retriever", lambda: _retriever())

    def fail(_prompt):
        raise rag._ProviderUnavailable("private provider details")

    monkeypatch.setattr(rag, "_groq_answer", fail)
    response = client.post("/api/rag/ask", headers=_headers(_token(client)),
                           json={"question": "What is covered?"})
    assert response.status_code == 200
    assert response.json() == {
        "answer": "The assistant is temporarily unavailable. Please try again later.",
        "sources": [],
    }
    assert "private provider details" not in response.text


def test_rag_missing_index_returns_policy_index_message(client, monkeypatch, tmp_path):
    chunks = tmp_path / "chunks.jsonl"
    chunks.write_text("{}\n", encoding="utf-8")
    monkeypatch.setattr(rag, "CHUNKS_PATH", chunks)
    monkeypatch.setattr(rag, "INDEX_PATH", tmp_path / "rag_retriever.joblib")
    rag._load_retriever.cache_clear()
    response = client.post("/api/assistant/ask", headers=_headers(_token(client)),
                           json={"question": "What is covered?"})
    assert response.status_code == 200
    assert response.json() == {
        "answer": "Policy index unavailable. Please try again later.",
        "sources": [],
    }


def test_rag_success_returns_display_sources(client, monkeypatch):
    monkeypatch.setattr(rag, "_load_retriever", lambda: _retriever())
    monkeypatch.setattr(rag, "_groq_answer", lambda _prompt: "Grounded answer")
    response = client.post("/api/rag/ask", headers=_headers(_token(client)),
                           json={"question": "What is covered?"})
    assert response.status_code == 200
    assert response.json() == {
        "answer": "Grounded answer",
        "sources": [{
            "insurer": "Bajaj Allianz", "filename": "bajaj_package_addons.pdf",
            "page_start": 12, "page_end": 13,
            "passage": "The policy covers the listed add-on subject to its terms.",
        }],
    }


def test_both_rag_endpoints_require_authentication(client):
    payload = {"question": "What is covered?"}
    assert client.post("/api/assistant/ask", json=payload).status_code == 401
    assert client.post("/api/rag/ask", json=payload).status_code == 401
