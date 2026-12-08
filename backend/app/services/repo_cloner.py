from pathlib import Path

from git import Repo

# Every downloaded project is stored in C:\Dev\RepoSage\data\repos
REPOS_DIR = Path(__file__).resolve().parents[3] / "data" / "repos"


def repo_folder_name(url: str) -> str:
    """Turns https://github.com/pallets/flask into pallets__flask"""
    parts = url.rstrip("/").removesuffix(".git").split("/")
    owner, name = parts[-2], parts[-1]
    return f"{owner}__{name}"


def clone_or_update(url: str) -> Path:
    """Downloads the project, or fetches the newest changes if we already have it."""
    REPOS_DIR.mkdir(parents=True, exist_ok=True)
    folder = REPOS_DIR / repo_folder_name(url)

    if folder.exists():
        Repo(folder).remotes.origin.pull()
    else:
        Repo.clone_from(url, folder)

    return folder