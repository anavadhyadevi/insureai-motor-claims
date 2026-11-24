"""Policy retrieval and assistant knowledge base stub."""


def assess_coverage(_policy, _claim) -> dict:
    return {"clause_ref": None, "clause_text": None,
            "explanation": "Policy wording retrieval is not connected.",
            "coverage_status": "uncertain", "similarity_score": None}


def ask(_question: str) -> dict:
    return {"answer": "The insurance assistant knowledge base is not connected yet.",
            "sources": ["Not connected"]}
