"""Genera content/notes/Tutoriales/despliegue-aws/terraform-lambda.{excalidraw,svg,png}, el flujo de pasos que ejecuta terraform apply con el main.tf de Lambda."""
from pathlib import Path

import lg_draw
from lg_draw import BLUE, GRAY, GREEN, ORANGE, PANEL, PURPLE, YELLOW, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1180, 800
BW, BH, GAP = 460, 72, 32
X1, X2 = 60, 660
START_Y = 150


def step(x, y, title, color):
    shape("rectangle", x, y, BW, BH, "", color)
    text(x, y + BH / 2 - len(title.split("\n")) * 10, title, 16, BW, "center", bold=True)


text(0, 10, "Lo que hace terraform apply, paso a paso", 26, W, "center", bold=True)

shape("ellipse", X1 + 130, 60, 200, 60, "terraform apply", PANEL, 16, code=True)
arrow(X1 + BW / 2, 120, X1 + BW / 2, START_Y - 4)

left = [
    ("1. Crea el rol para la función", PURPLE),
    ("2. Le da a ese rol permiso de\nenviar sus print a CloudWatch", PURPLE),
    ("3. Crea el grupo en CloudWatch\ndonde se registran los print", ORANGE),
    ("4. Crea la función en AWS Lambda\ncon el código comprimido y el rol", GREEN),
    ("5. Crea la API pública de la tienda\nen API Gateway", YELLOW),
]
right = [
    ("6. Conecta API Gateway con Lambda", YELLOW),
    ("7. Crea la ruta GET /orders/{order_id}", YELLOW),
    ("8. Publica la API en una URL (stage)", YELLOW),
    ("9. Da permiso a API Gateway\npara ejecutar la función", YELLOW),
    ("10. Imprime la URL de la API", BLUE),
]

for i, (t, c) in enumerate(left):
    y = START_Y + i * (BH + GAP)
    step(X1, y, t, c)
    if i < len(left) - 1:
        arrow(X1 + BW / 2, y + BH, X1 + BW / 2, y + BH + GAP - 4)

# Del paso 5 sube al paso 6
y5 = START_Y + 4 * (BH + GAP)
arrow(X1 + BW, y5 + BH / 2, X1 + BW + 40, y5 + BH / 2, head=False)
arrow(X1 + BW + 40, y5 + BH / 2, X1 + BW + 40, START_Y + BH / 2, head=False)
arrow(X1 + BW + 40, START_Y + BH / 2, X2 - 4, START_Y + BH / 2)

for i, (t, c) in enumerate(right):
    y = START_Y + i * (BH + GAP)
    step(X2, y, t, c)
    if i < len(right) - 1:
        arrow(X2 + BW / 2, y + BH, X2 + BW / 2, y + BH + GAP - 4)

y9 = START_Y + 4 * (BH + GAP)
arrow(X2 + BW / 2, y9 + BH, X2 + BW / 2, y9 + BH + GAP - 4)
shape("ellipse", X2 + 110, y9 + BH + GAP, 240, 60, "Apply complete!", PANEL, 16, code=True)

text(0, H - 40, "Los pasos que no dependen entre sí (1 y 3, por ejemplo) Terraform los hace en paralelo.", 15, W, "center", color=GRAY)

save("terraform-lambda", W, H)
