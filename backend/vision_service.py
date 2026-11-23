"""InsureAI vision service (version 2).

Two models look at the same photo:
  - the CarDD model says what kind of damage it is (dent, scratch, ...)
  - the parts model says which part is damaged (Door, Bumper, ...)
The two are combined into findings like "dent on Fender". A heuristic severity
is added, and uncertain findings are flagged for human review.
The output is a recommendation for a human investigator, not a decision.

Put this file in backend/ and the two weight files in ml/models/:
    ml/models/cardd_best.pt
    ml/models/parts_best.pt

Run from the repo root.

One photo:        python backend/vision_service.py path/to/car.jpg
A folder:         python backend/vision_service.py path/to/photos
                  (writes review_output/findings.csv and marked-up photos to check by eye)
As an API:        uvicorn backend.vision_service:app --port 8000
                  then open http://127.0.0.1:8000/docs
"""
import io
import json
import sys
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DAMAGE_WEIGHTS = ROOT / "ml" / "models" / "cardd_best.pt"
PARTS_WEIGHTS = ROOT / "ml" / "models" / "parts_best.pt"

CONF_DAMAGE = 0.25     # damage detections at or above this are reported
CONF_WEAK = 0.10       # weaker damage detections are only used to name the damage on a part
CONF_PARTS = 0.15      # parts below this are ignored
MIN_OVERLAP = 0.10     # fallback: share of a damage box that must sit inside a part box
REVIEW_BELOW = 0.40    # findings below this confidence are flagged for review
CONF_PART_ONLY = 0.25  # a part with no confident damage on it is only used if its score is at least this
DUPLICATE_OVERLAP = 0.70  # same part and damage type, and one box mostly inside the other: keep one
AUGMENT = False        # True = test-time augmentation: a bit slower, sometimes finds more
SECOND_LOOK = True     # zoom in again on findings whose part or damage is unknown
SECOND_LOOK_MIN = 0.15 # lowest damage score accepted on the zoomed second look

# For these damage types the damage itself says which part it is, so the parts model is not used
# to name the part (it would call a flat tyre a Fender, or a side window a Windshield).
CLASS_TO_PART = {"glass shatter": "Glass", "lamp broken": "Light", "tire flat": "Tyre"}

# Severity heuristic (designed by us, not learned from labelled data):
# damage type weight plus a point for how much of the photo the damage covers
TYPE_WEIGHT = {"scratch": 1, "dent": 2, "crack": 2,
               "glass shatter": 3, "lamp broken": 3, "tire flat": 3}
SEVERITY_ORDER = ["minor", "moderate", "severe"]

# Damage score from which a finding of each type is called "confirmed". Below it the finding
# is "possible" and goes to a person. Chosen on CarDD validation photos so that about 80% of
# confirmed findings are right, then checked on the test photos (calibrate.py). Glass and
# tyre were only 71-75% right on the test photos, so they use a stricter cut-off until
# there is more data. Update these numbers whenever calibrate.py is run again.
CONFIRMED_FROM = {"dent": 0.68, "scratch": 0.77, "crack": 0.81, "lamp broken": 0.16,
                  "glass shatter": 0.80, "tire flat": 0.80}
POSSIBLE_GOES_TO_REVIEW = True


@lru_cache(maxsize=1)
def get_models():
    from ultralytics import YOLO  # imported here so the file loads without it

    for path in (DAMAGE_WEIGHTS, PARTS_WEIGHTS):
        if not path.exists():
            raise FileNotFoundError(f"Model file not found: {path}")
    return YOLO(str(DAMAGE_WEIGHTS)), YOLO(str(PARTS_WEIGHTS))


def _boxes(result):
    out = []
    for b in result.boxes:
        x1, y1, x2, y2 = (float(v) for v in b.xyxy[0].tolist())
        out.append({"label": result.names[int(b.cls)],
                    "conf": float(b.conf),
                    "box": [x1, y1, x2, y2]})
    return out


def _area(b):
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def _inter(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    return max(0.0, x2 - x1) * max(0.0, y2 - y1)


def _centre_inside(inner, outer):
    cx, cy = (inner[0] + inner[2]) / 2, (inner[1] + inner[3]) / 2
    return outer[0] <= cx <= outer[2] and outer[1] <= cy <= outer[3]


def _severity(label, fraction_of_photo):
    area_points = 0 if fraction_of_photo < 0.05 else 1 if fraction_of_photo < 0.20 else 2
    score = TYPE_WEIGHT.get(label, 2) + area_points
    if score <= 2:
        return "minor"
    if score == 3:
        return "moderate"
    return "severe"


def _damage_status(label, damage_conf):
    if damage_conf is None:
        return "unknown"
    return "confirmed" if damage_conf >= CONFIRMED_FROM.get(label, 1.0) else "possible"


def _needs_review(damage_conf, part_conf, part, status):
    """The damage side uses the calibrated confirmed/possible label. The part side has not
    been calibrated yet, so a part score below REVIEW_BELOW still goes to a person."""
    if part == "unknown" or status == "unknown":
        return True
    if status == "possible" and (POSSIBLE_GOES_TO_REVIEW or damage_conf < REVIEW_BELOW):
        return True
    return part_conf is not None and part_conf < REVIEW_BELOW


def _best_part(damage, parts):
    """Index of the part box that best explains a damage box, or None.

    First choice: a part box that contains the centre of the damage box.
    Fallback: the part box with the largest overlap, if there is some.
    """
    inside = [i for i, p in enumerate(parts) if _centre_inside(damage["box"], p["box"])]
    if inside:
        return max(inside, key=lambda i: parts[i]["conf"])
    best, best_ratio = None, 0.0
    for i, p in enumerate(parts):
        ratio = _inter(damage["box"], p["box"]) / (_area(damage["box"]) or 1.0)
        if ratio > best_ratio:
            best, best_ratio = i, ratio
    return best if best_ratio >= MIN_OVERLAP else None


def _finding(part, damage, part_conf, img_area, note):
    conf = damage["conf"] if part_conf is None else min(damage["conf"], part_conf)
    status = _damage_status(damage["label"], damage["conf"])
    return {
        "part": part,
        "damage": damage["label"],
        "severity": _severity(damage["label"], _area(damage["box"]) / img_area),
        "confidence": round(conf, 2),            # the lower of the two, never inflated
        "damage_confidence": round(damage["conf"], 2),
        "damage_status": status,                 # confirmed or possible, from the damage score alone
        "part_confidence": None if part_conf is None else round(part_conf, 2),
        "needs_review": _needs_review(damage["conf"], part_conf, part, status),
        "note": note,
        "box": [round(v) for v in damage["box"]],
    }


def _merge_duplicates(findings):
    """Keep one finding when two have the same part and damage type and one box sits mostly inside the other."""
    kept = []
    for f in sorted(findings, key=lambda x: x["confidence"], reverse=True):
        duplicate = False
        for k in kept:
            if k["part"] == f["part"] and k["damage"] == f["damage"]:
                smaller = min(_area(k["box"]), _area(f["box"])) or 1.0
                if _inter(k["box"], f["box"]) / smaller >= DUPLICATE_OVERLAP:
                    duplicate = True
                    break
        if not duplicate:
            kept.append(f)
    return kept


def combine(damages, parts, img_area):
    strong = [d for d in damages if d["conf"] >= CONF_DAMAGE]
    weak = [d for d in damages if d["conf"] < CONF_DAMAGE]
    findings, used_parts = [], set()

    # 1. Every confident damage detection gets the part it sits on
    for d in strong:
        i = _best_part(d, parts)
        if i is not None:
            used_parts.add(i)
        if d["label"] in CLASS_TO_PART:
            findings.append(_finding(CLASS_TO_PART[d["label"]], d, None, img_area, None))
        elif i is not None:
            findings.append(_finding(parts[i]["label"], d, parts[i]["conf"], img_area, None))
        else:
            findings.append(_finding("unknown", d, None, img_area,
                                     "No part was detected around this damage."))

    # 2. Parts with no confident damage: try a weaker damage detection on that part
    for i, p in enumerate(parts):
        if i in used_parts or p["conf"] < CONF_PART_ONLY:
            continue
        candidates = [d for d in weak if _best_part(d, [p]) == 0]
        if candidates:
            d = max(candidates, key=lambda x: x["conf"])
            if d["label"] in CLASS_TO_PART:
                findings.append(_finding(CLASS_TO_PART[d["label"]], d, None, img_area,
                                         "Damage type found with low confidence."))
            else:
                findings.append(_finding(p["label"], d, p["conf"], img_area,
                                         "Damage type found with low confidence."))
        else:
            findings.append({
                "part": p["label"],
                "damage": "unknown",
                "severity": None,
                "confidence": round(p["conf"], 2),
                "damage_confidence": None,
                "damage_status": "unknown",
                "part_confidence": round(p["conf"], 2),
                "needs_review": True,
                "note": "A damaged part was detected, but the damage type was not identified.",
                "box": [round(v) for v in p["box"]],
            })
    return _merge_duplicates(findings)


def summarise(findings):
    severities = [f["severity"] for f in findings if f["severity"]]
    worst = max(severities, key=SEVERITY_ORDER.index) if severities else None
    return {
        "num_findings": len(findings),
        "confirmed_findings": sum(1 for f in findings if f.get("damage_status") == "confirmed"),
        "worst_severity": worst,
        # nothing found also goes to a human: the photo may be bad or the damage missed
        "needs_human_review": (not findings) or any(f["needs_review"] for f in findings),
    }


def _crop_predict(model, image, box, margin, conf):
    """Run a model on a zoomed crop around a box. Returns detections in full-photo coordinates."""
    W, H = image.size
    w, h = box[2] - box[0], box[3] - box[1]
    x1, y1 = max(0, int(box[0] - margin * w)), max(0, int(box[1] - margin * h))
    x2, y2 = min(W, int(box[2] + margin * w)), min(H, int(box[3] + margin * h))
    if x2 - x1 < 32 or y2 - y1 < 32:
        return []
    result = model.predict(image.crop((x1, y1, x2, y2)), conf=conf, iou=0.5,
                           agnostic_nms=True, verbose=False)[0]
    found = _boxes(result)
    for f in found:
        b = f["box"]
        f["box"] = [b[0] + x1, b[1] + y1, b[2] + x1, b[3] + y1]
    return found


def second_look(findings, image, damage_model, parts_model, img_area):
    """For findings whose part or damage is unknown, look again at a zoomed crop.
    The result is marked in the note so a reviewer can see where it came from."""
    for f in findings:
        if f["part"] == "unknown" and f["damage"] != "unknown":
            parts = _crop_predict(parts_model, image, f["box"], 1.0, CONF_PARTS)
            i = _best_part({"box": f["box"]}, parts)
            if i is not None and parts[i]["conf"] >= CONF_PART_ONLY:
                conf = min(f["damage_confidence"], parts[i]["conf"])
                f.update(part=parts[i]["label"], part_confidence=round(parts[i]["conf"], 2),
                         confidence=round(conf, 2),
                         needs_review=_needs_review(f["damage_confidence"], parts[i]["conf"], parts[i]["label"],
                                                    f["damage_status"]),
                         note="Part found on a zoomed second look.")
        elif f["damage"] == "unknown" and f["part"] != "unknown":
            found = _crop_predict(damage_model, image, f["box"], 0.1, SECOND_LOOK_MIN)
            inside = [d for d in found if _centre_inside(d["box"], f["box"])]
            if inside:
                d = max(inside, key=lambda x: x["conf"])
                if d["label"] in CLASS_TO_PART:
                    part, part_conf = CLASS_TO_PART[d["label"]], None
                else:
                    part, part_conf = f["part"], f["part_confidence"]
                conf = d["conf"] if part_conf is None else min(d["conf"], part_conf)
                status = _damage_status(d["label"], d["conf"])
                f.update(part=part, part_confidence=part_conf,
                         damage=d["label"], damage_confidence=round(d["conf"], 2),
                         damage_status=status,
                         severity=_severity(d["label"], _area(d["box"]) / img_area),
                         confidence=round(conf, 2),
                         needs_review=_needs_review(d["conf"], part_conf, part, status),
                         box=[round(v) for v in d["box"]],
                         note="Damage type found on a zoomed second look.")
    return _merge_duplicates(findings)


def analyse(image):
    """image: a PIL image. Returns findings and a summary."""
    damage_model, parts_model = get_models()
    common = dict(iou=0.5, agnostic_nms=True, augment=AUGMENT, verbose=False)
    dr = damage_model.predict(image, conf=CONF_WEAK, **common)[0]
    pr = parts_model.predict(image, conf=CONF_PARTS, **common)[0]

    h, w = dr.orig_shape
    findings = combine(_boxes(dr), _boxes(pr), h * w)
    if SECOND_LOOK:
        findings = second_look(findings, image, damage_model, parts_model, h * w)
    return {
        "image": {"width": w, "height": h},
        "findings": findings,
        "summary": summarise(findings),
        "note": "AI recommendation for human review, not a final decision.",
    }


app = FastAPI(title="InsureAI vision service")


@app.post("/analyse")
def analyse_endpoint(file: UploadFile = File(...)):
    try:
        image = Image.open(io.BytesIO(file.file.read())).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read the uploaded file as an image.")
    return analyse(image)


def review_folder(folder, out_dir="review_output"):
    """Run every photo in a folder and write a CSV plus marked-up photos to check by eye."""
    import csv
    from PIL import ImageDraw

    out = Path(out_dir)
    out.mkdir(exist_ok=True)
    photos = sorted(p for p in Path(folder).iterdir()
                    if p.suffix.lower() in {".jpg", ".jpeg", ".png"})
    header = ["image", "part", "damage", "severity", "confidence", "damage_confidence",
              "damage_status", "part_confidence", "needs_review", "note",
              "part_correct (y/n)", "damage_correct (y/n)", "damage_missed (y/n)"]
    with open(out / "findings.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        for p in photos:
            img = Image.open(p).convert("RGB")
            result = analyse(img)
            draw = ImageDraw.Draw(img)
            for fd in result["findings"]:
                x1, y1, x2, y2 = fd["box"]
                draw.rectangle([x1, y1, x2, y2], outline="red", width=3)
                draw.text((x1 + 4, y1 + 4), f'{fd["part"]} / {fd["damage"]} {fd["confidence"]}', fill="yellow")
                writer.writerow([p.name, fd["part"], fd["damage"], fd["severity"], fd["confidence"],
                                 fd["damage_confidence"], fd["damage_status"],
                                 fd["part_confidence"], fd["needs_review"], fd["note"], "", "", ""])
            if not result["findings"]:
                writer.writerow([p.name, "", "", "", "", "", "", "", True, "No findings", "", "", ""])
            img.save(out / (p.stem + ".jpg"))
            print(p.name, "->", len(result["findings"]), "findings")
    print(f"Done. Open {out / 'findings.csv'} and look at the photos in {out}.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python backend/vision_service.py path/to/car.jpg  (or a folder of photos)")
    target = Path(sys.argv[1])
    if target.is_dir():
        review_folder(target)
    else:
        print(json.dumps(analyse(Image.open(target).convert("RGB")), indent=2))