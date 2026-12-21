"""Modele 'risque de deception' : probabilite qu'un voyageur donne une note <= 3 a une attraction.

Pourquoi cette cible : 79 % des notes sont 4 ou 5, la note exacte est quasi imprevisible (R2 ~ 0.03).
Pour un voyageur, la vraie question est : "ai-je un risque d'etre decu ici ?". C'est un probleme de
classification binaire, evalue avec un split temporel (train < 2018, test >= 2018) comme le reste du projet.
La variable VisitMode est volontairement exclue : le voyageur ne la 'connait' pas comme donnee, et on
veut un score utilisable AVANT le voyage. Le style de voyage est gere a part (voir app/traveler_ds.py).

Usage : python scripts/train_disappointment_model.py
"""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
from features import NUMS, RATING_CATS, add_features  # noqa: E402

CATS = [c for c in RATING_CATS if c != "VisitMode"]
THRESHOLD = 3  # note <= 3  ->  "decu"

master = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
df = add_features(master)
df["disappointed"] = (df.Rating <= THRESHOLD).astype(int)
train, test = df[df.VisitYear < 2018], df[df.VisitYear >= 2018]


def build(kind):
    if kind == "logreg":
        pre = ColumnTransformer([("c", OneHotEncoder(handle_unknown="ignore", min_frequency=20), CATS),
                                 ("n", StandardScaler(), NUMS)])
        return Pipeline([("p", pre), ("m", LogisticRegression(max_iter=500, C=0.5))])
    pre = ColumnTransformer([("c", OneHotEncoder(handle_unknown="ignore", min_frequency=20, sparse_output=False), CATS),
                             ("n", "passthrough", NUMS)])
    return Pipeline([("p", pre), ("m", HistGradientBoostingClassifier(
        max_depth=4, learning_rate=0.05, max_iter=200, random_state=42))])


results, best = {}, None
for kind in ["logreg", "hgb"]:
    p = build(kind).fit(train[CATS + NUMS], train.disappointed)
    proba = p.predict_proba(test[CATS + NUMS])[:, 1]
    top = test[proba >= np.quantile(proba, 0.8)].disappointed.mean()
    results[kind] = {"roc_auc": round(roc_auc_score(test.disappointed, proba), 4),
                     "average_precision": round(average_precision_score(test.disappointed, proba), 4),
                     "disappointment_rate_in_top20pct_risk": round(float(top), 4)}
    print(kind, results[kind])
    if best is None or results[kind]["roc_auc"] > results[best]["roc_auc"]:
        best = kind

base_rate = float(test.disappointed.mean())
final = build(best).fit(df[CATS + NUMS], df.disappointed)  # refit sur tout, comme les autres modeles du projet
out = ROOT / "models/satisfaction"
out.mkdir(parents=True, exist_ok=True)
joblib.dump(final, out / "disappointment_model.pkl", compress=3)
(out / "model_metadata.json").write_text(json.dumps({
    "task": "binary classification: Rating <= 3 (disappointed)",
    "selected_model": best, "categorical_features": CATS, "numeric_features": NUMS,
    "split": "temporal: train VisitYear<2018, test VisitYear>=2018 (metrics computed on this split BEFORE the final refit)",
    "test_base_rate": round(base_rate, 4), "metrics": results,
    "note": "Modest signal: use as a risk indicator / ranking factor, not as a guarantee."}, indent=2), encoding="utf-8")
print("saved; best =", best, "| test base rate =", round(base_rate, 3))
