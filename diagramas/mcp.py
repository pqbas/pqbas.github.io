"""Genera content/Tutoriales/agente-soporte/mcp.{excalidraw,svg,png}, el agente usando herramientas de un servidor MCP por HTTP."""
from lg_draw import BLUE, GRAY, GREEN, ORANGE, YELLOW, arrow, save, shape, text

W, H = 1380, 470
Y = 200
PURPLE = "#d0bfff"

text(0, 10, "MCP: las herramientas viven en otro proceso y se usan por HTTP", 26, W, "center", bold=True)

# Proceso del agente
shape("rectangle", 20, 60, 760, 390, "", "#f8f9fa", style="dashed")
text(40, 72, "agente_mcp.py (terminal 2)", 17, 400, bold=True)
shape("rectangle", 50, Y - 40, 220, 80, 'graph.ainvoke(\n {"messages": [Human]})', BLUE, 14, code=True)
shape("rectangle", 330, Y - 45, 180, 90, "agent", GREEN, 24)
shape("rectangle", 330, Y + 130, 180, 90, "tools\n(ToolNode)", ORANGE, 20)
shape("rectangle", 620, Y - 40, 130, 80, "respuesta", BLUE, 18)
arrow(270, Y, 326, Y)
arrow(510, Y, 616, Y)
arrow(380, Y + 45, 380, Y + 126)
arrow(460, Y + 130, 460, Y + 49)
text(510, Y + 8, "sin tool_calls", 13, 110, "center", color=GRAY)
text(230, Y + 70, "tool_calls", 14, 140, "center", color=GRAY)
shape("rectangle", 50, Y + 140, 220, 70, "MultiServerMCPClient", YELLOW, 15, code=True)
arrow(270, Y + 175, 326, Y + 175, style="dashed", color=GRAY)
text(40, Y + 220, "carga las herramientas del servidor", 13, 260, "center", color=GRAY)

# Servidor MCP
shape("rectangle", 960, 60, 400, 390, "", "#f3f0ff", style="dashed")
text(980, 72, "servidor.py (terminal 1)", 17, 400, bold=True)
shape("rectangle", 1000, Y - 40, 320, 80, "get_order_status\nget_return_policy", "#ffffff", 17, code=True)
shape("rectangle", 1000, Y + 130, 320, 90, 'FastMCP("tienda")\nlocalhost:8000/mcp', PURPLE, 17)
arrow(1160, Y + 130, 1160, Y + 44)
text(1170, Y + 75, "ejecuta", 14, 80, color=GRAY)

# HTTP entre los dos procesos
arrow(510, Y + 155, 996, Y + 155, color="#1971c2")
arrow(1000, Y + 195, 514, Y + 195, color="#1971c2")
text(780, Y + 105, "POST /mcp\n(CallTool)", 14, 180, "center", code=True, color="#1971c2")
text(780, Y + 203, "resultado", 15, 180, "center", color="#1971c2")

save("mcp", W, H)
