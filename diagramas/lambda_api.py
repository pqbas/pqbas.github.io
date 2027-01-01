"""Genera content/notes/Tutoriales/despliegue-aws/lambda-api.{excalidraw,svg,png}, una función Lambda detrás de API Gateway."""
from pathlib import Path

import lg_draw
from lg_draw import BLUE, GRAY, GREEN, ORANGE, PANEL, YELLOW, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1240, 430

text(0, 10, "API Gateway recibe la petición y Lambda ejecuta la función", 26, W, "center", bold=True)

shape("rectangle", 30, 140, 180, 90, "curl /\nnavegador", BLUE, 18)

shape("rectangle", 300, 60, 920, 350, "", PANEL, style="dashed")
text(320, 72, "AWS (us-east-1)", 17, 300, bold=True)
shape("rectangle", 340, 130, 270, 110, "API Gateway\nGET /orders/{order_id}", YELLOW, 15, code=True)
shape("rectangle", 720, 120, 230, 130, "lambda_handler\n(event, context)", GREEN, 17, code=True)
shape("rectangle", 1040, 145, 150, 80, "CloudWatch\nLogs", ORANGE, 17)
shape("rectangle", 720, 310, 230, 70, "Rol IAM\ntienda-lambda-role", PANEL, 15, style="dashed")

arrow(210, 170, 336, 170)
text(212, 140, "GET /orders/A100", 11, 120, "center", code=True, color=GRAY)
arrow(340, 205, 214, 205)
text(212, 212, "JSON del pedido", 12, 120, "center", color=GRAY)
arrow(610, 165, 716, 165)
text(612, 135, "event", 14, 100, "center", code=True, color=GRAY)
arrow(720, 205, 614, 205)
text(616, 214, "statusCode,\nbody", 11, 96, "center", code=True, color=GRAY)
arrow(950, 185, 1036, 185)
text(955, 155, "print", 13, 80, "center", code=True, color=GRAY)
arrow(835, 310, 835, 254, style="dashed", color=GRAY)
text(845, 268, "permiso para escribir logs", 13, 220, color=GRAY)

save("lambda-api", W, H)
