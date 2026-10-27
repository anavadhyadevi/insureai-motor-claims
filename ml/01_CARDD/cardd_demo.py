"""InsureAI: simple demo for the CarDD damage detection model.

Run from the repo root with the venv active:
    python ml/01_CARDD/cardd_demo.py
Then open http://127.0.0.1:7860 in the browser.
"""
from pathlib import Path

import gradio as gr
from ultralytics import YOLO

# ml/01_CARDD/cardd_demo.py -> ml/models/cardd_best.pt
MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "cardd_best.pt"
model = YOLO(str(MODEL_PATH))


def detect(image, conf):
    if image is None:
        return None, [], "Upload a photo first."

    result = model.predict(image, conf=conf, imgsz=640, verbose=False)[0]

    # Ultralytics draws in BGR, Gradio expects RGB
    annotated = result.plot()[:, :, ::-1].copy()

    rows = []
    for box in result.boxes:
        w, h = box.xywhn[0][2].item(), box.xywhn[0][3].item()
        rows.append([
            result.names[int(box.cls)],
            round(float(box.conf), 2),
            f"{w * h * 100:.1f}%",  # box area as a share of the photo
        ])
    rows.sort(key=lambda r: r[1], reverse=True)

    if rows:
        summary = (
            f"{len(rows)} damage(s) found. This is an AI suggestion "
            "for human review, not a final decision."
        )
    else:
        summary = "No damage found at this threshold. Try lowering it."

    return annotated, rows, summary


demo = gr.Interface(
    fn=detect,
    inputs=[
        gr.Image(type="pil", label="Accident photo"),
        gr.Slider(0.05, 0.9, value=0.25, step=0.05, label="Confidence threshold"),
    ],
    outputs=[
        gr.Image(label="Detected damage"),
        gr.Dataframe(
            headers=["damage type", "confidence", "share of photo"],
            label="Detections",
        ),
        gr.Textbox(label="Summary"),
    ],
    title="InsureAI: car damage detection (CarDD, YOLOv8s)",
    description=(
        "Upload a photo of a damaged car. The model draws a box around each damage "
        "it finds and gives its type and confidence."
    ),
)

if __name__ == "__main__":
    demo.launch()