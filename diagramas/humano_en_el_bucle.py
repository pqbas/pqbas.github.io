"""Genera content/Tutoriales/agente-soporte/humano-en-el-bucle.{excalidraw,svg,png}, el grafo con la pausa de interrupt."""
from lg_draw import BLUE, GRAY, GREEN, ORANGE, arrow, save, shape, text

W, H = 1380, 470
Y = 120  # línea principal
RED = "#ffc9c9"

text(0, 10, "Human in the loop: el grafo se pausa dentro de tools", 26, W, "center", bold=True)

# Línea principal, igual que el agente con herramientas
shape("rectangle", 20, Y - 40, 250, 80, 'graph.invoke(\n {"messages": [Human]})', BLUE, 15, code=True)
shape("ellipse", 330, Y - 28, 110, 56, "START", "#e9ecef", 18)
shape("rectangle", 590, Y - 45, 200, 90, "agent", GREEN, 24)
shape("ellipse", 950, Y - 28, 110, 56, "END", "#e9ecef", 18)
shape("rectangle", 1120, Y - 40, 240, 80, "resultado:\nla devolución\ncreada o rechazada", BLUE, 15)
arrow(270, Y, 326, Y)
arrow(440, Y, 586, Y)
arrow(790, Y, 946, Y)
arrow(1060, Y, 1116, Y)
text(800, Y + 10, "sin tool_calls", 15, 140, "center", color=GRAY)

# Ciclo agent ⇄ tools
shape("rectangle", 590, Y + 150, 200, 90, "tools\ncreate_return", ORANGE, 20)
arrow(640, Y + 45, 640, Y + 146)
arrow(740, Y + 150, 740, Y + 49)
text(420, Y + 80, "tiene tool_calls", 15, 210, "center", color=GRAY)

# Pausa, decisión humana y reanudación
shape("rectangle", 930, Y + 150, 230, 90, "interrupt(...)\npausa y guarda\nel estado", RED, 18)
shape("rectangle", 1220, Y + 150, 140, 90, "persona\ndel equipo", BLUE, 18)
arrow(790, Y + 175, 926, Y + 175)
arrow(930, Y + 215, 794, Y + 215)
arrow(1160, Y + 175, 1216, Y + 175)
arrow(1220, Y + 215, 1164, Y + 215)
text(830, Y + 148, "1º", 16, 60, "center", color=GRAY)
text(830, Y + 220, "2º", 16, 60, "center", color=GRAY)
text(560, Y + 260, '1º invoke: termina en la pausa y devuelve state["__interrupt__"]\n'
                   '2º invoke: Command(resume="approve") continúa la herramienta', 16, 800, "left", code=True)

save("humano-en-el-bucle", W, H)
