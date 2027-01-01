"""Genera content/notes/Tutoriales/despliegue-aws/terraform-docker.{excalidraw,svg,png}, el flujo de terraform apply con la imagen de Docker; los pasos nuevos van punteados."""
from pathlib import Path

import lg_draw
from lg_draw import GRAY, PANEL, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1180, 1100
BW, BH, GAP = 460, 72, 32
X1, X2 = 60, 660
START_Y = 150


def step(x, y, title, new):
    shape("rectangle", x, y, BW, BH, "", PANEL, style="dashed" if new else "solid")
    text(x, y + BH / 2 - len(title.split("\n")) * 10, title, 16, BW, "center", bold=True)


text(0, 10, "Lo que hace terraform apply con la imagen de Docker", 26, W, "center", bold=True)

shape("ellipse", X1 + 130, 60, 200, 60, "terraform apply", PANEL, 16, code=True)
arrow(X1 + BW / 2, 120, X1 + BW / 2, START_Y - 4)

left = [
    ("1. Crea el rol para la función", False),
    ("2. Le da a ese rol permiso de\nenviar sus print a CloudWatch", False),
    ("3. Crea el grupo en CloudWatch\ndonde se registran los print", False),
    ("4. Crea el bucket S3\ndonde se guardan las fotos", False),
    ("5. Le da al rol permiso de\nguardar fotos en el bucket", False),
    ("6. Crea el repositorio en ECR\ndonde se guarda la imagen", True),
    ("7. Construye la imagen con el\nDockerfile (docker build)", True),
    ("8. Sube la imagen al repositorio\n(docker push)", True),
]
right = [
    ("9. Crea la función en AWS Lambda\na partir de la imagen", True),
    ("10. Crea la API pública de la tienda\nen API Gateway", False),
    ("11. Conecta API Gateway con Lambda", False),
    ("12. Crea la ruta GET /orders/{order_id}", False),
    ("13. Crea la ruta\nPOST /orders/{order_id}/photo", False),
    ("14. Publica la API en una URL (stage)", False),
    ("15. Da permiso a API Gateway\npara ejecutar la función", False),
    ("16. Imprime la URL de la API\ny el nombre del bucket", False),
]

for i, (t, new) in enumerate(left):
    y = START_Y + i * (BH + GAP)
    step(X1, y, t, new)
    if i < len(left) - 1:
        arrow(X1 + BW / 2, y + BH, X1 + BW / 2, y + BH + GAP - 4)

# Del paso 8 sube al paso 9
y8 = START_Y + 7 * (BH + GAP)
arrow(X1 + BW, y8 + BH / 2, X1 + BW + 40, y8 + BH / 2, head=False)
arrow(X1 + BW + 40, y8 + BH / 2, X1 + BW + 40, START_Y + BH / 2, head=False)
arrow(X1 + BW + 40, START_Y + BH / 2, X2 - 4, START_Y + BH / 2)

for i, (t, new) in enumerate(right):
    y = START_Y + i * (BH + GAP)
    step(X2, y, t, new)
    if i < len(right) - 1:
        arrow(X2 + BW / 2, y + BH, X2 + BW / 2, y + BH + GAP - 4)

y16 = START_Y + 7 * (BH + GAP)
arrow(X2 + BW / 2, y16 + BH, X2 + BW / 2, y16 + BH + GAP - 4)
shape("ellipse", X2 + 110, y16 + BH + GAP, 240, 60, "Apply complete!", PANEL, 16, code=True)

text(0, H - 40, "Punteados: los pasos nuevos o que cambian respecto a la nota anterior.", 15, W, "center", color=GRAY)

save("terraform-docker", W, H)
