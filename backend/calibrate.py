"""How far can each confidence score be trusted?

For every class, this finds the lowest confidence at which the model's detections
were right at least 80% of the time on photos it was not trained on (the val split).
It then checks the same confidence levels on the test split, to see if they hold.

Run from the repo root (the folder that contains backend and ml):

    python backend/calibrate.py damage ml/models/cardd_best.pt "../cardd_yolo/data.yaml"

The result is saved to ml/models/confirm_thresholds.json.
"""
import json
import sys
from pathlib import Path

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "ml" / "models" / "confirm_thresholds.json"
TARGET = 0.80        # a "confirmed" finding must be right at least this often
MIN_RECALL = 0.05    # and the level must still find at least this share of real damage,
                     # so it is not based on a lucky handful of detections


def pick_threshold(conf, precision, recall, target=TARGET, min_recall=MIN_RECALL):
    """Lowest confidence where precision >= target and recall >= min_recall, or None."""
    ok = np.where((precision >= target) & (recall >= min_recall))[0]
    return None if len(ok) == 0 else float(conf[ok[0]])


def at(conf, values, threshold):
    """Value of a curve at the confidence closest to the threshold."""
    return float(values[int(np.argmin(np.abs(conf - threshold)))])


def prepared_yaml(yaml_path):
    """If the dataset uses images/<split> folders, write a copy of data.yaml with
    absolute paths so it works on this computer. Otherwise use the file as it is."""
    yaml_path = Path(yaml_path).resolve()
    base = yaml_path.parent
    if not (base / "images" / "val").exists():
        return yaml_path
    cfg = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    cfg["path"] = str(base)
    for split in ("train", "val", "test"):
        if (base / "images" / split).exists():
            cfg[split] = f"images/{split}"
    fixed = base / "_calibrate_data.yaml"
    fixed.write_text(yaml.safe_dump(cfg), encoding="utf-8")
    return fixed


def curves(model, data, split):
    """Precision and recall at every confidence level, for each class, on one split."""
    m = model.val(data=str(data), split=split, conf=0.001, iou=0.6,
                  plots=False, verbose=False, workers=0)
    conf = m.curves_results[2][0]
    precision = m.curves_results[2][1]
    recall = m.curves_results[3][1]
    return {m.names[int(c)]: (conf, precision[row], recall[row])
            for row, c in enumerate(m.ap_class_index)}


def main(kind, weights, data_yaml):
    from ultralytics import YOLO

    model = YOLO(weights)
    data = prepared_yaml(data_yaml)
    try:
        print("Checking the val photos (this takes a few minutes)...")
        val = curves(model, data, "val")
        print("Checking the test photos...")
        test = curves(model, data, "test")
    finally:
        if data != Path(data_yaml).resolve() and data.exists():
            data.unlink()

    thresholds, rows = {}, []
    for name, (conf, p, r) in val.items():
        thr = pick_threshold(conf, p, r)
        if thr is None:
            thresholds[name] = None
            rows.append((name, "never reaches 80%", "", "", "", ""))
            continue
        thresholds[name] = round(thr, 2)
        test_right = test_found = "n/a"
        if name in test:
            tc, tp, tr = test[name]
            test_right, test_found = f"{at(tc, tp, thr):.2f}", f"{at(tc, tr, thr):.2f}"
        rows.append((name, f"{thr:.2f}", f"{at(conf, p, thr):.2f}",
                     f"{at(conf, r, thr):.2f}", test_right, test_found))

    head = ("Class", "Confirm from", "Val right", "Val found", "Test right", "Test found")
    print()
    print("{:<16}{:<20}{:<11}{:<11}{:<11}{:<11}".format(*head))
    for row in rows:
        print("{:<16}{:<20}{:<11}{:<11}{:<11}{:<11}".format(*row))
    print()
    print("right = share of detections at or above that confidence that were correct")
    print("found = share of the real damage that is found at or above that confidence")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    saved = json.loads(OUT.read_text()) if OUT.exists() else {}
    saved[kind] = thresholds
    OUT.write_text(json.dumps(saved, indent=2), encoding="utf-8")
    print(f"Saved to {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit('Usage: python backend/calibrate.py damage ml/models/cardd_best.pt "path/to/data.yaml"')
    main(*sys.argv[1:])