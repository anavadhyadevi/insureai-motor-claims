from datetime import date, datetime
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest
from fastapi import HTTPException

from backend.services import model_xai
from backend.services.fraud import load_scorer as production_load_scorer
from backend.security import require_roles


class MonthSensitiveScorer:
    def score(self, row):
        policy_age = str(row.iloc[0]["Days_Policy_Accident"])
        return np.array([0.25 if policy_age == "1 to 7" else 0.75])


def test_claimant_is_rejected_by_model_explanation_role_guard():
    dependency = require_roles("investigator", "admin")
    request = SimpleNamespace(state=SimpleNamespace(), client=None)
    with pytest.raises(HTTPException) as error:
        dependency(request, user=SimpleNamespace(role="claimant", user_id=31))
    assert error.value.status_code == 403


def test_one_input_counterfactual_rescores_a_copy_and_reports_changed_score():
    original = pd.DataFrame([{"Days_Policy_Accident": "1 to 7", "Month": "Jan", "Age": np.nan}])
    score, scenarios, truncated = model_xai.counterfactual_rescores(
        MonthSensitiveScorer(), original, {"Days_Policy_Accident", "Month"}, budget_seconds=1.0,
    )
    assert score == 0.25
    assert len(scenarios) == 1
    assert scenarios[0]["feature"] == "Policy age at incident"
    assert scenarios[0]["hypothetical_value"] == "8 to 15"
    assert scenarios[0]["ensemble_score_after"] == 0.75
    assert scenarios[0]["score_change"] == 0.5
    assert original.iloc[0]["Month"] == "Jan"
    assert pd.isna(original.iloc[0]["Age"])
    assert not truncated


def test_saved_ensemble_shap_values_pass_additivity_and_hide_unprovided_drivers(monkeypatch):
    monkeypatch.setattr(model_xai, "load_scorer", production_load_scorer)
    claim = SimpleNamespace(
        incident_date=date(2024, 7, 18),
        created_at=datetime(2024, 8, 2, 12, 0, 0),
        policy=SimpleNamespace(valid_from=date(2020, 1, 1)),
    )
    result = model_xai.explain_claim_fraud(claim)

    assert [model["model"] for model in result["models"]] == ["LightGBM", "CatBoost", "HistGBM"]
    assert all(model["status"] == "exact" for model in result["models"])
    unavailable_inputs = set(result["input_availability"]["not_provided"])
    assert unavailable_inputs
    assert len(result["main_view"]["top_factors"]) <= 3
    assert result["main_view"]["not_provided_input_count"] == len(unavailable_inputs)
    assert all(not (set(factor["source_inputs"]) & unavailable_inputs)
               for factor in result["main_view"]["top_factors"])
    assert all(not (set(driver["source_inputs"]) & unavailable_inputs)
               for model in result["models"] for driver in model["drivers"])
