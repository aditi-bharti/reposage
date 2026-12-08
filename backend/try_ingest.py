from sqlalchemy import func

from app.db import SessionLocal
from app.models import Chunk, Repository, SourceFile
from app.services.ingestion import create_repository, ingest_repo

repo_id = create_repository("https://github.com/pallets/flask")
ingest_repo(repo_id)

with SessionLocal() as db:
    repo = db.get(Repository, repo_id)
    print("Repository:", repo.name, "| status:", repo.status, repo.error or "")
    print("Files stored:", db.query(SourceFile).filter(SourceFile.repo_id == repo_id).count())
    print("Chunks stored:", db.query(Chunk).filter(Chunk.repo_id == repo_id).count())

    rows = (
        db.query(Chunk.kind, func.count())
        .filter(Chunk.repo_id == repo_id)
        .group_by(Chunk.kind)
        .all()
    )
    print("By kind:", dict(rows))

    c = db.query(Chunk).filter(Chunk.repo_id == repo_id, Chunk.name == "send_static_file").first()
    print("\nExample:", c.file_path, f"lines {c.start_line}-{c.end_line}")