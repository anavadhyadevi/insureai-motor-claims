"""fraud_scoring.py - shared feature engineering, model definitions and scorer for the InsureAI fraud model.

Used by notebook 07 for training and evaluation, and meant to be imported later when the model is
integrated: load a saved scorer with load_scorer(path) and call scorer.score(claims_dataframe).
"""
import numpy as np
import pandas as pd
import joblib
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from lightgbm import LGBMClassifier

TARGET = "FraudFound_P"
ALWAYS_DROP = ["PolicyNumber", "PolicyType", TARGET]      # identifier, duplicate of BasePolicy+VehicleCategory, label

# Ordered categories (low -> high). Anything not listed becomes missing (NaN).
ORDERED = {
    "Days_Policy_Accident": ["none", "1 to 7", "8 to 15", "15 to 30", "more than 30"],
    "Days_Policy_Claim": ["none", "8 to 15", "15 to 30", "more than 30"],
    "PastNumberOfClaims": ["none", "1", "2 to 4", "more than 4"],
    "AgeOfVehicle": ["new", "2 years", "3 years", "4 years", "5 years", "6 years", "7 years", "more than 7"],
    "AgeOfPolicyHolder": ["16 to 17", "18 to 20", "21 to 25", "26 to 30", "31 to 35", "36 to 40", "41 to 50",
                          "51 to 65", "over 65"],
    "NumberOfSuppliments": ["none", "1 to 2", "3 to 5", "more than 5"],
    "AddressChange_Claim": ["no change", "under 6 months", "1 year", "2 to 3 years", "4 to 8 years"],
    "NumberOfCars": ["1 vehicle", "2 vehicles", "3 to 4", "5 to 8", "more than 8"],
    "VehiclePrice": ["less than 20000", "20000 to 29000", "30000 to 39000", "40000 to 59000", "60000 to 69000",
                     "more than 69000"],
}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
NOMINAL = ["Make", "AccidentArea", "Sex", "MaritalStatus", "Fault", "VehicleCategory", "PoliceReportFiled",
           "WitnessPresent", "AgentType", "BasePolicy", "Year"]
NUMERIC = ["WeekOfMonth", "WeekOfMonthClaimed", "Age", "Deductible", "DriverRating"]
CATEGORICAL = ["Month", "DayOfWeek", "Make", "AccidentArea", "DayOfWeekClaimed", "MonthClaimed", "Sex",
               "MaritalStatus", "Fault", "VehicleCategory", "VehiclePrice", "Days_Policy_Accident",
               "Days_Policy_Claim", "PastNumberOfClaims", "AgeOfVehicle", "AgeOfPolicyHolder",
               "PoliceReportFiled", "WitnessPresent", "AgentType", "NumberOfSuppliments",
               "AddressChange_Claim", "NumberOfCars", "Year", "BasePolicy"]


def clean(df, drop_rep=True):
    """Raw claims -> cleaned frame. RepNumber (a 16-value sales-rep ID) is dropped by default: in
    cross-validation it only added noise. The baseline model keeps it (drop_rep=False)."""
    drop = list(ALWAYS_DROP) + (["RepNumber"] if drop_rep else [])
    X = df.drop(columns=[c for c in drop if c in df.columns]).copy().reset_index(drop=True)
    for c in ("DayOfWeekClaimed", "MonthClaimed"):          # a literal 0 means "not recorded"
        X[c] = X[c].astype(object).where(X[c].astype(str).str.strip().ne("0"), np.nan)
    X["Year"] = X["Year"].astype(str)
    for c in NUMERIC + (["RepNumber"] if "RepNumber" in X.columns else []):
        X[c] = pd.to_numeric(X[c], errors="coerce")
    return X


def tree_features(X):
    """Ordinal codes for ordered columns, native categories for nominal ones, plus engineered features."""
    T = X.copy()
    for c, order in ORDERED.items():
        codes = pd.Categorical(T[c], categories=order).codes.astype(float)
        codes[codes < 0] = np.nan
        T[c] = codes
    for c, names in (("Month", MONTHS), ("MonthClaimed", MONTHS), ("DayOfWeek", DAYS), ("DayOfWeekClaimed", DAYS)):
        T[c] = T[c].map({n: i for i, n in enumerate(names)}).astype(float)
    T["claim_delay_months"] = (T["MonthClaimed"] - T["Month"]) % 12
    T["claim_delay_weeks"] = T["claim_delay_months"] * 4.345 + (T["WeekOfMonthClaimed"] - T["WeekOfMonth"])
    T["same_weekday"] = (T["DayOfWeek"] == T["DayOfWeekClaimed"]).astype(float)
    T["age_zero"] = (T["Age"] == 0).astype(float)
    T["fault_policy"] = T["Fault"].astype(str) + "|" + T["BasePolicy"].astype(str)
    T["fault_veh_base"] = T["Fault"].astype(str) + "|" + T["VehicleCategory"].astype(str) + "|" + T["BasePolicy"].astype(str)
    for c in NOMINAL + ["fault_policy", "fault_veh_base"]:
        T[c] = T[c].astype("category")
    return T


def design(kind, X):
    return tree_features(X) if kind == "tree" else X


def _onehot_pre(numeric):
    return ColumnTransformer([
        ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), numeric),
        ("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")),
                          ("oh", OneHotEncoder(handle_unknown="ignore", sparse_output=False))]), CATEGORICAL),
    ], remainder="drop")


def _hgb(seed):
    return HistGradientBoostingClassifier(random_state=seed, early_stopping=True, max_iter=314, learning_rate=0.0558,
                                          max_leaf_nodes=17, l2_regularization=0.617, min_samples_leaf=20)


def make_estimators(seed=42, n_jobs=2):
    """The five ensemble members: name -> (input kind, unfitted estimator)."""
    lg = dict(random_state=seed, verbosity=-1, n_jobs=n_jobs, subsample_freq=1)
    return {
        "LGBM_31": ("tree", LGBMClassifier(n_estimators=300, learning_rate=0.05, num_leaves=31, min_child_samples=20,
                                           reg_lambda=1, colsample_bytree=0.8, subsample=0.8, **lg)),
        "LGBM_15": ("tree", LGBMClassifier(n_estimators=400, learning_rate=0.03, num_leaves=15, min_child_samples=30,
                                           reg_lambda=3, colsample_bytree=0.7, subsample=0.8, **lg)),
        "LGBM_63": ("tree", LGBMClassifier(n_estimators=500, learning_rate=0.03, num_leaves=63, min_child_samples=10,
                                           reg_lambda=1, colsample_bytree=0.7, subsample=0.8, **lg)),
        "HGB": ("onehot", Pipeline([("pre", _onehot_pre(NUMERIC)), ("model", _hgb(seed))])),
        "ExtraTrees": ("onehot", Pipeline([("pre", _onehot_pre(NUMERIC)),
                                           ("model", ExtraTreesClassifier(n_estimators=300, min_samples_leaf=2,
                                                                          max_features="sqrt", n_jobs=n_jobs,
                                                                          random_state=seed))])),
    }


def make_baseline(seed=42):
    """Notebook 05 style baseline: one tuned HistGradientBoosting on one-hot features, RepNumber kept."""
    return Pipeline([("pre", _onehot_pre(NUMERIC + ["RepNumber"])), ("model", _hgb(seed))])


def to_percentile(reference_sorted, scores):
    """Share of the reference (out-of-fold) scores that are <= each score: a 0-1 'how suspicious' scale."""
    return np.searchsorted(reference_sorted, scores, side="right") / len(reference_sorted)


class FraudScorer:
    """Fitted ensemble. score() returns a 0-1 suspicion score: the average, over the models, of where the
    claim ranks compared with out-of-fold scores of the development claims (higher = more suspicious)."""

    def __init__(self, fitted, reference, threshold=None, review_rate=None):
        self.fitted = fitted              # name -> (kind, fitted estimator)
        self.reference = reference        # name -> sorted out-of-fold scores
        self.threshold = threshold        # score at or above which a claim is flagged
        self.review_rate = review_rate

    def model_scores(self, df):
        X = clean(df)
        Xtree = design("tree", X)
        out = {}
        for name, (kind, est) in self.fitted.items():
            if kind == "catboost":
                CB = Xtree.copy()
                for c in CB.columns:
                    if str(CB[c].dtype) == "category":
                        CB[c] = CB[c].astype(str)
                out[name] = est.predict_proba(CB)[:, 1]
            else:
                out[name] = est.predict_proba(design(kind, X))[:, 1]
        return out

    def score(self, df):
        scores = self.model_scores(df)
        return np.mean([to_percentile(self.reference[n], s) for n, s in scores.items()], axis=0)

    def flag(self, df):
        if self.threshold is None:
            raise ValueError("No threshold stored; set scorer.threshold first.")
        return self.score(df) >= self.threshold


def save_scorer(scorer, path):
    joblib.dump(scorer, path)


def load_scorer(path):
    return joblib.load(path)
