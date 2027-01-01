---
title: 1. Crear un servidor HTTP con axum
tags:
  - backend
  - api
  - rust
  - axum
  - tokio
  - tutorial
---

La presente nota es el primer tutorial de una serie para construir el núcleo de
[Aquarela](https://github.com/aquarelahq/aquarela) en Rust. En esta primera
parte se crea un servidor con axum que responde `GET /api/health`, una prueba
automática de esa ruta y un job de CI que revisa el código Rust.

La nota asume que usted ya conoce FastAPI, así que cada pieza se compara con su
equivalente en Python. Todos los comandos se ejecutan dentro del repositorio
`aquarela`, y la rama, los commits y el pull request siguen
[[Tutoriales/rust/0-flujo-de-trabajo|el flujo de trabajo]].

El contenido se distribuye entonces de la siguiente manera.

1. [Equivalencias entre FastAPI y Rust](#1-equivalencias-entre-fastapi-y-rust)
2. [Setup del proyecto](#2-setup-del-proyecto)
3. [Creación del servidor con axum](#3-creación-del-servidor-con-axum)
4. [Prueba automática de la ruta](#4-prueba-automática-de-la-ruta)
5. [Revisión del código en CI](#5-revisión-del-código-en-ci)
6. [Preguntas de entrevista](#6-preguntas-de-entrevista)

## 1. Equivalencias entre FastAPI y Rust

En Python, FastAPI define las rutas y uvicorn las sirve. En Rust el reparto es
el mismo, con otros nombres.

| Python                       | Rust                                        |
| ---------------------------- | ------------------------------------------- |
| `uv`                         | `cargo`                                     |
| `pyproject.toml`             | `Cargo.toml`                                |
| `uv add fastapi`             | `cargo add axum`                            |
| `uvicorn`, el loop async     | `tokio`                                     |
| `app = FastAPI()`            | `let app = Router::new()`                   |
| `@app.get("/health")`        | `.route("/health", get(health))`            |
| `pytest` y `TestClient`      | `cargo test` y `oneshot`                    |
| `ruff format` y `ruff check` | `cargo fmt` y `cargo clippy`                |

La diferencia más grande es que Rust compila. Los errores de tipos que en Python
aparecen al ejecutar, en Rust aparecen antes, al correr `cargo build`.

## 2. Setup del proyecto

Ahora va a preparar el proyecto, para ello va a necesitar

1. Crear una rama para el issue
2. Crear el workspace en `core/`
3. Agregar las dependencias

#### 2.1. Crear una rama para el issue

Cree la rama `feat/core-skeleton` como indica
[[Tutoriales/rust/0-flujo-de-trabajo#2-creación-de-la-rama|el flujo de trabajo]].

```bash
git switch main && git pull
git switch -c feat/core-skeleton
```

#### 2.2. Crear el workspace en `core/`

Un workspace agrupa varios paquetes de Rust (llamados crates) que comparten un
mismo `Cargo.lock` y una misma carpeta `target/`. Aquarela empieza con un solo
crate, `server`, y más adelante sumará otros como `export` o `sync`.

Cree el archivo `core/Cargo.toml`.

```toml
# core/Cargo.toml
[workspace]
members = ["server"]
resolver = "3"
```

Luego cree el crate del servidor.

```bash
cd core
cargo new server --name aquarela-server
```

```text
    Creating binary (application) `aquarela-server` package
```

La estructura queda así.

```text
core/
├── Cargo.toml          # el workspace
└── server/
    ├── Cargo.toml      # el crate, como un pyproject.toml
    └── src/
        └── main.rs     # el punto de entrada
```

#### 2.3. Agregar las dependencias

```bash
cd server
cargo add tokio --features full
cargo add axum
cargo add --dev tower --features util
```

- `tokio` : el runtime async, cumple el papel de uvicorn y del loop de `asyncio`
- `axum` : define las rutas y los handlers, cumple el papel de FastAPI
- `tower` : solo para las pruebas, `--dev` lo deja fuera del binario final

Las features son partes opcionales de un crate. `full` activa todo tokio y
`util` activa el método `oneshot` de tower que se usa en la prueba.

El `server/Cargo.toml` queda así.

```toml
# core/server/Cargo.toml
[package]
name = "aquarela-server"
version = "0.1.0"
edition = "2024"

[dependencies]
axum = "0.8.9"
tokio = { version = "1.54.1", features = ["full"] }

[dev-dependencies]
tower = { version = "0.5.3", features = ["util"] }
```

## 3. Creación del servidor con axum

Ahora va a crear el servidor, para ello va a necesitar

1. Escribir el handler y el router en `main.rs`
2. Ejecutar el servidor y consultarlo con `curl`

#### 3.1. Escribir el handler y el router en `main.rs`

Reemplace el contenido de `core/server/src/main.rs`.

```rust
// core/server/src/main.rs
use axum::{Router, routing::get};
use tokio::net::TcpListener;

// El handler, como la función debajo de @app.get
// &'static str es un texto fijo que vive todo el programa
async fn health() -> &'static str {
    "ok"
}

// Se arma el Router en una función para reusarlo en las pruebas
fn app() -> Router {
    Router::new().route("/api/health", get(health))
}

// #[tokio::main] arranca el runtime async, lo que hace uvicorn por detrás
#[tokio::main]
async fn main() {
    let listener = TcpListener::bind("127.0.0.1:8080").await.unwrap();
    println!("Aquarela escuchando en http://127.0.0.1:8080");
    axum::serve(listener, app()).await.unwrap();
}
```

Tres cosas de Rust aparecen aquí por primera vez.

- `use` es el `import` de Python.
- `.await` va después de la llamada, no antes como en Python.
- `.unwrap()` saca el valor de un resultado que puede fallar. Si falló, el
  programa se detiene con el error. Sirve para empezar, y en las notas
  siguientes se cambia por un manejo de errores.

#### 3.2. Ejecutar el servidor y consultarlo con `curl`

Desde `core/` ejecute el servidor. La primera vez compila todas las
dependencias y tarda alrededor de un minuto.

```bash
cargo run
```

```text
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.42s
     Running `target/debug/aquarela-server`
Aquarela escuchando en http://127.0.0.1:8080
```

En otra terminal consulte la ruta.

```bash
curl -i http://127.0.0.1:8080/api/health
```

```text
HTTP/1.1 200 OK
content-type: text/plain; charset=utf-8
content-length: 2

ok
```

Una ruta que no existe responde `404` sin que usted lo programe.

```bash
curl -i http://127.0.0.1:8080/api/nada
```

```text
HTTP/1.1 404 Not Found
content-length: 0
```

A diferencia de `uvicorn --reload`, `cargo run` no se reinicia solo. Después de
cada cambio detenga el servidor con `Ctrl+C` y vuelva a ejecutarlo.

## 4. Prueba automática de la ruta

En FastAPI la prueba usa `TestClient(app).get("/health")`. En axum se usa
`oneshot`, que manda una request al `Router` directamente, sin abrir un puerto.

En Rust las pruebas unitarias viven en el mismo archivo que el código, dentro de
un módulo `tests` que solo se compila al correr `cargo test`.

Reemplace el contenido de `core/server/src/main.rs` con la versión que incluye
la prueba.

```rust
// core/server/src/main.rs
use axum::{Router, routing::get};
use tokio::net::TcpListener;

async fn health() -> &'static str {
    "ok"
}

fn app() -> Router {
    Router::new().route("/api/health", get(health))
}

#[tokio::main]
async fn main() {
    let listener = TcpListener::bind("127.0.0.1:8080").await.unwrap();
    println!("Aquarela escuchando en http://127.0.0.1:8080");
    axum::serve(listener, app()).await.unwrap();
}

// #[cfg(test)] deja este módulo fuera del binario de cargo run
#[cfg(test)]
mod tests {
    // super::* importa app() y health() del archivo de arriba
    use super::*;
    use axum::body::{Body, to_bytes};
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    #[tokio::test]
    async fn health_responde_ok() {
        let request = Request::get("/api/health").body(Body::empty()).unwrap();

        // oneshot manda la request al Router sin abrir un puerto
        let response = app().oneshot(request).await.unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        // body = b"ok", los bytes de la respuesta
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert_eq!(&body[..], b"ok");
    }
}
```

Desde `core/` ejecute las pruebas.

```bash
cargo test
```

```text
running 1 test
test tests::health_responde_ok ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

Para ver la prueba fallar cambie `"ok"` por `"okk"` en el handler y vuelva a
ejecutar `cargo test`. Luego déjelo como estaba.

## 5. Revisión del código en CI

Ahora va a sumar Rust al CI, para ello va a necesitar

1. Correr las tres revisiones en local
2. Agregar el job `core` al workflow
3. Abrir el pull request

#### 5.1. Correr las tres revisiones en local

Desde `core/` ejecute los mismos comandos que correrá el CI.

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

- `cargo fmt --check` : falla si el código no tiene el formato estándar, y
  `cargo fmt` sin `--check` lo arregla
- `cargo clippy` : el linter, `-D warnings` convierte cada advertencia en error
  y `--all-targets` revisa también las pruebas
- `cargo test` : corre las pruebas

#### 5.2. Agregar el job `core` al workflow

Agregue el job `core` al final de `.github/workflows/ci.yml`, debajo del job
`web`.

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
      - uses: dtolnay/rust-toolchain@stable
        with:
          components: rustfmt, clippy
      - run: cargo fmt --check
      - run: cargo clippy --all-targets -- -D warnings
      - run: cargo test
```

`dtolnay/rust-toolchain` instala Rust en el runner, como `setup-node` instala
Node.

#### 5.3. Abrir el pull request

Siga los pasos 3 a 6 del
[[Tutoriales/rust/0-flujo-de-trabajo|flujo de trabajo]] con estos datos.

- **Commit y título del PR.** `feat(core): add axum server skeleton`
- **Línea del changelog.** `- Rust server in core/ that answers GET /api/health, checked in CI.`
- **Roadmap.** Marque `Rust server skeleton and CI (#3)`.
- **Cuerpo del PR.** `Fixes #3`

`core/target/` ya está en `.gitignore`, y `core/Cargo.lock` sí se sube porque
el crate es un programa y no una librería.

Cuando el job `core` pase por primera vez, y antes del merge, agréguelo a los
checks requeridos de la protección de `main`, junto a `web`, `title` y `size`.
Desde la web se hace en Settings, Branches, regla de `main`.

## 6. Preguntas de entrevista

- **¿Qué papel cumple tokio en un servidor axum?**\
  Es el runtime async. Ejecuta las tareas `async` y maneja la red, igual que
  uvicorn y `asyncio` para FastAPI.
- **¿Por qué Rust necesita un runtime externo para `async` y Python no?**\
  Rust define `async` y `.await` en el lenguaje, pero no trae un ejecutor. Python
  trae `asyncio` en la librería estándar.
- **¿Qué diferencia hay entre `dependencies` y `dev-dependencies`?**\
  Las segundas solo se usan para pruebas y ejemplos, y no entran al binario
  final.
- **¿Qué es un workspace de Cargo?**\
  Un grupo de crates que comparten `Cargo.lock` y `target/`, como un monorepo.
- **¿Qué hace `.unwrap()` y por qué no conviene en producción?**\
  Saca el valor de un `Result` y detiene el programa si es un error. En
  producción el error se maneja o se devuelve como respuesta HTTP.
- **¿Cómo se prueba un `Router` de axum sin abrir un puerto?**\
  Con `oneshot` de `tower::ServiceExt`, que manda una request y devuelve la
  respuesta en memoria.
- **¿Por qué el `Cargo.lock` se sube en un binario y no siempre en una librería?**\
  El binario necesita builds repetibles. Una librería deja que quien la usa
  resuelva las versiones, aunque hoy Cargo recomienda subirlo en ambos casos.
- **¿Para qué sirve `clippy -D warnings` en CI?**\
  Para que ninguna advertencia del linter llegue a `main`.
