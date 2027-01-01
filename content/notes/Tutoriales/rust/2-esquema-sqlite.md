---
title: 2. Crear la base de datos SQLite con migraciones de sqlx
tags:
  - backend
  - rust
  - sqlite
  - sqlx
  - migraciones
  - tutorial
---

La presente nota continúa
[[Tutoriales/rust/1-servidor-con-axum|el servidor con axum]]. En esta parte el
servidor crea al arrancar una base de datos SQLite con las tablas de
`docs/data-model.md`, usando migraciones de sqlx, y una prueba confirma que
están todas. Corresponde al issue #4 de
[Aquarela](https://github.com/aquarelahq/aquarela).

Las tablas quedan listas para que la siguiente nota, la de los endpoints de
proyectos y clases, guarde y lea datos en ellas.

El contenido se distribuye entonces de la siguiente manera.

1. [Equivalencias entre Alembic y sqlx](#1-equivalencias-entre-alembic-y-sqlx)
2. [Setup del proyecto](#2-setup-del-proyecto)
3. [Creación de la migración inicial](#3-creación-de-la-migración-inicial)
4. [Conexión y migraciones al arrancar](#4-conexión-y-migraciones-al-arrancar)
5. [Prueba automática de las migraciones](#5-prueba-automática-de-las-migraciones)
6. [Revisión y pull request](#6-revisión-y-pull-request)
7. [Preguntas de entrevista](#7-preguntas-de-entrevista)

## 1. Equivalencias entre Alembic y sqlx

En Python las tablas se crean con migraciones de Alembic. En Rust, sqlx cumple
el mismo papel, con una diferencia: las migraciones son archivos `.sql` puros,
sin un modelo en Python que las genere.

| Python                               | Rust                               |
| ------------------------------------ | ---------------------------------- |
| SQLAlchemy, la conexión              | `sqlx`                             |
| `create_engine("sqlite:///x.db")`    | `SqlitePool::connect_with(...)`    |
| `alembic/versions/0001_x.py`         | `migrations/0001_x.sql`            |
| `alembic upgrade head`               | `sqlx::migrate!().run(&pool)`      |
| tabla `alembic_version`              | tabla `_sqlx_migrations`           |

La idea es la misma que en Alembic. Cada migración tiene un número, y sqlx
anota en `_sqlx_migrations` cuáles ya aplicó. Al arrancar, compara esa tabla
con la carpeta `migrations/` y ejecuta solo las que faltan. Por eso la primera
vez crea todas las tablas y las siguientes no hace nada.

La macro `migrate!()` copia los `.sql` dentro del binario al compilar. El
programa ya no necesita la carpeta `migrations/` para correr, algo útil porque
Aquarela se distribuye como un solo binario.

## 2. Setup del proyecto

Ahora va a preparar el proyecto, para ello va a necesitar

1. Crear una rama para el issue
2. Agregar sqlx

#### 2.1. Crear una rama para el issue

Cree la rama `feat/sqlite-schema` como indica
[[Tutoriales/rust/0-flujo-de-trabajo#2-creación-de-la-rama|el flujo de trabajo]].

```bash
git switch main && git pull
git switch -c feat/sqlite-schema
```

#### 2.2. Agregar sqlx

Desde `core/server/` agregue sqlx.

```bash
cd core/server
cargo add sqlx --features runtime-tokio,sqlite
```

- `runtime-tokio` : sqlx corre sobre el mismo runtime async que axum
- `sqlite` : el driver de SQLite. SQLite viene incluido en el crate, así que
  no hace falta instalar nada en el sistema

Las migraciones vienen activadas por defecto en sqlx, no hace falta pedirlas.

El `server/Cargo.toml` queda así.

```toml
# core/server/Cargo.toml
[package]
name = "aquarela-server"
version = "0.1.0"
edition = "2024"

[dependencies]
axum = "0.8.9"
sqlx = { version = "0.9.0", features = ["runtime-tokio", "sqlite"] }
tokio = { version = "1.54.1", features = ["full"] }

[dev-dependencies]
tower = { version = "0.5.3", features = ["util"] }
```

## 3. Creación de la migración inicial

Las tablas ya están diseñadas en `docs/data-model.md`, así que la migración es
copiar ese SQL a un archivo.

Cree la carpeta `core/server/migrations/` y dentro el archivo
`0001_initial_schema.sql`. El nombre sigue el formato `<número>_<descripción>`:
sqlx ordena las migraciones por el número y muestra la descripción en
`_sqlx_migrations`.

```sql
-- core/server/migrations/0001_initial_schema.sql
-- Tables from docs/data-model.md, version 0.1.

CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  root_path   TEXT NOT NULL,              -- folder that holds the images
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE classes (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  name        TEXT NOT NULL,
  color       TEXT NOT NULL,              -- '#e86a92'
  hotkey      TEXT,                       -- '1' to '9'
  position    INTEGER NOT NULL,           -- order in the panel
  UNIQUE (project_id, name),
  UNIQUE (project_id, hotkey)
);

CREATE TABLE images (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  rel_path    TEXT NOT NULL,              -- relative to root_path
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'todo'
              CHECK (status IN ('todo', 'in_progress', 'in_review', 'done')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  UNIQUE (project_id, rel_path)
);

CREATE INDEX images_page ON images (project_id, status, id);

CREATE TABLE annotations (
  image_id    TEXT PRIMARY KEY REFERENCES images ON DELETE CASCADE,
  version     INTEGER NOT NULL,           -- goes up on every save
  shapes      TEXT NOT NULL,              -- JSON array of shapes (see api.md)
  updated_at  INTEGER NOT NULL
);
```

La estructura queda así.

```text
core/
├── Cargo.toml
└── server/
    ├── Cargo.toml
    ├── migrations/
    │   └── 0001_initial_schema.sql
    └── src/
        └── main.rs
```

Una migración aplicada no se vuelve a editar. Si mañana falta una columna, se
agrega en un archivo nuevo, `0002_...sql`, igual que en Alembic.

## 4. Conexión y migraciones al arrancar

Ahora va a conectar el servidor a la base, para ello va a necesitar

1. Abrir la base y migrar en `main.rs`
2. Ejecutar el servidor y revisar la base con `sqlite3`
3. Dejar la base fuera de git

#### 4.1. Abrir la base y migrar en `main.rs`

Reemplace el contenido de `core/server/src/main.rs`.

```rust
// core/server/src/main.rs
use axum::{Router, routing::get};
use sqlx::SqlitePool;
use sqlx::sqlite::SqliteConnectOptions;
use tokio::net::TcpListener;

async fn health() -> &'static str {
    "ok"
}

fn app() -> Router {
    Router::new().route("/api/health", get(health))
}

// Abre la base de datos y aplica las migraciones que falten
async fn db(options: SqliteConnectOptions) -> SqlitePool {
    let pool = SqlitePool::connect_with(options).await.unwrap();
    // migrate!() mete los .sql de migrations/ dentro del binario al compilar
    sqlx::migrate!().run(&pool).await.unwrap();
    pool
}

#[tokio::main]
async fn main() {
    // create_if_missing crea aquarela.db si no existe, como sqlite3 por detrás
    let options = SqliteConnectOptions::new()
        .filename("aquarela.db")
        .create_if_missing(true);
    // el _ evita la advertencia de variable sin usar; la siguiente nota
    // le pasa el pool al Router
    let _pool = db(options).await;

    let listener = TcpListener::bind("127.0.0.1:8080").await.unwrap();
    println!("Aquarela escuchando en http://127.0.0.1:8080");
    axum::serve(listener, app()).await.unwrap();
}
```

Tres ideas nuevas aparecen aquí.

- Un **pool** es un grupo de conexiones abiertas que se reparten entre las
  requests, como el `engine` de SQLAlchemy. Se abre una vez al arrancar.
- La función `db` recibe las opciones en vez de armarlas ella misma. Así la
  prueba puede pasarle una base en memoria y `main` una en disco.
- sqlx activa las llaves foráneas de SQLite en cada conexión, así que los
  `REFERENCES` y los `ON DELETE CASCADE` sí se cumplen. En el cliente `sqlite3`
  vienen apagadas por defecto.

#### 4.2. Ejecutar el servidor y revisar la base con `sqlite3`

Desde `core/` ejecute el servidor. La primera vez compila sqlx y tarda un poco
más que antes.

```bash
cargo run
```

```text
     Running `target/debug/aquarela-server`
Aquarela escuchando en http://127.0.0.1:8080
```

En otra terminal, también desde `core/`, liste las tablas de la base nueva.

```bash
sqlite3 aquarela.db '.tables'
```

```text
_sqlx_migrations  classes           projects
annotations       images
```

Ahí están las cuatro tablas del modelo y la de sqlx. Consulte qué migraciones
anotó sqlx.

```bash
sqlite3 aquarela.db 'SELECT version, description, success FROM _sqlx_migrations;'
```

```text
1|initial schema|1
```

Detenga el servidor con `Ctrl+C` y vuelva a ejecutar `cargo run`. Arranca
igual, y `_sqlx_migrations` sigue con una sola fila porque la migración ya
estaba aplicada.

Para ver cómo sqlx protege las migraciones aplicadas, agregue un comentario
al final de `0001_initial_schema.sql` y ejecute `cargo run` otra vez. El
servidor no arranca.

```text
called `Result::unwrap()` on an `Err` value: VersionMismatch(1)
```

sqlx guarda un checksum de cada migración y detecta que la 1 cambió. Quite el
comentario y vuelva a ejecutar `cargo run` para comprobar que arranca.

#### 4.3. Dejar la base fuera de git

La base es un dato local, no código. Agregue esta línea al `.gitignore` de la
raíz del repositorio.

```text
aquarela.db
```

## 5. Prueba automática de las migraciones

El issue pide que un arranque desde cero cree todas las tablas y el índice. La
prueba hace justo eso con una base en memoria, que nace vacía y desaparece al
terminar.

Reemplace el contenido de `core/server/src/main.rs` con la versión que incluye
la prueba.

```rust
// core/server/src/main.rs
use axum::{Router, routing::get};
use sqlx::SqlitePool;
use sqlx::sqlite::SqliteConnectOptions;
use tokio::net::TcpListener;

async fn health() -> &'static str {
    "ok"
}

fn app() -> Router {
    Router::new().route("/api/health", get(health))
}

async fn db(options: SqliteConnectOptions) -> SqlitePool {
    let pool = SqlitePool::connect_with(options).await.unwrap();
    sqlx::migrate!().run(&pool).await.unwrap();
    pool
}

#[tokio::main]
async fn main() {
    let options = SqliteConnectOptions::new()
        .filename("aquarela.db")
        .create_if_missing(true);
    let _pool = db(options).await;

    let listener = TcpListener::bind("127.0.0.1:8080").await.unwrap();
    println!("Aquarela escuchando en http://127.0.0.1:8080");
    axum::serve(listener, app()).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::{Body, to_bytes};
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    #[tokio::test]
    async fn health_responde_ok() {
        let request = Request::get("/api/health").body(Body::empty()).unwrap();

        let response = app().oneshot(request).await.unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert_eq!(&body[..], b"ok");
    }

    #[tokio::test]
    async fn migraciones_crean_tablas_e_indice() {
        // una base en memoria: nace vacía y desaparece al terminar la prueba
        let options: SqliteConnectOptions = "sqlite::memory:".parse().unwrap();
        let pool = db(options).await;

        // sqlite_master es el catálogo de SQLite: una fila por tabla e índice.
        // sql IS NOT NULL deja fuera los índices que SQLite crea solo para
        // los UNIQUE y las PRIMARY KEY
        let names: Vec<String> = sqlx::query_scalar(
            "SELECT name FROM sqlite_master
             WHERE type IN ('table', 'index') AND sql IS NOT NULL
               AND name NOT LIKE '_sqlx%'
             ORDER BY name",
        )
        .fetch_all(&pool)
        .await
        .unwrap();

        assert_eq!(
            names,
            ["annotations", "classes", "images", "images_page", "projects"]
        );
    }
}
```

`query_scalar` sirve para consultas que devuelven una sola columna, y
`fetch_all` trae todas las filas. Con `Vec<String>` usted le dice a sqlx en qué
tipo convertir cada fila.

Desde `core/` ejecute las pruebas.

```bash
cargo test
```

```text
running 2 tests
test tests::health_responde_ok ... ok
test tests::migraciones_crean_tablas_e_indice ... ok

test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

Para ver la prueba fallar, borre el `CREATE INDEX images_page ...` de la
migración y vuelva a ejecutar `cargo test`. El mensaje muestra la lista que
esperaba y la que obtuvo. Luego deje el índice como estaba.

## 6. Revisión y pull request

Desde `core/` ejecute las tres revisiones del CI.

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

El workflow no cambia: el job `core` ya corre estos tres comandos, y la
migración viaja dentro del binario, así que el CI no necesita una base de datos
ni la variable `DATABASE_URL`.

Siga los pasos 3 a 6 del
[[Tutoriales/rust/0-flujo-de-trabajo|flujo de trabajo]] con estos datos.

- **Commit y título del PR.** `feat(core): add sqlite schema`
- **Línea del changelog.** `- SQLite database with the v0.1 schema, created by sqlx migrations when the server starts.`
- **Roadmap.** Marque `SQLite schema (#4)`.
- **Cuerpo del PR.** `Fixes #4`

El `Cargo.lock` crece varios cientos de líneas por sqlx y sus dependencias, pero
no cuenta para el límite de 400 líneas del PR.

## 7. Preguntas de entrevista

- **¿Qué es una migración y por qué no se crean las tablas a mano?**\
  Es un archivo versionado con un cambio al esquema. Así cada base, la suya, la
  de CI y la de un usuario, llega al mismo esquema aplicando los mismos pasos en
  orden.
- **¿Cómo sabe sqlx qué migraciones aplicar?**\
  Anota cada migración aplicada en la tabla `_sqlx_migrations` y al arrancar
  ejecuta solo las de la carpeta que no estén ahí.
- **¿Qué pasa si se edita una migración ya aplicada?**\
  sqlx compara el checksum guardado con el del archivo y falla con
  `VersionMismatch`. Los cambios van en una migración nueva.
- **¿Qué ventaja tiene `migrate!()` frente a leer la carpeta al ejecutar?**\
  Copia las migraciones dentro del binario al compilar, así el programa corre
  sin la carpeta `migrations/` al lado.
- **¿Qué es un pool de conexiones?**\
  Un grupo de conexiones abiertas que las requests toman y devuelven, para no
  abrir una conexión nueva en cada request.
- **¿Por qué la prueba usa `sqlite::memory:`?**\
  Porque es rápida, nace vacía en cada prueba y no deja archivos. Prueba
  exactamente un arranque desde cero.
- **¿Para qué sirve el índice `images_page`?**\
  Para listar las imágenes de un proyecto filtradas por estado y paginadas por
  `id` sin recorrer toda la tabla.
- **¿Por qué los IDs son `TEXT` y las fechas `INTEGER`?**\
  Para que el mismo esquema corra en SQLite y en Postgres. Los IDs son ULIDs y
  las fechas son milisegundos Unix.
