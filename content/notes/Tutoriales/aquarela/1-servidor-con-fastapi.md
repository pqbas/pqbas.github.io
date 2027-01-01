---
title: 1. Pasar el servidor de Aquarela a FastAPI
tags:
  - backend
  - api
  - python
  - fastapi
  - uv
  - tutorial
---

La presente nota cambia el núcleo de
[Aquarela](https://github.com/aquarelahq/aquarela) de Rust a Python. El
servidor con axum de [[Tutoriales/rust/1-servidor-con-axum|la serie de Rust]]
se reescribe con FastAPI, con la misma ruta `GET /api/health`, su prueba y el
job de CI. Además, el servidor pasa a ser el paquete `aquarela` de PyPI, así
que instalarlo y correrlo queda en un solo comando: `uvx aquarela`.

La rama, los commits y el pull request siguen
[[Tutoriales/rust/0-flujo-de-trabajo|el flujo de trabajo]], que no cambia con el
lenguaje.

El contenido se distribuye entonces de la siguiente manera.

1. [Equivalencias entre Rust y Python](#1-equivalencias-entre-rust-y-python)
2. [Setup del proyecto](#2-setup-del-proyecto)
3. [Creación del servidor con FastAPI](#3-creación-del-servidor-con-fastapi)
4. [Prueba automática de la ruta](#4-prueba-automática-de-la-ruta)
5. [CI, release y documentación](#5-ci-release-y-documentación)
6. [Pull request](#6-pull-request)
7. [Preguntas de entrevista](#7-preguntas-de-entrevista)

## 1. Equivalencias entre Rust y Python

Cada pieza del servidor en Rust tiene su par en Python. La API queda igual, así
que si algún día el núcleo vuelve a Rust, la traducción es endpoint por
endpoint contra las mismas pruebas.

| Rust                                 | Python                       |
| ------------------------------------ | ---------------------------- |
| `cargo`                              | `uv`                         |
| `Cargo.toml`                         | `pyproject.toml`             |
| `axum`                               | `fastapi`                    |
| `tokio` y `axum::serve`              | `uvicorn`                    |
| `.route("/api/health", get(health))` | `@app.get("/api/health")`    |
| `cargo test` y `oneshot`             | `pytest` y `TestClient`      |
| `cargo fmt` y `cargo clippy`         | `ruff format` y `ruff check` |
| binario único                        | `uvx aquarela`               |

El cambio de distribución es el más importante. En Rust el usuario descargaba
un binario. En Python instala el paquete desde PyPI, y `uvx` lo baja y lo
ejecuta en un solo paso. Los usuarios de Aquarela entrenan modelos, así que ya
tienen Python.

## 2. Setup del proyecto

Ahora va a preparar el proyecto, para ello va a necesitar

1. Abrir el issue del cambio
2. Crear una rama para el issue
3. Quitar el núcleo en Rust y el paquete vacío de PyPI
4. Crear el paquete `aquarela` con uv

#### 2.1. Abrir el issue del cambio

El flujo pide un issue antes de cada cambio. Desde la raíz de `aquarela`:

```bash
gh issue create \
  --title "refactor(core): rewrite the server in Python" \
  --body "Rewrite the core with FastAPI so v0.1 ships faster. The API in docs/api.md stays the same. The core becomes the aquarela package on PyPI, so it runs with uvx aquarela."
```

```text
https://github.com/aquarelahq/aquarela/issues/12
```

Anote el número que le devuelve, porque lo usará en el pull request. Aquí se
asume `#12`.

El issue #4 menciona `sqlx`. Cámbielo para que hable de Alembic:

```bash
gh issue edit 4 --body "Add the tables from [docs/data-model.md](https://github.com/aquarelahq/aquarela/blob/main/docs/data-model.md) as Alembic migrations that run when the server starts.

Done when a fresh start creates the database with every table and index."
```

#### 2.2. Crear una rama para el issue

```bash
git switch main && git pull
git switch -c refactor/core-python
```

#### 2.3. Quitar el núcleo en Rust y el paquete vacío de PyPI

`core/` tenía el servidor en Rust, y `python/` era solo un paquete vacío que
reservaba el nombre `aquarela` en PyPI. El nuevo `core/` ocupa el lugar de los
dos.

```bash
git rm -r -q core python
rm -rf core python
```

`git rm` quita los archivos del repositorio, y `rm -rf` borra lo que git no
seguía, como `core/target/` y `python/dist/`. Las carpetas `npm/` y `rust/` se quedan:
siguen reservando el nombre en npm y crates.io.

#### 2.4. Crear el paquete `aquarela` con uv

```bash
uv init --package --name aquarela --python 3.13 core
cd core
uv add fastapi uvicorn
uv add --dev pytest ruff httpx2
rm .gitignore
```

- `--package` : crea un paquete instalable con `src/aquarela/`, que es lo que
  se publica en PyPI
- `fastapi` y `uvicorn` : la app y el servidor que la sirve
- `pytest`, `ruff` y `httpx2` : solo para desarrollo. `httpx2` es lo que
  necesita `TestClient` para mandar las requests
- `rm .gitignore` : el `.gitignore` de la raíz ya ignora `.venv/`, `dist/` y
  `__pycache__/`

Reemplace el contenido de `core/pyproject.toml`. Se copian la descripción, la
licencia y la versión del paquete vacío, y el comando `aquarela` apunta a la
función que arranca el servidor.

```toml
# core/pyproject.toml
[project]
name = "aquarela"
version = "0.0.2"
description = "Open source data labeling tool. Paint, draw and label freely."
readme = "README.md"
license = "MIT"
authors = [{ name = "Percy Cubas" }]
requires-python = ">=3.10"
dependencies = [
    "fastapi>=0.162.0",
    "uvicorn>=0.54.0",
]

[project.scripts]
aquarela = "aquarela.app:main"

[project.urls]
Homepage = "https://github.com/aquarelahq/aquarela"

[build-system]
requires = ["uv_build>=0.13.1,<0.14.0"]
build-backend = "uv_build"

[dependency-groups]
dev = [
    "httpx2>=2.14.0",
    "pytest>=9.1.1",
    "ruff>=0.17.2",
]
```

`requires-python = ">=3.10"` deja instalar Aquarela con versiones de Python
más viejas que la suya. `--python 3.13` solo fija la versión con la que usted
desarrolla.

Las versiones de `fastapi`, `uvicorn` y las demás son las que instaló
`uv add`. Si a usted le salieron otras, deje las suyas.

La estructura queda así.

```text
core/
├── pyproject.toml
├── uv.lock
├── .python-version
├── README.md
├── src/
│   └── aquarela/
│       ├── __init__.py
│       └── app.py          # la app, en la sección 3
└── tests/
    └── test_health.py      # la prueba, en la sección 4
```

## 3. Creación del servidor con FastAPI

Ahora va a crear el servidor, para ello va a necesitar

1. Escribir la app en `app.py`
2. Ejecutar el servidor y consultarlo con `curl`

#### 3.1. Escribir la app en `app.py`

Deje vacío `core/src/aquarela/__init__.py`. uv le pone una función de
ejemplo que ya no se usa.

```python
# core/src/aquarela/__init__.py
```

Cree `core/src/aquarela/app.py`.

```python
# core/src/aquarela/app.py
import uvicorn
from fastapi import FastAPI
from fastapi.responses import PlainTextResponse

app = FastAPI(title="Aquarela")


# PlainTextResponse responde "ok" tal cual, sin las comillas de JSON
@app.get("/api/health", response_class=PlainTextResponse)
def health() -> str:
    return "ok"


# El comando `aquarela` llama a esta función (ver [project.scripts])
def main() -> None:
    uvicorn.run(app, host="127.0.0.1", port=8080)
```

Sin `PlainTextResponse`, FastAPI respondería `"ok"` con comillas, como JSON.
`docs/api.md` dice que la ruta responde `ok`, igual que el servidor en Rust.

`main()` arranca uvicorn desde el código. Por eso el usuario escribe
`aquarela` y no `uvicorn aquarela.app:app`.

#### 3.2. Ejecutar el servidor y consultarlo con `curl`

Desde `core/` ejecute el servidor.

```bash
uv run aquarela
```

```text
INFO:     Started server process [13103]
INFO:     Waiting for application startup.
INFO:     Application startup complete.
INFO:     Uvicorn running on http://127.0.0.1:8080 (Press CTRL+C to quit)
```

En otra terminal consulte la ruta.

```bash
curl -i http://127.0.0.1:8080/api/health
```

```text
HTTP/1.1 200 OK
server: uvicorn
content-length: 2
content-type: text/plain; charset=utf-8

ok
```

La respuesta es la misma que daba el servidor en Rust, salvo el header
`server: uvicorn`.

Para ver lo que hará un usuario, detenga el servidor con `Ctrl+C`, construya
el paquete y ejecútelo con `uvx`.

```bash
uv build
uvx --from ./dist/aquarela-0.0.2-py3-none-any.whl aquarela
```

`uv build` crea en `dist/` el mismo archivo que se sube a PyPI. Cuando esté
publicado, el usuario solo escribirá `uvx aquarela`.

## 4. Prueba automática de la ruta

`TestClient` cumple el papel de `oneshot` en axum: manda la request a la app
sin abrir un puerto.

Cree `core/tests/test_health.py`.

```python
# core/tests/test_health.py
from fastapi.testclient import TestClient

from aquarela.app import app

client = TestClient(app)


def test_health_responde_ok():
    # TestClient manda la request a la app sin abrir un puerto
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.text == "ok"
```

Desde `core/` ejecute las pruebas.

```bash
uv run pytest
```

```text
tests/test_health.py .                                              [100%]

1 passed in 0.11s
```

Para ver la prueba fallar, cambie `"ok"` por `"okk"` en `app.py` y vuelva a
ejecutar `uv run pytest`. Luego déjelo como estaba.

## 5. CI, release y documentación

Ahora va a ajustar todo lo que hablaba de Rust, para ello va a necesitar

1. Correr las tres revisiones en local
2. Cambiar el job `core` del CI
3. Publicar en PyPI desde `core/`
4. Actualizar la documentación

#### 5.1. Correr las tres revisiones en local

Desde `core/`:

```bash
uv run ruff format --check .
uv run ruff check .
uv run pytest
```

- `ruff format --check` : falla si el código no tiene el formato estándar, y
  `ruff format .` lo arregla
- `ruff check` : el linter, como `clippy`
- `pytest` : corre las pruebas

#### 5.2. Cambiar el job `core` del CI

Reemplace el contenido de `.github/workflows/ci.yml`.

```yaml
# .github/workflows/ci.yml
# Checks every pull request and every push to main.
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  web:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: web
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: web/package-lock.json
      - run: npm ci
      - run: npm run build

  core:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: core
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10.3.2
      - run: uv sync --locked
      - run: uv run ruff format --check .
      - run: uv run ruff check .
      - run: uv run pytest
```

`uv sync --locked` instala exactamente lo que dice `uv.lock`, y falla si el
lock no coincide con `pyproject.toml`. Es el `npm ci` de Python.

El job se sigue llamando `core`, así que la protección de `main` no cambia.

#### 5.3. Publicar en PyPI desde `core/`

En `.github/workflows/release.yml`, el job `pypi` construía el paquete vacío de
`python/`. Cambie las dos rutas para que use `core/`.

```yaml
      - run: uv build
        working-directory: core
      - uses: pypa/gh-action-pypi-publish@release/v1
        with:
          packages-dir: core/dist
```

#### 5.4. Actualizar la documentación

Los cambios son de texto, en inglés como el resto del repositorio.

**`DESIGN.md`.** Reemplace el título y el inicio de la sección del núcleo:

```markdown
### Core (Python)

One program that holds everything. It ships as a Docker image and as the
`aquarela` package on PyPI, so it runs with `uvx aquarela`.

- **HTTP and WebSocket server** with FastAPI. Serves the API, the live sync
  channel and the web app itself (bundled in the package).
```

En la misma sección cambie `` by `yrs`, the official Rust port `` por
`` by `pycrdt`, the Python bindings of the official Rust port ``. En la
sección del web app reemplace el punto de la lógica compartida:

```markdown
- Shared logic (geometry, format conversion) is written in TypeScript for the
  browser and in Python for the server, and both are tested against the same
  fixtures.
```

Y en el resto del archivo:

- `Without Docker, download the binary for your system and run aquarela.` →
  ``Without Docker, run `uvx aquarela`.``
- `- Docker image and single binary.` → `` - Docker image and `uvx aquarela`. ``
- `Rust core skeleton` → `Python core skeleton`
- `core/        Rust workspace (server, sync, storage, export)` →
  `core/        Python package (server, sync, storage, export)`

**`CONTRIBUTING.md`.** Reemplace la sección `### Core (Rust)`:

````markdown
### Core (Python)

```bash
cd core
uv run aquarela  # http://127.0.0.1:8080/api/health
uv run pytest
```

Before opening a pull request, run the same checks as CI:

```bash
uv run ruff format --check .
uv run ruff check .
uv run pytest
```
````

En **Code style** cambie el punto de Rust por
`` - **Python.** Format and lint with `ruff`, and type hints on every function. ``
En **Releases** cambie `python/pyproject.toml` por `core/pyproject.toml`.

**`ROADMAP.md`.** Cambie `Rust server skeleton and CI` por
`Server skeleton and CI`, y `Docker image and single binary` por
`` Docker image and `uvx aquarela` ``.

**`CHANGELOG.md`.** Todavía no hay release con el servidor, así que se corrige
la línea de `[Unreleased]` en vez de agregar otra:

```markdown
- Server skeleton in Python (FastAPI) with a health endpoint, checked in CI.
  It is the `aquarela` package on PyPI.
```

`docs/api.md` y `docs/data-model.md` no cambian: la API y las tablas son las
mismas.

## 6. Pull request

Siga los pasos 3 a 6 del
[[Tutoriales/rust/0-flujo-de-trabajo|flujo de trabajo]] con estos datos.

- **Commit y título del PR.** `refactor(core): rewrite the server in Python`
- **Cuerpo del PR.** `Fixes #12`, con el número de su issue

`uv.lock` no cuenta para el límite de 400 líneas, igual que `Cargo.lock`. Las
líneas borradas de Rust sí cuentan, pero son pocas.

Después del merge, el issue #4 sigue con Alembic en
[[Tutoriales/aquarela/2-esquema-sqlite|el tutorial siguiente]].

## 7. Preguntas de entrevista

- **¿Qué papel cumple uvicorn en una app FastAPI?**\
  Es el servidor ASGI: abre el puerto, recibe las requests HTTP y se las pasa a
  la app. FastAPI solo define las rutas.
- **¿Qué es ASGI?**\
  El estándar con el que un servidor como uvicorn habla con una app async como
  FastAPI. Por eso se puede cambiar uno sin tocar el otro.
- **¿Qué hace `[project.scripts]` en `pyproject.toml`?**\
  Crea un comando de terminal que llama a una función de Python al instalar el
  paquete. Aquí `aquarela` llama a `aquarela.app:main`.
- **¿Qué diferencia hay entre `uv run`, `uvx` y `uv tool install`?**\
  `uv run` ejecuta dentro del proyecto. `uvx` baja un paquete a un entorno
  temporal y lo ejecuta. `uv tool install` lo deja instalado.
- **¿Por qué `uv sync --locked` en CI?**\
  Para instalar exactamente lo que dice `uv.lock` y fallar si alguien cambió
  `pyproject.toml` sin actualizar el lock.
- **¿Cómo se prueba una app FastAPI sin abrir un puerto?**\
  Con `TestClient`, que llama a la app directamente en memoria.
- **¿Cuándo tiene sentido reescribir un servicio en Rust?**\
  Cuando una parte medida es el cuello de botella y Python no alcanza. Se
  reescribe esa pieza, con las mismas pruebas, no todo el servicio.
