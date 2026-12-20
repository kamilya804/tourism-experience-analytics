"""Load the processed tourism dataset into MongoDB (Atlas or local).

The connection string is read from the MONGO_URI environment variable, or from a
`.env` file at the project root (already git-ignored):

    MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/

Usage:
    .venv/Scripts/python.exe scripts/load_to_mongodb.py --dry-run   # build documents, no connection
    .venv/Scripts/python.exe scripts/load_to_mongodb.py             # (re)load the database

Re-running is safe: each collection is replaced, never duplicated.
"""
import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DB_NAME = "tourism_analytics"

# Item.AttractionCityId does not match the City table (it maps Bali to Douala, Cameroon).
# The attraction addresses give the real locations.
REAL_GEO = {
    1: {"city": "Bali", "country": "Indonesia", "region": "Southeast Asia", "continent": "Asia"},
    2: {"city": "Malang", "country": "Indonesia", "region": "Southeast Asia", "continent": "Asia"},
    3: {"city": "Yogyakarta", "country": "Indonesia", "region": "Southeast Asia", "continent": "Asia"},
}


URI_KEYS = ("MONGO_URI", "MONGODB_URI")


def mongo_uri():
    uri = next((os.environ[k] for k in URI_KEYS if os.environ.get(k)), None)
    env_file = ROOT / ".env"
    if not uri and env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            key, _, value = line.strip().partition("=")
            if key.strip() in URI_KEYS and value.strip():
                uri = value.strip().strip('"').strip("'")
    return uri


def clean(value):
    """Convert pandas/numpy values to plain Python types MongoDB accepts."""
    if pd.isna(value):
        return None
    return value.item() if hasattr(value, "item") else value


def build_documents():
    master = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
    item = pd.read_csv(ROOT / "data/processed/item_clean.csv")
    master = master.merge(item[["AttractionId", "AttractionCityId"]], on="AttractionId", how="left")

    attractions = []
    for r in item.merge(master[["AttractionId", "AttractionType"]].drop_duplicates(), on="AttractionId").itertuples():
        stats = master[master.AttractionId == r.AttractionId].Rating
        attractions.append({
            "_id": clean(r.AttractionId),
            "name": r.Attraction,
            "type": r.AttractionType,
            "address": clean(r.AttractionAddress),
            "location": REAL_GEO[r.AttractionCityId],
            "stats": {"visits": int(stats.size), "avg_rating": round(float(stats.mean()), 3)},
        })
    geo_by_attraction = {a["_id"]: a["location"] for a in attractions}

    users = [
        {"_id": clean(r.UserId),
         "location": {"city": clean(r.UserCity), "country": r.UserCountry,
                      "region": r.UserRegion, "continent": r.UserContinent}}
        for r in master.drop_duplicates("UserId").itertuples()
    ]
    user_geo = {u["_id"]: u["location"] for u in users}

    visits = []
    for r in master.itertuples():
        visits.append({
            "_id": clean(r.TransactionId),
            "user": {"id": clean(r.UserId), **user_geo[clean(r.UserId)]},
            "attraction": {"id": clean(r.AttractionId), "name": r.Attraction, "type": r.AttractionType,
                           **geo_by_attraction[clean(r.AttractionId)]},
            "visit": {"year": clean(r.VisitYear), "month": clean(r.VisitMonth), "mode": r.VisitMode},
            "rating": clean(r.Rating),
        })

    experiments = []
    results = ROOT / "experiments/results.csv"
    if results.exists():
        run_at = datetime.now(timezone.utc)
        for row in pd.read_csv(results).to_dict("records"):
            experiments.append({**{k: clean(v) for k, v in row.items() if not pd.isna(v)}, "run_at": run_at})

    return {"visits": visits, "users": users, "attractions": attractions, "experiments": experiments}


INDEXES = {
    "visits": ["user.id", "attraction.id", "attraction.type", "attraction.city", "visit.mode", "rating",
               [("visit.year", 1), ("visit.month", 1)]],
    "users": ["location.country"],
    "attractions": ["type", "location.city"],
}


def load(collections):
    from pymongo import MongoClient

    uri = mongo_uri()
    if not uri:
        sys.exit("MONGO_URI is not set. Put it in the .env file or the environment (see the docstring).")
    client = MongoClient(uri, serverSelectionTimeoutMS=15000)
    client.admin.command("ping")
    db = client[DB_NAME]
    for name, docs in collections.items():
        if not docs:
            continue
        if name == "experiments":
            db[name].insert_many(docs)  # history: keep previous runs
        else:
            db[name].drop()
            for start in range(0, len(docs), 5000):
                db[name].insert_many(docs[start:start + 5000], ordered=False)
        for idx in INDEXES.get(name, []):
            db[name].create_index(idx)
        print(f"{name:12s} {db[name].count_documents({}):>7,} documents")
    print(f"Done: database '{DB_NAME}'.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="build documents without connecting")
    args = parser.parse_args()
    collections = build_documents()
    if args.dry_run:
        for name, docs in collections.items():
            print(f"{name:12s} {len(docs):>7,} documents")
        print("\nSample visit:\n" + json.dumps(collections["visits"][0], indent=2, ensure_ascii=False))
        return
    load(collections)


if __name__ == "__main__":
    main()
