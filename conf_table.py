import numpy as np
from ultralytics import YOLO

m = YOLO(r"ml\models\cardd_best.pt")
r = m.val(data=r"..\cardd_yolo\data.yaml", split="test", device="cpu", plots=False)
px, p, rc = r.box.px, r.box.p_curve, r.box.r_curve
for t in (0.25, 0.4, 0.5, 0.6, 0.7, 0.8):
    i = int(np.argmin(np.abs(px - t)))
    print(f"confidence >= {t}: precision {p[:, i].mean():.2f}, recall {rc[:, i].mean():.2f}")