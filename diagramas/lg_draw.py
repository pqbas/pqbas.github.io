"""Primitivas para dibujar el mismo diagrama en .excalidraw (editable) y .svg/.png (para la nota)."""
import json, random, shutil, subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "content" / "Tutoriales" / "agente-soporte"
# Tema oscuro: fondo negro, trazos y texto blancos, cajas sin relleno
FG, BG = "#ffffff", "#000000"
BLUE = YELLOW = GREEN = ORANGE = PURPLE = PANEL = "transparent"
GRAY = "#adb5bd"
els, svg = [], []
HAND = "Segoe Print, Comic Sans MS, sans-serif"
CODE = "Menlo, Consolas, monospace"


def base(t, x, y, w, h, **k):
    e = dict(type=t, id=f"e{len(els)}", x=x, y=y, width=w, height=h, angle=0,
             strokeColor=k.get("stroke", FG), backgroundColor=k.get("bg", "transparent"),
             fillStyle="solid", strokeWidth=2, strokeStyle=k.get("style", "solid"), roughness=1,
             opacity=100, groupIds=[], roundness={"type": 3} if t == "rectangle" else None,
             seed=random.randint(1, 10**9), version=1, versionNonce=random.randint(1, 10**9),
             isDeleted=False, boundElements=[], updated=1, link=None, locked=False)
    els.append(e)
    return e


def text(x, y, s, size=18, w=None, align="left", cid=None, color=FG, code=False, bold=False):
    lines = s.split("\n")
    w = w or max(len(l) for l in lines) * size * 0.6
    e = base("text", x, y, w, len(lines) * size * 1.25, stroke=color)
    e.update(text=s, originalText=s, fontSize=size, fontFamily=3 if code else 1, textAlign=align,
             verticalAlign="middle", containerId=cid, lineHeight=1.25, autoResize=True)
    anchor = {"left": "start", "center": "middle"}[align]
    tx = x + w / 2 if align == "center" else x
    b = ' font-weight="bold"' if bold else ''
    for i, l in enumerate(lines):
        l = l.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        svg.append(f'<text x="{tx}" y="{y + size * 0.95 + i * size * 1.25}" font-size="{size}" '
                   f'font-family="{CODE if code else HAND}" text-anchor="{anchor}" fill="{color}"{b} '
                   f'xml:space="preserve">{l}</text>')
    return e


def shape(kind, x, y, w, h, label, bg, size=20, code=False, style="solid"):
    r = base(kind, x, y, w, h, bg=bg, style=style)
    dash = ' stroke-dasharray="8 6"' if style == "dashed" else ''
    if kind == "ellipse":
        svg.append(f'<ellipse cx="{x + w / 2}" cy="{y + h / 2}" rx="{w / 2}" ry="{h / 2}" fill="{bg}" stroke="{FG}" stroke-width="2"/>')
    else:
        svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{bg}" stroke="{FG}" stroke-width="2"{dash}/>')
    n = len(label.split("\n"))
    t = text(x, y + h / 2 - n * size * 1.25 / 2, label, size, w, "center", r["id"], code=code, bold=not code)
    r["boundElements"].append({"type": "text", "id": t["id"]})
    return r


def arrow(x1, y1, x2, y2, head=True, style="solid", color=FG):
    a = base("arrow" if head else "line", x1, y1, x2 - x1, y2 - y1, style=style, stroke=color)
    a.update(points=[[0, 0], [x2 - x1, y2 - y1]], startBinding=None, endBinding=None,
             startArrowhead=None, endArrowhead="arrow" if head else None, roundness={"type": 2})
    dash = ' stroke-dasharray="6 6"' if style == "dashed" else ''
    marker = ' marker-end="url(#a)"' if head else ''
    svg.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2.5"{dash}{marker}/>')



def save(name, W, H):
    """Escribe <name>.excalidraw, <name>.svg y <name>.png en OUT."""
    json.dump(dict(type="excalidraw", version=2, source="https://excalidraw.com", elements=els,
                   appState=dict(viewBackgroundColor=BG, gridSize=None), files={}),
              open(OUT / f"{name}.excalidraw", "w"), ensure_ascii=False, indent=1)

    (OUT / f"{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}">\n'
        '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">'
        f'<path d="M0,0 L10,5 L0,10 z" fill="{FG}"/></marker></defs>\n'
        f'<rect width="{W}" height="{H}" fill="{BG}"/>\n' + "\n".join(svg) + "\n</svg>\n")

    chrome = shutil.which("google-chrome") or "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    subprocess.run([chrome, "--headless", "--disable-gpu", "--hide-scrollbars", f"--screenshot={OUT / f'{name}.png'}",
                    f"--window-size={W},{H}", (OUT / f"{name}.svg").as_uri()], check=True, capture_output=True)
