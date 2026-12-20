"""Push every dataset file of the project into its own MongoDB database: `tourism_dataset`.

Sources (one collection per table, primary key used as _id):
  * the original Excel workbooks in data/raw/Tourism Dataset/ when they are present;
  * otherwise the cleaned CSV copies in data/processed/ (identical: no rows were removed).
Also pushed: the master dataset, the data dictionary, model/recommendation tables and the
JSON/CSV reports, plus a `_catalog` collection describing every collection and its source.

The connection string comes from MONGO_URI / MONGODB_URI (environment or .env).
Re-running replaces each collection, so nothing is duplicated.

    .venv/Scripts/python.exe scripts/push_dataset_to_mongodb.py --dry-run
    .venv/Scripts/python.exe scripts/push_dataset_to_mongodb.py
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from load_to_mongodb import mongo_uri  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/Tourism Dataset"
PRO = ROOT / "data/processed"
DB_NAME = "tourism_dataset"

# collection -> (Excel name, Excel sub-folder, cleaned CSV, primary key)
SOURCE_TABLES = {
    "transaction": ("Transaction", "", "transaction_clean.csv", "TransactionId"),
    "user": ("User", "", "user_clean.csv", "UserId"),
    "city": ("City", "", "city_clean.csv", "CityId"),
    "country": ("Country", "", "country_clean.csv", "CountryId"),
    "region": ("Region", "", "region_clean.csv", "RegionId"),
    "continent": ("Continent", "", "continent_clean.csv", "ContinentId"),
    "mode": ("Mode", "", "mode_clean.csv", "VisitModeId"),
    "type": ("Type", "", "type_clean.csv", "AttractionTypeId"),
    "item": ("Item", "", "item_clean.csv", "AttractionId"),
    "updated_item": ("Updated_Item", "Additional_Data_for_Attraction_Sites", None, "AttractionId"),
}

DERIVED_TABLES = {
    "master_dataset": (PRO / "master_dataset.csv", "TransactionId"),
    "data_dictionary": (PRO / "data_dictionary.csv", None),
    "country_coordinates": (PRO / "country_coordinates.csv", "CountryId"),
    "attraction_catalog": (ROOT / "models/recommendation/attraction_catalog.csv", "AttractionId"),
    "popular_recommendations": (ROOT / "models/recommendation/popular_recommendations.csv", "AttractionId"),
    "experiment_results": (ROOT / "experiments/results.csv", None),
}


def find_excel(name, sub):
    folder = RAW / sub if sub else RAW
    for ext in (".xlsx", ".xls"):
        path = folder / f"{name}{ext}"
        if path.exists():
            return path
    return None


def to_docs(df, key):
    df = df.astype(object).where(pd.notna(df), None)
    docs = df.to_dict("records")
    for d in docs:
        for k, v in d.items():
            if hasattr(v, "item"):
                d[k] = v.item()
        if key and key in d:
            d["_id"] = d[key]
    return docs


def collect():
    out, catalog = {}, []
    for name, (excel, sub, csv, key) in SOURCE_TABLES.items():
        xl = find_excel(excel, sub)
        if xl:
            df, source = pd.read_excel(xl), str(xl.relative_to(ROOT))
        elif csv and (PRO / csv).exists():
            df, source = pd.read_csv(PRO / csv), f"data/processed/{csv}"
        else:
            print(f"skip {name}: no Excel in {RAW.relative_to(ROOT)} and no cleaned CSV")
            continue
        if key not in df.columns or not df[key].is_unique:
            key = None
        out[name] = to_docs(df, key)
        catalog.append({"_id": name, "kind": "source table", "source": source, "primary_key": key,
                        "rows": len(df), "columns": list(df.columns)})

    for name, (path, key) in DERIVED_TABLES.items():
        if not path.exists():
            continue
        df = pd.read_csv(path)
        if key not in df.columns or not df[key].is_unique:
            key = None
        out[name] = to_docs(df, key)
        catalog.append({"_id": name, "kind": "derived table", "source": str(path.relative_to(ROOT)),
                        "primary_key": key, "rows": len(df), "columns": list(df.columns)})

    reports = []
    for path in sorted((ROOT / "reports").rglob("*")):
        if path.suffix == ".json":
            content = json.loads(path.read_text(encoding="utf-8"))
        elif path.suffix == ".csv":
            content = to_docs(pd.read_csv(path), None)
        else:
            continue
        rel = str(path.relative_to(ROOT)).replace("\\", "/")
        reports.append({"_id": rel, "section": path.parent.name, "format": path.suffix[1:], "content": content})
    for path in sorted((ROOT / "models").rglob("*.json")):
        rel = str(path.relative_to(ROOT)).replace("\\", "/")
        reports.append({"_id": rel, "section": "model_metadata", "format": "json",
                        "content": json.loads(path.read_text(encoding="utf-8"))})
    out["reports"] = reports
    catalog.append({"_id": "reports", "kind": "reports", "source": "reports/ and models/*.json",
                    "primary_key": "file path", "rows": len(reports)})

    pushed_at = datetime.now(timezone.utc)
    for c in catalog:
        c["pushed_at"] = pushed_at
    out["_catalog"] = catalog
    return out


INDEXES = {
    "transaction": ["UserId", "AttractionId", "VisitMode", "Rating"],
    "user": ["CityId", "CountryId"],
    "city": ["CountryId"],
    "country": ["RegionId"],
    "item": ["AttractionTypeId", "AttractionCityId"],
    "master_dataset": ["UserId", "AttractionId", "VisitMode", "Rating", "AttractionType"],
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    data = collect()
    if args.dry_run:
        for name, docs in data.items():
            print(f"{name:24s} {len(docs):>7,}")
        return

    from pymongo import MongoClient

    uri = mongo_uri()
    if not uri:
        sys.exit("MONGO_URI / MONGODB_URI is not set (environment or .env).")
    client = MongoClient(uri, serverSelectionTimeoutMS=15000)
    client.admin.command("ping")
    db = client[DB_NAME]
    for name, docs in data.items():
        db[name].drop()
        for start in range(0, len(docs), 5000):
            db[name].insert_many(docs[start:start + 5000], ordered=False)
        for field in INDEXES.get(name, []):
            db[name].create_index(field)
        print(f"{name:24s} {db[name].count_documents({}):>7,} documents")
    print(f"Done: database '{DB_NAME}'.")


if __name__ == "__main__":
    main()
