from fastapi import APIRouter
from backend.schemas import AskInput
from backend.services.rag import ask

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


@router.post("/ask")
def assistant(payload: AskInput):
    return ask(payload.question)
