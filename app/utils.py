import json
from pathlib import Path

import joblib
import pandas as pd

from features import history_tables
from recommender import CoVisitRecommender

ROOT = Path(__file__).resolve().parents[1]


def load_assets():
    master = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
    users, attractions = history_tables(master)
    return {
        "master": master,
        "rating_model": joblib.load(ROOT / "models/regression/rating_model.pkl"),
        "mode_model": joblib.load(ROOT / "models/classification/visit_mode_model.pkl"),
        "popular": pd.read_csv(ROOT / "models/recommendation/popular_recommendations.csv"),
        "users": users,
        "attractions": attractions,
        "recommender": CoVisitRecommender(master),
    }


def load_json(relative_path):
    with open(ROOT / relative_path, encoding="utf-8") as f:
        return json.load(f)


def load_csv(relative_path):
    path = ROOT / relative_path
    return pd.read_csv(path) if path.exists() else None


def personal_recommendations(assets, seen_ids, attraction_type=None, city=None, n=5):
    """Unseen attractions ranked for a visitor who already went to `seen_ids` (may be empty)."""
    rec = assets["recommender"]
    info = assets["popular"].set_index("AttractionId")
    x = info.join(rec.scores(seen_ids), how="inner").sort_values("score", ascending=False)
    if attraction_type:
        x = x[x.AttractionType == attraction_type]
    if city:
        x = x[x.AttractionCity == city]
    x = x.head(n).copy()
    because = [rec.closest_seen(seen_ids, i) for i in x.index]
    x["because"] = [f"You visited {info.Attraction[b]}" if b is not None else "Popular with visitors" for b in because]
    return x


def recommendation_table(popular, attraction_type=None, city=None, n=10):
    x = popular.copy()
    if attraction_type:
        x = x[x.AttractionType == attraction_type]
    if city:
        x = x[x.AttractionCity == city]
    return x.head(n)
