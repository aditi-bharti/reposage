from fastapi import APIRouter, HTTPException
from sqlalchemy import func

from app.db import SessionLocal
from app.models import Chunk, FileEdge, Repository, SourceFile

router = APIRouter(prefix="/overview", tags=["overview"])


@router.get("/{repo_id}")
def overview(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")

        files = db.query(SourceFile).filter_by(repo_id=repo_id).all()
        total_lines = sum(f.lines or 0 for f in files)
        test_files = sum(1 for f in files if f.is_test)

        langs = {}
        for f in files:
            d = langs.setdefault(f.language, {"language": f.language, "files": 0, "lines": 0})
            d["files"] += 1
            d["lines"] += f.lines or 0

        largest = sorted(files, key=lambda f: f.lines or 0, reverse=True)[:8]

        connected = (
            db.query(FileEdge.target, func.count(FileEdge.id).label("n"))
            .filter(FileEdge.repo_id == repo_id)
            .group_by(FileEdge.target)
            .order_by(func.count(FileEdge.id).desc())
            .limit(8)
            .all()
        )

        return {
            "id": repo.id,
            "name": repo.name,
            "url": repo.url,
            "status": repo.status,
            "files": len(files),
            "lines": total_lines,
            "test_files": test_files,
            "chunks": db.query(func.count(Chunk.id)).filter(Chunk.repo_id == repo_id).scalar(),
            "edges": db.query(func.count(FileEdge.id)).filter(FileEdge.repo_id == repo_id).scalar(),
            "languages": sorted(langs.values(), key=lambda d: d["lines"], reverse=True),
            "largest_files": [{"path": f.path, "lines": f.lines or 0} for f in largest],
            "most_depended_on": [{"path": p, "count": n} for p, n in connected],
        }