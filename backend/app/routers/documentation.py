from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import Repository
from app.services.docs import generate_docs

router = APIRouter(prefix="/documentation", tags=["documentation"])


@router.get("/{repo_id}")
def get_docs(repo_id: int):
    with SessionLocal() as db:
        if db.get(Repository, repo_id) is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
    return generate_docs(repo_id)