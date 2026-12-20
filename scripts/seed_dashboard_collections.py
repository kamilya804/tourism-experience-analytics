"""Create the `events` and `messages` collections used by the React dashboard.

The tourism dataset has visits, visitors and attractions but no events or messages, so this
script seeds them in `tourism_analytics`, built around real attractions and real visitors
(organizers, participants and senders are actual UserIds from the dataset). Dates are placed
around the day the script runs so the calendar always has upcoming events.

Usage:
    .venv/Scripts/python.exe scripts/seed_dashboard_collections.py --dry-run
    .venv/Scripts/python.exe scripts/seed_dashboard_collections.py

Re-running replaces both collections (events created from the dashboard are lost).
"""
import argparse
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from load_to_mongodb import DB_NAME, REAL_GEO, ROOT, mongo_uri  # noqa: E402

# (day offset from today, start, end, attraction as named in the dataset, title, audience mode)
EVENTS = [
    (-9, "08:00", "11:00", "Tegalalang Rice Terrace", "Randonnée photo dans les rizières", "Friends"),
    (-4, "16:00", "19:00", "Tanah Lot Temple", "Coucher de soleil au temple", "Couples"),
    (-1, "10:00", "13:00", "Waterbom Bali", "Journée glisse en famille", "Family"),
    (0, "09:00", "12:00", "Sacred Monkey Forest Sanctuary", "Visite guidée de la forêt des singes", "Family"),
    (0, "14:00", "17:00", "Uluwatu Temple", "Atelier culture balinaise", "Couples"),
    (0, "19:00", "21:00", "Seminyak Beach", "Soirée rencontre entre voyageurs", "Friends"),
    (2, "06:00", "10:00", "Bromo Tengger Semeru National Park", "Lever de soleil sur le Bromo", "Friends"),
    (3, "09:30", "12:30", "Tegenungan Waterfall", "Baignade à la cascade de Tegenungan", "Solo"),
    (5, "08:00", "16:00", "Nusa Dua Beach", "Initiation au snorkeling", "Family"),
    (8, "15:00", "18:00", "Sanur Beach", "Nettoyage de plage solidaire", "Friends"),
    (11, "10:00", "12:00", "Water Castle (Tamansari)", "Visite historique du palais d'eau", "Couples"),
    (14, "09:00", "15:00", "Ramayana Ballet at Prambanan", "Soirée ballet Ramayana à Prambanan", "Family"),
    (18, "18:00", "21:00", "Kuta Beach - Bali", "Soirée surf et coucher de soleil", "Solo"),
    (24, "09:00", "11:00", "Yogyakarta Palace", "Visite du palais du sultan", "Business"),
]

MESSAGES = [
    (0, "08:40", 0, "Rendez-vous à 9 h devant l'entrée principale de la forêt des singes, pensez à ranger lunettes et sacs."),
    (0, "08:05", 1, "Il reste trois places pour l'atelier culture balinaise de cet après-midi, qui veut venir ?"),
    (0, "07:30", 2, "Quelqu'un partage un taxi pour la soirée à Seminyak ce soir ?"),
    (-1, "21:15", None, "Merci pour la journée à Waterbom, les enfants ont adoré ! Les photos sont dans le groupe."),
    (-1, "18:20", 6, "Départ à 3 h du matin pour le Bromo, prévoyez une veste chaude."),
    (-2, "12:10", None, "Le parking de Tanah Lot est complet après 16 h, mieux vaut arriver tôt."),
    (-3, "09:45", 8, "Le matériel de snorkeling est fourni, il suffit d'apporter une serviette."),
]


def pick_visitors(master, attraction, mode, k, seed):
    """Real visitors who visited this attraction, preferably with the same travel mode."""
    pool = master[(master.Attraction == attraction) & (master.VisitMode == mode)]
    if len(pool) < k:
        pool = master[master.Attraction == attraction]
    if len(pool) < k:
        pool = master[master.VisitMode == mode]
    rows = pool.drop_duplicates("UserId").sample(k, random_state=seed)
    return [
        {"id": int(r.UserId), "city": None if pd.isna(r.UserCity) else r.UserCity, "country": r.UserCountry}
        for r in rows.itertuples()
    ]


def build(today):
    master = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
    item = pd.read_csv(ROOT / "data/processed/item_clean.csv")
    attractions = (
        master.groupby(["AttractionId", "Attraction", "AttractionType"]).size().reset_index()
        .merge(item[["AttractionId", "AttractionCityId"]], on="AttractionId")
    )
    by_name = {r.Attraction: r for r in attractions.itertuples()}


    now = datetime.now(timezone.utc)
    events = []
    for i, (offset, start, end, name, title, mode) in enumerate(EVENTS):
        a = by_name[name]  # exact dataset name: a typo fails loudly instead of inventing a place
        people = pick_visitors(master, a.Attraction, mode, 6, seed=i)
        events.append({
            "title": title,
            "date": (today + timedelta(days=offset)).isoformat(),
            "start": start,
            "end": end,
            "attraction": {"id": int(a.AttractionId), "name": a.Attraction, "type": a.AttractionType,
                           "city": REAL_GEO[a.AttractionCityId]["city"]},
            "audience": mode,
            "organizer": people[0],
            "participants": people[1:],
            "created_at": now - timedelta(days=max(1, 10 - offset)),
        })

    messages = []
    for j, (offset, hhmm, event_idx, text) in enumerate(MESSAGES):
        hour, minute = map(int, hhmm.split(":"))
        sent = datetime.combine(today + timedelta(days=offset), datetime.min.time(), timezone.utc).replace(
            hour=hour, minute=minute)
        if event_idx is not None:
            ev = events[event_idx]
            sender = ev["organizer"] if j % 2 == 0 else ev["participants"][0]
            ref = {"title": ev["title"], "date": ev["date"]}
        else:
            sender = pick_visitors(master, "Tanah Lot Temple", "Couples", 1, seed=100 + j)[0]
            ref = None
        messages.append({"from": sender, "text": text, "event": ref, "sent_at": sent})
    return events, messages


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    events, messages = build(date.today())
    if args.dry_run:
        print(f"events {len(events)}, messages {len(messages)}")
        print(json.dumps(events[3], indent=2, ensure_ascii=False, default=str))
        return

    from pymongo import ASCENDING, DESCENDING, MongoClient

    uri = mongo_uri()
    if not uri:
        sys.exit("MONGO_URI is not set (see scripts/load_to_mongodb.py).")
    db = MongoClient(uri, serverSelectionTimeoutMS=15000)[DB_NAME]
    for name, docs in (("events", events), ("messages", messages)):
        db[name].drop()
        db[name].insert_many(docs)
    db.events.create_index([("date", ASCENDING), ("start", ASCENDING)])
    db.messages.create_index([("sent_at", DESCENDING)])
    print(f"events {db.events.count_documents({})}, messages {db.messages.count_documents({})} -> {DB_NAME}")


if __name__ == "__main__":
    main()
