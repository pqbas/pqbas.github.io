"""Genera content/notes/Tutoriales/despliegue-aws/lambda-docker.{excalidraw,svg,png}, la imagen de Docker que va de la máquina local a ECR y de ECR a Lambda."""
from pathlib import Path

import lg_draw
from lg_draw import GRAY, PANEL, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1400, 520

text(0, 10, "La imagen de Docker: de la máquina local a ECR y de ECR a Lambda", 26, W, "center", bold=True)

shape("rectangle", 30, 60, 430, 440, "", PANEL, style="dashed")
text(50, 72, "Máquina local", 17, 300, bold=True)
shape("rectangle", 60, 140, 190, 90, "Dockerfile\nlambda_function.py", PANEL, 15, code=True)
shape("rectangle", 290, 140, 140, 90, "curl", PANEL, 17, code=True)
shape("rectangle", 60, 340, 190, 90, "imagen tienda\n(linux/arm64)", PANEL, 15, code=True)

shape("rectangle", 500, 60, 870, 440, "", PANEL, style="dashed")
text(520, 72, "AWS (us-east-1)", 17, 300, bold=True)
shape("rectangle", 560, 140, 240, 90, "API Gateway\n/orders/{order_id}", PANEL, 15, code=True)
shape("rectangle", 560, 340, 240, 90, "ECR\nrepositorio tienda", PANEL, 15)
shape("rectangle", 900, 235, 230, 100, "Lambda tienda\ncontenedor de\nla imagen", PANEL, 15)
shape("rectangle", 1200, 240, 140, 90, "Bucket S3", PANEL, 15)

arrow(155, 230, 155, 336)
text(165, 270, "docker build", 13, 130, code=True, color=GRAY)
arrow(250, 385, 556, 385)
text(300, 355, "docker push", 13, 200, "center", code=True, color=GRAY)
arrow(430, 185, 556, 185)
arrow(800, 185, 896, 265)
text(820, 190, "event", 12, 80, code=True, color=GRAY)
arrow(800, 385, 896, 305)
text(845, 370, "image_uri\n@sha256:...", 12, 120, code=True, color=GRAY)
arrow(1130, 285, 1196, 285)
text(1120, 258, "put_object", 11, 90, "center", code=True, color=GRAY)

save("lambda-docker", W, H)
