"""Genera content/notes/Tutoriales/despliegue-aws/permisos-lambda.{excalidraw,svg,png}, las dos revisiones de permisos que cruza una petición a Lambda."""
from pathlib import Path

import lg_draw
from lg_draw import BLUE, GRAY, GREEN, ORANGE, PURPLE, YELLOW, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1400, 420
Y = 170
RED = "#ff8787"

text(0, 10, "Una petición cruza dos revisiones de permisos", 26, W, "center", bold=True)

shape("rectangle", 20, Y - 45, 150, 90, "API\nGateway", BLUE, 20)
shape("rectangle", 250, Y - 65, 260, 130, "¿Quién puede\nejecutar la función?", YELLOW, 17)
shape("rectangle", 590, Y - 45, 190, 90, "Función\ntienda", GREEN, 20)
shape("rectangle", 860, Y - 65, 260, 130, "¿Qué puede hacer\nla función?", PURPLE, 17)
shape("rectangle", 1200, Y - 45, 180, 90, "CloudWatch\nLogs", ORANGE, 18)

arrow(170, Y, 246, Y)
arrow(510, Y, 586, Y)
text(508, Y - 30, "sí", 14, 80, "center", color=GRAY)
arrow(780, Y, 856, Y)
text(780, Y - 30, "print", 13, 80, "center", code=True, color=GRAY)
arrow(1120, Y, 1196, Y)
text(1115, Y - 30, "sí", 14, 80, "center", color=GRAY)

# Lo que pasa si falta el permiso
arrow(380, Y + 65, 380, Y + 125, color=RED)
text(250, Y + 130, "si no: 500 Internal\nServer Error", 15, 260, "center", color=RED)
arrow(990, Y + 65, 990, Y + 125, color=RED)
text(860, Y + 130, "si no: los logs no llegan\n(la función responde igual)", 15, 260, "center", color=RED)

# Dónde se define cada control en Terraform
text(250, Y + 190, "aws_lambda_permission", 13, 260, "center", code=True, color=GRAY)
text(860, Y + 190, "aws_iam_role", 13, 260, "center", code=True, color=GRAY)

save("permisos-lambda", W, H)
