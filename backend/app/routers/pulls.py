from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import Repository
from app.services.pr_analyzer import PRError, analyze_pr

router = APIRouter(prefix="/pulls", tags=["pulls"])


@router.get("/{repo_id}")
def get_pull(repo_id: int, url: str):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        repo_url = repo.url
    try:
        return analyze_pr(repo_id, repo_url, url)
    except PRError as exc:
        raise HTTPException(status_code=400, detail=str(exc))