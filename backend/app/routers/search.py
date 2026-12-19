from fastapi import APIRouter, HTTPException, Query

from app.db import SessionLocal
from app.models import Chunk, Repository
from app.services.vector_store import search

router = APIRouter(prefix="/search", tags=["search"])


@router.get("/{repo_id}")
def semantic_search(
    repo_id: int,
    q: str = Query(min_length=2, max_length=300),
    k: int = Query(default=10, ge=1, le=30),
    include_tests: bool = False,
):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        if repo.status != "done":
            raise HTTPException(status_code=409, detail="Repository is not ready yet.")

    hits = search(repo_id, q, k=k, include_tests=include_tests)
    ids = [h[1]["id"] for h in hits]
    with SessionLocal() as db:
        codes = {c.id: c.code for c in db.query(Chunk).filter(Chunk.id.in_(ids))}

    results = []
    for score, p in hits:
        lines = codes.get(p["id"], "").splitlines()
        results.append(
            {
                "score": round(float(score), 3),
                "file": p["file_path"],
                "name": p["name"],
                "kind": p["kind"],
                "parent": p["parent"],
                "start_line": p["start_line"],
                "end_line": p["end_line"],
                "snippet": "\n".join(lines[:14]),
                "truncated": len(lines) > 14,
            }
        )
    return {"results": results}