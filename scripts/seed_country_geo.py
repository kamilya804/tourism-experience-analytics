"""Store map coordinates for every visitor country in `tourism_analytics.countries`.

The dataset names visitor countries but has no coordinates. For each distinct country in
`users`, this script asks OpenStreetMap's Nominatim geocoder for the country's position
(one request per second, as its usage policy asks) and caches the answers in
data/processed/country_coordinates.csv, so re-runs do not query the network again.
The CSV is part of the dataset (CountryId links it to country_clean.csv); the React
dashboard's map joins the `countries` collection with live visit statistics.

Usage:
    .venv/Scripts/python.exe scripts/seed_country_geo.py --dry-run
    .venv/Scripts/python.exe scripts/seed_country_geo.py
"""
import argparse
import csv
import sys
import time
from pathlib import Path

import requests
from pymongo import MongoClient, UpdateOne

sys.path.insert(0, str(Path(__file__).resolve().parent))
from load_to_mongodb import DB_NAME, ROOT, mongo_uri  # noqa: E402

CACHE = ROOT / "data/processed/country_coordinates.csv"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
HEADERS = {"User-Agent": "tourism-dashboard-country-geocoder/1.0"}
# Dataset spellings that Nominatim does not resolve to the right country.
ALIASES = {"Congo": "Republic of the Congo", "Macau": "Macao"}
# Names shared with another place (the US state of Georgia): restrict to the ISO country code.
COUNTRY_CODES = {"Georgia": "ge"}


FIELDS = ["CountryId", "Country", "Latitude", "Longitude", "osm_name", "osm_type"]


def read_cache():
    """country -> row; the CSV is part of the dataset (joined to country_clean.csv by CountryId)."""
    if not CACHE.exists():
        return {}
    with CACHE.open(encoding="utf-8") as f:
        return {r["Country"]: r for r in csv.DictReader(f)}


def write_cache(rows):
    with CACHE.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(sorted(rows.values(), key=lambda r: r["Country"]))


def geocode(country):
    params = {"q": ALIASES.get(country, country), "format": "jsonv2", "limit": 5, "accept-language": "en"}
    if country in COUNTRY_CODES:
        params["countrycodes"] = COUNTRY_CODES[country]
    r = requests.get(NOMINATIM, params=params, headers=HEADERS, timeout=20)
    r.raise_for_status()
    results = r.json()
    # Prefer a result that is a country (not a city or a US state with the same name).
    best = next((x for x in results if x.get("addresstype") == "country"), results[0] if results else None)
    if not best:
        return None
    return {"Country": country, "Latitude": best["lat"], "Longitude": best["lon"], "osm_name": best["display_name"], "osm_type": best.get("addresstype", "")}


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="geocode and cache, but do not write to MongoDB")
    args = parser.parse_args()
    db = MongoClient(mongo_uri(), serverSelectionTimeoutMS=20000)[DB_NAME]

    geo = {}
    for u in db.users.aggregate([{"$group": {"_id": "$location.country", "continent": {"$first": "$location.continent"}, "region": {"$first": "$location.region"}}}]):
        if u["_id"]:
            geo[u["_id"]] = u

    cache = read_cache()
    ids = {r["Country"]: r["CountryId"] for r in csv.DictReader((ROOT / "data/processed/country_clean.csv").open(encoding="utf-8"))}
    missing = [c for c in sorted(geo) if c not in cache]
    for i, country in enumerate(missing, 1):
        try:
            hit = geocode(country)
        except requests.RequestException as e:
            print(f"  ! {country}: {e}")
            hit = None
        if hit:
            cache[country] = {"CountryId": ids.get(country, ""), **hit}
            print(f"  {i}/{len(missing)} {country} -> {hit['Latitude']}, {hit['Longitude']} ({hit['osm_type']})")
        else:
            print(f"  ! {country}: not found")
        write_cache(cache)
        time.sleep(1.1)

    not_country = [c for c, r in cache.items() if c in geo and r["osm_type"] != "country"]
    if not_country:
        print("Check these (not resolved as a country):", ", ".join(not_country))

    docs = [
        UpdateOne(
            {"_id": c},
            {"$set": {"location": {"type": "Point", "coordinates": [float(r["Longitude"]), float(r["Latitude"])]},
                      "continent": geo[c].get("continent"), "region": geo[c].get("region"),
                      "source": "OpenStreetMap Nominatim"}},
            upsert=True,
        )
        for c, r in cache.items()
        if c in geo
    ]
    print(f"{len(docs)} of {len(geo)} countries have coordinates")
    if args.dry_run:
        return
    db.countries.bulk_write(docs)
    db.countries.create_index([("location", "2dsphere")])
    print(f"countries {db.countries.count_documents({})} -> {DB_NAME}")


if __name__ == "__main__":
    main()
