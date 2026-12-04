"""Stage 0 XAI feasibility gate; prints statuses only, never feature values."""
from __future__ import annotations

from datetime import date, datetime
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FRAUD_MODEL_DIR = ROOT / "ml" / "03_fraud_model"
for import_path in (ROOT, FRAUD_MODEL_DIR):
    if str(import_path) not in sys.path:
        sys.path.insert(0, str(import_path))


def _one_value(values, *, output_index=1):
    array = np.asarray(values)
    if array.size == 1:
        return float(array.reshape(-1)[0])
    flat = array.reshape(-1)
    return float(flat[output_index])


def _fraud_model_input(kind, row, scorer, nominal):
    from fraud_scoring import clean, design

    cleaned = clean(row)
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
        if kind == "numeric_fill":
            model_input = model_input.fillna(-999)
        return model_input
    # The production score_features adapter marks missing nominal fields before
    # the scorer's clean/design transforms. Reproduce that sentinel without
    # printing or persisting this row.
    model_input = tree_frame.copy().astype(object)
    for column in nominal:
        if column in model_input and pd.isna(model_input.iloc[0][column]):
            model_input.loc[model_input.index[0], column] = "__missing__"
    # Re-run the same transformations after adding the production sentinel.
    model_input = clean(model_input)
    model_input = design("tree", model_input, scorer.make_freq_map)
    return model_input


def _raw_model_output(name, kind, estimator, model_input):
    if kind == "catboost":
        output = estimator.predict(model_input, prediction_type="RawFormulaVal")
    elif kind == "numeric" or kind == "numeric_fill":
        if hasattr(estimator, "decision_function"):
            output = estimator.decision_function(model_input)
        else:
            output = estimator.predict(model_input, raw_score=True)
    elif "light" in name.casefold() and hasattr(estimator, "booster_"):
        output = estimator.booster_.predict(model_input, raw_score=True)
    elif hasattr(estimator, "decision_function"):
        output = estimator.decision_function(model_input)
    else:
        output = estimator.predict(model_input, raw_score=True)
    return _one_value(output)


def check_fraud_shap():
    model_labels = ["LightGBM", "CatBoost", "HistGBM"]
    try:
        import shap
        from backend.services.fraud import load_scorer
        from fraud_scoring import NOMINAL

        scorer = load_scorer()
        sample_claim = SimpleNamespace(
            incident_date=date(2024, 7, 18),
            created_at=datetime(2024, 8, 2, 12, 0, 0),
            policy=SimpleNamespace(valid_from=date(2020, 1, 1)),
        )
        # Same 29-column feature builder as production; this fixed sample stays
        # in memory and is never printed, logged, or written to disk.
        from backend.services.fraud import build_claim_features
        row = build_claim_features(sample_claim)
        prepared = row.copy().astype(object)
        for column in NOMINAL:
            if pd.isna(prepared.iloc[0][column]):
                prepared.loc[prepared.index[0], column] = "__missing__"

        statuses = []
        expected_models = {"lightgbm", "catboost", "histgbm"}
        for name, (kind, estimator) in scorer.fitted.items():
            normalized_name = name.casefold().replace(" ", "")
            if not any(token in normalized_name for token in expected_models):
                continue
            try:
                model_input = _fraud_model_input(kind, prepared, scorer, NOMINAL)
                explainer = shap.TreeExplainer(
                    estimator,
                    model_output="raw",
                    feature_perturbation="tree_path_dependent",
                )
                shap_values = explainer.shap_values(model_input, check_additivity=True)
                attributions = np.asarray(shap_values)
                if attributions.ndim == 3:
                    attributions = attributions[0, :, 1]
                elif attributions.ndim == 2:
                    attributions = attributions[0]
                base_value = _one_value(explainer.expected_value)
                raw_output = _raw_model_output(name, kind, estimator, model_input)
                residual = abs(base_value + float(np.sum(attributions)) - raw_output)
                if not np.isfinite(residual) or residual > 1e-4:
                    statuses.append((name, False, f"additivity residual {residual:.3g}"))
                else:
                    statuses.append((name, True, f"additivity residual {residual:.3g}"))
            except Exception as error:  # Report model/name and exception type only.
                statuses.append((name, False, f"{type(error).__name__}"))

        if len(statuses) != 3:
            present = {name.casefold().replace(" ", "") for name, _, _ in statuses}
            missing = sorted(expected_models - present)
            for name in missing:
                statuses.append((name, False, "model not found in saved scorer"))
        return statuses
    except Exception as error:
        detail = type(error).__name__
        if isinstance(error, ModuleNotFoundError) and error.name:
            detail = f"ModuleNotFoundError: {error.name}"
        return [(name, False, f"not checked ({detail})") for name in model_labels]


def check_eigencam():
    image_paths = sorted(
        path for path in (ROOT / "test_photos").iterdir()
        if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
    )
    if not image_paths:
        return False, "no test photo found", None

    overlay_path = None
    try:
        import torch
        from PIL import Image
        from pytorch_grad_cam import EigenCAM
        from pytorch_grad_cam.utils.image import show_cam_on_image
        from ultralytics import YOLO
        from ultralytics.data.augment import LetterBox

        image_path = image_paths[0]
        rgb_image = Image.open(image_path).convert("RGB")
        rgb = np.asarray(rgb_image)
        letterboxed = LetterBox(new_shape=(640, 640), auto=False)(image=rgb)
        tensor = torch.from_numpy(letterboxed).permute(2, 0, 1).unsqueeze(0).float() / 255.0

        model = YOLO(str(ROOT / "ml" / "models" / "cardd_best.pt"))
        torch_model = model.model.eval()
        target_layers = [torch_model.model[-2]]
        with EigenCAM(model=torch_model, target_layers=target_layers) as cam:
            # EigenCAM is class-agnostic and does not use target gradients.
            grayscale_cam = cam(input_tensor=tensor, targets=[])[0]
        resized_cam = np.asarray(
            Image.fromarray(np.uint8(np.clip(grayscale_cam, 0, 1) * 255)).resize(
                rgb_image.size, Image.Resampling.BILINEAR,
            ),
            dtype=np.float32,
        ) / 255.0
        overlay = show_cam_on_image(np.asarray(rgb_image, dtype=np.float32) / 255.0,
                                    resized_cam, use_rgb=True)
        with tempfile.NamedTemporaryFile(prefix="insureai_eigencam_", suffix=".jpg", delete=False) as handle:
            overlay_path = Path(handle.name)
        Image.fromarray(overlay).save(overlay_path, format="JPEG", quality=90)
        if not overlay_path.is_file() or overlay_path.stat().st_size == 0:
            raise RuntimeError("overlay output was empty")
        return True, f"overlay saved for {image_path.name}", overlay_path
    except Exception as error:
        if overlay_path and overlay_path.exists():
            overlay_path.unlink(missing_ok=True)
        return False, type(error).__name__, None


def main():
    failed = False
    for name, passed, detail in check_fraud_shap():
        print(f"Fraud SHAP {name}: {'PASS' if passed else 'FAIL'} ({detail})")
        failed |= not passed

    passed, detail, overlay_path = check_eigencam()
    suffix = f"; temp overlay: {overlay_path}" if overlay_path else ""
    print(f"EigenCAM: {'PASS' if passed else 'FAIL'} ({detail}{suffix})")
    failed |= not passed
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
