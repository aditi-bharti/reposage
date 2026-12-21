import subprocess
import sys
from pathlib import Path

import lizard
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.services.file_scanner import is_test_path  # noqa: E402

COMMITS_FILE = ROOT / "data" / "ml" / "commit_files.csv"
OUT_FILE = ROOT / "data" / "ml" / "dataset.csv"
REPOS_DIR = ROOT / "data" / "repos"

HORIZON_DAYS = 180       # a file is "buggy" if a bug-fix touches it in the next 180 days
STEP_DAYS = 180          # one cutoff date every 180 days
MIN_HISTORY_DAYS = 365   # the first cutoff is 1 year after the first commit


class GitReader:
    """Reads file contents from any past commit using one long-running git process."""

    def __init__(self, repo: Path):
        self.repo = repo
        self.proc = subprocess.Popen(
            ["git", "-C", str(repo), "cat-file", "--batch"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        )

    def read(self, rev: str, path: str) -> str | None:
        self.proc.stdin.write(f"{rev}:{path}\n".encode())
        self.proc.stdin.flush()
        header = self.proc.stdout.readline().decode().strip()
        if header.endswith("missing") or " blob " not in header:
            return None
        size = int(header.split()[2])
        data = self.proc.stdout.read(size)
        self.proc.stdout.read(1)  # the newline after the content
        return data.decode("utf-8", errors="replace")

    def close(self):
        self.proc.stdin.close()
        self.proc.wait()


def revision_before(repo: Path, when: pd.Timestamp) -> str | None:
    out = subprocess.run(
        ["git", "-C", str(repo), "rev-list", "-n", "1", f"--before={when.isoformat()}", "HEAD"],
        capture_output=True, text=True,
    ).stdout.strip()
    return out or None


def assign_file_ids(df: pd.DataFrame) -> pd.DataFrame:
    """Gives every file one id for its whole life, even when it is renamed."""
    ids, current, next_id = [], {}, 0
    for repo, path, old, change in zip(df["repo"], df["path"], df["old_path"], df["change_type"]):
        key = (repo, path)
        if change == "RENAME" and isinstance(old, str) and (repo, old) in current:
            current[key] = current.pop((repo, old))
        elif change == "ADD" or key not in current:
            current[key] = next_id
            next_id += 1
        ids.append(current[key])
    df["file_id"] = ids
    return df


def metrics(code: str, path: str) -> dict | None:
    try:
        info = lizard.analyze_file.analyze_source_code(path, code)
    except Exception:
        return None
    ccns = [f.cyclomatic_complexity for f in info.function_list]
    return {
        "nloc": info.nloc,
        "functions": len(ccns),
        "max_ccn": max(ccns, default=0),
        "avg_ccn": round(sum(ccns) / len(ccns), 2) if ccns else 0.0,
    }


def snapshot_rows(df: pd.DataFrame, name: str, t: pd.Timestamp, rev: str, reader: GitReader) -> list[dict]:
    past = df[df["date"] < t]
    recent_ids = past[past["date"] >= t - pd.Timedelta(days=90)].groupby("file_id").size()
    recent_bug = past[(past["date"] >= t - pd.Timedelta(days=180)) & (past["is_bugfix"] == 1)]
    recent_bug_ids = recent_bug.groupby("file_id").size()

    rows = []
    for fid, g in past.groupby("file_id"):
        last_row = g.iloc[-1]
        path = last_row["path"]
        if last_row["change_type"] == "DELETE" or is_test_path(Path(path)):
            continue
        code = reader.read(rev, path)
        if code is None:
            continue
        m = metrics(code, path)
        if m is None:
            continue
        churn = int(g["added"].sum() + g["deleted"].sum())
        n = len(g)
        bugfixes = int(g["is_bugfix"].sum())
        rows.append(
            {
                "file_id": fid,
                "repo": name,
                "cutoff": t.isoformat(),
                "path": path,
                "n_commits": n,
                "churn": churn,
                "added": int(g["added"].sum()),
                "deleted": int(g["deleted"].sum()),
                "authors": g["author"].nunique(),
                "age_days": (t - g["date"].min()).days,
                "days_since_last": (t - g["date"].max()).days,
                "commits_90d": int(recent_ids.get(fid, 0)),
                "past_bugfixes": bugfixes,
                "bugfix_ratio": round(bugfixes / n, 3),
                "recent_bugfixes": int(recent_bug_ids.get(fid, 0)),
                "avg_change_size": round(churn / n, 1),
                **m,
            }
        )
    return rows


def build_repo(df: pd.DataFrame, name: str) -> list[dict]:
    repo_dir = REPOS_DIR / name
    first, last = df["date"].min(), df["date"].max()
    t = first + pd.Timedelta(days=MIN_HISTORY_DAYS)
    reader = GitReader(repo_dir)
    rows = []
    while t + pd.Timedelta(days=HORIZON_DAYS) <= last:
        rev = revision_before(repo_dir, t)
        if rev is not None:
            future = df[(df["date"] >= t) & (df["date"] < t + pd.Timedelta(days=HORIZON_DAYS))]
            # SZZ: a file is buggy at cutoff t only if a fix in the horizon repairs a bug introduced before t
            fixes = future[(future["is_bugfix"] == 1) & (future["intro_date"] < t)]
            buggy_ids = set(fixes["file_id"])            
            for row in snapshot_rows(df, name, t, rev, reader):
                row["label"] = int(row.pop("file_id") in buggy_ids)
                rows.append(row)
            print(f"  {name} cutoff {t.date()}: {len(rows)} rows so far", flush=True)
        t += pd.Timedelta(days=STEP_DAYS)
    reader.close()
    return rows

SZZ_DIR = ROOT / "data" / "ml" / "szz"


def attach_szz(df: pd.DataFrame) -> pd.DataFrame:
    """Adds intro_date: when the bug fixed by this commit was first introduced (SZZ)."""
    files = sorted(SZZ_DIR.glob("*.csv"))
    if not files:
        raise SystemExit("No SZZ files found. Run: python ml\\szz.py")
    szz = pd.concat([pd.read_csv(f) for f in files])
    missing = set(df["repo"]) - set(szz["repo"])
    if missing:
        raise SystemExit(f"No SZZ data for: {sorted(missing)}. Run: python ml\\szz.py")
    szz["path"] = szz["path"].str.replace("\\", "/", regex=False)
    szz["intro_date"] = pd.to_datetime(szz["intro_date"], utc=True)
    szz = szz.drop_duplicates(["repo", "commit", "path"])[["repo", "commit", "path", "intro_date"]]
    return df.merge(szz, on=["repo", "commit", "path"], how="left")

def main():
    df = pd.read_csv(COMMITS_FILE)
    for col in ("path", "old_path"):
        df[col] = df[col].str.replace("\\", "/", regex=False)
    df["date"] = pd.to_datetime(df["date"], utc=True)
    df = attach_szz(df)
    df = df.sort_values("date", kind="stable").reset_index(drop=True)
    df = assign_file_ids(df)

    all_rows = []
    for name in sorted(df["repo"].unique()):
        print(f"Building {name}", flush=True)
        all_rows += build_repo(df[df["repo"] == name], name)

    out = pd.DataFrame(all_rows)
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(OUT_FILE, index=False)
    print(f"\n{len(out)} rows, {out['label'].mean():.1%} buggy, saved to {OUT_FILE}")
    print(out.groupby("repo").agg(rows=("label", "size"), buggy=("label", "mean")).round(3))


if __name__ == "__main__":
    main()