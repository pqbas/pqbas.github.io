"""Genera content/notes/Tutoriales/despliegue-aws/terraform-s3.{excalidraw,svg,png}, el flujo de terraform apply con el bucket S3; los pasos nuevos van punteados."""
from pathlib import Path

import lg_draw
from lg_draw import GRAY, PANEL, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1180, 960
BW, BH, GAP = 460, 72, 32
X1, X2 = 60, 660
START_Y = 150


def step(x, y, title, new):
    shape("rectangle", x, y, BW, BH, "", PANEL, style="dashed" if new else "solid")
    text(x, y + BH / 2 - len(title.split("\n")) * 10, title, 16, BW, "center", bold=True)


text(0, 10, "Lo que hace terraform apply con el bucket S3", 26, W, "center", bold=True)

shape("ellipse", X1 + 130, 60, 200, 60, "terraform apply", PANEL, 16, code=True)
arrow(X1 + BW / 2, 120, X1 + BW / 2, START_Y - 4)

left = [
    ("1. Crea el rol para la función", False),
    ("2. Le da a ese rol permiso de\nenviar sus print a CloudWatch", False),
    ("3. Crea el grupo en CloudWatch\ndonde se registran los print", False),
    ("4. Crea el bucket S3\ndonde se guardan las fotos", True),
    ("5. Le da al rol permiso de\nguardar fotos en el bucket", True),
    ("6. Crea la función en AWS Lambda con\nel código, el rol y el nombre del bucket", True),
    ("7. Crea la API pública de la tienda\nen API Gateway", False),
]
right = [
    ("8. Conecta API Gateway con Lambda", False),
    ("9. Crea la ruta GET /orders/{order_id}", False),
    ("10. Crea la ruta\nPOST /orders/{order_id}/photo", True),
    ("11. Publica la API en una URL (stage)", False),
    ("12. Da permiso a API Gateway\npara ejecutar la función", False),
    ("13. Imprime la URL de la API\ny el nombre del bucket", True),
]

for i, (t, new) in enumerate(left):
    y = START_Y + i * (BH + GAP)
    step(X1, y, t, new)
    if i < len(left) - 1:
        arrow(X1 + BW / 2, y + BH, X1 + BW / 2, y + BH + GAP - 4)

# Del paso 7 sube al paso 8
y7 = START_Y + 6 * (BH + GAP)
arrow(X1 + BW, y7 + BH / 2, X1 + BW + 40, y7 + BH / 2, head=False)
arrow(X1 + BW + 40, y7 + BH / 2, X1 + BW + 40, START_Y + BH / 2, head=False)
arrow(X1 + BW + 40, START_Y + BH / 2, X2 - 4, START_Y + BH / 2)

for i, (t, new) in enumerate(right):
    y = START_Y + i * (BH + GAP)
    step(X2, y, t, new)
    if i < len(right) - 1:
        arrow(X2 + BW / 2, y + BH, X2 + BW / 2, y + BH + GAP - 4)

y13 = START_Y + 5 * (BH + GAP)
arrow(X2 + BW / 2, y13 + BH, X2 + BW / 2, y13 + BH + GAP - 4)
shape("ellipse", X2 + 110, y13 + BH + GAP, 240, 60, "Apply complete!", PANEL, 16, code=True)

text(0, H - 40, "Punteados: los pasos nuevos o que cambian respecto a la nota anterior.", 15, W, "center", color=GRAY)

save("terraform-s3", W, H)
