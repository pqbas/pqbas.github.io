---
title: 1. Crear una API CRUD de notas con FastAPI
tags:
  - backend
  - api
  - python
  - fastapi
  - tutorial
---

La presente nota construye la API de la
[[System design/app-de-notas|app de notas]] en un solo archivo: crear, listar,
leer, editar y borrar notas. Las notas viven en un diccionario en memoria, así
que todo se enfoca en cómo FastAPI convierte una request en una llamada a
función.

El contenido se distribuye entonces de la siguiente manera:

1. [De la request a la función](#1-de-la-request-a-la-función)
2. [Setup](#2-setup)
3. [Implementación de la API](#3-implementación-de-la-api)
4. [Validación](#4-validación)
5. [Preguntas de entrevista](#5-preguntas-de-entrevista)

## 1. De la request a la función

Cada ruta es una función de Python. FastAPI lee los parámetros de la función
para saber de dónde sacar cada dato, y el tipo de retorno para armar la
respuesta:

```python
@app.patch("/api/notes/{note_id}")             # método y ruta
def update_note(note_id: int, data: NoteUpdate) -> Note:
    ...
# note_id → viene de la ruta, convertido a int
# data    → viene del body JSON, validado con el modelo NoteUpdate
# -> Note → la respuesta se convierte a JSON con los campos de Note
```

Si el body no cumple el modelo, FastAPI responde `422` sin llegar a ejecutar la
función.

## 2. Setup

```bash
uv init api-notas
cd api-notas
uv add "fastapi[standard]"
```

`[standard]` trae uvicorn y el comando `fastapi dev`, que levanta el servidor y
lo reinicia al guardar.

## 3. Implementación de la API

Cree el archivo `notas.py`:

```python
# notas.py
from datetime import datetime

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()


class NoteIn(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    content: str = ""


class NoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=100)
    content: str | None = None


class Note(NoteIn):
    id: int
    created_at: datetime


# notes = {1: Note(id=1, title=..., ...), 2: ...}
notes: dict[int, Note] = {}
next_id = 1


@app.post("/api/notes", status_code=201)
def create_note(data: NoteIn) -> Note:
    global next_id
    # data = NoteIn(title="Compras", content="pan") ya validado por FastAPI
    note = Note(id=next_id, created_at=datetime.now(), **data.model_dump())
    notes[note.id] = note
    next_id += 1
    return note


@app.get("/api/notes")
def list_notes(limit: int = 10, offset: int = 0) -> list[Note]:
    # /api/notes?limit=2&offset=2 → la 3.ª y la 4.ª nota
    return list(notes.values())[offset : offset + limit]


@app.get("/api/notes/{note_id}")
def get_note(note_id: int) -> Note:
    if note_id not in notes:
        raise HTTPException(status_code=404, detail="Note not found")
    return notes[note_id]


@app.patch("/api/notes/{note_id}")
def update_note(note_id: int, data: NoteUpdate) -> Note:
    if note_id not in notes:
        raise HTTPException(status_code=404, detail="Note not found")
    # exclude_unset: solo los campos que vinieron en el body
    # {"title": "Nuevo"} → content no se toca
    changes = data.model_dump(exclude_unset=True)
    notes[note_id] = notes[note_id].model_copy(update=changes)
    return notes[note_id]


@app.delete("/api/notes/{note_id}", status_code=204)
def delete_note(note_id: int) -> None:
    if note_id not in notes:
        raise HTTPException(status_code=404, detail="Note not found")
    del notes[note_id]
```

- `NoteIn` : lo que manda el cliente al crear
- `NoteUpdate` : todo opcional, porque `PATCH` cambia solo lo que viene
- `Note` : lo que devuelve la API, con `id` y `created_at` puestos por el servidor

## 4. Validación

Ejecute el servidor:

```bash
uv run fastapi dev notas.py
```

En otra terminal cree dos notas:

```bash
curl -X POST localhost:8000/api/notes -H "Content-Type: application/json" \
  -d '{"title": "Compras", "content": "pan y leche"}'
curl -X POST localhost:8000/api/notes -H "Content-Type: application/json" \
  -d '{"title": "Ideas"}'
```

```text
{"title":"Compras","content":"pan y leche","id":1,"created_at":"2026-10-26T20:18:28.782547"}
{"title":"Ideas","content":"","id":2,"created_at":"2026-10-26T20:18:28.789958"}
```

Edite solo el título de la primera:

```bash
curl -X PATCH localhost:8000/api/notes/1 -H "Content-Type: application/json" \
  -d '{"title": "Supermercado"}'
```

```text
{"title":"Supermercado","content":"pan y leche","id":1,"created_at":"2026-10-26T20:18:28.782547"}
```

El `content` sigue igual gracias a `exclude_unset`.

Pruebe otros casos:

- `curl localhost:8000/api/notes` lista las dos notas.
- `curl "localhost:8000/api/notes?limit=1&offset=1"` devuelve solo `Ideas`.
- `curl -i -X DELETE localhost:8000/api/notes/2` responde `204 No Content`, y
  luego `curl -i localhost:8000/api/notes/2` responde `404`.
- Crear con `{"title": ""}` responde `422` con el error `string_too_short`.
- Abra `http://localhost:8000/docs` para probar todo desde el navegador.

Al reiniciar el servidor las notas se pierden, porque viven en memoria.

## 5. Preguntas de entrevista

- **¿Cómo sabe FastAPI si un parámetro viene de la ruta, del query o del body?**\
  Si está en la ruta (`{note_id}`) es de la ruta; si es un modelo Pydantic, del body; si es un tipo simple, del query.
- **¿Qué status code devuelve crear un recurso y por qué?**\
  `201 Created`, porque se creó algo nuevo; `200` es para respuestas normales.
- **¿Por qué `DELETE` responde `204`?**\
  Significa "hecho, sin contenido": no hay nada que devolver después de borrar.
- **¿Qué diferencia hay entre `PUT` y `PATCH`?**\
  `PUT` reemplaza el recurso completo; `PATCH` cambia solo los campos enviados.
- **¿Qué hace `exclude_unset=True`?**\
  Deja fuera los campos que el cliente no mandó, para no pisarlos con `None`.
- **¿Qué pasa si el body no cumple el modelo?**\
  FastAPI responde `422` con el detalle del error y la función no se ejecuta.
- **¿Qué diferencia hay entre `404` y `422`?**\
  `404` es que el recurso no existe; `422` es que los datos enviados no son válidos.
- **¿Por qué paginar el listado?**\
  Para no devolver miles de notas en una sola respuesta; el cliente pide de a poco con `limit` y `offset`.
- **¿Qué problema tiene guardar las notas en un diccionario?**\
  Se pierden al reiniciar y no se comparten entre varias instancias; por eso se usa una base de datos.
