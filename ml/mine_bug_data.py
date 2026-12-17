import csv
import re
import sys
import time
from pathlib import Path

from pydriller import Repository

ROOT = Path(__file__).resolve().parents[1]
REPOS_DIR = ROOT / "data" / "repos"
OUT_FILE = ROOT / "data" / "ml" / "commit_files.csv"

EXTENSIONS = {".py", ".java"}
BUGFIX = re.compile(r"\b(fix(e[sd]|ing)?|bug(s|fix)?|defect|error|crash|patch|regression|issue)\b", re.I)
NOT_BUGFIX = re.compile(r"^\s*(docs?|typo|chore|style|ci|build|release|bump|version)\b", re.I)

COLUMNS = [
    "repo", "commit", "date", "author", "path", "old_path",
    "change_type", "added", "deleted", "is_bugfix",
]


def mine(folder: Path, writer) -> int:
    name = folder.name
    rows = 0
    started = time.time()
    for i, commit in enumerate(
        Repository(str(folder), only_no_merge=True, only_modifications_with_file_types=sorted(EXTENSIONS)).traverse_commits(),
        start=1,
    ):
        message = commit.msg or ""
        is_bugfix = int(bool(BUGFIX.search(message)) and not NOT_BUGFIX.search(message))
        for m in commit.modified_files:
            path = m.new_path or m.old_path
            if not path or Path(path).suffix not in EXTENSIONS:
                continue
            writer.writerow(
                [
                    name, commit.hash, commit.committer_date.isoformat(),
                    commit.author.email, path, m.old_path or "",
                    m.change_type.name, m.added_lines, m.deleted_lines, is_bugfix,
                ]
            )
            rows += 1
        if i % 200 == 0:
            print(f"  {name}: {i} commits, {rows} rows, {time.time() - started:.0f}s", flush=True)
    return rows


def main():
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    folders = sorted(p for p in REPOS_DIR.iterdir() if (p / ".git").exists())
    if len(sys.argv) > 1:
        folders = [p for p in folders if p.name in sys.argv[1:]]
    with OUT_FILE.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(COLUMNS)
        for folder in folders:
            print(f"Mining {folder.name}", flush=True)
            total = mine(folder, writer)
            fh.flush()
            print(f"  done: {total} rows", flush=True)
    print(f"Saved to {OUT_FILE}")


if __name__ == "__main__":
    main()