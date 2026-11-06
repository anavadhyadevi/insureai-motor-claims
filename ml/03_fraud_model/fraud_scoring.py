"""fraud_scoring.py - shared feature engineering, model definitions and scorer for the InsureAI fraud model.

Used by notebook 09 for training and evaluation, and meant to be imported later when the model is
integrated: load a saved scorer with load_scorer(path) and call scorer.score(claims_dataframe).
"""
import numpy as np
import pandas as pd
import joblib
from lightgbm import LGBMClassifier

TARGET = "FraudFound_P"
ALWAYS_DROP = ["PolicyNumber", "PolicyType", TARGET]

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


def clean(df, drop_rep=True):
    """Raw claims -> cleaned frame."""
    drop = list(ALWAYS_DROP) + (["RepNumber"] if drop_rep else [])
    X = df.drop(columns=[c for c in drop if c in df.columns]).copy().reset_index(drop=True)
    for c in ("DayOfWeekClaimed", "MonthClaimed"):
        X[c] = X[c].astype(object).where(X[c].astype(str).str.strip().ne("0"), np.nan)
    X["Year"] = X["Year"].astype(str)
    for c in NUMERIC + (["RepNumber"] if "RepNumber" in X.columns else []):
        X[c] = pd.to_numeric(X[c], errors="coerce")
    return X


def tree_features(X, make_freq_map=None):
    """Ordinal codes + extensive engineered features for tree-based models."""
    T = X.copy()
    for c, order in ORDERED.items():
        codes = pd.Categorical(T[c], categories=order).codes.astype(float)
        codes[codes < 0] = np.nan
        T[c] = codes
    for c, names in (("Month", MONTHS), ("MonthClaimed", MONTHS),
                     ("DayOfWeek", DAYS), ("DayOfWeekClaimed", DAYS)):
        T[c] = T[c].map({n: i for i, n in enumerate(names)}).astype(float)

    # Temporal features
    T["claim_delay_months"] = (T["MonthClaimed"] - T["Month"]) % 12
    T["claim_delay_weeks"]  = T["claim_delay_months"] * 4.345 + (T["WeekOfMonthClaimed"] - T["WeekOfMonth"])
    T["same_weekday"]       = (T["DayOfWeek"] == T["DayOfWeekClaimed"]).astype(float)
    T["claim_same_month"]   = (T["claim_delay_months"] == 0).astype(float)
    T["quick_claim"]        = (T["claim_delay_weeks"].fillna(99) <= 1).astype(float)
    T["late_claim"]         = (T["claim_delay_months"].fillna(0) >= 6).astype(float)
    T["acc_weekend"]        = T["DayOfWeek"].fillna(-1).isin([5, 6]).astype(float)
    T["claim_weekday"]      = (~T["DayOfWeekClaimed"].fillna(-1).isin([5, 6])).astype(float)
    T["weekend_acc_wkday_claim"] = (T["acc_weekend"] * T["claim_weekday"]).astype(float)

    # Age & driver features
    T["age_zero"]      = (T["Age"] == 0).astype(float)
    T["young_driver"]  = (T["Age"] < 25).astype(float)
    T["senior_driver"] = (T["Age"] > 55).astype(float)
    T["age_bucket"]    = pd.cut(T["Age"], bins=[0, 20, 30, 40, 55, 100], labels=False)

    # Interaction features
    T["fault_policy"]   = T["Fault"].astype(str) + "|" + T["BasePolicy"].astype(str)
    T["fault_veh_base"] = T["Fault"].astype(str) + "|" + T["VehicleCategory"].astype(str) + "|" + T["BasePolicy"].astype(str)
    T["fault_veh_cat"]  = T["Fault"].astype(str) + "|" + T["VehicleCategory"].astype(str)
    T["area_veh_cat"]   = T["AccidentArea"].astype(str) + "|" + T["VehicleCategory"].astype(str)
    T["fault_area"]     = T["Fault"].astype(str) + "|" + T["AccidentArea"].astype(str)
    T["make_policy"]    = T["Make"].astype(str) + "|" + T["BasePolicy"].astype(str)
    T["make_fault"]     = T["Make"].astype(str) + "|" + T["Fault"].astype(str)
    T["agent_fault"]    = T["AgentType"].astype(str) + "|" + T["Fault"].astype(str)

    # Risk indicators
    T["no_witness_no_police"] = ((T["WitnessPresent"].astype(str) == "No") &
                                  (T["PoliceReportFiled"].astype(str) == "No")).astype(float)
    T["policyholder_fault"] = (T["Fault"].astype(str) == "Policy Holder").astype(float)
    T["external_agent"]     = (T["AgentType"].astype(str) == "External").astype(float)

    # Vehicle & financial features
    T["ded_per_price"]      = T["Deductible"] / (T["VehiclePrice"] + 1)
    T["high_deductible"]    = (T["Deductible"] >= 400).astype(float)
    T["old_vehicle"]        = (T["AgeOfVehicle"].fillna(0) >= 4).astype(float)
    T["new_vehicle"]        = (T["AgeOfVehicle"].fillna(99) == 0).astype(float)
    T["has_past_claims"]    = (T["PastNumberOfClaims"].fillna(0) > 0).astype(float)
    T["multi_supplements"]  = (T["NumberOfSuppliments"].fillna(0) >= 2).astype(float)
    T["recent_addr_change"] = (T["AddressChange_Claim"].fillna(99) <= 1).astype(float)

    # Frequency encoding for Make
    if make_freq_map is not None:
        T["make_freq"] = T["Make"].astype(str).map(make_freq_map).fillna(0)

    # Category columns
    cat_interactions = ["fault_policy", "fault_veh_base", "fault_veh_cat", "area_veh_cat",
                        "fault_area", "make_policy", "make_fault", "agent_fault"]
    for c in NOMINAL + cat_interactions:
        if c in T.columns:
            T[c] = T[c].astype("category")
    return T


def design(kind, X, make_freq_map=None):
    return tree_features(X, make_freq_map) if kind == "tree" else X


def to_percentile(reference_sorted, scores):
    """Share of the reference (out-of-fold) scores that are <= each score: a 0-1 'how suspicious' scale."""
    return np.searchsorted(reference_sorted, scores, side="right") / len(reference_sorted)


class FraudScorer:
    """Fitted ensemble. score() returns a 0-1 suspicion score: the average, over the models, of where the
    claim ranks compared with out-of-fold scores of the development claims (higher = more suspicious)."""

    def __init__(self, fitted, reference, threshold=None, review_rate=None, make_freq_map=None):
        self.fitted = fitted
        self.reference = reference
        self.threshold = threshold
        self.review_rate = review_rate
        self.make_freq_map = make_freq_map

    def model_scores(self, df):
        X = clean(df)
        Xtree = design("tree", X, self.make_freq_map)
        out = {}
        for name, (kind, est) in self.fitted.items():
            if kind == "catboost":
                CB = Xtree.copy()
                for c in CB.columns:
                    if str(CB[c].dtype) == "category":
                        CB[c] = CB[c].astype(str)
                out[name] = est.predict_proba(CB)[:, 1]
            elif kind in ("numeric", "numeric_fill"):
                Xnum = Xtree.copy()
                for c in Xnum.columns:
                    if str(Xnum[c].dtype) == "category":
                        Xnum[c] = Xnum[c].cat.codes.astype(float)
                if kind == "numeric_fill":
                    Xnum = Xnum.fillna(-999)
                out[name] = est.predict_proba(Xnum)[:, 1]
            else:
                out[name] = est.predict_proba(Xtree)[:, 1]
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
