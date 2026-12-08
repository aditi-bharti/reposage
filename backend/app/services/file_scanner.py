import os
from dataclasses import dataclass
from pathlib import Path

# Folders that never contain the project's own code
IGNORED_DIRS = {
    ".git", "node_modules", "venv", ".venv", "build", "dist",
    "target", "__pycache__", ".tox", ".idea", ".vscode", "site-packages",
}

# File ending -> language name
LANGUAGES = {".py": "python", ".java": "java"}

# Skip huge files (usually generated, not written by hand)
MAX_FILE_BYTES = 200_000


@dataclass
class ScannedFile:
    path: str        # location inside the project, e.g. src/flask/app.py
    language: str    # python or java
    lines: int       # number of lines
    is_test: bool    # True if it looks like a test file


def is_test_path(rel: Path) -> bool:
    name = rel.name.lower()
    folders = {part.lower() for part in rel.parts[:-1]}
    return (
        "test" in folders
        or "tests" in folders
        or name.startswith("test_")
        or name.endswith("_test.py")
        or name.endswith("test.java")
        or name.endswith("tests.java")
    )


def scan_repo(repo_dir: Path) -> list[ScannedFile]:
    """Walks through a downloaded project and returns its Python and Java files."""
    results = []

    for root, dirs, files in os.walk(repo_dir):
        # Remove junk folders from the walk so we never enter them
        dirs[:] = [d for d in dirs if d not in IGNORED_DIRS]

        for filename in files:
            full_path = Path(root) / filename
            language = LANGUAGES.get(full_path.suffix.lower())
            if language is None:
                continue
            if full_path.stat().st_size > MAX_FILE_BYTES:
                continue

            try:
                text = full_path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue  # skip files we cannot read as text

            rel = full_path.relative_to(repo_dir)
            results.append(
                ScannedFile(
                    path=rel.as_posix(),
                    language=language,
                    lines=text.count("\n") + 1,
                    is_test=is_test_path(rel),
                )
            )

    return sorted(results, key=lambda f: f.path)