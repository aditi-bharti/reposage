import json

import lizard
from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import Repository, RiskResult
from app.services.repo_cloner import REPOS_DIR, repo_folder_name

router = APIRouter(prefix="/function-risk", tags=["function-risk"])


@router.get("/{repo_id}")
def function_risk(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        url = repo.url
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()

    if row is None or row.status != "done":
        return {"status": row.status if row else "missing", "functions": None}

    folder = REPOS_DIR / repo_folder_name(url)
    out = []
    for f in json.loads(row.data)["files"][:25]:
        try:
            code = (folder / f["path"]).read_text(encoding="utf-8")
            funcs = lizard.analyze_file.analyze_source_code(f["path"], code).function_list
        except Exception:
            continue
        if not funcs:
            continue
        max_ccn = max(x.cyclomatic_complexity for x in funcs) or 1
        max_nloc = max(x.nloc for x in funcs) or 1
        for fn in funcs:
            share = 0.5 * fn.cyclomatic_complexity / max_ccn + 0.5 * fn.nloc / max_nloc
            out.append(
                {
                    "file": f["path"],
                    "name": fn.name,
                    "start_line": fn.start_line,
                    "end_line": fn.end_line,
                    "ccn": fn.cyclomatic_complexity,
                    "nloc": fn.nloc,
                    "params": len(fn.parameters),
                    "file_score": f["score"],
                    "score": round(f["score"] * share, 1),
                }
            )
    out.sort(key=lambda o: o["score"], reverse=True)
    return {"status": "done", "functions": out[:50]}