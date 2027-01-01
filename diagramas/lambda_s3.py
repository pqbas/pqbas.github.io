"""Genera content/notes/Tutoriales/despliegue-aws/lambda-s3.{excalidraw,svg,png}, la función Lambda guardando fotos en un bucket S3."""
from pathlib import Path

import lg_draw
from lg_draw import GRAY, PANEL, arrow, save, shape, text

lg_draw.OUT = Path(__file__).resolve().parent.parent / "content" / "notes" / "Tutoriales" / "despliegue-aws"

W, H = 1300, 520

text(0, 10, "La función guarda la foto en S3 con el permiso de su rol", 26, W, "center", bold=True)

shape("rectangle", 30, 150, 190, 90, "curl\n--data-binary", PANEL, 17, code=True)

shape("rectangle", 300, 60, 980, 440, "", PANEL, style="dashed")
text(320, 72, "AWS (us-east-1)", 17, 300, bold=True)
shape("rectangle", 340, 140, 290, 110, "API Gateway\nPOST /orders/{order_id}/photo", PANEL, 14, code=True)
shape("rectangle", 740, 130, 230, 130, "lambda_handler\n(event, context)", PANEL, 17, code=True)
shape("rectangle", 1060, 110, 190, 80, "CloudWatch\nLogs", PANEL, 17)
shape("rectangle", 1060, 220, 190, 90, "Bucket S3\nphotos/A100.jpg", PANEL, 15, code=True)
shape("rectangle", 700, 370, 310, 90, "Rol IAM\nescribir logs\ns3:PutObject en el bucket", PANEL, 14, style="dashed")

arrow(220, 180, 336, 180)
text(222, 150, "imagen", 13, 110, "center", color=GRAY)
arrow(340, 215, 224, 215)
text(222, 222, '{"key": ...}', 11, 110, "center", code=True, color=GRAY)
arrow(630, 175, 736, 175)
text(634, 128, "event\n(body en\nbase64)", 11, 100, "center", code=True, color=GRAY)
arrow(740, 215, 634, 215)
text(636, 222, "201", 12, 96, "center", code=True, color=GRAY)
arrow(970, 160, 1056, 150)
text(975, 122, "print", 13, 80, "center", code=True, color=GRAY)
arrow(970, 225, 1056, 260)
text(965, 262, "put_object", 12, 90, "center", code=True, color=GRAY)
arrow(855, 370, 855, 264, style="dashed", color=GRAY)
text(865, 300, "permisos de la función", 13, 200, color=GRAY)

save("lambda-s3", W, H)
