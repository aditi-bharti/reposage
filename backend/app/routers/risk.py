import json
import threading

from fastapi import APIRouter, BackgroundTasks, HTTPException
from git import Repo

from app.db import SessionLocal
from app.models import Repository, RiskHistory, RiskResult, now
from app.services.ingestion import ingest_repo
from app.services.repo_cloner import REPOS_DIR, repo_folder_name
from app.services.risk import predict_risk

router = APIRouter(prefix="/risk", tags=["risk"])

_running: set[int] = set()
_guard = threading.Lock()


def _add_changes(result: dict, old: dict | None) -> None:
    """Adds each file's score change since the previous commit that was analyzed."""
    if not old:
        return
    same_commit = old.get("commit") == result["commit"]
    before = {f["path"]: f for f in old["files"]}
    for f in result["files"]:
        prev = before.get(f["path"])
        if prev is None:
            f["change"] = None  # new file
        elif not same_commit:
            f["change"] = round(f["score"] - prev["score"], 1)
        elif "change" in prev:
            f["change"] = prev["change"]

def _save_point(db, repo_id: int, result: dict) -> None:
    """Saves one chart point for each new commit."""
    files, commit = result.get("files"), result.get("commit")
    if not files or not commit:
        return
    last = db.query(RiskHistory).filter_by(repo_id=repo_id).order_by(RiskHistory.id.desc()).first()
    if last and last.commit == commit:
        return
    db.add(RiskHistory(
        repo_id=repo_id,
        commit=commit,
        average=round(sum(f["score"] for f in files) / len(files), 1),
        flagged=sum(f["score"] >= 20 for f in files),
    ))
    db.flush()

def run_job(repo_id: int, url: str) -> None:
    result, error = None, None
    try:
        folder = REPOS_DIR / repo_folder_name(url)
        result = predict_risk(folder)
        result["commit"] = Repo(folder).head.commit.hexsha
    except Exception as exc:
        error = str(exc)[:500]
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        if row is not None:
            if error is None:
                old = json.loads(row.data) if row.data else None
                if old:
                    _save_point(db, repo_id, old)
                _add_changes(result, old)
                _save_point(db, repo_id, result)
                row.data = json.dumps(result)     
            row.status = "failed" if error else "done"
            row.error = error
            row.updated_at = now()
            db.commit()
    with _guard:
        _running.discard(repo_id)


def _mark_running(repo_id: int) -> bool:
    with _guard:
        if repo_id in _running:
            return False
        _running.add(repo_id)
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        if row is None:
            row = RiskResult(repo_id=repo_id)
            db.add(row)
        row.status = "running"
        row.error = None
        row.updated_at = now()
        db.commit()
    return True


def _start(repo_id: int, url: str, tasks: BackgroundTasks) -> None:
    if _mark_running(repo_id):
        tasks.add_task(run_job, repo_id, url)


def reanalyze_job(repo_id: int) -> None:
    """Analyzes the repository, then recalculates risk if it was calculated before."""
    with SessionLocal() as db:
        had_risk = db.query(RiskResult).filter_by(repo_id=repo_id).first() is not None
    marked = had_risk and _mark_running(repo_id)
    ingest_repo(repo_id)
    if not marked:
        return
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        ok, url = repo.status == "done", repo.url
    if ok:
        run_job(repo_id, url)
        return
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        row.status = "done" if row.data else "failed"
        row.error = None if row.data else "Analysis failed."
        db.commit()
    with _guard:
        _running.discard(repo_id)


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

@router.get("/{repo_id}/history")
def risk_history(repo_id: int):
    _repo_url(repo_id)
    with SessionLocal() as db:
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        if row and row.data:
            _save_point(db, repo_id, json.loads(row.data))
            db.commit()
        rows = db.query(RiskHistory).filter_by(repo_id=repo_id).order_by(RiskHistory.id).all()
        return [
            {"commit": r.commit[:7], "average": r.average, "flagged": r.flagged}
            for r in rows
        ]