from fastapi import APIRouter, Depends
from backend.schemas import AskInput
from backend.security import current_user
from backend.services.rag import ask

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


@router.post("/ask")
def assistant(payload: AskInput, _user=Depends(current_user)):
    return ask(payload.question)
