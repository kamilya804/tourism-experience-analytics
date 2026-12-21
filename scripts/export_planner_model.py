"""Exporte le classement « Plan My Trip » en JSON pour le dashboard React (aucun Python au runtime).

Le modele de risque (scikit-learn) ne tourne pas dans Node : on pre-calcule sa sortie pour chaque
combinaison (pays d'origine, mois, attraction) a l'annee VISIT_YEAR. Le reste du classement
(co-visites, adequation au style, normalisation, ponderation) est reimplemente en TypeScript dans
dashboard-design-studio/src/lib/planner-model.ts et verifie contre ce script par des tests de parite.

Sorties (dans dashboard-design-studio/src/data/) :
  planner-model.json     donnees du classement (lues cote serveur uniquement)
  planner-fixtures.json  cas de reference calcules par app/traveler_ds.py, pour les tests

Usage : python scripts/export_planner_model.py   (a relancer apres un reentrainement)
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))

import traveler_ds  # noqa: E402
from features import NUMS, SEASONS, USER_GEO, history_tables, inference_row  # noqa: E402
from recommender import CoVisitRecommender  # noqa: E402

OUT = ROOT / "dashboard-design-studio" / "src" / "data"
VISIT_YEAR = 2024
NOT_SPECIFIED = "Not specified"
STYLES = ["Business", "Couples", "Family", "Friends", "Solo"]


def geo_of(master, country):
    """Meme choix que la page Streamlit : geographie de la premiere ligne du pays."""
    if country == NOT_SPECIFIED:
        return None
    return master[master.UserCountry == country].iloc[0][USER_GEO].fillna("Unknown").to_dict()


def risk_cube(master, users, attractions, model, names, countries):
    """cube[pays][mois-1][attraction] = P(note <= 3), calcule par lots ; attractions dans l'ordre de `names`."""
    frames = []
    for country in countries:
        geo = geo_of(master, country)
        for month in range(1, 13):
            for name in names:
                row = inference_row(users, attractions, year=VISIT_YEAR, month=month, attraction=name, user_geo=geo)
                for c in USER_GEO:
                    if c not in row.columns:
                        row[c] = "Unknown"
                row["_country"], row["_month"], row["_att"] = country, month, name
                frames.append(row)
    big = pd.concat(frames, ignore_index=True)
    proba = model.predict_proba(big[traveler_ds.RISK_CATS + NUMS])[:, 1]
    big["p"] = proba
    cube = {}
    for country, g in big.groupby("_country", sort=False):
        piv = g.pivot(index="_month", columns="_att", values="p")[names]
        cube[country] = [[round(float(v), 5) for v in piv.loc[m]] for m in range(1, 13)]
    return cube


def main():
    master = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
    users, attractions = history_tables(master)
    popular = pd.read_csv(ROOT / "models/recommendation/popular_recommendations.csv")
    model = traveler_ds.load_risk_model()
    rec = CoVisitRecommender(master)
    assets = {"master": master, "users": users, "attractions": attractions, "popular": popular, "recommender": rec}

    countries = [NOT_SPECIFIED] + sorted(master.UserCountry.dropna().unique())
    info = popular.set_index("AttractionId")
    ids = [int(i) for i in rec.items if i in info.index]
    names = [info.loc[i, "Attraction"] for i in ids]
    cube = risk_cube(master, users, attractions, model, names, countries)

    fit = traveler_ds.style_fit_table(master)
    style_fit = {a: {s: round(float(fit.loc[a, s]), 6) for s in STYLES if s in fit.columns} for a in popular.Attraction}

    model_json = {
        "meta": {
            "year": VISIT_YEAR,
            "weights": traveler_ds.WEIGHTS,
            "k": rec.k,
            "riskBins": [0.15, 0.28],
            "riskModel": json.loads((ROOT / "models/satisfaction/model_metadata.json").read_text(encoding="utf-8"))["metrics"]["hgb"],
            "styles": STYLES,
            "dataSpan": "Bali, Malang, Yogyakarta, 2013-2022",
        },
        "attractions": [
            {"id": i, "name": info.loc[i, "Attraction"], "type": info.loc[i, "AttractionType"],
             "city": info.loc[i, "AttractionCity"], "interactions": int(info.loc[i, "interactions"]),
             "meanRating": round(float(info.loc[i, "mean_rating"]), 3)}
            for i in ids
        ],
        "covisit": {
            "items": [int(i) for i in rec.items],
            "co": [[int(v) for v in row] for row in rec.co],
            "n": [int(v) for v in rec.n],
            "popularity": [float(v) for v in rec.popularity],
        },
        "styleFit": style_fit,
        "countries": countries,
        "risk": cube,
    }

    # Cas de reference calcules par le vrai code Python.
    by_name = info.Attraction
    some_ids = ids[:30]
    cases = [
        dict(seen=[], month=7, style="Family", country=NOT_SPECIFIED, city=None, type=None),
        dict(seen=[], month=1, style="Couples", country="France", city=None, type=None),
        dict(seen=some_ids[:2], month=12, style="Solo", country="United Kingdom", city=None, type=None),
        dict(seen=some_ids[3:6], month=4, style="Friends", country="Australia", city="Bali", type=None),
        dict(seen=[], month=9, style="Business", country="Indonesia", city=None, type=None),
        dict(seen=some_ids[:1], month=6, style=None, country="Germany", city="Yogyakarta", type=None),
    ]
    typ = popular.AttractionType.value_counts().index[0]
    cases.append(dict(seen=some_ids[:3], month=8, style="Family", country=NOT_SPECIFIED, city=None, type=typ))
    cases.append(dict(seen=[], month=3, style="Couples", country=NOT_SPECIFIED, city="Malang", type=typ))
    fixtures = []
    for c in cases:
        geo = geo_of(master, c["country"])
        r = traveler_ds.plan_ranking(assets, model, seen_ids=c["seen"], month=c["month"], year=VISIT_YEAR,
                                     style=c["style"], user_geo=geo, attraction_type=c["type"], city=c["city"], n=10)
        fixtures.append({
            "input": c,
            "expected": [{"name": row.Attraction, "finalScore": round(float(row.final_score), 5),
                          "covisit": round(float(row.score), 6), "styleFit": round(float(row.style_fit), 5),
                          "risk": round(float(row.risk), 4), "riskLabel": str(row.risk_label)}
                         for row in r.itertuples()],
        })

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "planner-model.json").write_text(json.dumps(model_json, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    (OUT / "planner-fixtures.json").write_text(json.dumps(fixtures, indent=1, ensure_ascii=False), encoding="utf-8")
    size = (OUT / "planner-model.json").stat().st_size / 1024
    print(f"planner-model.json : {size:.0f} Ko, {len(countries)} pays, {len(ids)} attractions, {len(fixtures)} cas de reference")


if __name__ == "__main__":
    main()
