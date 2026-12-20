"""Personalised attraction recommendations, shared by the evaluation script and the Streamlit app.

Main method, "co-visits": visitors who went to the places you know also went to...
For a visitor who has seen the attractions S, an unseen attraction j scores

    mean over i in S of  (C[i, j] + k * p[j]) / (n[i] + k)

C[i, j] = visitors who went to both i and j, n[i] = visitors of i who went to at least one other
attraction, p[j] = share of those visitors who went to j (popularity). `k` pulls attractions with
few visitors towards plain popularity. Without any history the ranking is popularity alone.
"""
import numpy as np
import pandas as pd

DEFAULT_K = 50


def visit_matrix(visits):
    """Boolean visitor x attraction matrix (repeat visits count once)."""
    return pd.crosstab(visits["UserId"], visits["AttractionId"]).gt(0)


class CoVisitRecommender:
    def __init__(self, visits, k=DEFAULT_K):
        seen = visit_matrix(visits)
        multi = seen[seen.sum(axis=1) >= 2].astype(float)  # only they tell what goes together
        self.items = list(seen.columns)
        m = multi.to_numpy()
        self.co = m.T @ m
        self.n = np.diag(self.co).copy()
        np.fill_diagonal(self.co, 0)
        self.popularity = self.n / max(len(m), 1)
        self.k = k

    def scores(self, seen_ids):
        """Estimated share of similar visitors who also went to each attraction; seen ones are dropped."""
        idx = [self.items.index(i) for i in seen_ids if i in self.items]
        if idx:
            values = ((self.co[idx] + self.k * self.popularity) / (self.n[idx, None] + self.k)).mean(axis=0)
        else:
            values = self.popularity
        s = pd.Series(values, index=self.items, name="score")
        return s.drop([self.items[i] for i in idx]).sort_values(ascending=False)

    def closest_seen(self, seen_ids, item):
        """The attraction already visited that best explains recommending `item`."""
        idx = [self.items.index(i) for i in seen_ids if i in self.items]
        j = self.items.index(item)
        return self.items[max(idx, key=lambda i: self.co[i, j] / max(self.n[i], 1))] if idx else None
