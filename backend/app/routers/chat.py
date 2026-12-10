from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.db import SessionLocal
from app.models import Repository
from app.services.llm_client import LLMError
from app.services.rag_pipeline import answer_question

router = APIRouter(prefix="/chat", tags=["chat"])


class ChatRequest(BaseModel):
    repo_id: int
    question: str


@router.post("")
def chat(body: ChatRequest):
    question = body.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Please type a question.")
    if len(question) > 1000:
        raise HTTPException(status_code=400, detail="The question is too long (max 1000 characters).")

    with SessionLocal() as db:
        repo = db.get(Repository, body.repo_id)
    if repo is None:
        raise HTTPException(status_code=404, detail="Repository not found.")
    if repo.status != "done":
        raise HTTPException(status_code=409, detail="This repository is not ready yet.")

    try:
        return answer_question(repo.id, question)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc))