# Policy RAG backend and mobile wiring plan

Sections 1–5 record the approved backend and mobile integration. Section 6 remains optional and has not been implemented.

## 1. Existing `rag_service.py`

- `RAGRetriever.build(chunks_path)` reads JSONL chunk rows into a pandas DataFrame and builds the retrieval data in memory: a sparse BM25 matrix, a scikit-learn TF-IDF vectorizer and normalized TF-IDF document matrix, plus add-on, source-file, and FAQ metadata. Retrieval fuses the metadata/BM25 and TF-IDF rankings using reciprocal rank fusion; it returns up to five chunks by default.
- There is **no embedding model** in this service: no neural/dense embedding model is loaded, and no embedding weights are downloaded. “LSA” in notebook notes does not describe this `rag_service.py`; the service implements TF-IDF cosine similarity alongside BM25/metadata.
- `save(path)` and `load(path)` persist/restore the complete retriever with joblib. The current repository has no `data/rag/processed/chunks.jsonl` or saved retriever artifact, so neither the build input nor cache currently exists.
- The callable to integrate is `RAGRetriever.answer(question, llm_fn, k=5)`. It returns `{"answer": <text>, "sources": [...]}`. Each source includes `insurer`, `add_on`, `page_start`, `page_end`, `section`, `chunk_id`, `score`, and `source_num`; it does not currently include a document filename. The source filename is available on the underlying chunk as `source_file` and can be included by a small wrapper-side mapping without changing `ml/`.
- The RAG answer-generation notebook configures Groq model `qwen/qwen3.8-27b` and reads `GROQ_API_KEY`. It also contains Gemini fallback setup, but the backend integration should use the requested Groq path and avoid notebook state/configuration. Groq is an external API call; no model is downloaded into the backend. The Groq client library is `groq` and is not in the current root `requirements.txt`.
- Service imports require `numpy`, `pandas`, `scipy`, `scikit-learn`, and `joblib`; all are already listed in the root `requirements.txt`. The backend wrapper should use the same `sys.path` approach as `backend/services/fraud.py` to import `rag_service` from `ml/02_rag_model`. Add `groq` to the dependency list; do not install it as part of this planning work.

## 2. Policy corpus, index build, and startup

The policy corpus is under `data/rag/raw/`:

- `bajaj_allianz/`: `bajaj_package_3yr_wording.pdf`, `bajaj_package_addons.pdf`
- `icici_lombard/`: `icici_bundled_prospectus.pdf`, `icici_package_prospectus.pdf`, `icici_package_wording.pdf`
- `sbi_general/`: `sbi_package_cis.pdf`, `sbi_package_wording.pdf`
- `supplementary/`: `motor_insurance_faq.md`

The retriever does not parse PDFs; it expects preprocessed chunks at `data/rag/processed/chunks.jsonl`. Neither this JSONL nor a saved joblib index exists in the current workspace. The reviewed files do not record how long building takes, so timing must be measured when the preprocessing output is available.

Implementation: index loading is outside module import and FastAPI startup. On the first authenticated assistant request, a process-local `lru_cache(maxsize=1)` loader checks for both `chunks.jsonl` and `rag_retriever.joblib`, then loads the saved retriever under a lock. It does not build or write the index and never parses PDFs. If either file is missing or loading fails, the endpoint returns `Policy index unavailable. Please try again later.` with empty sources. Startup and claim processing remain independent of RAG.

## 3. Smallest API and mobile wiring

1. The backend adapter in `backend/services/rag.py` imports `RAGRetriever` on demand after adding the absolute `ml/02_rag_model` path to `sys.path`, matching the fraud scorer's import-path pattern. Loading is lazy and cached; the existing `assess_coverage()` claim stub remains unchanged.
2. `/api/assistant/ask` and compatibility `/api/rag/ask` require `Depends(current_user)` and delegate to the same adapter. No existing authentication is loosened.
3. Keep the JSON envelope the chat already consumes: `{"answer": string, "sources": [...]}`. The existing ChatScreen calls `askRAG(question)`, reads `res.answer` and `res.sources`, and prints sources by joining them into the answer text. Preserve `sources` as an array of display-ready strings (for example, `Bajaj Allianz — bajaj_package_addons.pdf, p. 12` or `pp. 12–13`) so the present `.join()` continues to work. Format these from the retriever's source metadata plus `source_file`, adding the `.pdf` suffix when appropriate. Keep source-number citations in the generated answer aligned with the returned source order.
4. The shared mobile request helper attaches a bearer token when configured; `askRAG` calls `/api/rag/ask`. ChatScreen displays safe `ApiError` messages from the backend and keeps its generic connectivity fallback for network errors.

The wrapper formats each returned source as insurer, document filename, and page range. Source filenames without extensions are displayed with a `.pdf` suffix.

## 4. Failure behavior and claim isolation

- Missing `GROQ_API_KEY` or `GROQ_MODEL`: do not make a request. Return a clear assistant-unavailable message and preserve `answer`/`sources` keys (empty sources); do not expose configuration values.
- Groq timeout, network failure, rate limit, or provider error: catch the provider exception, log only a sanitized error type, and return a clear temporary-unavailable answer with empty sources. Never return raw exception details or the prompt in an API error.
- Missing chunks, missing/corrupt saved index, malformed chunk data, or retrieval failure: return a clear policy-index-unavailable answer with empty sources. The backend does not build or repair the index.
- Keep all index and provider initialization lazy so missing RAG files, packages, or credentials cannot break backend startup. RAG runs only on assistant requests and is not called by claim submission, fraud scoring, or the advisory decision engine. Errors in this route must not affect claim processing.
- Both chat routes require the existing `current_user` dependency. Do not add claim ownership or claim context to the generic chat request.

## 5. Data sent to Groq

The Groq request should contain one user message: the prompt produced by `RAGRetriever.build_prompt(question, results)`. That prompt consists of:

- The fixed `SYSTEM_PROMPT` instructions embedded at the start of the user message (answer only from passages, cite `[Source N]`, be concise, etc.).
- Up to five retrieved public policy/FAQ passages. Each has a source number and derived insurer, optional add-on, page range, and section header, followed by at most 1,500 characters of chunk text.
- The user's question, labeled `QUESTION`.

No names, emails, phone numbers, policy numbers, vehicle/registration numbers, locations, claim records, uploaded documents, or claim-specific personal data should be included. The endpoint rejects common email/phone/vehicle/policy identifiers and explicit name/location phrases before retrieval/provider calls. The generic RAG route accepts only the question and retrieves public policy text; it does not pass claim or user profile context. The API key is sent only as Groq authentication and is never embedded in the prompt or response.

## 6. Optional: policy clause in claim explanation — NOT INCLUDED IN THIS PLAN'S IMPLEMENTATION

This is a separate feature and should not be implemented without approval. If later approved, it could retrieve a clause using only non-personal claim facts and the user's policy's insurer/product metadata, then add a cited clause to the claim explanation. It must not send claimant identity or identifiers, policy/vehicle numbers, locations, uploaded documents, or raw claim text to Groq. Keep the deterministic claim decision and claim processing independent of RAG availability; clause output must remain advisory and source-backed.
