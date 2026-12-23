import os
import re
import subprocess
import tempfile
from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.db import SessionLocal
from app.models import Repository

router = APIRouter(prefix="/secrets", tags=["secrets"])

SKIP_DIRS = {".git", "node_modules", "venv", ".venv", "build", "dist", "target", "__pycache__", "site-packages"}

RULES = [
    ("AWS access key", "high", r"\b(?P<v>AKIA[0-9A-Z]{16})\b"),
    ("Private key", "high", r"(?P<v>-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----)"),
    ("GitHub token", "high", r"\b(?P<v>gh[pousr]_[A-Za-z0-9]{36,})\b"),
    ("Google API key", "high", r"\b(?P<v>AIza[0-9A-Za-z_\-]{35})"),
    ("Slack token", "high", r"\b(?P<v>xox[baprs]-[A-Za-z0-9\-]{10,})"),
    ("Stripe live key", "high", r"\b(?P<v>sk_live_[0-9A-Za-z]{20,})"),
    ("Password in URL", "medium", r"[a-z+]+://[^/\s:@'\"]+:(?P<v>[^/\s@'\"{}$]{4,})@"),
    ("Hardcoded credential", "medium", r"(?i)(?:password|passwd|secret|token|api[_-]?key)[\"']?\s*[:=]\s*[\"'](?P<v>[^\"'\s]{8,})[\"']"),
]
COMPILED = [(name, level, re.compile(p)) for name, level, p in RULES]
PLACEHOLDER = re.compile(r"(?i)example|dummy|changeme|your[_-]|xxxx|placeholder|\*\*\*|<|\$\{")


def mask(value: str) -> str:
    return value[:4] + "*" * 8


def scan_folder(folder: Path):
    findings, scanned = [], 0
    for root, dirs, files in os.walk(folder):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            path = Path(root) / name
            if path.is_symlink() or path.stat().st_size > 200_000:
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            scanned += 1
            rel = path.relative_to(folder).as_posix()
            for number, line in enumerate(text.splitlines(), 1):
                for rule, level, pattern in COMPILED:
                    match = pattern.search(line)
                    if match and not PLACEHOLDER.search(match.group("v")):
                        findings.append({
                            "rule": rule,
                            "severity": level,
                            "path": rel,
                            "line": number,
                            "preview": mask(match.group("v")),
                            "in_test": "test" in rel.lower(),
                        })
                        break
    findings.sort(key=lambda f: (f["in_test"], f["severity"] != "high", f["path"], f["line"]))
    return findings, scanned


@router.get("/{repo_id}")
def secrets(repo_id: int):
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is None:
            raise HTTPException(status_code=404, detail="Repository not found.")
        url = repo.url

    with tempfile.TemporaryDirectory() as tmp:
        try:
            subprocess.run(
                ["git", "clone", "--depth", "1", "--", url, tmp],
                check=True, capture_output=True, text=True, errors="replace", timeout=180,
            )
        except subprocess.TimeoutExpired:
            raise HTTPException(status_code=502, detail="Clone timed out.")
        except subprocess.CalledProcessError as e:
            raise HTTPException(status_code=502, detail=f"Could not clone: {e.stderr[-400:]}")
        findings, scanned = scan_folder(Path(tmp))

    return {"scanned": scanned, "total": len(findings), "findings": findings[:200]}