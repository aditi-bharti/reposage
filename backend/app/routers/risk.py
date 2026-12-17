from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import Repository
from app.services.repo_cloner import REPOS_DIR, repo_folder_name
from app.services.risk import predict_risk

router = APIRouter(prefix="/risk", tags=["risk"])


@router.get("/{repo_id}")
def get_risk(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        url = repo.url
    return predict_risk(REPOS_DIR / repo_folder_name(url))