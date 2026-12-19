import json

import networkx as nx
from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import FileEdge, Repository, RiskResult

router = APIRouter(prefix="/fix-first", tags=["fix-first"])


@router.get("/{repo_id}")
def fix_first(repo_id: int):
    with SessionLocal() as db:
        if db.get(Repository, repo_id) is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        row = db.query(RiskResult).filter_by(repo_id=repo_id).first()
        edges = db.query(FileEdge.source, FileEdge.target).filter_by(repo_id=repo_id).all()

    if row is None or row.status != "done":
        return {"status": row.status if row else "missing", "files": None}

    # source uses target, so every ancestor of a file depends on it
    graph = nx.DiGraph()
    graph.add_edges_from((s, t) for s, t in edges)

    out = []
    for f in json.loads(row.data)["files"]:
        dependents = len(nx.ancestors(graph, f["path"])) if f["path"] in graph else 0
        out.append({**f, "dependents": dependents, "raw": f["score"] * (1 + dependents)})

    top = max((o["raw"] for o in out), default=0) or 1
    for o in out:
        o["priority"] = round(o.pop("raw") / top * 100, 1)
    out.sort(key=lambda o: o["priority"], reverse=True)
    return {"status": "done", "files": out[:50]}