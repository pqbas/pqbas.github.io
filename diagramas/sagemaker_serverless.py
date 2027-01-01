"""Genera content/notes/Tutoriales/sagemaker/sagemaker-serverless.{excalidraw,svg,png}, el modelo que va de S3 a un endpoint serverless de SageMaker."""
from pathlib import Path

import lg_draw
from lg_draw import PANEL, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "sagemaker"

W, H = 1680, 400

text(0, 10, "Del modelo al endpoint serverless", 28, W, "center", bold=True)

# Fila 1: el modelo y su configuración
shape("rectangle", 40, 80, 260, 100, "model.tar.gz", PANEL, 20, code=True)
shape("rectangle", 380, 80, 260, 100, "Bucket S3", PANEL, 20)
shape("rectangle", 720, 80, 260, 100, "Model", PANEL, 20)
shape("rectangle", 1060, 80, 400, 100, "Endpoint Config\nserverless_config", PANEL, 20, code=True)
arrow(300, 130, 376, 130)
arrow(640, 130, 716, 130)
arrow(980, 130, 1056, 130)

# Fila 2: la imagen y la invocación
shape("rectangle", 720, 260, 260, 100, "Imagen\nsagemaker-scikit-learn", PANEL, 16)
shape("rectangle", 1060, 260, 260, 100, "Endpoint", PANEL, 20)
arrow(850, 260, 850, 184)
arrow(1260, 180, 1260, 256)
shape("rectangle", 1420, 260, 220, 100, "invocar.py", PANEL, 20, code=True)
arrow(1420, 310, 1324, 310)

save("sagemaker-serverless", W, H)
