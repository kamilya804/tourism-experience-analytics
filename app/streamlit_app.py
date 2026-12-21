import altair as alt
import pandas as pd
import streamlit as st

from features import USER_GEO, inference_row
import traveler_ds
from utils import load_assets, load_csv, load_json, personal_recommendations, recommendation_table

# ---------------------------------------------------------
# Page configuration
# ---------------------------------------------------------
st.set_page_config(page_title="Tourism Experience Analytics", page_icon="🌍", layout="wide")

SERIES = "#257de0"  # single-series colour (validated reference palette, slot 1)
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


@st.cache_resource
def get_assets():
    return load_assets()


assets = get_assets()


@st.cache_resource
def get_risk_model():
    return traveler_ds.load_risk_model()


master = assets["master"]
users, attractions = assets["users"], assets["attractions"]

st.title("🌍 Tourism Experience Analytics")

page = st.sidebar.radio(
    "Navigate",
    ["Project Overview", "Tourism Analytics", "Rating Prediction", "Visit Mode Prediction",
     "Attraction Recommendations", "Plan My Trip", "Insights"],
)


# ---------------------------------------------------------
# Helpers
# ---------------------------------------------------------
def bar_chart(df, x, y, *, horizontal=False, x_title=None, y_title=None, tooltip=None, sort=None, height=300):
    """Thin single-series bar chart with a hover tooltip."""
    if horizontal:
        enc = dict(y=alt.Y(f"{y}:N", sort=sort or "-x", title=y_title,
                         axis=alt.Axis(labelLimit=240, labelOverlap=False)),
                   x=alt.X(f"{x}:Q", title=x_title))
        mark = alt.Chart(df).mark_bar(color=SERIES, cornerRadiusEnd=4, size=14)
    else:
        enc = dict(x=alt.X(f"{x}:O", sort=sort, title=x_title, axis=alt.Axis(labelAngle=0)),
                   y=alt.Y(f"{y}:Q", title=y_title))
        mark = alt.Chart(df).mark_bar(color=SERIES, cornerRadiusEnd=4)
    chart = mark.encode(**enc, tooltip=tooltip or [x, y]).properties(height=height)
    st.altair_chart(chart, use_container_width=True)


def fmt_pct(x):
    return f"{x:.1%}"


def visitor_inputs(key):
    """Visitor section: an existing visitor (uses their history) or a new one (origin only)."""
    st.markdown("#### 1. Visitor")
    kind = st.radio("Visitor type", ["New visitor", "Returning visitor (known ID)"], horizontal=True, key=f"{key}_kind")
    if kind.startswith("Returning"):
        example = int(users.user_prior_visits.idxmax())
        uid = st.number_input("Visitor ID", min_value=0, value=example, step=1, key=f"{key}_uid",
                              help=f"Any ID from the dataset, e.g. {example} (the visitor with the most visits).")
        if uid in users.index:
            u = users.loc[uid]
            c1, c2, c3 = st.columns(3)
            c1.metric("From", f"{u.UserCountry}")
            c2.metric("Past visits", int(u.user_prior_visits))
            c3.metric("Usual travel mode", u.user_prior_main_mode)
            return {"user_id": uid}
        st.warning("Unknown visitor ID: the prediction will treat this person as a new visitor.")
    geo = {}
    cols = st.columns(4)
    subset = master
    for col, field in zip(cols, USER_GEO):
        options = [o for o in sorted(subset[field].dropna().unique()) if o not in ("-", "Unknown")]
        geo[field] = col.selectbox(field.replace("User", "Origin "), options, key=f"{key}_{field}")
        subset = subset[subset[field] == geo[field]]
    return {"user_geo": geo}


def visit_inputs(key):
    st.markdown("#### 2. Visit")
    c1, c2, c3 = st.columns([2, 1, 1])
    names = attractions.sort_values("att_prior_visits", ascending=False).index.tolist()
    attraction = c1.selectbox("Attraction", names, key=f"{key}_att",
                              format_func=lambda n: f"{n} ({attractions.loc[n, 'AttractionCity']})")
    years = sorted(master.VisitYear.unique())
    year = c2.selectbox("Year", years, index=len(years) - 1, key=f"{key}_year")
    month = c3.selectbox("Month", range(1, 13), format_func=lambda m: MONTHS[m - 1], key=f"{key}_month")
    a = attractions.loc[attraction]
    st.caption(f"{a.AttractionType} · {a.AttractionCity} · {int(a.att_prior_visits):,} past visits · "
               f"average rating {a.att_prior_mean_rating:.2f}/5")
    return {"attraction": attraction, "year": year, "month": month}


# ---------------------------------------------------------
# Project Overview
# ---------------------------------------------------------
if page == "Project Overview":
    st.header("📌 Project Overview")
    st.write(
        "An end-to-end tourism analytics project for rating prediction, visit-mode classification "
        "and attraction recommendations, built on 52,930 real visits to 30 attractions in Indonesia "
        "(Bali, Yogyakarta, Malang)."
    )

    st.subheader("Key Capabilities")
    col1, col2, col3 = st.columns(3)
    with col1:
        st.markdown("### ⭐ Rating Prediction")
        st.write("Estimate the rating (1 to 5) a visitor is likely to give an attraction.")
    with col2:
        st.markdown("### 👥 Visit Mode Prediction")
        st.write("Predict whether a visitor travels as a couple, family, friends, solo or for business.")
    with col3:
        st.markdown("### 🗺️ Attraction Recommendations")
        st.write("Suggest the next places to see from the ones a visitor already knows, with type and city filters.")

    st.subheader("Model results")
    reg, clf = load_json("reports/regression/metrics.json"), load_json("reports/classification/metrics.json")
    meta = load_json("models/regression/model_metadata.json")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Rating error (MAE)", f"{reg['MAE']:.2f} pts", help="Average distance between predicted and real rating.")
    c2.metric("Rating R²", f"{reg['R2']:.3f}", help="Share of rating variation explained by the model.")
    c3.metric("Visit-mode accuracy", fmt_pct(clf["accuracy"]))
    c4.metric("Visit-mode macro F1", f"{clf['macro_f1']:.3f}", help="Average F1 over the 5 classes: rare classes count as much as common ones.")
    st.caption(f"Evaluation: {meta.get('split', 'hold-out test set')}. Details on the Insights page.")


# ---------------------------------------------------------
# Tourism Analytics
# ---------------------------------------------------------
elif page == "Tourism Analytics":
    st.header("📊 Tourism Analytics")

    years = sorted(master.VisitYear.unique())
    f1, f2, f3 = st.columns([2, 2, 3])
    year_range = f1.select_slider("Years", options=years, value=(years[0], years[-1]))
    cities = f2.multiselect("Attraction city", sorted(master.AttractionCity.unique()), placeholder="All cities")
    modes = f3.multiselect("Visit mode", sorted(master.VisitMode.unique()), placeholder="All visit modes")

    d = master[master.VisitYear.between(*year_range)]
    if cities:
        d = d[d.AttractionCity.isin(cities)]
    if modes:
        d = d[d.VisitMode.isin(modes)]

    if d.empty:
        st.warning("No visits match these filters.")
        st.stop()

    per_user = d.groupby("UserId").size()
    top3_share = d.Attraction.value_counts().head(3).sum() / len(d)
    k = st.columns(6)
    k[0].metric("Visits", f"{len(d):,}")
    k[1].metric("Visitors", f"{d.UserId.nunique():,}")
    k[2].metric("Average rating", f"{d.Rating.mean():.2f} / 5")
    k[3].metric("Satisfied (4-5 ★)", fmt_pct((d.Rating >= 4).mean()))
    k[4].metric("Returning visitors", fmt_pct((per_user > 1).mean()),
                help="Visitors with more than one recorded visit in the selection.")
    k[5].metric("Top-3 share", fmt_pct(top3_share),
                help="Share of visits going to the 3 most visited attractions: demand concentration.")

    st.divider()
    c1, c2 = st.columns(2)
    with c1:
        st.subheader("Visits per year")
        by_year = d.groupby("VisitYear").size().rename("Visits").reset_index()
        bar_chart(by_year, "VisitYear", "Visits", x_title=None, y_title="Visits")
    with c2:
        st.subheader("Seasonality: visits per month")
        by_month = d.groupby("VisitMonth").size().reindex(range(1, 13), fill_value=0).rename("Visits").reset_index()
        by_month["Month"] = by_month.VisitMonth.map(lambda m: MONTHS[m - 1])
        bar_chart(by_month, "Month", "Visits", sort=MONTHS, y_title="Visits", tooltip=["Month", "Visits"])

    c3, c4 = st.columns(2)
    with c3:
        st.subheader("Visit mode mix")
        mix = d.VisitMode.value_counts().rename_axis("Visit mode").rename("Visits").reset_index()
        mix["Share"] = (mix.Visits / mix.Visits.sum()).map(fmt_pct)
        bar_chart(mix, "Visits", "Visit mode", horizontal=True, x_title="Visits", y_title=None,
                  tooltip=["Visit mode", "Visits", "Share"], height=220)
    with c4:
        st.subheader("Top origin countries")
        origin = d.UserCountry.value_counts().head(8).rename_axis("Country").rename("Visits").reset_index()
        bar_chart(origin, "Visits", "Country", horizontal=True, x_title="Visits", y_title=None, height=260)

    st.subheader("Average rating by attraction type")
    by_type = d.groupby("AttractionType").Rating.agg(["mean", "size"]).reset_index()
    by_type.columns = ["Attraction type", "Average rating", "Visits"]
    by_type["Average rating"] = by_type["Average rating"].round(2)
    bar_chart(by_type, "Average rating", "Attraction type", horizontal=True, x_title="Average rating (1-5)",
              y_title=None, tooltip=["Attraction type", "Average rating", "Visits"], height=24 * len(by_type) + 40)

    st.subheader("Most visited attractions")
    top = (d.groupby(["Attraction", "AttractionType", "AttractionCity"]).Rating.agg(["size", "mean"])
           .sort_values("size", ascending=False).head(15).reset_index())
    top.columns = ["Attraction", "Type", "City", "Visits", "Average rating"]
    st.dataframe(top, use_container_width=True, hide_index=True,
                 column_config={"Average rating": st.column_config.NumberColumn(format="%.2f")})


# ---------------------------------------------------------
# Rating Prediction
# ---------------------------------------------------------
elif page == "Rating Prediction":
    st.header("⭐ Rating Prediction")
    st.write("Describe the visitor and the visit to estimate the rating they are likely to give.")

    who = visitor_inputs("rating")
    visit = visit_inputs("rating")
    mode = st.selectbox("Travelling as", sorted(master.VisitMode.unique()), key="rating_mode")

    if st.button("Predict Rating", type="primary"):
        x = inference_row(users, attractions, visit_mode=mode, **visit, **who)
        prediction = float(min(5, max(1, assets["rating_model"].predict(x)[0])))
        c1, c2 = st.columns(2)
        c1.metric("Predicted rating", f"{prediction:.2f} / 5")
        avg = attractions.loc[visit["attraction"], "att_prior_mean_rating"]
        c2.metric("Attraction average", f"{avg:.2f} / 5", delta=f"{prediction - avg:+.2f} for this visitor")
        mae = load_json("reports/regression/metrics.json")["MAE"]
        st.caption(f"Typical error: about ±{mae:.1f} point. Use this as an indication, not a certainty.")


# ---------------------------------------------------------
# Visit Mode Prediction
# ---------------------------------------------------------
elif page == "Visit Mode Prediction":
    st.header("👥 Visit Mode Prediction")
    st.write("Describe the visitor and the visit to predict who they are travelling with. "
             "Returning visitors are predicted much better, because their past trips are known.")

    who = visitor_inputs("mode")
    visit = visit_inputs("mode")

    if st.button("Predict Visit Mode", type="primary"):
        model = assets["mode_model"]
        x = inference_row(users, attractions, **visit, **who)
        st.success(f"Predicted visit mode: **{model.predict(x)[0]}**")
        probs = pd.DataFrame({"Visit mode": model.classes_, "Probability": model.predict_proba(x)[0]})
        probs["Label"] = probs.Probability.map(fmt_pct)
        st.subheader("Probability of each visit mode")
        bar_chart(probs, "Probability", "Visit mode", horizontal=True, x_title="Probability", y_title=None,
                  tooltip=["Visit mode", "Label"], height=220)


# ---------------------------------------------------------
# Attraction Recommendations
# ---------------------------------------------------------
elif page == "Attraction Recommendations":
    st.header("🗺️ Attraction Recommendations")
    st.write("Places to see next, based on where visitors with a similar history also went.")

    by_id = assets["popular"].set_index("AttractionId").Attraction
    st.markdown("#### 1. Places already visited")
    kind = st.radio("Visitor type", ["New visitor", "Returning visitor (known ID)"], horizontal=True, key="rec_kind")
    if kind.startswith("Returning"):
        example = int(users.user_prior_visits.idxmax())
        uid = st.number_input("Visitor ID", min_value=0, value=example, step=1, key="rec_uid",
                              help=f"Any ID from the dataset, e.g. {example} (the visitor with the most visits).")
        past = master[master.UserId == uid]
        seen = past.AttractionId.unique().tolist()
        if past.empty:
            st.warning("Unknown visitor ID: showing the most popular attractions instead.")
        else:
            places = (past.groupby(["Attraction", "AttractionCity"], as_index=False)
                      .agg(last=("VisitYear", "max"), n=("Rating", "size"), rating=("Rating", "mean"))
                      .sort_values(["last", "n"], ascending=False))
            st.dataframe(places.rename(columns={"AttractionCity": "City", "last": "Last visit", "n": "Reviews",
                                                "rating": "Average rating given"}),
                         use_container_width=True, hide_index=True,
                         column_config={"Last visit": st.column_config.NumberColumn(format="%d"),
                                        "Average rating given": st.column_config.NumberColumn(format="%.1f")})
    else:
        seen = st.multiselect("Which of these places do you already know? (optional)",
                              by_id.sort_values().index.tolist(), format_func=by_id.get, key="rec_seen")

    st.markdown("#### 2. Filters")
    c1, c2 = st.columns(2)
    typ = c1.selectbox("Attraction type (optional)", [""] + sorted(master.AttractionType.dropna().unique()))
    city = c2.selectbox("Attraction city (optional)", [""] + sorted(master.AttractionCity.dropna().unique()))

    st.subheader("Recommended for you" if seen else "Most popular attractions")
    recommendations = personal_recommendations(assets, seen, typ or None, city or None)
    if recommendations.empty:
        st.info("No unvisited attraction matches this combination of filters.")
    else:
        st.dataframe(
            recommendations.assign(score=recommendations.score * 100)[
                ["Attraction", "AttractionType", "AttractionCity", "score", "mean_rating", "because"]].rename(columns={
                    "AttractionType": "Type", "AttractionCity": "City", "score": "Match",
                    "mean_rating": "Average rating", "because": "Why"}),
            use_container_width=True, hide_index=True,
            column_config={"Average rating": st.column_config.NumberColumn(format="%.2f"),
                           "Match": st.column_config.NumberColumn(
                               format="%.0f%%", help="Estimated share of visitors with a similar history who also went there.")},
        )

    quality = load_csv("reports/recommendation/method_comparison.csv")
    if quality is not None:
        hit = quality.set_index("method").hit_rate_at_5
        st.caption(f"Offline test: the next new place a visitor went to is in the top 5 for {hit['co_visits']:.0%} of "
                   f"visitors, against {hit['most_visited']:.0%} when simply listing the most visited places.")

    with st.expander("All attractions ranked by average rating"):
        st.dataframe(
            recommendation_table(assets["popular"], typ or None, city or None, n=30)[
                ["Attraction", "AttractionType", "AttractionCity", "interactions", "mean_rating",
                 "recommendation_score"]].rename(columns={
                    "AttractionType": "Type", "AttractionCity": "City", "interactions": "Visits",
                    "mean_rating": "Average rating", "recommendation_score": "Score"}),
            use_container_width=True, hide_index=True,
            column_config={"Average rating": st.column_config.NumberColumn(format="%.2f"),
                           "Score": st.column_config.NumberColumn(
                               format="%.3f", help="Average rating, pulled towards the overall mean when visits are few.")},
        )


# ---------------------------------------------------------
# Plan My Trip (recommendations + travel style + disappointment risk)
# ---------------------------------------------------------
elif page == "Plan My Trip":
    st.header("🧳 Plan My Trip")
    st.write("Ranks attractions for your trip by combining three signals: what similar visitors also visited, "
             "how well the place suits your travel style, and the risk of disappointment in your travel month.")

    by_id = assets["popular"].set_index("AttractionId").Attraction
    c1, c2, c3 = st.columns(3)
    style = c1.selectbox("Travel style", ["Family", "Couples", "Friends", "Solo", "Business"], key="trip_style")
    month = c2.selectbox("Month of travel", list(range(1, 13)), index=6, format_func=lambda m: MONTHS[m - 1], key="trip_month")
    origin = c3.selectbox("Your country (optional)", ["Not specified"] + sorted(master.UserCountry.dropna().unique()), key="trip_origin")
    visited = st.multiselect("Attractions you already visited (optional)", list(by_id.index),
                             format_func=lambda i: by_id[i], key="trip_seen")
    f1, f2 = st.columns(2)
    city = f1.selectbox("City", ["Any"] + sorted(assets["popular"].AttractionCity.dropna().unique()), key="trip_city")
    atype = f2.selectbox("Attraction type", ["Any"] + sorted(assets["popular"].AttractionType.dropna().unique()), key="trip_type")

    geo = None
    if origin != "Not specified":
        geo = master[master.UserCountry == origin].iloc[0][USER_GEO].fillna("Unknown").to_dict()

    ranking = traveler_ds.plan_ranking(
        assets, get_risk_model(), seen_ids=visited, month=month, style=style, user_geo=geo,
        city=None if city == "Any" else city, attraction_type=None if atype == "Any" else atype, n=10)
    if ranking.empty:
        st.info("No attraction matches these filters.")
    else:
        table = ranking.reset_index(drop=True).rename(columns={
            "AttractionCity": "City", "AttractionType": "Type", "risk_label": "Disappointment risk",
            "style_fit": "Style fit", "final_score": "Trip score"})
        st.dataframe(table[["Attraction", "City", "Type", "Trip score", "Style fit", "Disappointment risk"]],
                     use_container_width=True, hide_index=True,
                     column_config={"Trip score": st.column_config.ProgressColumn(min_value=0, max_value=1, format="%.2f"),
                                    "Style fit": st.column_config.NumberColumn(format="%.2f")})
    st.caption("Style fit above 1 means this travel style is over-represented among past visitors of the place. "
               "The disappointment-risk model is a modest signal (AUC about 0.69): an indicator, not a guarantee. "
               "Data covers Bali, Malang and Yogyakarta, 2013-2022.")


# ---------------------------------------------------------
# Business Insights
# ---------------------------------------------------------
else:
    st.header("📊 Business Insights")
    st.write("Each insight is computed from the data by the pipeline: observation, evidence and what to do about it.")

    for i, insight in enumerate(load_json("reports/eda/business_insights.json"), start=1):
        with st.container(border=True):
            st.markdown(f"**{i}. {insight['observation']}**")
            st.info(f"📈 {insight['evidence']}")
            st.markdown(f"📌 *{insight['business_implication']}*")

    st.subheader("What improved the models")
    st.write("All models are scored on the same test set: visits from 2018 onwards, after training on earlier years.")
    names = {"baseline_mean": "Baseline (always the average)", "baseline_most_frequent": "Baseline (always 'Couples')",
             "rf_original_features": "Random Forest, original features",
             "rf_improved_features": "Random Forest + visitor & attraction history",
             "rf_improved_oversampled": "+ oversampling of rare classes"}
    c1, c2 = st.columns(2)
    reg = load_csv("reports/regression/model_comparison.csv")
    clf = load_csv("reports/classification/model_comparison.csv")
    if reg is not None:
        with c1:
            st.markdown("**Rating prediction** (lower MAE is better)")
            st.dataframe(reg.assign(model=reg.model.map(names).fillna(reg.model))[["model", "MAE", "RMSE", "R2"]]
                         .rename(columns={"model": "Model"}).round(3), hide_index=True, use_container_width=True)
    if clf is not None:
        with c2:
            st.markdown("**Visit-mode prediction** (higher macro F1 is better)")
            st.dataframe(clf.assign(model=clf.model.map(names).fillna(clf.model))[["model", "accuracy", "macro_f1"]]
                         .rename(columns={"model": "Model", "accuracy": "Accuracy", "macro_f1": "Macro F1"}).round(3),
                         hide_index=True, use_container_width=True)

