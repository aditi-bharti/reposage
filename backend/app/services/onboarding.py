import json

from sqlalchemy import func

from app.db import SessionLocal
from app.models import FileEdge, Repository, RiskResult, SourceFile
from app.services.llm_client import ask_llm
from app.services.repo_cloner import REPOS_DIR, repo_folder_name

SYSTEM = (
    "You write onboarding guides for developers who are new to a codebase. "
    "Use only the facts provided. Do not invent files, functions or behavior. "
    "If something is not in the facts, say it is unknown. Write in Markdown."
)

ENTRY_NAMES = {
    "main.py", "app.py", "__main__.py", "cli.py", "manage.py", "wsgi.py", "asgi.py",
    "Main.java", "Application.java", "App.java",
}


def generate_onboarding(repo_id: int) -> str | None:
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            return None
        name, url = repo.name, repo.url
        files = db.query(SourceFile).filter_by(repo_id=repo_id).all()
        used_by = (
            db.query(FileEdge.target, func.count(FileEdge.id))
            .filter_by(repo_id=repo_id)
            .group_by(FileEdge.target)
            .order_by(func.count(FileEdge.id).desc())
            .limit(10)
            .all()
        )
        risk = db.query(RiskResult).filter_by(repo_id=repo_id).first()

    prod = [f for f in files if not f.is_test]
    tests = [f.path for f in files if f.is_test]
    entries = [f.path for f in prod if f.path.split("/")[-1] in ENTRY_NAMES][:8]
    largest = sorted(prod, key=lambda f: f.lines, reverse=True)[:8]

    risky = []
    if risk and risk.status == "done":
        risky = [f["path"] for f in json.loads(risk.data)["files"][:8]]

    readme = ""
    folder = REPOS_DIR / repo_folder_name(url)
    for p in sorted(folder.glob("README*")):
        readme = p.read_text(encoding="utf-8", errors="replace")[:3000]
        break

    langs: dict[str, int] = {}
    for f in prod:
        langs[f.language] = langs.get(f.language, 0) + f.lines

    facts = [
        f"Repository: {name}",
        f"Languages (lines of code): {json.dumps(langs)}",
        f"Production files: {len(prod)}; test files: {len(tests)}",
        "Possible entry points:\n" + "\n".join(entries or ["(none found)"]),
        "Most depended-on files (file, number of files importing it):\n"
        + "\n".join(f"{p} ({n})" for p, n in used_by),
        "Largest files (path, lines):\n" + "\n".join(f"{f.path} ({f.lines})" for f in largest),
        "Highest bug-risk files:\n" + "\n".join(risky or ["(risk not calculated yet)"]),
        "Example test files:\n" + "\n".join(tests[:8] or ["(none found)"]),
        "README excerpt:\n" + (readme or "(no README found)"),
    ]

    prompt = (
        "Write an onboarding guide for a new developer joining this project.\n\n"
        "Use exactly these sections: Purpose, Project layout, Where to start reading "
        "(an ordered list of 5 files with one line each on why), Core files, "
        "Risky areas to be careful with, How to run the tests, First tasks to try.\n"
        "Under How to run the tests, only give commands that appear in the README excerpt; "
        "otherwise say they were not found.\n\n"
        "FACTS:\n\n" + "\n\n".join(facts)
    )
    return ask_llm(SYSTEM, prompt)