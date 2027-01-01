"""Genera content/Tutoriales/agente-soporte/rag.{excalidraw,svg,png}, indexación y consulta del agente con RAG."""
from lg_draw import BLUE, GRAY, GREEN, ORANGE, YELLOW, arrow, save, shape, text

W, H = 1080, 540
PURPLE = "#d0bfff"

text(0, 10, "RAG: el agente busca en los documentos de la tienda", 26, W, "center", bold=True)

# 1. Indexación
text(20, 58, "1. Indexación, una vez al iniciar", 17, 400, bold=True)
shape("rectangle", 20, 95, 230, 80, "DOCUMENTS\n6 textos de la tienda", BLUE, 17)
shape("rectangle", 380, 95, 260, 80, "embeddings\n(modelo local)", PURPLE, 18)
shape("rectangle", 760, 95, 280, 80, "vector_store\ntexto + vector", YELLOW, 18)
arrow(250, 135, 376, 135)
arrow(640, 135, 756, 135)
text(640, 145, "add_texts", 14, 116, "center", color=GRAY, code=True)

# 2. Consulta
Y = 340
text(20, 248, "2. Consulta, en cada pregunta", 17, 400, bold=True)
shape("rectangle", 20, Y - 40, 230, 80, 'graph.invoke(\n {"messages": [Human]})', BLUE, 14, code=True)
shape("ellipse", 300, Y - 28, 100, 56, "START", "#e9ecef", 17)
shape("rectangle", 450, Y - 45, 180, 90, "agent", GREEN, 24)
shape("rectangle", 760, Y - 45, 280, 90, "tools\nsearch_store_docs", ORANGE, 18)
arrow(250, Y, 296, Y)
arrow(400, Y, 446, Y)
arrow(630, Y - 15, 756, Y - 15)
arrow(760, Y + 15, 634, Y + 15)
text(633, Y - 42, "tool_calls", 14, 124, "center", color=GRAY)
text(633, Y + 22, "documentos", 14, 124, "center", color=GRAY)

# tools ⇄ vector_store
arrow(860, Y - 45, 860, 179)
arrow(940, 175, 940, Y - 49)
text(675, 215, "similarity_search(\n  query, k=2)", 14, 180, code=True)
text(955, 215, "2 documentos\nmás cercanos", 14, 120, color=GRAY)

# Salida
shape("ellipse", 485, Y + 110, 110, 56, "END", "#e9ecef", 17)
shape("rectangle", 660, Y + 100, 380, 76, "respuesta basada en los documentos", BLUE, 17)
arrow(540, Y + 45, 540, Y + 106)
arrow(595, Y + 138, 656, Y + 138)
text(400, Y + 62, "sin tool_calls", 14, 130, color=GRAY)

save("rag", W, H)
