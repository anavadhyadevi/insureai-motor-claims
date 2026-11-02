"""
fraud_scoring.py — Shared scoring module for InsureAI fraud detection.

Used by:
  - 09_final_fraud_classification.ipynb  (export production scorer)
  - 10_fraud_test_demo.ipynb             (load scorer & run inference)

Provides:
  - FraudScorer: wraps the fitted ensemble, computes rank-average scores,
    maps to percentiles, and flags claims above a review threshold.
  - save_scorer / load_scorer: joblib persistence helpers.
  - to_percentile: convert a raw score array to percentile ranks.
  - design: colour / label constants for consistent plotting.
"""

import numpy as np
import joblib
from scipy.stats import rankdata


# ── Design constants (shared across notebooks) ──────────────────────────
design = {
    "colors": {
        "high":   "#E53935",
        "medium": "#FF9800",
        "low":    "#4CAF50",
        "primary": "#1976D2",
        "accent":  "#7B1FA2",
    },
    "risk_labels": {
        "high":   "HIGH — Investigate",
        "medium": "MEDIUM — Request Documents",
        "low":    "LOW — Auto-Process",
    },
    "thresholds": {
        "high":   0.90,
        "medium": 0.70,
    },
}


def to_percentile(scores: np.ndarray) -> np.ndarray:
    """Convert raw scores to percentile ranks in [0, 1]."""
    return rankdata(scores) / len(scores)


def _rank_average(probas: dict) -> np.ndarray:
    """Rank-average fusion of per-model probability arrays."""
    arrays = list(probas.values())
    n = len(arrays[0])
    return np.mean([rankdata(a) / n for a in arrays], axis=0)


class FraudScorer:
    """
    Production-ready fraud scorer wrapping the fitted ensemble.
    """

    def __init__(self, fitted, reference, threshold=0.70, review_rate=0.30):
        self.fitted = fitted
        self.reference = reference
        self.threshold = threshold
        self.review_rate = review_rate
        self.model_names = list(fitted.keys())

    def predict_proba(self, X_tree=None, X_raw=None, X_catboost=None):
        probas = {}
        for name, (kind, model) in self.fitted.items():
            if kind == "tree" and X_tree is not None:
                probas[name] = model.predict_proba(X_tree)[:, 1]
            elif kind == "onehot" and X_raw is not None:
                probas[name] = model.predict_proba(X_raw)[:, 1]
            elif kind == "catboost" and X_catboost is not None:
                probas[name] = model.predict_proba(X_catboost)[:, 1]
        return probas

    def score(self, X_tree=None, X_raw=None, X_catboost=None):
        probas = self.predict_proba(X_tree, X_raw, X_catboost)
        if not probas:
            raise ValueError("No model predictions — check feature matrices.")
        return _rank_average(probas)

    def flag(self, scores):
        pct = to_percentile(scores)
        return pct >= self.threshold

    def risk_tier(self, scores):
        pct = to_percentile(scores)
        tiers = np.full(len(scores), "low", dtype=object)
        tiers[pct >= design["thresholds"]["medium"]] = "medium"
        tiers[pct >= design["thresholds"]["high"]] = "high"
        return tiers

    def explain(self, X_tree, idx, top_n=5):
        tree_models = [(n, m) for n, (k, m) in self.fitted.items() if k == "tree"]
        if not tree_models:
            return []
        name, model = tree_models[0]
        contribs = model.predict_proba(X_tree.iloc[[idx]], pred_contrib=True)[0]
        feat_contrib = list(zip(X_tree.columns, contribs[:-1]))
        feat_contrib.sort(key=lambda x: abs(x[1]), reverse=True)
        return feat_contrib[:top_n]


def save_scorer(scorer, path):
    joblib.dump(scorer, path)

def load_scorer(path):
    return joblib.load(path)
