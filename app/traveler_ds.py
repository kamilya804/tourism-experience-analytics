"""Couche data science orientee voyageur : combine les 3 briques du projet en un seul classement.

  1. Recommandation  : score de co-visites (app/recommender.py)            -> "ce que des voyageurs comme vous ont visite"
  2. Classification  : adequation au style de voyage (lift P(mode|attraction)) -> "adapte a un voyage en famille/couple/..."
  3. Risque          : probabilite de deception (models/satisfaction)       -> "risque d'etre decu a cette date"

Score final = 0.5 * co-visites + 0.3 * adequation au style + 0.2 * (1 - risque), chaque terme normalise entre 0 et 1.
Les poids sont une heuristique de depart : a regler avec evaluate_recommendations.py quand vous aurez des retours reels.
"""
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from features import NUMS, RATING_CATS, USER_GEO, inference_row

ROOT = Path(__file__).resolve().parents[1]
RISK_CATS = [c for c in RATING_CATS if c != "VisitMode"]
SHRINK_K = 100  # "avis virtuels" au niveau de la moyenne
WEIGHTS = {"covisit": 0.5, "style": 0.3, "safety": 0.2}


def load_risk_model():
    return joblib.load(ROOT / "models/satisfaction/disappointment_model.pkl")


def style_fit_table(master):
    """Lift = part du style dans CETTE attraction / part du style sur tout le dataset (>1 = sur-represente)."""
    m = master.assign(VisitMode=master.VisitMode.astype(str))
    overall = m.VisitMode.value_counts(normalize=True)
    counts = pd.crosstab(m.Attraction, m.VisitMode)
    # Lissage : une attraction avec peu d'avis est ramenee vers la moyenne (evite les lifts absurdes, ex. x5 sur 28 avis).
    shrunk = (counts + SHRINK_K * overall).div(counts.sum(axis=1) + SHRINK_K, axis=0)
    return shrunk / overall


def _minmax(s):
    rng = s.max() - s.min()
    return (s - s.min()) / rng if rng > 0 else s * 0 + 0.5


def disappointment_risk(risk_model, users, attractions, attraction, year, month, user_id=None, user_geo=None):
    row = inference_row(users, attractions, year=year, month=month, attraction=attraction,
                        user_id=user_id, user_geo=user_geo)
    for c in USER_GEO:  # voyageur anonyme (cold start) : origine inconnue, le modele l'ignore proprement
        if c not in row.columns:
            row[c] = "Unknown"
    return float(risk_model.predict_proba(row[RISK_CATS + NUMS])[0, 1])


def plan_ranking(assets, risk_model, *, seen_ids, month, year=2024, style=None, user_id=None,
                 user_geo=None, attraction_type=None, city=None, n=10):
    """Classement final d'attractions pour un voyageur. `style` in {Business, Couples, Family, Friends, Solo, None}."""
    base = assets["recommender"].scores(seen_ids)            # index = AttractionId, colonne 'score'
    info = assets["popular"].set_index("AttractionId")
    x = info.join(base, how="inner")
    if attraction_type:
        x = x[x.AttractionType == attraction_type]
    if city:
        x = x[x.AttractionCity == city]
    if x.empty:
        return x
    fit = style_fit_table(assets["master"])
    x["risk"] = [disappointment_risk(risk_model, assets["users"], assets["attractions"], a, year, month,
                                     user_id, user_geo) for a in x.Attraction]
    x["style_fit"] = [float(fit.loc[a, style]) if style in fit.columns else 1.0 for a in x.Attraction]
    x["final_score"] = (WEIGHTS["covisit"] * _minmax(x["score"])
                        + WEIGHTS["style"] * _minmax(x["style_fit"])
                        + WEIGHTS["safety"] * (1 - _minmax(x["risk"])))
    x["risk_label"] = pd.cut(x["risk"], [0, 0.15, 0.28, 1], labels=["Faible", "Moyen", "Eleve"], include_lowest=True)
    return x.sort_values("final_score", ascending=False).head(n)[
        ["Attraction", "AttractionType", "AttractionCity", "final_score", "score", "style_fit", "risk", "risk_label"]]
