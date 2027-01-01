"""Genera content/Tutoriales/agente-soporte/estado-langgraph.{excalidraw,svg,png}, el estado pasando por los nodos."""
from lg_draw import BLUE, GREEN, GRAY, YELLOW, arrow, save, shape, text

W, H = 1380, 350

# Título
text(0, 10, "El estado pasa a través de los nodos", 26, W, "center", bold=True)

# Grafo: invoke → START → agent → END → resultado
Y = 250
shape("rectangle", 20, Y - 40, 250, 80, 'graph.invoke(\n {"messages": [Human]})', BLUE, 15, code=True)
shape("ellipse", 330, Y - 28, 110, 56, "START", "#e9ecef", 18)
shape("rectangle", 590, Y - 45, 200, 90, "agent", GREEN, 24)
shape("ellipse", 950, Y - 28, 110, 56, "END", "#e9ecef", 18)
shape("rectangle", 1120, Y - 40, 240, 80, 'resultado =\n{"messages": [Human, AI]}', BLUE, 15, code=True)
arrow(270, Y, 326, Y)
arrow(440, Y, 586, Y)
arrow(790, Y, 946, Y)
arrow(1060, Y, 1116, Y)

# El estado que viaja por cada flecha
shape("rectangle", 380, 70, 250, 70, 'state =\n{"messages": [Human]}', YELLOW, 15, code=True, style="dashed")
arrow(505, 140, 505, Y - 6, head=False, style="dashed", color=GRAY)
shape("rectangle", 770, 70, 290, 70, 'state =\n{"messages": [Human, AI]}', YELLOW, 15, code=True, style="dashed")
arrow(870, 140, 870, Y - 6, head=False, style="dashed", color=GRAY)

# Qué devuelve el nodo y qué hace LangGraph por detrás
text(560, Y + 60, 'devuelve solo lo nuevo:\n{"messages": [AI]}', 15, 260, "center", code=True)
text(800, Y + 20, "LangGraph lo agrega\nal final de la lista", 15, 140, "center", color=GRAY)

save("estado-langgraph", W, H)
