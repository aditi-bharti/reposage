import json
import threading

from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.db import SessionLocal
from app.models import Repository, RiskResult, now
from app.services.repo_cloner import REPOS_DIR, repo_folder_name
from app.services.risk import predict_risk

router = APIRouter(prefix="/risk", tags=["risk"])

_running: set[int] = set()
_guard = threading.Lock()


def run_job(repo_id: int, url: str) -> None:
    try:
        result = predict_risk(REPOS_DIR / repo_folder_name(url))
        status, error, data = "done", None, json.dumps(result)
    except Exception as exc:
        status, error, data = "failed", str(exc)[:500], None
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        if row is not None:
            row.status = status
            row.error = error
            row.data = data
            row.updated_at = now()
            db.commit()
    with _guard:
        _running.discard(repo_id)


def _start(repo_id: int, url: str, tasks: BackgroundTasks) -> None:
    with _guard:
        if repo_id in _running:
            return
        _running.add(repo_id)
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        if row is None:
            row = RiskResult(repo_id=repo_id)
            db.add(row)
        row.status = "running"
        row.error = None
        row.data = None
        row.updated_at = now()
        db.commit()
    tasks.add_task(run_job, repo_id, url)


def _repo_url(repo_id: int) -> str:
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        if repo.status != "done":
            raise HTTPException(status_code=409, detail="Repository is not ready yet.")
        return repo.url


@router.get("/{repo_id}")
def get_risk(repo_id: int, tasks: BackgroundTasks):
    url = _repo_url(repo_id)
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        status = row.status if row else None
        data = row.data if row else None
        error = row.error if row else None

    # No result yet, or the server restarted while a job was running
    if status is None or (status == "running" and repo_id not in _running):
        _start(repo_id, url, tasks)
        return {"status": "running", "files": None, "error": None}
    if status == "done":
        return {"status": "done", "files": json.loads(data)["files"], "error": None}
    return {"status": status, "files": None, "error": error}


@router.post("/{repo_id}/run")
def rerun_risk(repo_id: int, tasks: BackgroundTasks):
    url = _repo_url(repo_id)
    _start(repo_id, url, tasks)
    return {"status": "running"}