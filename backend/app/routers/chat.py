import json

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.db import SessionLocal
from app.models import ChatMessage, Repository
from app.services.llm_client import LLMError
from app.services.rag_pipeline import answer_question
from app.services.vector_store import collection_name, get_client

router = APIRouter(prefix="/chat", tags=["chat"])


class ChatRequest(BaseModel):
    repo_id: int
    question: str
    include_tests: bool = False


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

    if not get_client().collection_exists(collection_name(repo.id)):
        raise HTTPException(
            status_code=409,
            detail="This repository is not indexed for search yet. Click Analyze for it again on the Repositories page.",
        )

    try:
        result = answer_question(repo.id, question, include_tests=body.include_tests)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Something went wrong: {exc}")

    with SessionLocal() as db:
        db.add(ChatMessage(
            repo_id=repo.id,
            question=question,
            answer=result["answer"],
            sources=json.dumps(result["sources"], default=str),
        ))
        db.commit()
    return result


@router.get("/history/{repo_id}")
def history(repo_id: int):
    with SessionLocal() as db:
        rows = db.query(ChatMessage).filter_by(repo_id=repo_id).order_by(ChatMessage.id).all()
        return [
            {"question": r.question, "answer": r.answer, "sources": json.loads(r.sources)}
            for r in rows
        ]


@router.delete("/history/{repo_id}")
def clear_history(repo_id: int):
    with SessionLocal() as db:
        db.query(ChatMessage).filter_by(repo_id=repo_id).delete()
        db.commit()
    return {"cleared": True}