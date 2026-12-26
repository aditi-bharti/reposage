import hashlib
from pathlib import Path

from app.db import SessionLocal
from app.models import Repository

STORE = Path(__file__).resolve().parents[3] / "data" / "generated"


def saved_or_generate(repo_id: int, kind: str, refresh: bool, make) -> str | None:
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            return None
        key = hashlib.sha256(f"{repo.url}|{repo.created_at}".encode()).hexdigest()[:16]

    file = STORE / f"{key}_{kind}.md"
    if file.exists() and not refresh:
        return file.read_text(encoding="utf-8")

    text = make(repo_id)
    if text and "(not generated" not in text:
        STORE.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")
    return text