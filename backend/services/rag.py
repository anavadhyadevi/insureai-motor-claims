"""Lazy policy retrieval and answer generation for authenticated chat routes."""
from functools import lru_cache
from pathlib import Path
import re
import sys
from threading import Lock

from backend.config import settings

ROOT = Path(__file__).resolve().parents[2]
RAG_MODEL_DIR = ROOT / "ml" / "02_rag_model"
CHUNKS_PATH = ROOT / "data" / "rag" / "processed" / "chunks.jsonl"
INDEX_PATH = ROOT / "data" / "rag" / "processed" / "rag_retriever.joblib"

_load_lock = Lock()


class _IndexUnavailable(Exception):
    """The preprocessed RAG chunks/index are not usable."""


class _ProviderUnavailable(Exception):
    """Groq could not generate an answer."""


class _ProviderNotConfigured(_ProviderUnavailable):
    """Groq credentials or model configuration is absent."""


@lru_cache(maxsize=1)
def _load_retriever():
    """Load once per process; only called by an assistant request."""
    with _load_lock:
        if not CHUNKS_PATH.is_file():
            raise _IndexUnavailable("policy chunks are missing")
        if str(RAG_MODEL_DIR) not in sys.path:
            sys.path.insert(0, str(RAG_MODEL_DIR))
        try:
            from rag_service import RAGRetriever
            if not INDEX_PATH.is_file():
                raise _IndexUnavailable("saved policy index is missing")
            return RAGRetriever.load(INDEX_PATH)
        except Exception as exc:
            raise _IndexUnavailable("policy index could not be loaded") from exc


def _groq_answer(prompt: str) -> str:
    if not settings.groq_api_key:
        raise _ProviderNotConfigured("Groq key is not configured")
    if not settings.groq_model:
        raise _ProviderNotConfigured("Groq model is not configured")
    try:
        from groq import Groq

        response = Groq(api_key=settings.groq_api_key).chat.completions.create(
            model=settings.groq_model,
            messages=[
                {"role": "system", "content": "Answer in plain text without markdown or asterisks. Start with one direct sentence that answers the question. Then give up to 5 short lines beginning with '- ' covering the specifics from the context (limits, conditions, exclusions). Keep [Source N] citations. If the context only partly answers, say what it does cover and what it does not."},
                {"role": "user", "content": prompt},
            ],
            max_tokens=1024,
            temperature=0.1,
        )
        return response.choices[0].message.content or ""
    except Exception as exc:
        raise _ProviderUnavailable("Groq request failed") from exc


def _display_sources(retriever, sources: list[dict]) -> list[dict]:
    rows = retriever.chunks
    output = []
    for source in sources:
        matches = rows[rows["chunk_id"] == source["chunk_id"]]
        if matches.empty:
            continue
        chunk = matches.iloc[0]
        source_file = Path(str(chunk["source_file"])).name
        if not Path(source_file).suffix:
            source_file += ".md" if "faq" in source_file.lower() else ".pdf"
        start, end = source["page_start"], source["page_end"]
        output.append({
            "insurer": source.get("insurer", chunk.get("insurer", "Policy")),
            "filename": source_file,
            "page_start": start,
            "page_end": end,
            "passage": str(chunk.get("text", "")),
        })
    return output


def ask(question: str) -> dict:
    """Answer from public policy chunks; failures remain local to chat."""
    private_patterns = (
        r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
        r"\b(?:\+?91[ -]?)?[6-9]\d{9}\b",
        r"\b[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4}\b",
        r"\bpolicy\s*(?:number|no\.?|#)\s*[:#-]?\s*[A-Z0-9/-]{4,}\b",
        r"\bmy name is\s+[A-Z][a-z]+",
        r"\bI live in\s+[A-Z][a-z]+",
        r"\bI am in\s+[A-Z][a-z]+",
        r"\baccident (?:happened|occurred) in\s+[A-Z][a-z]+",
    )
    if any(re.search(pattern, question, flags=re.IGNORECASE) for pattern in private_patterns):
        return {"answer": "Please remove names, contact details, policy or vehicle numbers, and locations before asking.",
                "sources": []}
    try:
        retriever = _load_retriever()
    except _IndexUnavailable:
        return {"answer": "Policy index unavailable. Please try again later.", "sources": []}

    try:
        result = retriever.answer(question, llm_fn=_groq_answer, k=8)
        return {"answer": result["answer"],
                "sources": _display_sources(retriever, result.get("sources", []))}
    except _ProviderNotConfigured:
        return {"answer": "Assistant unavailable: Groq configuration is missing.", "sources": []}
    except _ProviderUnavailable:
        return {"answer": "The assistant is temporarily unavailable. Please try again later.", "sources": []}
    except Exception:
        return {"answer": "Policy index unavailable. Please try again later.", "sources": []}


def assess_coverage(_policy, _claim) -> dict:
    """Keep the claim coverage path as its existing non-RAG stub."""
    return {"clause_ref": None, "clause_text": None,
            "explanation": "Policy wording retrieval is not connected.",
            "coverage_status": "uncertain", "similarity_score": None}
