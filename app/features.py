"""Feature engineering shared by run_pipeline.py (training) and the Streamlit app (inference).

History features only use visits from EARLIER months than the visit being scored, so the
models never see the answer they must predict and the same logic works in production.
"""
import numpy as np
import pandas as pd

# Item.AttractionCityId does not follow the City table numbering (the plain join puts Bali in
# Douala, Cameroon). The attraction addresses give the real locations.
ATTRACTION_GEO_FIX = {
    1: ("Bali", "Indonesia", "Southeast Asia", "Asia"),
    2: ("Malang", "Indonesia", "Southeast Asia", "Asia"),
    3: ("Yogyakarta", "Indonesia", "Southeast Asia", "Asia"),
}

SEASONS = {12: "Dec-Feb", 1: "Dec-Feb", 2: "Dec-Feb", 3: "Mar-May", 4: "Mar-May", 5: "Mar-May",
           6: "Jun-Aug", 7: "Jun-Aug", 8: "Jun-Aug", 9: "Sep-Nov", 10: "Sep-Nov", 11: "Sep-Nov"}

USER_GEO = ["UserContinent", "UserRegion", "UserCountry", "UserCity"]
ATTRACTION_INFO = ["Attraction", "AttractionType", "AttractionCity"]
HISTORY_NUMS = ["user_prior_visits", "user_prior_mean_rating", "att_prior_visits", "att_prior_mean_rating"]

RATING_CATS = USER_GEO + ATTRACTION_INFO + ["Season", "VisitMode"]
MODE_CATS = USER_GEO + ATTRACTION_INFO + ["Season", "user_prior_main_mode"]
NUMS = ["VisitYear", "VisitMonth"] + HISTORY_NUMS

# Shrink an attraction's average towards a neutral prior while it has few reviews.
RATING_PRIOR, PRIOR_WEIGHT = 4.0, 5
NO_HISTORY = "None"


def time_key(df):
    return df["VisitYear"].astype(int) * 12 + df["VisitMonth"].astype(int)


def _prior_sums(df, key, value_cols):
    """For each row: sum of value_cols over the same key in strictly earlier months."""
    tmp = df[[key]].copy()
    tmp["t"] = time_key(df)
    tmp[value_cols] = df[value_cols].to_numpy()
    per_period = tmp.groupby([key, "t"])[value_cols].sum().sort_index()
    prior = (per_period.groupby(level=0).cumsum() - per_period).reset_index()
    out = tmp[[key, "t"]].merge(prior, on=[key, "t"], how="left")
    out.index = df.index
    return out[value_cols]


def _smoothed(total, n):
    return (total + RATING_PRIOR * PRIOR_WEIGHT) / (n + PRIOR_WEIGHT)


def add_features(df):
    """Training-time features for a frame of visits (needs Rating and VisitMode columns)."""
    df = df.copy()
    df["Season"] = df["VisitMonth"].astype(int).map(SEASONS)
    df["_one"] = 1

    u = _prior_sums(df, "UserId", ["_one", "Rating"])
    df["user_prior_visits"] = u["_one"]
    df["user_prior_mean_rating"] = np.where(u["_one"] > 0, u["Rating"] / u["_one"].clip(lower=1), -1.0)

    modes = pd.get_dummies(df["VisitMode"].astype(str), prefix="m", dtype=int)
    df[modes.columns] = modes
    um = _prior_sums(df, "UserId", list(modes.columns))
    df["user_prior_main_mode"] = np.where(um.sum(axis=1) > 0,
                                          um.idxmax(axis=1).str[2:], NO_HISTORY)
    df = df.drop(columns=list(modes.columns))

    a = _prior_sums(df, "Attraction", ["_one", "Rating"])
    df["att_prior_visits"] = a["_one"]
    df["att_prior_mean_rating"] = _smoothed(a["Rating"], a["_one"])
    return df.drop(columns="_one")


def history_tables(master):
    """Full-history lookups used by the app to score a new visit."""
    users = master.groupby("UserId").agg(
        user_prior_visits=("Rating", "size"),
        user_prior_mean_rating=("Rating", "mean"),
    )
    # Most frequent mode per user (ties -> alphabetical), vectorised: a per-user lambda takes ~25 s.
    mode_counts = (master.assign(VisitMode=master["VisitMode"].astype(str))
                   .groupby(["UserId", "VisitMode"]).size().rename("n").reset_index()
                   .sort_values(["UserId", "n", "VisitMode"], ascending=[True, False, True])
                   .drop_duplicates("UserId").set_index("UserId"))
    users["user_prior_main_mode"] = mode_counts["VisitMode"]
    users = users.join(master.drop_duplicates("UserId").set_index("UserId")[USER_GEO].fillna("Unknown"))
    att = master.groupby("Attraction").agg(n=("Rating", "size"), total=("Rating", "sum"),
                                           AttractionType=("AttractionType", "first"),
                                           AttractionCity=("AttractionCity", "first"))
    att["att_prior_visits"] = att["n"]
    att["att_prior_mean_rating"] = _smoothed(att["total"], att["n"])
    return users, att.drop(columns=["n", "total"])


def inference_row(users, attractions, *, year, month, attraction, user_id=None, user_geo=None, visit_mode=None):
    """One-row frame with every model column, built from the app's inputs."""
    row = {"VisitYear": int(year), "VisitMonth": int(month), "Season": SEASONS[int(month)],
           "Attraction": attraction, "VisitMode": visit_mode or NO_HISTORY}
    a = attractions.loc[attraction]
    row.update(AttractionType=a.AttractionType, AttractionCity=a.AttractionCity,
               att_prior_visits=a.att_prior_visits, att_prior_mean_rating=a.att_prior_mean_rating)
    if user_id is not None and user_id in users.index:
        u = users.loc[user_id]
        row.update({c: u[c] for c in USER_GEO})
        row.update(user_prior_visits=u.user_prior_visits, user_prior_mean_rating=u.user_prior_mean_rating,
                   user_prior_main_mode=u.user_prior_main_mode)
    else:
        row.update(user_geo or {})
        row.update(user_prior_visits=0, user_prior_mean_rating=-1.0, user_prior_main_mode=NO_HISTORY)
    return pd.DataFrame([row])
