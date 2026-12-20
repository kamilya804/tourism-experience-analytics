"""Does personalisation beat plain popularity? Offline test of the recommendation methods.

Protocol: for every visitor with at least two different attractions, hide the last new one
(by year, month, then TransactionId) and ask each method for its top 5 among the attractions
not seen before. Every statistic is computed without the hidden visits. Settings are chosen on
half of the visitors (validation); the reported figures come from the other half (test).

    .venv/Scripts/python.exe scripts/evaluate_recommendations.py

Writes reports/recommendation/{metrics.json,method_comparison.csv}.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
from recommender import CoVisitRecommender  # noqa: E402

TOP_N, SEED = 5, 42
K_GRID = [0, 10, 50, 200, 1000]


def hide_last_attraction(master):
    first = (master.sort_values(["VisitYear", "VisitMonth", "TransactionId"])
             .drop_duplicates(["UserId", "AttractionId"]))
    many = first[first.groupby("UserId").AttractionId.transform("size") >= 2]
    hidden = many.drop_duplicates("UserId", keep="last").set_index("UserId").AttractionId
    target = master.UserId.map(hidden)
    return master[master.AttractionId != target], hidden


def minmax(x):
    return (x - x.min()) / (x.max() - x.min())


def content_similarity(train, items):
    info = train.drop_duplicates("AttractionId").set_index("AttractionId").loc[items]
    f = pd.get_dummies(info[["AttractionType", "AttractionCity"]]).to_numpy(float)
    f /= np.linalg.norm(f, axis=1, keepdims=True)
    return f @ f.T


def ranks(score_fn, hidden, history):
    """Position (1 = first) of the hidden attraction among the unseen ones; ties count against."""
    out = []
    for uid, target in hidden.items():
        s = score_fn(history[uid])
        out.append(int((s >= s[target]).sum()))
    return np.array(out)


def summary(r):
    return {"hit_rate_at_5": float((r <= TOP_N).mean()), "hit_rate_at_3": float((r <= 3).mean()),
            "mrr": float((1 / r).mean())}


def main():
    master = pd.read_csv(ROOT / "data/processed/master_dataset.csv")
    train, hidden = hide_last_attraction(master)
    history = train[train.UserId.isin(hidden.index)].groupby("UserId").AttractionId.unique().to_dict()
    shuffled = hidden.sample(frac=1, random_state=SEED)
    half = len(shuffled) // 2
    val, test = shuffled.iloc[:half], shuffled.iloc[half:]

    base = CoVisitRecommender(train)
    items = base.items
    stats = train.groupby("AttractionId").Rating.agg(["size", "mean"]).loc[items]
    n0 = max(3, int(stats["size"].median()))
    smoothed = (stats["size"] * stats["mean"] + n0 * train.Rating.mean()) / (stats["size"] + n0)
    sim = pd.DataFrame(content_similarity(train, items), index=items, columns=items)
    pop, rate = minmax(stats["size"]), minmax(stats["mean"])

    def content(seen):
        return sim.loc[seen].mean().drop(seen)

    def content_hybrid(seen):
        return (0.6 * sim.loc[seen].mean() + 0.2 * pop + 0.2 * rate).drop(seen)

    by_k = {k: summary(ranks(CoVisitRecommender(train, k).scores, val, history)) for k in K_GRID}
    best_k = max(by_k, key=lambda k: by_k[k]["mrr"])

    methods = {
        "current_app_score": lambda seen: smoothed.drop(seen),
        "most_visited": lambda seen: stats["size"].drop(seen),
        "content_similarity": content,
        "content_hybrid_60_20_20": content_hybrid,
        "co_visits": CoVisitRecommender(train, best_k).scores,
    }
    test_ranks = {name: ranks(fn, test, history) for name, fn in methods.items()}
    table = pd.DataFrame([{"method": n, **summary(r)} for n, r in test_ranks.items()])

    # 95% bootstrap interval of the gain over the strongest simple baseline.
    rng = np.random.default_rng(SEED)
    gain = (test_ranks["co_visits"] <= TOP_N).astype(float) - (test_ranks["most_visited"] <= TOP_N)
    boot = [gain[rng.integers(0, len(gain), len(gain))].mean() for _ in range(2000)]
    low, high = np.percentile(boot, [2.5, 97.5])

    out = ROOT / "reports/recommendation"
    out.mkdir(parents=True, exist_ok=True)
    table.sort_values("mrr", ascending=False).to_csv(out / "method_comparison.csv", index=False)
    result = {"protocol": "last new attraction hidden per visitor; top 5 among unseen attractions",
              "validation_visitors": len(val), "test_visitors": len(test), "k": best_k,
              "validation_by_k": by_k,
              "gain_vs_most_visited_hit_rate_at_5": float(gain.mean()), "gain_95_interval": [float(low), float(high)]}
    (out / "metrics.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(table.round(4).to_string(index=False))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
