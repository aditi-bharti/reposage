import sys
from multiprocessing import Pool
from pathlib import Path

import pandas as pd
from pydriller import Git

ROOT = Path(__file__).resolve().parents[1]
COMMITS_FILE = ROOT / "data" / "ml" / "commit_files.csv"
REPOS_DIR = ROOT / "data" / "repos"
OUT_DIR = ROOT / "data" / "ml" / "szz"
MAX_FILES = 30  # skip bulk commits


def to_utc(value) -> pd.Timestamp:
    ts = pd.Timestamp(value)
    return ts.tz_localize("UTC") if ts.tzinfo is None else ts.tz_convert("UTC")


def run_repo(job):
    name, fixes, dates = job
    out_file = OUT_DIR / f"{name}.csv"
    if out_file.exists():
        return name, "skipped (file exists)"
    gr = Git(str(REPOS_DIR / name))
    out = []
    for i, (sha, paths) in enumerate(fixes.items(), start=1):
        if len(paths) > MAX_FILES:
            continue
        try:
            commit = gr.get_commit(sha)
            for m in commit.modified_files:
                path = (m.new_path or m.old_path or "").replace("\\", "/")
                if path not in paths:
                    continue
                found = gr.get_commits_last_modified_lines(commit, m)
                hashes = set().union(*found.values()) if found else set()
                intro = []
                for h in hashes:
                    if h not in dates:
                        dates[h] = to_utc(gr.get_commit(h).committer_date)
                    intro.append(dates[h])
                if intro:
                    out.append({"repo": name, "commit": sha, "path": path,
                                "intro_date": min(intro).isoformat()})
        except Exception:
            continue
        if i % 100 == 0:
            print(f"  {name}: {i}/{len(fixes)} fix commits", flush=True)
    pd.DataFrame(out, columns=["repo", "commit", "path", "intro_date"]).to_csv(out_file, index=False)
    return name, f"{len(out)} rows"


def main():
    df = pd.read_csv(COMMITS_FILE)
    df["path"] = df["path"].str.replace("\\", "/", regex=False)
    df["date"] = pd.to_datetime(df["date"], utc=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1:]
    jobs = []
    for name, g in df.groupby("repo"):
        if only and name not in only:
            continue
        dates = dict(zip(g["commit"], g["date"]))
        fixes = g[g["is_bugfix"] == 1].groupby("commit")["path"].agg(set).to_dict()
        jobs.append((name, fixes, dates))
    with Pool(min(6, len(jobs))) as pool:
        for name, status in pool.imap_unordered(run_repo, jobs):
            print(f"{name}: {status}", flush=True)


if __name__ == "__main__":
    main()