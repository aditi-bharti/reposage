"""Compares more models. Does NOT change the saved model."""
import ast
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from xgboost import XGBClassifier

# Reuse the functions in train.py without running its training
source = (Path(__file__).parent / "train.py").read_text(encoding="utf-8")
tree = ast.parse(source)
tree.body = [n for n in tree.body if not (isinstance(n, ast.Expr) and isinstance(n.value, ast.Call)
             and getattr(n.value.func, "id", "") == "main")]
train_py = {"__file__": str(Path(__file__).parent / "train.py")}
exec(compile(tree, "train.py", "exec"), train_py)
FEATURES, evaluate, time_split = train_py["FEATURES"], train_py["evaluate"], train_py["time_split"]


def logistic(c):
    return make_pipeline(FunctionTransformer(np.log1p), StandardScaler(),
                         LogisticRegression(C=c, max_iter=5000, class_weight="balanced"))


def models(pos_weight):
    current = train_py["make_models"](pos_weight)
    return {
        **current,
        "Logistic (log features, C=0.1)": logistic(0.1),
        "Logistic (log features, C=1)": logistic(1),
        "Small Random Forest": RandomForestClassifier(
            n_estimators=400, max_depth=6, min_samples_leaf=20, class_weight="balanced", random_state=0, n_jobs=-1),
        "Extra Trees": ExtraTreesClassifier(
            n_estimators=400, min_samples_leaf=20, class_weight="balanced", random_state=0, n_jobs=-1),
        "Gradient Boosting": HistGradientBoostingClassifier(
            max_depth=3, learning_rate=0.03, max_iter=200, class_weight="balanced", random_state=0),
        "Small XGBoost": XGBClassifier(
            n_estimators=200, max_depth=2, learning_rate=0.03, subsample=0.8, colsample_bytree=0.8,
            scale_pos_weight=pos_weight, eval_metric="logloss", random_state=0, n_jobs=1),
    }


def score(train, test):
    weight = (len(train) - train["label"].sum()) / train["label"].sum()
    out = {}
    for name, model in models(weight).items():
        model.fit(train[FEATURES], train["label"])
        out[name] = evaluate(test, model.predict_proba(test[FEATURES])[:, 1])
    out["Baseline: churn"] = evaluate(test, test["churn"].to_numpy())
    return out


df = pd.read_csv(train_py["DATA_FILE"])
train, test = time_split(df)
inner_train, validation = time_split(train)  # used to choose, so the test set stays fair
val, final = score(inner_train, validation), score(train, test)

table = pd.DataFrame([
    {"model": n, "validation_pr_auc": val[n]["pr_auc"], "test_pr_auc": final[n]["pr_auc"],
     "test_roc_auc": final[n]["roc_auc"], "test_precision@10": final[n]["precision@10"]}
    for n in final
]).sort_values("validation_pr_auc", ascending=False).round(3)
table.to_csv(train_py["ROOT"] / "ml" / "results" / "model_comparison.csv", index=False)
print(table.to_string(index=False))