import re

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from sqlalchemy import func

from app.db import SessionLocal
from app.models import Chunk, Repository, SourceFile
from app.routers.risk import reanalyze_job
from app.services.ingestion import create_repository
from app.services.repo_deletion import delete_repository

router = APIRouter(prefix="/repos", tags=["repositories"])

GITHUB_URL = re.compile(r"^https://github\.com/[\w.-]+/[\w.-]+/?$")
IN_PROGRESS = {"queued", "cloning", "scanning", "parsing", "indexing"}


class AnalyzeRequest(BaseModel):
    url: str


def repo_to_dict(db, repo: Repository) -> dict:
    files = db.query(func.count(SourceFile.id)).filter(SourceFile.repo_id == repo.id).scalar()
    chunks = db.query(func.count(Chunk.id)).filter(Chunk.repo_id == repo.id).scalar()
    return {
        "id": repo.id,
        "url": repo.url,
        "name": repo.name,
        "status": repo.status,
        "error": repo.error,
        "files": files,
        "chunks": chunks,
        "created_at": repo.created_at.strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


@router.post("", status_code=202)
def analyze(body: AnalyzeRequest, background_tasks: BackgroundTasks):
    url = body.url.strip().rstrip("/").removesuffix(".git")
    if not GITHUB_URL.match(url):
        raise HTTPException(status_code=400, detail="Enter a full GitHub repository URL.")

    # If this repository is already being analyzed, do not start a second run
    with SessionLocal() as db:
        existing = db.query(Repository).filter_by(url=url).first()
        if existing and existing.status in IN_PROGRESS:
            return repo_to_dict(db, existing)

    repo_id = create_repository(url)
    background_tasks.add_task(reanalyze_job, repo_id)

    with SessionLocal() as db:
        return repo_to_dict(db, db.get(Repository, repo_id))


@router.get("")
def list_repos():
    with SessionLocal() as db:
        repos = db.query(Repository).order_by(Repository.created_at.desc()).all()
        return [repo_to_dict(db, r) for r in repos]


@router.get("/{repo_id}")
def get_repo(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        return repo_to_dict(db, repo)


@router.delete("/{repo_id}")
def remove_repo(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        if repo.status in IN_PROGRESS:
            raise HTTPException(status_code=409, detail="Wait until analysis finishes.")
    delete_repository(repo_id)
    return {"deleted": True}