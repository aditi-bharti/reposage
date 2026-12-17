from pathlib import PurePosixPath

import networkx as nx
from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import FileEdge, Repository, SourceFile
from app.services.dependency_graph import FileInfo, graph_metrics
from app.services.ingestion import rebuild_graph

router = APIRouter(prefix="/graph", tags=["graph"])


def _load(repo_id: int):
    with SessionLocal() as db:
        if db.get(Repository, repo_id) is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        files = db.query(SourceFile).filter_by(repo_id=repo_id).all()
        edges = db.query(FileEdge).filter_by(repo_id=repo_id).all()
    if files and not edges:
        # repository analyzed before graphs existed: build it now
        rebuild_graph(repo_id)
        with SessionLocal() as db:
            edges = db.query(FileEdge).filter_by(repo_id=repo_id).all()
    return files, edges


@router.get("/{repo_id}")
def get_graph(repo_id: int):
    files, edges = _load(repo_id)
    infos = [FileInfo(f.path, f.language, "", f.is_test) for f in files]
    edge_list = [(e.source, e.target, e.kind) for e in edges]
    metrics = graph_metrics(infos, edge_list)
    by_path = {f.path: f for f in files}

    nodes = []
    for path, m in metrics["nodes"].items():
        nodes.append(
            {
                "id": path,
                "folder": PurePosixPath(path).parent.as_posix(),
                "language": by_path[path].language,
                "lines": by_path[path].lines,
                **m,
            }
        )
    keep = set(metrics["nodes"])
    return {
        "nodes": nodes,
        "edges": [
            {"source": s, "target": t, "kind": k} for s, t, k in edge_list if s in keep and t in keep
        ],
        "cycles": metrics["cycles"],
    }


@router.get("/{repo_id}/file")
def get_file(repo_id: int, path: str):
    files, edges = _load(repo_id)
    tests = {f.path for f in files if f.is_test}
    prod = {f.path for f in files if not f.is_test}
    if path not in prod:
        raise HTTPException(status_code=404, detail="File not found in the graph.")

    g = nx.DiGraph()
    g.add_nodes_from(prod)
    tested_by = []
    for e in edges:
        if e.source in prod and e.target in prod:
            g.add_edge(e.source, e.target)
        elif e.source in tests and e.target == path:
            tested_by.append(e.source)

    affected = sorted(nx.ancestors(g, path))
    in_cycle = any(path in c for c in nx.strongly_connected_components(g) if len(c) > 1)
    return {
        "path": path,
        "dependencies": sorted(g.successors(path)),
        "dependents": sorted(g.predecessors(path)),
        "blast_radius": len(affected),
        "affected": affected[:300],
        "tested_by": sorted(tested_by),
        "in_cycle": in_cycle,
    }