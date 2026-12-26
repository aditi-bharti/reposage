from fastapi import APIRouter, HTTPException

from app.services.docs import PROGRESS, generate_docs
from app.services.generated_store import saved_or_generate

router = APIRouter(prefix="/documentation", tags=["documentation"])


@router.get("/{repo_id}")
def get_docs(repo_id: int, refresh: bool = False):
    text = saved_or_generate(repo_id, "docs", refresh, lambda i: generate_docs(i)["markdown"])
    if text is None:
        raise HTTPException(status_code=404, detail="Repository not found.")
    return {"markdown": text}


@router.get("/{repo_id}/progress")
def docs_progress(repo_id: int):
    return {"message": PROGRESS.get(repo_id, "")}