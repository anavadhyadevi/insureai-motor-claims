"""Build a combined part + damage dataset (labels like "fender_dent") from CarDD.

How it works
  - CarDD already has human-drawn damage boxes (dent, scratch, crack, glass shatter,
    lamp broken, tire flat).
  - For glass shatter, lamp broken and tire flat the part is implied by the damage
    type, so those keep their name.
  - For dent, scratch and crack, the parts model says which part each box sits on.
    This part label is a MODEL-GENERATED label (a pseudo-label), not a human one.
    Say so in the report, and check the validation and test labels by eye.
  - Boxes whose part is uncertain are not guessed. Their photos are left out of the
    new dataset until you fix them in corrections.csv and run the script again.

Run from the repo root with the venv active:
    python ml/05_combined_labels/build_combined_labels.py
Optional: draw photos to check by eye (test and val: every photo; train: only uncertain ones)
    python ml/05_combined_labels/build_combined_labels.py --review test

Folders (next to the repo folder by default):
    ../cardd_yolo           input  (the YOLO-format CarDD you already made)
    ../cardd_parts_yolo     output (new dataset, data.yaml, assignments.csv, review/)
"""
import argparse
import csv
import shutil
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SRC = ROOT.parent / "cardd_yolo"
DEFAULT_OUT = ROOT.parent / "cardd_parts_yolo"
PARTS_WEIGHTS = ROOT / "ml" / "models" / "parts_best.pt"

DAMAGE = ["dent", "scratch", "crack", "glass shatter", "lamp broken", "tire flat"]  # CarDD class order
IMPLIED = {3: "glass_shatter", 4: "lamp_broken", 5: "tire_flat"}                  # part implied by damage
SPLITS = ["train", "val", "test"]

PART_CONF_MIN = 0.15   # parts weaker than this are ignored
ACCEPT = 0.40          # a part at or above this is accepted automatically
MIN_OVERLAP = 0.10     # fallback when the damage centre is outside every part box
MIN_COUNT = 20         # a combined class needs at least this many boxes in train


def read_labels(path):
    boxes = []
    if path.exists():
        for line in path.read_text().splitlines():
            if line.strip():
                c, cx, cy, w, h = line.split()[:5]
                boxes.append((int(c), float(cx), float(cy), float(w), float(h)))
    return boxes


def find_part(box, parts):
    """box: (x1, y1, x2, y2) of a damage box. parts: list of (label, conf, (x1, y1, x2, y2)).
    Returns (label, conf), or (None, 0.0) when no part fits."""
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    inside = [p for p in parts if p[2][0] <= cx <= p[2][2] and p[2][1] <= cy <= p[2][3]]
    if inside:
        best = max(inside, key=lambda p: p[1])
        return best[0], best[1]
    area = max(1e-9, (box[2] - box[0]) * (box[3] - box[1]))
    best, best_ratio = None, 0.0
    for p in parts:
        ix = max(0.0, min(box[2], p[2][2]) - max(box[0], p[2][0]))
        iy = max(0.0, min(box[3], p[2][3]) - max(box[1], p[2][1]))
        ratio = ix * iy / area
        if ratio > best_ratio:
            best, best_ratio = p, ratio
    if best is not None and best_ratio >= MIN_OVERLAP:
        return best[0], best[1]
    return None, 0.0


def predict_parts(model, images, chunk=8):
    """Run the parts model on every photo, a few at a time. Returns {file name: (width, height, parts)}."""
    found = {}
    for start in range(0, len(images), chunk):
        batch = [str(p) for p in images[start:start + chunk]]
        results = model.predict(source=batch, conf=PART_CONF_MIN, iou=0.5,
                                agnostic_nms=True, batch=chunk, verbose=False)
        for r in results:
            h, w = r.orig_shape
            parts = [(r.names[int(b.cls)], float(b.conf), tuple(float(v) for v in b.xyxy[0].tolist()))
                     for b in r.boxes]
            found[Path(r.path).name] = (w, h, parts)
        done = min(start + chunk, len(images))
        if done % 200 < chunk:
            print(f"  {done}/{len(images)} photos")
    return found

def load_corrections(path):
    corrections = {}
    if path.exists():
        with open(path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                part = (row.get("part") or "").strip()
                if part:
                    corrections[(row["image"].strip(), int(row["box_index"]))] = part
    return corrections


def assign(box_index, damage_idx, box_px, parts, image_name, corrections):
    """Returns (part, part_conf, status, combined_label)."""
    if damage_idx in IMPLIED:
        return "", None, "implied", IMPLIED[damage_idx]
    key = (image_name, box_index)
    if key in corrections:
        part = corrections[key]
        return part, None, "corrected", f"{part.lower()}_{DAMAGE[damage_idx]}"
    part, conf = find_part(box_px, parts)
    if part is None:
        return "", None, "no_part", ""
    status = "auto" if conf >= ACCEPT else "uncertain"
    combined = f"{part.lower()}_{DAMAGE[damage_idx]}" if status == "auto" else ""
    return part, conf, status, combined


def draw_review(src, out, split, rows):
    """Draw photos of one split. For train only the photos with an uncertain or missing part;
    for val and test every photo, so wrong automatic parts can be caught too."""
    if split == "train":
        need = sorted({r["image"] for r in rows
                       if r["split"] == split and r["status"] in ("uncertain", "no_part")})
    else:
        need = sorted({r["image"] for r in rows if r["split"] == split})
    folder = out / "review" / split
    folder.mkdir(parents=True, exist_ok=True)
    colours = {"implied": "grey", "auto": "lime", "corrected": "cyan",
               "uncertain": "orange", "no_part": "red"}
    for name in need:
        img = Image.open(src / "images" / split / name).convert("RGB")
        W, H = img.size
        draw = ImageDraw.Draw(img)
        for r in (x for x in rows if x["split"] == split and x["image"] == name):
            cx, cy, w, h = (float(r[k]) for k in ("cx", "cy", "w", "h"))
            x1, y1, x2, y2 = (cx - w / 2) * W, (cy - h / 2) * H, (cx + w / 2) * W, (cy + h / 2) * H
            colour = colours[r["status"]]
            draw.rectangle([x1, y1, x2, y2], outline=colour, width=4)
            conf = "" if r["part_conf"] == "" else f' {float(r["part_conf"]):.2f}'
            draw.text((x1 + 5, y1 + 5), f'#{r["box_index"]} {r["damage"]} / {r["part"] or "?"}{conf}',
                      fill=colour)
        img.save(folder / name)
    print(f"Drew {len(need)} photos in {folder}")


def build(src, out, model, review=None):
    out.mkdir(parents=True, exist_ok=True)
    corrections = load_corrections(out / "corrections.csv")
    rows, per_image = [], {}

    for split in SPLITS:
        images = sorted(p for p in (src / "images" / split).iterdir()
                        if p.suffix.lower() in {".jpg", ".jpeg", ".png"})
        print(f"{split}: running the parts model on {len(images)} photos")
        found = predict_parts(model, images)
        for p in images:
            w, h, parts = found[p.name]
            labels = read_labels(src / "labels" / split / (p.stem + ".txt"))
            per_image[(split, p.name)] = []
            for i, (c, cx, cy, bw, bh) in enumerate(labels):
                box_px = ((cx - bw / 2) * w, (cy - bh / 2) * h, (cx + bw / 2) * w, (cy + bh / 2) * h)
                part, conf, status, combined = assign(i, c, box_px, parts, p.name, corrections)
                row = {"split": split, "image": p.name, "box_index": i, "damage": DAMAGE[c],
                       "part": part, "part_conf": "" if conf is None else round(conf, 3),
                       "status": status, "combined": combined,
                       "cx": cx, "cy": cy, "w": bw, "h": bh, "included": "", "reason": ""}
                rows.append(row)
                per_image[(split, p.name)].append(row)

    # Classes: combined labels with enough resolved boxes in train
    resolved = ("implied", "auto", "corrected")
    train_counts = Counter(r["combined"] for r in rows if r["split"] == "train" and r["status"] in resolved)
    classes = sorted(k for k, v in train_counts.items() if v >= MIN_COUNT)
    index = {name: i for i, name in enumerate(classes)}

    # An image is used only if every box in it is resolved and its class is kept
    kept = Counter()
    for (split, name), boxes in per_image.items():
        reason = ""
        if any(b["status"] not in resolved for b in boxes):
            reason = "part uncertain or missing"
        elif any(b["combined"] not in index for b in boxes):
            reason = "rare combination"
        for b in boxes:
            b["included"] = "n" if reason else "y"
            b["reason"] = reason
        if not reason:
            kept[split] += 1

    # Write the new dataset
    for folder in ("images", "labels"):
        shutil.rmtree(out / folder, ignore_errors=True)
    for (split, name), boxes in per_image.items():
        if boxes and boxes[0]["included"] == "n":
            continue
        (out / "images" / split).mkdir(parents=True, exist_ok=True)
        (out / "labels" / split).mkdir(parents=True, exist_ok=True)
        shutil.copy(src / "images" / split / name, out / "images" / split / name)
        lines = [f'{index[b["combined"]]} {b["cx"]:.6f} {b["cy"]:.6f} {b["w"]:.6f} {b["h"]:.6f}'
                 for b in boxes]
        (out / "labels" / split / (Path(name).stem + ".txt")).write_text("\n".join(lines))

    (out / "data.yaml").write_text(
        f"path: {out.as_posix()}\ntrain: images/train\nval: images/val\ntest: images/test\nnames:\n"
        + "\n".join(f"  {i}: {n}" for i, n in enumerate(classes)) + "\n")

    fields = ["split", "image", "box_index", "damage", "part", "part_conf", "status", "combined",
              "included", "reason", "cx", "cy", "w", "h"]
    with open(out / "assignments.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)

    # Audit
    print("\n=== Audit ===")
    for split in SPLITS:
        total = sum(1 for (s, _n) in per_image if s == split)
        statuses = Counter(r["status"] for r in rows if r["split"] == split)
        print(f"{split}: {kept[split]}/{total} photos kept | boxes: " +
              ", ".join(f"{k} {v}" for k, v in sorted(statuses.items())))
    print(f"\nCombined classes kept (at least {MIN_COUNT} boxes in train): {len(classes)}")
    for name in sorted(train_counts, key=train_counts.get, reverse=True):
        mark = "" if name in index else "   <- too rare, dropped"
        print(f"  {name:24s} {train_counts[name]:5d}{mark}")
    print(f"\nDataset written to {out}")
    print(f"Fix uncertain parts in {out / 'corrections.csv'} (image,box_index,part) and run again.")

    if review:
        draw_review(src, out, review, rows)
    return classes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", type=Path, default=DEFAULT_SRC)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--review", choices=SPLITS, help="draw photos of this split to check by eye (val and test: all photos)")
    args = ap.parse_args()

    from ultralytics import YOLO  # imported here so the file loads without it
    if not PARTS_WEIGHTS.exists():
        raise SystemExit(f"Parts model not found: {PARTS_WEIGHTS}")
    build(args.src, args.out, YOLO(str(PARTS_WEIGHTS)), args.review)


if __name__ == "__main__":
    main()
