import json
import sys
import threading
from pathlib import Path
from types import SimpleNamespace

import joblib
import numpy as np
import pandas as pd
from git import Repo

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "ml"))
import build_dataset  # noqa: E402
import mine_bug_data  # noqa: E402

MODEL_FILE = ROOT / "ml" / "models" / "risk_model.joblib"
CACHE_DIR = ROOT / "data" / "ml" / "risk_cache"
_lock = threading.Lock()


def predict_risk(folder: Path) -> dict:
    with _lock:
        sha = Repo(folder).head.commit.hexsha
        cache = CACHE_DIR / f"{folder.name}_{sha[:10]}_{int(MODEL_FILE.stat().st_mtime)}_v2.json"
        if cache.exists():
            return json.loads(cache.read_text(encoding="utf-8"))
        result = _compute(folder)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(result), encoding="utf-8")
        return result


def _reasons(model, X: pd.DataFrame, features: list[str]) -> list[list[dict]]:
    """Top 3 features that moved each file's score, using SHAP."""
    try:
        import shap
        from sklearn.pipeline import Pipeline

        if isinstance(model, Pipeline):
            scaler, clf = model.steps[0][1], model.steps[-1][1]
            Z = scaler.transform(X)
            values = shap.LinearExplainer(clf, Z).shap_values(Z)
        else:
            values = shap.TreeExplainer(model)(X).values
            if values.ndim == 3:  # random forest: one slice per class
                values = values[:, :, 1]
    except Exception:
        return [[] for _ in range(len(X))]

    raw = X.to_numpy()
    out = []
    for i, row in enumerate(values):
        order = np.argsort(-np.abs(row))[:3]
        out.append(
            [
                {
                    "feature": features[j],
                    "value": round(float(raw[i][j]), 2),
                    "impact": round(float(row[j]), 3),
                }
                for j in order
            ]
        )
    return out


def _compute(folder: Path) -> dict:
    raw = []
    mine_bug_data.mine(folder, SimpleNamespace(writerow=raw.append))
    if not raw:
        return {"files": []}

    df = pd.DataFrame(raw, columns=mine_bug_data.COLUMNS)
    for col in ("path", "old_path"):
        df[col] = df[col].str.replace("\\", "/", regex=False)
    df["date"] = pd.to_datetime(df["date"], utc=True)
    df = df.sort_values("date", kind="stable").reset_index(drop=True)
    df = build_dataset.assign_file_ids(df)

    reader = build_dataset.GitReader(folder)
    rows = build_dataset.snapshot_rows(df, folder.name, pd.Timestamp.now(tz="UTC"), "HEAD", reader)
    reader.close()
    if not rows:
        return {"files": []}

    saved = joblib.load(MODEL_FILE)
    table = pd.DataFrame(rows)
    X = table[saved["features"]]
    prob = saved["model"].predict_proba(X)[:, 1]
    cal = saved.get("calibrator")
    if cal is not None:
        p = np.clip(prob, 1e-6, 1 - 1e-6)
        prob = cal.predict_proba(np.log(p / (1 - p)).reshape(-1, 1))[:, 1]
    table["score"] = (prob * 100).round(1)   
    table["reasons"] = _reasons(saved["model"], X, saved["features"])
    table = table.sort_values("score", ascending=False).reset_index(drop=True)
    total = len(table)
    table["level"] = [
        "High" if i < total * 0.1 else "Medium" if i < total * 0.3 else "Low" for i in range(total)
    ]
    keep = [
        "path", "score", "level", "commits_90d", "past_bugfixes", "authors",
        "max_ccn", "nloc", "reasons",
    ]
    return {"files": table[keep].to_dict("records")}