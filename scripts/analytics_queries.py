"""Advanced analytical queries on the MongoDB Atlas databases.

  * tourism_dataset   : normalized star schema (fact `transaction` + dimension collections)
  * tourism_analytics : denormalized `visits` (fact with dimensions embedded)

    .venv/Scripts/python.exe scripts/analytics_queries.py
"""
import sys
from pathlib import Path

from pymongo import MongoClient

sys.path.insert(0, str(Path(__file__).resolve().parent))
from load_to_mongodb import mongo_uri  # noqa: E402

client = MongoClient(mongo_uri())
star = client["tourism_dataset"]
visits = client["tourism_analytics"]["visits"]

QUERIES = {}


def query(title):
    def deco(fn):
        QUERIES[title] = fn
        return fn
    return deco


@query("Q1 Star-schema join: average rating by origin continent and visit mode (fact + 3 dimensions)")
def q1():
    return star.transaction.aggregate([
        {"$lookup": {"from": "user", "localField": "UserId", "foreignField": "_id", "as": "u"}},
        {"$unwind": "$u"},
        {"$lookup": {"from": "continent", "localField": "u.ContinentId", "foreignField": "_id", "as": "c"}},
        {"$lookup": {"from": "mode", "localField": "VisitMode", "foreignField": "_id", "as": "m"}},
        {"$group": {"_id": {"continent": {"$first": "$c.Continent"}, "mode": {"$first": "$m.VisitMode"}},
                    "visits": {"$sum": 1}, "avg_rating": {"$avg": "$Rating"}}},
        {"$match": {"visits": {"$gte": 500}}},
        {"$sort": {"avg_rating": -1}},
        {"$limit": 6},
    ])


@query("Q2 Window function: year-over-year visit growth per attraction city")
def q2():
    return visits.aggregate([
        {"$match": {"visit.year": {"$gte": 2014, "$lte": 2019}}},
        {"$group": {"_id": {"city": "$attraction.city", "year": "$visit.year"}, "visits": {"$sum": 1}}},
        {"$setWindowFields": {"partitionBy": "$_id.city", "sortBy": {"_id.year": 1},
                              "output": {"prev": {"$shift": {"output": "$visits", "by": -1}}}}},
        {"$match": {"prev": {"$ne": None}, "_id.city": "Bali"}},
        {"$project": {"_id": 0, "city": "$_id.city", "year": "$_id.year", "visits": 1,
                      "growth_pct": {"$round": [{"$multiply": [{"$divide": [{"$subtract": ["$visits", "$prev"]}, "$prev"]}, 100]}, 1]}}},
        {"$sort": {"year": 1}},
    ])


@query("Q3 Top-N per group: favourite attraction of each of the 5 biggest origin countries")
def q3():
    return visits.aggregate([
        {"$group": {"_id": {"country": "$user.country", "attraction": "$attraction.name"}, "n": {"$sum": 1}}},
        {"$group": {"_id": "$_id.country", "total": {"$sum": "$n"},
                    "top": {"$top": {"sortBy": {"n": -1}, "output": {"attraction": "$_id.attraction", "visits": "$n"}}}}},
        {"$sort": {"total": -1}},
        {"$limit": 5},
        {"$project": {"_id": 0, "country": "$_id", "total": 1, "top_attraction": "$top.attraction",
                      "share_pct": {"$round": [{"$multiply": [{"$divide": ["$top.visits", "$total"]}, 100]}, 1]}}},
    ])


@query("Q4 Pain points: attraction type x visit mode with the highest share of bad ratings (<=2)")
def q4():
    return visits.aggregate([
        {"$group": {"_id": {"type": "$attraction.type", "mode": "$visit.mode"}, "n": {"$sum": 1},
                    "bad": {"$sum": {"$cond": [{"$lte": ["$rating", 2]}, 1, 0]}}}},
        {"$match": {"n": {"$gte": 300}}},
        {"$project": {"_id": 0, "type": "$_id.type", "mode": "$_id.mode", "n": 1,
                      "bad_pct": {"$round": [{"$multiply": [{"$divide": ["$bad", "$n"]}, 100]}, 1]}}},
        {"$sort": {"bad_pct": -1}},
        {"$limit": 5},
    ])


@query("Q5 Cohorts: return rate of visitors by year of first visit")
def q5():
    return visits.aggregate([
        {"$group": {"_id": "$user.id", "first_year": {"$min": "$visit.year"}, "visits": {"$sum": 1}}},
        {"$group": {"_id": "$first_year", "visitors": {"$sum": 1},
                    "returning": {"$sum": {"$cond": [{"$gt": ["$visits", 1]}, 1, 0]}}}},
        {"$match": {"visitors": {"$gte": 1000}}},
        {"$project": {"_id": 0, "cohort": "$_id", "visitors": 1,
                      "return_rate_pct": {"$round": [{"$multiply": [{"$divide": ["$returning", "$visitors"]}, 100]}, 1]}}},
        {"$sort": {"cohort": 1}},
    ])


@query("Q6 Several analyses in one pass ($facet): rating mix, peak month and mode mix for Bali couples")
def q6():
    return visits.aggregate([
        {"$match": {"attraction.city": "Bali", "visit.mode": "Couples"}},
        {"$facet": {
            "ratings": [{"$group": {"_id": "$rating", "n": {"$sum": 1}}}, {"$sort": {"_id": 1}}],
            "peak_month": [{"$group": {"_id": "$visit.month", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 1}],
            "top_types": [{"$group": {"_id": "$attraction.type", "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}},
                          {"$sort": {"n": -1}}, {"$limit": 3}],
        }},
    ])


if __name__ == "__main__":
    for title, fn in QUERIES.items():
        print(f"\n=== {title}")
        for row in fn():
            print("  ", {k: (round(v, 2) if isinstance(v, float) else v) for k, v in row.items()})
