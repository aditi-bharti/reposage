import os
import shutil
import stat

from app.db import Base, SessionLocal
from app.models import Repository
from app.services.repo_cloner import REPOS_DIR, repo_folder_name
from app.services.vector_store import collection_name, get_client


def _force_remove(func, path, _exc):
    # Windows: git marks .git files read-only
    os.chmod(path, stat.S_IWRITE)
    func(path)


def delete_repository(repo_id: int) -> None:
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            return
        url = repo.url
        # every table that has a repo_id column
        for table in reversed(Base.metadata.sorted_tables):
            if "repo_id" in table.c:
                db.execute(table.delete().where(table.c.repo_id == repo_id))
        db.delete(repo)
        db.commit()

    client = get_client()
    name = collection_name(repo_id)
    if client.collection_exists(name):
        client.delete_collection(name)

    folder = REPOS_DIR / repo_folder_name(url)
    if folder.exists():
        shutil.rmtree(folder, onerror=_force_remove)

    # risk cache: add here once I see where it is stored