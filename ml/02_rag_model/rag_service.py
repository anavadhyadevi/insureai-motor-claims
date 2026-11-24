"""InsureAI RAG Service — saveable retrieval pipeline.

Build from chunks:
    from rag_service import RAGRetriever
    retriever = RAGRetriever.build("data/rag/processed/chunks.jsonl")
    retriever.save("data/rag/processed/rag_retriever.joblib")

Load and use:
    retriever = RAGRetriever.load("data/rag/processed/rag_retriever.joblib")
    result = retriever.answer("What does Tyre Safeguard cover?", llm_fn=my_llm)
"""
import re, json
from pathlib import Path
import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer, CountVectorizer, ENGLISH_STOP_WORDS
from sklearn.preprocessing import normalize
import joblib


STOP = set(ENGLISH_STOP_WORDS) | {"policy", "insured", "company", "cover", "shall", "will", "under"}
GENERIC = {"add", "on", "cover", "under", "private", "car", "policy", "insurance",
           "the", "of", "and", "to", "for", "a"}
INSURER_WORDS = {"icici": ["icici"], "bajaj": ["bajaj"], "sbi": ["sbi"]}
K1, B = 1.5, 0.75
TOP_K = 5
ADDON_BOOST, INSURER_BOOST, FAQ_BOOST = 0.6, 0.4, 0.3

SYSTEM_PROMPT = """You are an expert motor insurance assistant for Indian insurance policies (Bajaj Allianz, ICICI Lombard, SBI General).

RULES:
1. Answer ONLY from the provided context passages. Do not use outside knowledge.
2. Answer using all relevant information from the provided context passages. If the context provides partial but useful information, present what is available. Only say "I could not find this information in the available policy documents." when the context contains NO relevant information at all.
3. Cite your sources using [Source N] markers that reference the passage numbers.
4. Include the insurer name, add-on name (if applicable), and page numbers in your citations.
5. Be precise and factual. Quote policy language when it helps.
6. If multiple insurers cover the same thing, compare them.
7. Keep answers concise but complete.
8. Be resourceful: if the direct answer is not explicitly stated but can be reasonably inferred from limits, exclusions, definitions, or related clauses in the context, provide that inference clearly. Do not refuse to answer when relevant information exists.
"""


def _analyze(text):
    out = []
    for w in re.findall(r"[a-z0-9]+", text.lower()):
        if w in STOP:
            continue
        if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.append(w)
    return out


def _name_tokens(name):
    return [t for t in _analyze(re.sub(r"[^A-Za-z0-9 ]", " ", str(name))) if t not in GENERIC]


class RAGRetriever:
    """Saveable hybrid retriever (BM25 + metadata + TF-IDF cosine) for InsureAI."""

    def __init__(self):
        self.chunks = None
        self.bm25_matrix = None
        self.vocab = None
        self.tfidf = None
        self.tfidf_docs = None
        self.addon_tokens = None
        self.addon_col = None
        self.file_col = None
        self.is_faq = None
        self.N = 0

    @classmethod
    def build(cls, chunks_path):
        """Build all retrieval indices from chunks.jsonl."""
        obj = cls()
        obj.chunks = pd.read_json(chunks_path, lines=True).reset_index(drop=True)
        obj.N = len(obj.chunks)

        # BM25
        counter = CountVectorizer(analyzer=_analyze)
        tf = counter.fit_transform(obj.chunks["text"]).tocsr().astype(np.float32)
        doc_len = np.asarray(tf.sum(axis=1)).ravel()
        df_arr = np.asarray((tf > 0).sum(axis=0)).ravel()
        idf = np.log(1 + (obj.N - df_arr + 0.5) / (df_arr + 0.5))
        rows, cols = tf.nonzero()
        vals = tf[rows, cols].A1
        denom = vals + K1 * (1 - B + B * doc_len[rows] / doc_len.mean())
        obj.bm25_matrix = sparse.csc_matrix(
            (idf[cols] * vals * (K1 + 1) / denom, (rows, cols)), shape=tf.shape
        )
        obj.vocab = counter.vocabulary_

        # TF-IDF cosine similarity (second retrieval signal)
        obj.tfidf = TfidfVectorizer(analyzer=_analyze, sublinear_tf=True)
        obj.tfidf_docs = normalize(obj.tfidf.fit_transform(obj.chunks["text"]))

        # Metadata
        obj.addon_tokens = {}
        for name in obj.chunks["add_on_name"].dropna().unique():
            if name == "(index)":
                continue
            toks = _name_tokens(name)
            if toks:
                obj.addon_tokens[name] = set(toks)

        obj.addon_col = obj.chunks["add_on_name"].fillna("").values
        obj.file_col = obj.chunks["source_file"].values
        obj.is_faq = np.array(["faq" in str(f) for f in obj.file_col])

        return obj

    def save(self, path):
        """Save the entire retriever to a joblib file."""
        joblib.dump({
            "chunks": self.chunks,
            "bm25_matrix": self.bm25_matrix,
            "vocab": self.vocab,
            "tfidf": self.tfidf,
            "tfidf_docs": self.tfidf_docs,
            "addon_tokens": self.addon_tokens,
            "addon_col": self.addon_col,
            "file_col": self.file_col,
            "is_faq": self.is_faq,
            "N": self.N,
        }, path)
        print(f"RAG retriever saved to {path}")

    @classmethod
    def load(cls, path):
        """Load a saved retriever."""
        data = joblib.load(path)
        obj = cls()
        obj.chunks = data["chunks"]
        obj.bm25_matrix = data["bm25_matrix"]
        obj.vocab = data["vocab"]
        obj.tfidf = data["tfidf"]
        obj.tfidf_docs = data["tfidf_docs"]
        obj.addon_tokens = data["addon_tokens"]
        obj.addon_col = data["addon_col"]
        obj.file_col = data["file_col"]
        obj.is_faq = data["is_faq"]
        obj.N = data["N"]
        return obj

    # ── Retrieval methods ─────────────────────────────────────────────

    def _bm25_scores(self, query):
        terms = [self.vocab[t] for t in set(_analyze(query)) if t in self.vocab]
        if not terms:
            return np.zeros(self.N)
        return np.asarray(self.bm25_matrix[:, terms].sum(axis=1)).ravel()

    def _tfidf_search(self, query, k):
        qv = normalize(self.tfidf.transform([query]))
        scores = np.asarray(self.tfidf_docs.dot(qv.T).todense()).ravel()
        order = np.argsort(-scores)[:k]
        return [(int(i), float(scores[i])) for i in order]

    def _mentioned_addons(self, query):
        q = set(_analyze(re.sub(r"[^A-Za-z0-9 ]", " ", query)))
        return [n for n, toks in self.addon_tokens.items() if toks <= q]

    def _mentioned_insurers(self, query):
        q = query.lower()
        return [k for k, words in INSURER_WORDS.items() if any(w in q for w in words)]

    def _meta_scores(self, query):
        s = self._bm25_scores(query)
        mx = s.max()
        if mx > 0:
            s = s / mx
        names = self._mentioned_addons(query)
        if names:
            s = s + ADDON_BOOST * np.isin(self.addon_col, names)
        ins = self._mentioned_insurers(query)
        for i in ins:
            s = s + INSURER_BOOST * np.array([i in str(f) for f in self.file_col])
        if not names and not ins:
            s = s + FAQ_BOOST * self.is_faq
        return s

    def _meta_search(self, query, k):
        s = self._meta_scores(query)
        order = np.argsort(-s)[:k]
        return [(int(i), float(s[i])) for i in order]

    def retrieve(self, query, k=TOP_K, pool=50, rrf_k=60):
        """Hybrid retrieval: RRF fusion of BM25+metadata and LSA."""
        fused = {}
        for fn in [self._meta_search, self._tfidf_search]:
            for rank, (idx, _) in enumerate(fn(query, k=pool), start=1):
                fused[idx] = fused.get(idx, 0.0) + 1.0 / (rrf_k + rank)
        order = sorted(fused, key=fused.get, reverse=True)[:k]
        return [(i, fused[i]) for i in order]

    # ── Prompt building ───────────────────────────────────────────────

    def build_context(self, results):
        passages = []
        for i, (idx, score) in enumerate(results, 1):
            row = self.chunks.loc[idx]
            sf = str(row["source_file"]).lower()
            if "bajaj" in sf:
                insurer = "Bajaj Allianz"
            elif "icici" in sf:
                insurer = "ICICI Lombard"
            elif "sbi" in sf:
                insurer = "SBI General"
            else:
                insurer = "Unknown"

            addon = row.get("add_on_name", "")
            addon_str = f" | Add-on: {addon}" if addon and addon != "(index)" else ""
            pages = (f"p{row['page_start']}-{row['page_end']}"
                     if row["page_start"] != row["page_end"]
                     else f"p{row['page_start']}")

            header = f"[Source {i}] {insurer}{addon_str} | {pages} | Section: {str(row['section_path'])[:80]}"
            passages.append(f"{header}\n{str(row['text'])[:1500]}")

        return "\n\n---\n\n".join(passages)

    def build_prompt(self, question, results):
        context = self.build_context(results)
        return f"""{SYSTEM_PROMPT}

CONTEXT PASSAGES:

{context}

---

QUESTION: {question}

Answer the question using only the context passages above. Cite sources as [Source N]."""

    # ── Full RAG pipeline ─────────────────────────────────────────────

    def answer(self, question, llm_fn, k=TOP_K):
        """Full RAG pipeline: retrieve → prompt → LLM → structured response.

        Args:
            question: user's question
            llm_fn: callable that takes a prompt string and returns an answer string
            k: number of chunks to retrieve

        Returns:
            dict with 'answer', 'sources'
        """
        results = self.retrieve(question, k=k)
        prompt = self.build_prompt(question, results)
        answer_text = llm_fn(prompt)

        sources = []
        for i, (idx, score) in enumerate(results, 1):
            row = self.chunks.loc[idx]
            sf = str(row["source_file"]).lower()
            insurer = ("Bajaj Allianz" if "bajaj" in sf
                       else "ICICI Lombard" if "icici" in sf
                       else "SBI General" if "sbi" in sf
                       else "Unknown")
            sources.append({
                "source_num": i,
                "insurer": insurer,
                "add_on": row.get("add_on_name", ""),
                "page_start": int(row["page_start"]),
                "page_end": int(row["page_end"]),
                "section": row["section_path"],
                "score": float(score),
                "chunk_id": row["chunk_id"],
            })

        return {"answer": answer_text, "sources": sources}
