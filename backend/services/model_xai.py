"""Investigator-only explanations for the saved fraud model ensemble."""
from __future__ import annotations

from hashlib import sha256
from threading import Lock
from time import monotonic
from pathlib import Path
from uuid import uuid4

import numpy as np
import pandas as pd

from backend.services.fraud import build_claim_features, load_scorer, risk_level
from backend.config import settings


HEATMAP_CAPTION = "Regions where covering the photo lowered the model's confidence. It shows what the model relied on, not proof that a finding is correct."
HEATMAP_GRID_SIZE = 8
HEATMAP_MAX_PASSES = 65  # one baseline plus one pass per grid cell
HEATMAP_TIMEOUT_SECONDS = 180.0
HEATMAP_METHOD_VERSION = f"occlusion-{HEATMAP_GRID_SIZE}x{HEATMAP_GRID_SIZE}-max{HEATMAP_MAX_PASSES}-v1"


CAPTION_TEMPLATE = "Proxy model trained on US data, using about {count} of 29 inputs. Information only; it does not decide the claim."
COUNTERFACTUAL_BUDGET_SECONDS = 0.75
MAX_COUNTERFACTUALS = 8
ADDITIVITY_TOLERANCE = 1e-4
ACTIONABLE_COUNTERFACTUAL_INPUTS = {"Days_Policy_Accident"}
_EXPLAINER_CACHE = {}
_EXPLAINER_CACHE_LOCK = Lock()

SOURCE_LABELS = {
    "Month": "Incident month", "WeekOfMonth": "Incident week of month", "DayOfWeek": "Incident weekday",
    "Make": "Vehicle make", "AccidentArea": "Accident area", "DayOfWeekClaimed": "Claim submission weekday",
    "MonthClaimed": "Claim submission month", "WeekOfMonthClaimed": "Claim submission week of month",
    "Sex": "Policyholder sex", "MaritalStatus": "Policyholder marital status", "Age": "Policyholder age",
    "Fault": "Recorded fault", "VehicleCategory": "Vehicle category", "VehiclePrice": "Vehicle price band",
    "Deductible": "Policy deductible", "DriverRating": "Driver rating",
    "Days_Policy_Accident": "Policy age at incident", "Days_Policy_Claim": "Time from incident to claim",
    "PastNumberOfClaims": "Past claim count", "AgeOfVehicle": "Vehicle age band",
    "AgeOfPolicyHolder": "Policyholder age band", "PoliceReportFiled": "Police report filed",
    "WitnessPresent": "Witness present", "AgentType": "Agent type",
    "NumberOfSuppliments": "Supplement count", "AddressChange_Claim": "Address change before claim",
    "NumberOfCars": "Number of insured cars", "Year": "Model year", "BasePolicy": "Base policy type",
}

INPUT_GROUPS = {
    "Incident timing": ("Month", "WeekOfMonth", "DayOfWeek"),
    "Claim timing": ("DayOfWeekClaimed", "MonthClaimed", "WeekOfMonthClaimed", "Days_Policy_Claim"),
    "Policy timing": ("Days_Policy_Accident",),
    "Vehicle details": ("Make", "VehicleCategory", "VehiclePrice", "AgeOfVehicle", "NumberOfCars"),
    "Driver details": ("Sex", "MaritalStatus", "Age", "AgeOfPolicyHolder", "DriverRating"),
    "Accident report": ("AccidentArea", "Fault", "PoliceReportFiled", "WitnessPresent"),
    "Claim and policy history": ("PastNumberOfClaims", "NumberOfSuppliments", "AddressChange_Claim", "BasePolicy"),
    "Other policy details": ("Deductible", "AgentType", "Year"),
}

ENGINEERED_DEPENDENCIES = {
    "claim_delay_months": ("Month", "MonthClaimed"),
    "claim_delay_weeks": ("Month", "MonthClaimed", "WeekOfMonth", "WeekOfMonthClaimed"),
    "same_weekday": ("DayOfWeek", "DayOfWeekClaimed"),
    "claim_same_month": ("Month", "MonthClaimed"),
    "quick_claim": ("Month", "MonthClaimed", "WeekOfMonth", "WeekOfMonthClaimed"),
    "late_claim": ("Month", "MonthClaimed"),
    "acc_weekend": ("DayOfWeek",),
    "claim_weekday": ("DayOfWeekClaimed",),
    "weekend_acc_wkday_claim": ("DayOfWeek", "DayOfWeekClaimed"),
    "age_zero": ("Age",), "young_driver": ("Age",), "senior_driver": ("Age",), "age_bucket": ("Age",),
    "fault_policy": ("Fault", "BasePolicy"),
    "fault_veh_base": ("Fault", "VehicleCategory", "BasePolicy"),
    "fault_veh_cat": ("Fault", "VehicleCategory"),
    "area_veh_cat": ("AccidentArea", "VehicleCategory"),
    "fault_area": ("Fault", "AccidentArea"),
    "make_policy": ("Make", "BasePolicy"), "make_fault": ("Make", "Fault"),
    "agent_fault": ("AgentType", "Fault"),
    "no_witness_no_police": ("WitnessPresent", "PoliceReportFiled"),
    "policyholder_fault": ("Fault",), "external_agent": ("AgentType",),
    "ded_per_price": ("Deductible", "VehiclePrice"), "high_deductible": ("Deductible",),
    "old_vehicle": ("AgeOfVehicle",), "new_vehicle": ("AgeOfVehicle",),
    "has_past_claims": ("PastNumberOfClaims",), "multi_supplements": ("NumberOfSuppliments",),
    "recent_addr_change": ("AddressChange_Claim",),
    "make_freq": ("Make",),
}


def _is_provided(value) -> bool:
    try:
        return not bool(pd.isna(value))
    except (TypeError, ValueError):
        return False


def _production_feature_row(features: pd.DataFrame, nominal: list[str]) -> pd.DataFrame:
    prepared = features.copy().astype(object)
    for column in nominal:
        if column in prepared and not _is_provided(prepared.iloc[0][column]):
            prepared.loc[prepared.index[0], column] = "__missing__"
    return prepared


def _model_input(kind: str, features: pd.DataFrame, scorer, nominal: list[str]) -> pd.DataFrame:
    from fraud_scoring import clean, design

    cleaned = clean(_production_feature_row(features, nominal))
    tree_frame = design("tree", cleaned, scorer.make_freq_map)
    if kind == "catboost":
        model_input = tree_frame.copy()
        for column in model_input.columns:
            if str(model_input[column].dtype) == "category":
                model_input[column] = model_input[column].astype(str)
        return model_input
    if kind in {"numeric", "numeric_fill"}:
        model_input = tree_frame.copy()
        for column in model_input.columns:
            if str(model_input[column].dtype) == "category":
                model_input[column] = model_input[column].cat.codes.astype(float)
        return model_input.fillna(-999) if kind == "numeric_fill" else model_input
    return tree_frame


def _scalar(values, positive_class: bool = False) -> float:
    array = np.asarray(values)
    if array.size == 1:
        return float(array.reshape(-1)[0])
    flat = array.reshape(-1)
    return float(flat[1] if positive_class and flat.size > 1 else flat[0])


def _raw_output(name: str, kind: str, estimator, model_input: pd.DataFrame) -> float:
    if kind == "catboost":
        output = estimator.predict(model_input, prediction_type="RawFormulaVal")
    elif "light" in name.casefold() and hasattr(estimator, "booster_"):
        output = estimator.booster_.predict(model_input, raw_score=True)
    elif hasattr(estimator, "decision_function"):
        output = estimator.decision_function(model_input)
    else:
        output = estimator.predict(model_input, raw_score=True)
    return _scalar(output)


def _positive_class_values(values):
    if isinstance(values, list):
        values = values[1] if len(values) > 1 else values[0]
    array = np.asarray(values)
    if array.ndim == 3:
        array = array[0, :, 1]
    elif array.ndim == 2:
        array = array[0]
    return array.astype(float).reshape(-1)


def _tree_explainer(estimator):
    import shap

    cache_key = id(estimator)
    with _EXPLAINER_CACHE_LOCK:
        explainer = _EXPLAINER_CACHE.get(cache_key)
        if explainer is None:
            explainer = shap.TreeExplainer(
                estimator, model_output="raw", feature_perturbation="tree_path_dependent",
            )
            _EXPLAINER_CACHE[cache_key] = explainer
        return explainer


def _feature_dependencies(name: str) -> tuple[str, ...]:
    return ENGINEERED_DEPENDENCIES.get(name, (name,))


def _feature_display(name: str) -> str:
    if name in SOURCE_LABELS:
        return SOURCE_LABELS[name]
    return name.replace("_", " ").strip().capitalize()


def _model_explanation(name, kind, estimator, model_input, provided_sources):
    label = {"LightGBM": "LightGBM", "CatBoost": "CatBoost", "HistGBM": "HistGBM"}.get(name, name)
    try:
        explainer = _tree_explainer(estimator)
        attributions = _positive_class_values(explainer.shap_values(model_input, check_additivity=True))
        base_value = _scalar(explainer.expected_value, positive_class=True)
        raw_output = _raw_output(name, kind, estimator, model_input)
        residual = abs(base_value + float(attributions.sum()) - raw_output)
        exact = np.isfinite(residual) and residual <= ADDITIVITY_TOLERANCE
        columns = list(model_input.columns)
        eligible = []
        for column, value in zip(columns, attributions):
            dependencies = _feature_dependencies(column)
            if dependencies and all(source in provided_sources for source in dependencies):
                eligible.append({
                    "feature": _feature_display(column),
                    "source_inputs": [SOURCE_LABELS.get(source, source) for source in dependencies],
                    "contribution": float(value),
                    "direction": "higher raw model output" if value > 0 else "lower raw model output" if value < 0 else "no change",
                })
        eligible.sort(key=lambda item: abs(item["contribution"]), reverse=True)
        return {
            "model": label,
            "status": "exact" if exact else "approximate",
            "output_space": "raw model margin",
            "base_value": base_value,
            "raw_output": raw_output,
            "additivity_residual": residual,
            "note": None if exact else "Additivity check did not pass; treat these contributions as approximate.",
            "drivers": eligible,
        }
    except Exception:
        return {
            "model": label, "status": "unavailable", "output_space": "raw model margin",
            "base_value": None, "raw_output": None, "additivity_residual": None,
            "note": "This model's explanation could not be computed.", "drivers": [],
        }


def _alternative_value(feature: str, current, ordered, months, days):
    domain = ordered.get(feature)
    if feature in {"Month", "MonthClaimed"}:
        domain = months
    elif feature in {"DayOfWeek", "DayOfWeekClaimed"}:
        domain = days
    elif feature in {"WeekOfMonth", "WeekOfMonthClaimed"}:
        domain = [1, 2, 3, 4, 5]
    if not domain:
        return None
    try:
        index = list(domain).index(current)
    except ValueError:
        return None
    return domain[(index + 1) % len(domain)]


def counterfactual_rescores(scorer, raw_features: pd.DataFrame, provided_sources: set[str], *,
                            budget_seconds: float = COUNTERFACTUAL_BUDGET_SECONDS,
                            max_scenarios: int = MAX_COUNTERFACTUALS):
    """Rescore one changed base input at a time; no input or result is persisted."""
    from fraud_scoring import DAYS, MONTHS, NOMINAL, ORDERED

    prepared = _production_feature_row(raw_features, NOMINAL)
    baseline = float(scorer.score(prepared)[0])
    deadline = monotonic() + max(0.0, budget_seconds)
    scenarios = []
    truncated = False
    for feature in raw_features.columns:
        if feature not in provided_sources or feature not in ACTIONABLE_COUNTERFACTUAL_INPUTS:
            continue
        current = raw_features.iloc[0][feature]
        alternate = _alternative_value(feature, current, ORDERED, MONTHS, DAYS)
        if alternate is None:
            continue
        if len(scenarios) >= max_scenarios or monotonic() >= deadline:
            truncated = True
            break
        changed = raw_features.copy(deep=True)
        changed.loc[changed.index[0], feature] = alternate
        score = float(scorer.score(_production_feature_row(changed, NOMINAL))[0])
        scenarios.append({
            "feature": SOURCE_LABELS.get(feature, _feature_display(feature)),
            "hypothetical_value": str(alternate),
            "ensemble_score_before": baseline,
            "ensemble_score_after": score,
            "score_change": score - baseline,
        })
    return baseline, scenarios, truncated


def explain_claim_fraud(claim) -> dict:
    from fraud_scoring import NOMINAL

    scorer = load_scorer()
    raw_features = build_claim_features(claim)
    provided_sources = {
        column for column in raw_features.columns
        if _is_provided(raw_features.iloc[0][column])
    }
    models = []
    for name, (kind, estimator) in scorer.fitted.items():
        model_input = _model_input(kind, raw_features, scorer, NOMINAL)
        models.append(_model_explanation(name, kind, estimator, model_input, provided_sources))

    ensemble_score, counterfactuals, truncated = counterfactual_rescores(scorer, raw_features, provided_sources)
    input_availability = {
        "provided": [SOURCE_LABELS.get(column, column.replace("_", " "))
                     for column in raw_features.columns if column in provided_sources],
        "not_provided": [SOURCE_LABELS.get(column, column.replace("_", " "))
                         for column in raw_features.columns if column not in provided_sources],
    }
    provided_groups = [
        group for group, columns in INPUT_GROUPS.items()
        if any(column in provided_sources for column in columns)
    ]
    risk_band = risk_level(ensemble_score)
    missing_count = len(input_availability["not_provided"])
    if not provided_groups:
        group_text = "no provided input groups"
    elif len(provided_groups) == 1:
        group_text = provided_groups[0]
    else:
        group_text = ", ".join(provided_groups[:-1]) + f" and {provided_groups[-1]}"
    headline = (
        f"The {risk_band or 'unavailable'} signal is {ensemble_score * 100:.0f}% on the ensemble percentile rank, "
        f"based only on {group_text}; {missing_count} of 29 inputs were not provided."
    )

    merged = {}
    for model in models:
        if model["status"] not in {"exact", "approximate"}:
            continue
        for rank, driver in enumerate(model["drivers"], start=1):
            entry = merged.setdefault(driver["feature"], {
                "feature": driver["feature"], "source_inputs": driver["source_inputs"],
                "directions": [], "rank_score": 0.0, "model_count": 0,
            })
            sign = 1 if driver["contribution"] > 0 else -1 if driver["contribution"] < 0 else 0
            if sign:
                entry["directions"].append(sign)
                entry["rank_score"] += 1.0 / rank
                entry["model_count"] += 1
    factors = []
    for entry in merged.values():
        directions = set(entry.pop("directions"))
        if not directions:
            continue
        effect = "models disagree" if len(directions) > 1 else (
            "raises the signal" if 1 in directions else "lowers the signal")
        factors.append({
            "feature": entry["feature"], "source_inputs": entry["source_inputs"],
            "effect": effect, "model_count": entry["model_count"], "rank_score": entry["rank_score"],
        })
    factors.sort(key=lambda item: (-item["model_count"], -item["rank_score"], item["feature"]))
    return {
        "caption": CAPTION_TEMPLATE.format(count=len(provided_sources)),
        "ensemble": {
            "score": ensemble_score,
            "description": "Average of the three model percentile ranks; not a probability.",
        },
        "models": models,
        "input_availability": input_availability,
        "counterfactuals": counterfactuals,
        "counterfactuals_truncated": truncated,
        "counterfactual_time_budget_seconds": COUNTERFACTUAL_BUDGET_SECONDS,
        "approximation_note": "Per-model SHAP values are in each model's raw output space. One-input score changes are hypothetical rescoring results, not additive SHAP contributions or causal effects.",
        "main_view": {
            "headline": headline,
            "provided_input_groups": provided_groups,
            "provided_input_count": len(provided_sources),
            "not_provided_input_count": missing_count,
            "top_factors": factors[:3],
        },
    }


def heatmap_cache_path(document_id: int, source_path: Path, weights_path: Path) -> Path:
    """Build a private, content/config-addressed cache path from server-side inputs."""
    source_digest = sha256(source_path.read_bytes()).hexdigest()
    weights_digest = sha256(weights_path.read_bytes()).hexdigest()
    cache_key = sha256(
        f"{document_id}:{source_digest}:{weights_digest}:{HEATMAP_METHOD_VERSION}".encode("utf-8")
    ).hexdigest()
    root = settings.upload_dir.resolve()
    cache_root = (root / "model_explanations" / "heatmaps").resolve()
    if root not in cache_root.parents:
        raise ValueError("heatmap cache path is outside private storage")
    cache_root.mkdir(parents=True, exist_ok=True)
    target = (cache_root / f"{cache_key}.jpg").resolve()
    if cache_root not in target.parents:
        raise ValueError("invalid heatmap cache key")
    return target


def generate_damage_heatmap(source_path: Path, document_id: int) -> Path:
    """Generate/cache an on-demand occlusion sensitivity overlay for one stored photo."""
    from PIL import Image
    import cv2

    from backend.vision_service import DAMAGE_WEIGHTS
    from backend.services.vision import analyse

    source_path = source_path.resolve()
    upload_root = settings.upload_dir.resolve()
    if upload_root not in source_path.parents or not source_path.is_file():
        raise ValueError("source photo is outside private storage")
    target = heatmap_cache_path(document_id, source_path, DAMAGE_WEIGHTS)
    if target.is_file() and target.stat().st_size:
        return target

    with Image.open(source_path) as opened:
        rgb_image = opened.convert("RGB")
    rgb = np.asarray(rgb_image, dtype=np.uint8)
    sensitivity = occlusion_sensitivity_map(
        rgb, lambda pixels: analyse(Image.fromarray(pixels, mode="RGB")),
        grid_size=HEATMAP_GRID_SIZE, max_passes=HEATMAP_MAX_PASSES,
        timeout_seconds=HEATMAP_TIMEOUT_SECONDS,
    )
    scaled = cv2.resize(sensitivity, (rgb_image.width, rgb_image.height), interpolation=cv2.INTER_LINEAR)
    color = cv2.applyColorMap(np.uint8(np.clip(scaled, 0.0, 1.0) * 255), cv2.COLORMAP_JET)
    color = cv2.cvtColor(color, cv2.COLOR_BGR2RGB)
    overlay = np.uint8(np.clip(0.5 * rgb.astype(np.float32) + 0.5 * color.astype(np.float32), 0, 255))
    temp_path = target.with_name(f".{target.stem}-{uuid4().hex}.tmp.jpg")
    try:
        Image.fromarray(overlay).save(temp_path, format="JPEG", quality=90)
        temp_path.replace(target)
    finally:
        temp_path.unlink(missing_ok=True)
    return target


class HeatmapUnavailable(ValueError):
    """Raised when an on-demand confidence-drop heatmap cannot be produced."""


def _best_detection_confidence(result) -> float:
    findings = result.get("findings", []) if isinstance(result, dict) else []
    values = []
    for finding in findings:
        try:
            value = float(finding.get("confidence"))
        except (AttributeError, TypeError, ValueError):
            continue
        if np.isfinite(value):
            values.append(value)
    return max(values, default=0.0)


def occlusion_sensitivity_map(image: np.ndarray, detector, *, grid_size: int = HEATMAP_GRID_SIZE,
                              max_passes: int = HEATMAP_MAX_PASSES,
                              timeout_seconds: float = HEATMAP_TIMEOUT_SECONDS,
                              clock=monotonic) -> np.ndarray:
    """Score each grid cell by the drop in best detector confidence when covered."""
    if image.ndim != 3 or image.shape[2] != 3 or min(image.shape[:2]) <= 0:
        raise HeatmapUnavailable("Invalid photo for occlusion analysis")
    required_passes = 1 + grid_size * grid_size
    if grid_size <= 0 or max_passes < required_passes:
        raise HeatmapUnavailable("Configured heatmap pass limit is too low")
    deadline = clock() + max(0.0, timeout_seconds)
    baseline = _best_detection_confidence(detector(image))
    if clock() >= deadline:
        raise HeatmapUnavailable("Heatmap generation timed out")
    if baseline <= 0:
        raise HeatmapUnavailable("Detector returned no damage confidence")
    height, width = image.shape[:2]
    scores = np.zeros((grid_size, grid_size), dtype=np.float32)
    for row in range(grid_size):
        for col in range(grid_size):
            if clock() >= deadline:
                raise HeatmapUnavailable("Heatmap generation timed out")
            y0, y1 = row * height // grid_size, (row + 1) * height // grid_size
            x0, x1 = col * width // grid_size, (col + 1) * width // grid_size
            if y1 <= y0 or x1 <= x0:
                continue
            covered = image.copy()
            covered[y0:y1, x0:x1] = 127
            confidence = _best_detection_confidence(detector(covered))
            if clock() >= deadline:
                raise HeatmapUnavailable("Heatmap generation timed out")
            scores[row, col] = max(0.0, baseline - confidence)
    maximum = float(scores.max())
    if maximum <= 1e-8:
        raise HeatmapUnavailable("Occlusion did not lower detection confidence")
    return np.clip(scores / maximum, 0.0, 1.0)
