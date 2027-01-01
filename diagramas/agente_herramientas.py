"""Genera content/Tutoriales/agente-soporte/agente-herramientas.{excalidraw,svg,png}, el grafo del agente con herramientas."""
from lg_draw import BLUE, GRAY, GREEN, ORANGE, arrow, save, shape, text

W, H = 1380, 400
Y = 120  # línea principal

text(0, 10, "Agente con herramientas: el ciclo agent → tools → agent", 26, W, "center", bold=True)

# Línea principal: invoke → START → agent → END → resultado
shape("rectangle", 20, Y - 40, 250, 80, 'graph.invoke(\n {"messages": [Human]})', BLUE, 15, code=True)
shape("ellipse", 330, Y - 28, 110, 56, "START", "#e9ecef", 18)
shape("rectangle", 590, Y - 45, 200, 90, "agent", GREEN, 24)
shape("ellipse", 950, Y - 28, 110, 56, "END", "#e9ecef", 18)
shape("rectangle", 1120, Y - 40, 240, 80, 'resultado =\n{"messages": [Human,\n AI, Tool, AI]}', BLUE, 15, code=True)
arrow(270, Y, 326, Y)
arrow(440, Y, 586, Y)
arrow(790, Y, 946, Y)
arrow(1060, Y, 1116, Y)
text(800, Y + 10, "sin tool_calls", 15, 140, "center", color=GRAY)

# El ciclo con el nodo tools
shape("rectangle", 590, Y + 150, 200, 90, "tools\n(ToolNode)", ORANGE, 22)
arrow(640, Y + 45, 640, Y + 146)
arrow(740, Y + 150, 740, Y + 49)
text(420, Y + 80, "tiene tool_calls\n(tools_condition)", 15, 210, "center", color=GRAY)
text(755, Y + 80, 'devuelve {"messages": [Tool]}\ncon el resultado', 15, 260, "left", color=GRAY)
text(820, Y + 175, 'ejecuta get_order_status(order_id="A100")', 15, 400, "left", code=True)

save("agente-herramientas", W, H)
