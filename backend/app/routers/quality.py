from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import Repository, SourceFile
from app.services.quality import QFile, analyze
from app.services.repo_cloner import REPOS_DIR, repo_folder_name

router = APIRouter(prefix="/quality", tags=["quality"])

_cache: dict[int, tuple[tuple, dict]] = {}


@router.get("/{repo_id}")
def get_quality(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        rows = db.query(SourceFile).filter_by(repo_id=repo_id, is_test=False).all()
        url = repo.url

    signature = (len(rows), sum(r.lines for r in rows))
    cached = _cache.get(repo_id)
    if cached and cached[0] == signature:
        return cached[1]

    folder = REPOS_DIR / repo_folder_name(url)
    files = []
    for r in rows:
        try:
            files.append(QFile(r.path, r.language, (folder / r.path).read_text(encoding="utf-8"), r.lines))
        except (OSError, UnicodeDecodeError):
            continue
    result = analyze(files)
    _cache[repo_id] = (signature, result)
    return result