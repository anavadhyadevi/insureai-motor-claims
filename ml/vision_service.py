"""Vision service for the claims project.

Takes one accident photo and returns what is damaged, what kind of damage it is,
a rough severity, and whether a human should look at it.

Setup:
    pip install ultralytics fastapi uvicorn python-multipart pillow
    keep this file in the ml/ folder, next to the models/ folder:
        ml/vision_service.py
        ml/models/cardd_best.pt   (CarDD damage model)
        ml/models/parts_best.pt   (parts model)

Run (from inside the ml/ folder):
    uvicorn vision_service:app --port 8000

See it working:
    open http://127.0.0.1:8000/ in a browser, choose a photo, press Analyse
    (shows the photo with the damage drawn on it, plus the JSON)

Other ways to call it:
    http://127.0.0.1:8000/docs   (test page for every endpoint)
    curl -F "file=@car.jpg" http://localhost:8000/analyse
"""
import base64
import io
import os
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import HTMLResponse
from PIL import Image, ImageDraw, ImageFont
from ultralytics import YOLO

BASE = Path(__file__).resolve().parent
DAMAGE_WEIGHTS = os.getenv("DAMAGE_WEIGHTS", str(BASE / "models" / "cardd_best.pt"))
PARTS_WEIGHTS = os.getenv("PARTS_WEIGHTS", str(BASE / "models" / "parts_best.pt"))

# Loaded once when the service starts, not on every request.
damage_model = YOLO(DAMAGE_WEIGHTS)
parts_model = YOLO(PARTS_WEIGHTS)

# CarDD classes that name their own part.
CLASS_TO_PART = {"glass shatter": "Windshield", "lamp broken": "Light", "tire flat": "Tyre"}

# Surface damage counts for less than structural damage.
TYPE_WEIGHT = {"scratch": 1, "dent": 2, "crack": 2,
               "glass shatter": 3, "lamp broken": 3, "tire flat": 3}


def _boxes(result, names):
    return [
        {"label": names[int(b.cls)], "conf": float(b.conf), "box": [float(v) for v in b.xyxy[0]]}
        for b in result.boxes
    ]


def _area(b):
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def _inter(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    return max(0.0, x2 - x1) * max(0.0, y2 - y1)


def _severity_score(label, frac):
    """Severity from 0 to 100. A rule of thumb, not a trained value.

    Half the score comes from the damage type (a scratch counts for less than
    a crack, and a crack for less than shattered glass), and half from how much
    of the photo the damage box covers. The area part reaches its maximum when
    the damage fills 40% of the photo.
    """
    type_part = TYPE_WEIGHT.get(label, 2) / 3
    area_part = min(frac / 0.40, 1.0)
    return round(100 * (0.5 * type_part + 0.5 * area_part))


def _severity_label(score):
    return "minor" if score < 40 else "moderate" if score < 70 else "severe"


def _drop_nested(findings, contained=0.8):
    """Keep the more confident finding when a weaker one of the same part and
    damage type sits mostly inside it (YOLO's own merging misses these)."""
    kept = []
    for f in sorted(findings, key=lambda x: -x["confidence"]):
        area = _area(f["box"]) or 1
        if any(k["part"] == f["part"] and k["damage"] == f["damage"]
               and _inter(k["box"], f["box"]) / area > contained for k in kept):
            continue
        kept.append(f)
    return kept


def analyse_photo(image, conf=0.25, min_overlap=0.30, review_below=0.40):
    """image: a PIL image or a file path."""
    kw = dict(conf=conf, iou=0.5, agnostic_nms=True, verbose=False)
    dr = damage_model.predict(image, **kw)[0]
    pr = parts_model.predict(image, **kw)[0]
    h, w = dr.orig_shape
    img_area = h * w
    damages = _boxes(dr, damage_model.names)
    parts = _boxes(pr, parts_model.names)

    findings, used_parts = [], set()
    for d in damages:
        best, best_ratio = None, 0.0
        for i, p in enumerate(parts):
            ratio = _inter(d["box"], p["box"]) / (_area(d["box"]) or 1)
            if ratio > best_ratio:
                best, best_ratio = i, ratio
        if best is not None and best_ratio >= min_overlap:
            part = parts[best]["label"]
            c = min(d["conf"], parts[best]["conf"])
            used_parts.add(best)
        else:
            part = CLASS_TO_PART.get(d["label"], "unknown")
            c = d["conf"]
        score = _severity_score(d["label"], _area(d["box"]) / img_area)
        findings.append({
            "part": part,
            "damage": d["label"],
            "severity": _severity_label(score),
            "severity_score": score,
            "confidence": round(c, 2),
            "needs_review": c < review_below,
            "box": [round(v) for v in d["box"]],
        })

    findings = _drop_nested(findings)

    # Damaged parts the damage model gave no type for. Skip a part box that is
    # mostly covered by a finding on the same part, so it isn't reported twice.
    for i, p in enumerate(parts):
        if i in used_parts:
            continue
        part_area = _area(p["box"]) or 1
        if any(f["part"] == p["label"] and _inter(f["box"], p["box"]) / part_area > 0.6
               for f in findings):
            continue
        findings.append({
            "part": p["label"],
            "damage": "unknown",
            "severity": None,
            "severity_score": None,
            "confidence": round(p["conf"], 2),
            "needs_review": p["conf"] < review_below,
            "box": [round(v) for v in p["box"]],
        })

    scores = [f["severity_score"] for f in findings if f["severity_score"] is not None]
    overall = max(scores) if scores else None
    return {
        "damages": findings,
        "summary": {
            "finding_count": len(findings),
            "overall_severity_score": overall,  # the highest score among the findings
            "worst_severity": _severity_label(overall) if overall is not None else None,
            # No findings at all also goes to a person, since the model may have missed something.
            "needs_human_review": (not findings) or any(f["needs_review"] for f in findings),
        },
    }


SEVERITY_COLOUR = {"minor": "#f5c518", "moderate": "#ff8c00", "severe": "#e02020", None: "#2f80ed"}


def _annotate(image, findings):
    """Return a copy of the photo with each finding drawn on it."""
    img = image.copy()
    draw = ImageDraw.Draw(img)
    w, _ = img.size
    line = max(3, w // 250)
    try:
        font = ImageFont.load_default(size=max(14, w // 45))
    except TypeError:  # older Pillow
        font = ImageFont.load_default()
    for f in findings:
        colour = SEVERITY_COLOUR[f["severity"]]
        x1, y1, x2, y2 = f["box"]
        draw.rectangle([x1, y1, x2, y2], outline=colour, width=line)
        label = f'{f["damage"]} on {f["part"]}'
        if f["severity_score"] is not None:
            label += f' | severity {f["severity_score"]}/100 ({f["severity"]})'
        label += f' | conf {f["confidence"]:.2f}'
        tb = draw.textbbox((0, 0), label, font=font)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        ty = y1 - th - 10 if y1 - th - 10 >= 0 else y1
        draw.rectangle([x1, ty, x1 + tw + 10, ty + th + 10], fill=colour)
        draw.text((x1 + 5, ty + 5 - tb[1]), label, fill="black", font=font)
    return img


async def _read_image(file):
    if not (file.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Upload an image file")
    try:
        return Image.open(io.BytesIO(await file.read())).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read the image")


DEMO_PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Claim photo check</title>
<style>
body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem}
img{max-width:100%;border-radius:8px;margin-top:1rem}
pre{background:#f4f4f4;color:#111;padding:1rem;border-radius:8px;overflow:auto}
#status{margin-left:.5rem}
</style></head><body>
<h1>Claim photo check</h1>
<input type="file" id="file" accept="image/*">
<button id="go">Analyse</button><span id="status"></span>
<div id="out"></div>
<script>
document.getElementById('go').onclick = async () => {
  const f = document.getElementById('file').files[0];
  if (!f) return;
  const status = document.getElementById('status');
  status.textContent = 'Analysing...';
  const fd = new FormData();
  fd.append('file', f);
  const res = await fetch('/preview', {method: 'POST', body: fd});
  if (!res.ok) { status.textContent = 'Error ' + res.status; return; }
  const data = await res.json();
  status.textContent = '';
  const img = data.annotated_image;
  delete data.annotated_image;
  const s = data.summary;
  let head = 'No damage detected';
  if (s.finding_count > 0) {
    head = s.overall_severity_score === null
      ? 'Damage found, type unknown'
      : 'Overall severity score: ' + s.overall_severity_score + '/100 (' + s.worst_severity + ')';
  }
  document.getElementById('out').innerHTML =
    '<h2>' + head + '</h2><img src="' + img + '"><pre>' + JSON.stringify(data, null, 2) + '</pre>';
};
</script></body></html>"""

app = FastAPI(title="Claim photo vision service")


@app.get("/", response_class=HTMLResponse)
def home():
    return DEMO_PAGE


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/analyse")
async def analyse_endpoint(file: UploadFile = File(...)):
    image = await _read_image(file)
    return {"filename": file.filename, **analyse_photo(image)}


@app.post("/preview")
async def preview_endpoint(file: UploadFile = File(...)):
    """Same result as /analyse, plus the photo with the findings drawn on it."""
    image = await _read_image(file)
    result = analyse_photo(image)
    buf = io.BytesIO()
    _annotate(image, result["damages"]).save(buf, format="JPEG", quality=88)
    encoded = base64.b64encode(buf.getvalue()).decode()
    return {"filename": file.filename, **result,
            "annotated_image": "data:image/jpeg;base64," + encoded}
            