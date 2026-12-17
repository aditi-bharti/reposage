from app.db import Base, SessionLocal, engine
from app.models import Chunk, FileEdge, Repository, SourceFile
from app.services.chunker import make_chunks
from app.services.dependency_graph import FileInfo, build_edges
from app.services.file_scanner import scan_repo
from app.services.repo_cloner import REPOS_DIR, clone_or_update, repo_folder_name
from app.services.vector_store import index_repo

# Creates the lists (tables) in the database file if they do not exist yet
Base.metadata.create_all(engine)


def create_repository(url: str) -> int:
    """Adds the repository to the database (or resets it) and returns its id."""
    url = url.rstrip("/")
    with SessionLocal() as db:
        repo = db.query(Repository).filter_by(url=url).first()
        if repo is None:
            repo = Repository(url=url, name=repo_folder_name(url).replace("__", "/"))
            db.add(repo)
        repo.status = "queued"
        repo.error = None
        db.commit()
        return repo.id


def _set_status(db, repo, status):
    repo.status = status
    db.commit()


def rebuild_graph(repo_id: int) -> int:
    """Works out which file uses which and stores the result. Returns the number of edges."""
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        folder = REPOS_DIR / repo_folder_name(repo.url)
        infos = []
        for f in db.query(SourceFile).filter_by(repo_id=repo_id).all():
            try:
                text = (folder / f.path).read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            infos.append(FileInfo(f.path, f.language, text, f.is_test))
        edges = build_edges(infos)
        db.query(FileEdge).filter_by(repo_id=repo_id).delete()
        db.add_all(FileEdge(repo_id=repo_id, source=s, target=t, kind=k) for s, t, k in edges)
        db.commit()
        return len(edges)


def ingest_repo(repo_id: int) -> None:
    """Runs every step for one repository and records the progress."""
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        try:
            _set_status(db, repo, "cloning")
            folder = clone_or_update(repo.url)

            _set_status(db, repo, "scanning")
            files = scan_repo(folder)

            _set_status(db, repo, "parsing")
            # Delete old results first, so analyzing twice never makes duplicates
            db.query(Chunk).filter_by(repo_id=repo.id).delete()
            db.query(SourceFile).filter_by(repo_id=repo.id).delete()

            for f in files:
                db.add(
                    SourceFile(
                        repo_id=repo.id, path=f.path, language=f.language,
                        lines=f.lines, is_test=f.is_test,
                    )
                )
                text = (folder / f.path).read_text(encoding="utf-8")
                try:
                    chunks = make_chunks(text, f.path, f.language)
                except Exception:
                    continue  # one broken file must not stop the whole project
                for c in chunks:
                    db.add(
                        Chunk(
                            repo_id=repo.id, file_path=c.file_path, language=c.language,
                            name=c.name, kind=c.kind, parent=c.parent,
                            start_line=c.start_line, end_line=c.end_line,
                            code=c.code, embed_text=c.embed_text,
                        )
                    )
            db.commit()
            rebuild_graph(repo.id)
            _set_status(db, repo, "indexing")
            index_repo(repo.id)
            _set_status(db, repo, "done")
        except Exception as exc:
            db.rollback()
            repo.status = "failed"
            repo.error = str(exc)[:500]
            db.commit()