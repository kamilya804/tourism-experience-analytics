"""Seed the visitor-to-visitor messaging used by the React dashboard's "Messagerie" page.

Two collections in `tourism_analytics`:
- `conversations`: one document per pair of visitors (_id "smallId-bigId"), with both members,
  the last message, unread counters per member, a label and who starred it.
- `direct_messages`: the messages, each pointing to its conversation; a message can carry an
  attraction card (a visitor sharing a place with another).

Every visitor is a real UserId from the dataset. The contacts of the demo visitor (63656, from
Australia) are visitors who went to the same attractions, so the "attractions en commun" panel
has something to show. Message texts are invented for the demo; times are relative to now.

Usage:
    .venv/Scripts/python.exe scripts/seed_conversations.py --dry-run
    .venv/Scripts/python.exe scripts/seed_conversations.py

Re-running replaces both collections (messages sent from the dashboard are lost).
"""
import argparse
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pymongo import ASCENDING, DESCENDING, MongoClient

sys.path.insert(0, str(Path(__file__).resolve().parent))
from load_to_mongodb import DB_NAME, mongo_uri  # noqa: E402

ME = 63656
# Contact rank (see pick_contacts), label, starred by ME, then (minutes ago, sender, text, attraction shared).
# Sender "me" is the demo visitor, "them" the contact.
THREADS = [
    (0, "Excursion", True, [
        (190, "them", "Salut ! J'ai vu que tu étais aussi passé par la forêt des singes. Tu y retournes cette semaine ?", None),
        (175, "me", "Oui, jeudi matin avec le groupe de l'office du tourisme. Tu veux te joindre à nous ?", None),
        (160, "them", "Avec plaisir. On pourrait enchaîner avec les rizières l'après-midi :", "Tegalalang Rice Terrace"),
        (12, "them", "Je réserve un chauffeur pour 4 personnes, ça te va pour 8 h 30 ?", None),
    ]),
    (1, "Transport", False, [
        (1500, "me", "Bonjour, tu partages toujours le taxi pour l'aéroport samedi ?", None),
        (1480, "them", "Oui, départ 6 h de Seminyak. Il reste une place.", None),
        (40, "them", "Le chauffeur confirme, 150 000 IDR à partager.", None),
    ]),
    (2, "Bons plans", False, [
        (3000, "them", "Petit conseil : arrivez avant 9 h à Tegalalang, après c'est la foule.", None),
        (2950, "me", "Merci ! Et pour manger sur place, une adresse ?", None),
        (2940, "them", "Les warungs en haut des terrasses, vue incroyable et prix corrects.", None),
    ]),
    (3, "Hébergement", False, [
        (4400, "me", "Ta guesthouse à Ubud était bien ? On cherche pour 3 nuits.", None),
        (4380, "them", "Très bien, calme et à 10 min à pied de la forêt des singes :", "Sacred Monkey Forest Sanctuary"),
    ]),
    (4, "Excursion", True, [
        (8600, "them", "On organise une sortie au lever du soleil sur le Bromo, ça t'intéresse ?", None),
        (8590, "me", "Carrément, envoie-moi les détails.", None),
        (8000, "them", "Départ 3 h, prévoir une veste chaude. Je t'ajoute au groupe.", None),
    ]),
    (5, None, False, [
        (11000, "them", "Merci encore pour les photos de la cascade !", None),
    ]),
]


def person(u):
    loc = u.get("location") or {}
    return {"id": int(u["_id"]), "city": loc.get("city"), "country": loc.get("country", "")}


def pick_contacts(db, k):
    """Visitors who went to the demo visitor's attractions, one per country where possible."""
    mine = db.visits.distinct("attraction.id", {"user.id": ME})
    rows = db.visits.aggregate([
        {"$match": {"attraction.id": {"$in": mine}, "user.id": {"$ne": ME}}},
        {"$group": {"_id": "$user.id", "country": {"$first": "$user.country"}, "n": {"$sum": 1}}},
        {"$sort": {"n": -1, "_id": 1}},
        {"$limit": 400},
    ])
    picked, countries = [], set()
    for r in rows:
        if r["country"] not in countries:
            picked.append(r["_id"])
            countries.add(r["country"])
        if len(picked) == k:
            break
    users = {u["_id"]: u for u in db.users.find({"_id": {"$in": picked}})}
    return [person(users[i]) for i in picked]


def build(db):
    me = person(db.users.find_one({"_id": ME}))
    contacts = pick_contacts(db, len(THREADS))
    attractions = {a["name"]: a for a in db.attractions.find({}, {"name": 1, "type": 1, "location.city": 1})}
    now = datetime.now(timezone.utc).replace(microsecond=0)
    conversations, messages = [], []
    for rank, label, starred, lines in THREADS:
        other = contacts[rank]
        a, b = sorted([me["id"], other["id"]])
        cid = f"{a}-{b}"
        unread = {str(me["id"]): 0, str(other["id"]): 0}
        last = None
        for minutes, who, text, place in lines:
            sender = me if who == "me" else other
            receiver = other if who == "me" else me
            doc = {"conversation_id": cid, "from_id": sender["id"], "text": text, "sent_at": now - timedelta(minutes=minutes)}
            if place:
                at = attractions[place]  # exact dataset name; fails loudly if renamed
                doc["attraction"] = {"id": int(at["_id"]), "name": at["name"], "type": at["type"], "city": at["location"]["city"]}
            messages.append(doc)
            # The demo visitor has not read the contact's messages of the last day yet.
            if receiver is me and minutes < 24 * 60:
                unread[str(me["id"])] += 1
            last = doc
        conversations.append({
            "_id": cid,
            "member_ids": [me["id"], other["id"]],
            "members": [me, other],
            "label": label,
            "starred_by": [me["id"]] if starred else [],
            "last_message": {"text": last["text"], "from_id": last["from_id"], "sent_at": last["sent_at"]},
            "unread": unread,
            "created_at": now - timedelta(minutes=lines[0][0]),
            "updated_at": last["sent_at"],
        })
    return conversations, messages


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="build the documents without writing them")
    args = parser.parse_args()
    db = MongoClient(mongo_uri(), serverSelectionTimeoutMS=20000)[DB_NAME]
    conversations, messages = build(db)
    if args.dry_run:
        for c in conversations:
            print(c["_id"], c["members"][1], c["label"], c["unread"])
        print(f"conversations {len(conversations)}, direct_messages {len(messages)}")
        return
    db.conversations.drop()
    db.direct_messages.drop()
    db.conversations.insert_many(conversations)
    db.direct_messages.insert_many(messages)
    db.conversations.create_index([("member_ids", ASCENDING), ("updated_at", DESCENDING)])
    db.direct_messages.create_index([("conversation_id", ASCENDING), ("sent_at", ASCENDING)])
    print(f"conversations {db.conversations.count_documents({})}, "
          f"direct_messages {db.direct_messages.count_documents({})} -> {DB_NAME}")


if __name__ == "__main__":
    main()
