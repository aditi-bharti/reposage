"""Scores the files changed by a pull request. Exits with 1 on a FAIL verdict."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.services.risk import predict_risk  # noqa: E402

FAIL, WARN = 40.0, 20.0


def main(head: str) -> int:
    diff = subprocess.run(
        ["git", "-C", str(ROOT), "diff", "--name-status", "-M", f"HEAD...{head}"],
        capture_output=True, text=True, check=True,
    ).stdout
    risk = {f["path"]: f for f in predict_risk(ROOT)["files"]}

    rows, top = [], 0.0
    for line in diff.splitlines():
        parts = line.split("\t")
        old, new = parts[1], parts[-1]
        score = risk.get(old, {}).get("score")
        top = max(top, score or 0.0)
        rows.append((score if score is not None else -1.0, new))

    verdict = "FAIL" if top >= FAIL else "WARN" if top >= WARN else "PASS"
    report = [f"## RepoSage risk gate: {verdict}", "", "| File | Risk |", "|---|---|"]
    for score, path in sorted(rows, reverse=True)[:30]:
        report.append(f"| `{path}` | {f'{score:.1f}%' if score >= 0 else 'Not rated'} |")
    report += ["", f"Warn at {WARN:.0f}%, fail at {FAIL:.0f}%. Scores are estimates."]
    (ROOT / "report.md").write_text("\n".join(report), encoding="utf-8")
    print("\n".join(report))
    return 1 if verdict == "FAIL" else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))