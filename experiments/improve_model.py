"""Model-improvement study (learning experiment).

Does NOT touch models/ or data/processed/: the Streamlit app keeps its artifacts.
Every experiment is scored on the SAME real test set (20% of real interactions),
so the numbers are comparable and synthetic rows never reach the evaluation.

Run:  .venv/Scripts/python.exe experiments/improve_model.py
"""
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

SEED = 42
ROOT = Path(__file__).resolve().parents[1]
OUT = Path(__file__).resolve().parent
rng = np.random.default_rng(SEED)

BASE_CATS = ["UserContinent", "UserRegion", "UserCountry", "UserCity", "AttractionType",
             "AttractionCity", "AttractionCountry", "AttractionRegion", "AttractionContinent"]
BASE_NUMS = ["VisitYear", "VisitMonth"]

# The original join maps Item.AttractionCityId 1/2/3 onto unrelated rows of the City table
# (Douala, South Region, N'Djamena). The addresses show the real locations.
REAL_GEO = {
    1: ("Bali", "Indonesia", "Southeast Asia", "Asia"),
    2: ("Malang", "Indonesia", "Southeast Asia", "Asia"),
    3: ("Yogyakarta", "Indonesia", "Southeast Asia", "Asia"),
}


def load():
    m = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
    item = pd.read_csv(ROOT / "data/processed/item_clean.csv")[["AttractionId", "AttractionCityId"]]
    m = m.merge(item, on="AttractionId", how="left")
    for col in BASE_CATS:
        m[col] = m[col].fillna("Unknown").astype(str)
    m["AttractionId"] = m["AttractionId"].astype(str)
    return m


def fix_geography(df):
    df = df.copy()
    geo = df["AttractionCityId"].map(REAL_GEO)
    df["AttractionCity"] = geo.str[0]
    df["AttractionCountry"] = geo.str[1]
    df["AttractionRegion"] = geo.str[2]
    df["AttractionContinent"] = geo.str[3]
    return df


def add_features(train, test, target_col):
    """Engineered features computed from TRAIN only (out-of-fold inside train) to avoid leakage."""
    train, test = train.copy(), test.copy()
    for df in (train, test):
        df["Season"] = df["VisitMonth"].map(lambda x: ["DJF", "MAM", "JJA", "SON"][(x % 12) // 3])

    # Attraction popularity / quality from train.
    att = train.groupby("AttractionId").agg(att_count=("Rating", "size"), att_mean_rating=("Rating", "mean"))
    for df in (train, test):
        df["att_count"] = df["AttractionId"].map(att["att_count"]).fillna(0)
        df["att_mean_rating"] = df["AttractionId"].map(att["att_mean_rating"]).fillna(train["Rating"].mean())

    # User history: out-of-fold for train rows, full-train stats for test rows.
    def user_stats(src):
        g = src.groupby("UserId")
        stats = pd.DataFrame({"user_n_visits": g.size(), "user_mean_rating": g["Rating"].mean()})
        if target_col == "VisitMode":
            stats["user_main_mode"] = g["VisitMode"].agg(lambda s: s.mode().iloc[0])
        return stats

    def apply(df, stats):
        df["user_n_visits"] = df["UserId"].map(stats["user_n_visits"]).fillna(0)
        df["user_mean_rating"] = df["UserId"].map(stats["user_mean_rating"]).fillna(-1)
        if target_col == "VisitMode":
            df["user_main_mode"] = df["UserId"].map(stats["user_main_mode"]).fillna("None")

    oof = []
    for tr_idx, va_idx in KFold(5, shuffle=True, random_state=SEED).split(train):
        part = train.iloc[va_idx].copy()
        apply(part, user_stats(train.iloc[tr_idx]))
        oof.append(part)
    train = pd.concat(oof).loc[train.index]
    apply(test, user_stats(train))

    cats = BASE_CATS + ["AttractionId", "Season"]
    nums = BASE_NUMS + ["att_count", "att_mean_rating", "user_n_visits", "user_mean_rating"]
    if target_col == "Rating":
        cats.append("VisitMode")  # known when the review is written
    else:
        cats.append("user_main_mode")
    return train, test, cats, nums


def pipe(model, cats, nums):
    pre = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), cats), ("num", "passthrough", nums)])
    return Pipeline([("pre", pre), ("model", model)])


def rf_reg():
    return RandomForestRegressor(n_estimators=60, min_samples_leaf=2, random_state=SEED, n_jobs=-1)


def rf_clf():
    return RandomForestClassifier(n_estimators=60, min_samples_leaf=2, class_weight="balanced",
                                  random_state=SEED, n_jobs=-1)


def score_reg(name, model, Xtr, ytr, Xte, yte):
    model.fit(Xtr, ytr)
    p = np.clip(model.predict(Xte), 1, 5)
    return {"task": "rating", "experiment": name, "MAE": mean_absolute_error(yte, p),
            "RMSE": mean_squared_error(yte, p) ** 0.5, "R2": r2_score(yte, p)}


def score_clf(name, model, Xtr, ytr, Xte, yte):
    model.fit(Xtr, ytr)
    p = model.predict(Xte)
    return {"task": "visit_mode", "experiment": name, "Accuracy": accuracy_score(yte, p),
            "MacroF1": f1_score(yte, p, average="macro")}


def oversample(X, y):
    """Random oversampling of minority classes (train only)."""
    counts = y.value_counts()
    idx = []
    for cls, n in counts.items():
        cls_idx = y.index[y == cls]
        idx.extend(rng.choice(cls_idx, counts.max(), replace=n < counts.max()))
    return X.loc[idx], y.loc[idx]


def synthetic_marginal(df, n):
    """Synthetic rows: each column sampled independently from the real distribution.
    Looks 'valid' row by row, but destroys every relationship between columns."""
    return pd.DataFrame({c: df[c].sample(n, replace=True, random_state=SEED + i).to_numpy()
                         for i, c in enumerate(df.columns)})


def synthetic_rule(df, n):
    """Synthetic rows whose rating follows an invented rule. Shows how fake data 'improves' a model."""
    s = synthetic_marginal(df, n)
    s["Rating"] = np.where(s["AttractionType"].isin(["Beaches", "Volcanos"]), 5,
                           np.where(s["VisitMonth"].isin([12, 1, 2]), 2, 4))
    return s


def main():
    m = load()
    train, test = train_test_split(m, test_size=0.2, random_state=SEED, stratify=m["VisitMode"])
    results = []

    # ---------- Rating regression ----------
    feats = BASE_CATS + BASE_NUMS
    results.append(score_reg("E0 baseline (original features)", pipe(rf_reg(), BASE_CATS, BASE_NUMS),
                             train[feats], train.Rating, test[feats], test.Rating))
    tr_g, te_g = fix_geography(train), fix_geography(test)
    results.append(score_reg("E1 + real attraction geography", pipe(rf_reg(), BASE_CATS, BASE_NUMS),
                             tr_g[feats], tr_g.Rating, te_g[feats], te_g.Rating))
    tr_f, te_f, cats, nums = add_features(tr_g, te_g, "Rating")
    results.append(score_reg("E2 + engineered features", pipe(rf_reg(), cats, nums),
                             tr_f[cats + nums], tr_f.Rating, te_f[cats + nums], te_f.Rating))

    # Synthetic data experiments (added to TRAIN only, evaluated on the real test set).
    cols = feats + ["Rating"]
    syn = synthetic_marginal(tr_g[cols], len(tr_g))
    aug = pd.concat([tr_g[cols], syn])
    results.append(score_reg("S1 + 100% synthetic rows (independent columns)", pipe(rf_reg(), BASE_CATS, BASE_NUMS),
                             aug[feats], aug.Rating, te_g[feats], te_g.Rating))
    syn_r = synthetic_rule(tr_g[cols], len(tr_g))
    aug_r = pd.concat([tr_g[cols], syn_r])
    model = pipe(rf_reg(), BASE_CATS, BASE_NUMS)
    results.append(score_reg("S2 + 100% rule-based synthetic rows -> REAL test", model,
                             aug_r[feats], aug_r.Rating, te_g[feats], te_g.Rating))
    syn_test = synthetic_rule(te_g[cols], len(te_g))
    p = np.clip(model.predict(syn_test[feats]), 1, 5)
    results.append({"task": "rating", "experiment": "S2 same model -> SYNTHETIC test (misleading)",
                    "MAE": mean_absolute_error(syn_test.Rating, p),
                    "RMSE": mean_squared_error(syn_test.Rating, p) ** 0.5, "R2": r2_score(syn_test.Rating, p)})

    # ---------- Visit-mode classification ----------
    results.append(score_clf("E0 baseline (original features)", pipe(rf_clf(), BASE_CATS, BASE_NUMS),
                             train[feats], train.VisitMode, test[feats], test.VisitMode))
    results.append(score_clf("E1 + real attraction geography", pipe(rf_clf(), BASE_CATS, BASE_NUMS),
                             tr_g[feats], tr_g.VisitMode, te_g[feats], te_g.VisitMode))
    tr_c, te_c, cats_c, nums_c = add_features(tr_g, te_g, "VisitMode")
    results.append(score_clf("E2 + engineered features (user history)", pipe(rf_clf(), cats_c, nums_c),
                             tr_c[cats_c + nums_c], tr_c.VisitMode, te_c[cats_c + nums_c], te_c.VisitMode))
    Xo, yo = oversample(tr_c[cats_c + nums_c], tr_c.VisitMode)
    results.append(score_clf("E3 E2 + oversampling minority classes", pipe(rf_clf(), cats_c, nums_c),
                             Xo, yo, te_c[cats_c + nums_c], te_c.VisitMode))
    syn_c = synthetic_marginal(tr_g[feats + ["VisitMode"]], len(tr_g))
    aug_c = pd.concat([tr_g[feats + ["VisitMode"]], syn_c])
    results.append(score_clf("S1 + 100% synthetic rows (independent columns)", pipe(rf_clf(), BASE_CATS, BASE_NUMS),
                             aug_c[feats], aug_c.VisitMode, te_g[feats], te_g.VisitMode))

    res = pd.DataFrame(results)
    res.to_csv(OUT / "results.csv", index=False)
    pd.set_option("display.width", 200)
    for task, g in res.groupby("task", sort=False):
        print(f"\n=== {task} ===")
        print(g.drop(columns="task").dropna(axis=1, how="all").round(3).to_string(index=False))


if __name__ == "__main__":
    main()
