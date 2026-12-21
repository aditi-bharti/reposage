import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "data" / "ml" / "dataset.csv"
MODEL_FILE = ROOT / "ml" / "models" / "risk_model.joblib"
RESULTS_FILE = ROOT / "ml" / "results" / "model_results.csv"
IMPORTANCE_FILE = ROOT / "ml" / "results" / "feature_importance.csv"
CALIBRATION_FILE = ROOT / "ml" / "results" / "calibration.csv"

HORIZON_DAYS = 180
TEST_CUTOFFS = 4  # the newest 4 cutoffs (about 2 years) of every repository are the test set

FEATURES = [
    "n_commits", "churn", "added", "deleted", "authors", "age_days", "days_since_last",
    "commits_90d", "past_bugfixes", "bugfix_ratio", "recent_bugfixes", "avg_change_size",
    "nloc", "functions", "max_ccn", "avg_ccn",
]


def make_models(pos_weight: float) -> dict:
    return {
        "Logistic Regression": make_pipeline(
            StandardScaler(), LogisticRegression(max_iter=2000, class_weight="balanced")
        ),
        "Random Forest": RandomForestClassifier(
            n_estimators=300, min_samples_leaf=3, class_weight="balanced_subsample",
            n_jobs=-1, random_state=0,
        ),
        "XGBoost": XGBClassifier(
            n_estimators=300, max_depth=4, learning_rate=0.05, subsample=0.8,
            colsample_bytree=0.8, scale_pos_weight=pos_weight, eval_metric="logloss",
            random_state=0, n_jobs=1,
        ),
    }


def evaluate(test: pd.DataFrame, scores: np.ndarray) -> dict:
    test = test.assign(score=scores)
    p10, p20, r20 = [], [], []
    for _, g in test.groupby(["repo", "cutoff"]):
        if g["label"].sum() == 0:
            continue
        top = g.sort_values("score", ascending=False)
        for k, store in ((10, p10), (20, p20)):
            store.append(top["label"].head(k).sum() / min(k, len(top)))
        r20.append(top["label"].head(20).sum() / g["label"].sum())
    return {
        "pr_auc": average_precision_score(test["label"], scores),
        "roc_auc": roc_auc_score(test["label"], scores),
        "precision@10": np.mean(p10),
        "precision@20": np.mean(p20),
        "recall@20": np.mean(r20),
        "buggy_share": test["label"].mean(),
        "test_rows": len(test),
    }


def time_split(df: pd.DataFrame):
    train_parts, test_parts = [], []
    for _, repo in df.groupby("repo"):
        cutoffs = sorted(repo["cutoff"].unique())
        test_cut = cutoffs[-TEST_CUTOFFS:]
        first_test = pd.Timestamp(test_cut[0])
        train_cut = [c for c in cutoffs if pd.Timestamp(c) + pd.Timedelta(days=HORIZON_DAYS) <= first_test]
        train_parts.append(repo[repo["cutoff"].isin(train_cut)])
        test_parts.append(repo[repo["cutoff"].isin(test_cut)])
    return pd.concat(train_parts), pd.concat(test_parts)


def run(experiment: str, train: pd.DataFrame, test: pd.DataFrame, rows: list):
    pos_weight = (len(train) - train["label"].sum()) / max(1, train["label"].sum())
    results = {"Baseline: churn": evaluate(test, test["churn"].to_numpy())}
    fitted = {}
    for name, model in make_models(pos_weight).items():
        model.fit(train[FEATURES], train["label"])
        fitted[name] = model
        results[name] = evaluate(test, model.predict_proba(test[FEATURES])[:, 1])
    for name, r in results.items():
        rows.append({"experiment": experiment, "model": name, **r})
    return results, fitted


def logit(p: np.ndarray) -> np.ndarray:
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p)).reshape(-1, 1)


def main():
    df = pd.read_csv(DATA_FILE)
    rows = []

    train, test = time_split(df)
    print(f"Time split: train {len(train)} rows, test {len(test)} rows "
          f"({test['label'].mean():.1%} buggy in test)\n")
    time_results, _ = run("Time split (newest 4 cutoffs per repo)", train, test, rows)

    for repo in sorted(df["repo"].unique()):
        run(f"Leave-one-repo-out: {repo}", df[df["repo"] != repo], df[df["repo"] == repo], rows)

    table = pd.DataFrame(rows)
    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    table.round(3).to_csv(RESULTS_FILE, index=False)

    cols = ["pr_auc", "roc_auc", "precision@10", "precision@20", "recall@20"]
    pd.set_option("display.width", 200)
    first = table[table["experiment"].str.startswith("Time")]
    print(first[["model"] + cols].round(3).to_string(index=False))
    loo = table[table["experiment"].str.startswith("Leave")]
    print(f"\nLeave-one-repo-out, average over {df['repo'].nunique()} held-out repositories:")    
    print(loo.groupby("model")[cols].mean().round(3).to_string())

    # final model: the best learned model on the time split, trained on all data
    learned = {k: v for k, v in time_results.items() if not k.startswith("Baseline")}
    best = max(learned, key=lambda k: learned[k]["pr_auc"])
    pos_weight = (len(df) - df["label"].sum()) / df["label"].sum()
    final = make_models(pos_weight)[best].fit(df[FEATURES], df["label"])

    # Calibration: out-of-sample predictions from leave-one-repo-out, then Platt scaling
    oof = np.zeros(len(df))
    for repo in sorted(df["repo"].unique()):
        mask = (df["repo"] == repo).to_numpy()
        tr = df[~mask]
        pw = (len(tr) - tr["label"].sum()) / tr["label"].sum()
        m = make_models(pw)[best].fit(tr[FEATURES], tr["label"])
        oof[mask] = m.predict_proba(df.loc[mask, FEATURES])[:, 1]

    calibrator = LogisticRegression().fit(logit(oof), df["label"])
    calibrated = calibrator.predict_proba(logit(oof))[:, 1]
    print(f"\nBrier score before calibration: {brier_score_loss(df['label'], oof):.4f}")
    print(f"Brier score after calibration:  {brier_score_loss(df['label'], calibrated):.4f}")

    bins = pd.cut(calibrated, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 1.0])
    rel = (
        pd.DataFrame({"bin": bins, "predicted": calibrated, "actual": df["label"].to_numpy()})
        .groupby("bin", observed=True)
        .agg(predicted=("predicted", "mean"), actual=("actual", "mean"), rows=("actual", "size"))
        .round(3)
    )
    rel.to_csv(CALIBRATION_FILE)
    print("\nReliability (predicted vs actual buggy share):")
    print(rel.to_string())

    MODEL_FILE.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {"model": final, "features": FEATURES, "name": best, "calibrator": calibrator},
        MODEL_FILE,
    )
    print(f"\nFinal model: {best}, saved to {MODEL_FILE}")

    rf = make_models(pos_weight)["Random Forest"].fit(df[FEATURES], df["label"])
    imp = pd.Series(rf.feature_importances_, index=FEATURES).sort_values(ascending=False)
    imp.round(4).to_csv(IMPORTANCE_FILE, header=["importance"])
    print("\nTop features (Random Forest):")
    print(imp.head(6).round(3).to_string())


main()