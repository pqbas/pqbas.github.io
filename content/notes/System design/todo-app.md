---
title: Todo app
tags:
  - system-design
  - aws
  - entrevistas
---

Diseñe una aplicación de lista de tareas. Cada usuario entra desde el
navegador, crea tareas con un nombre, las ve en una lista que puede filtrar por
estado, les cambia el estado y las borra. Las tareas no se pueden perder y el
sistema debe sostener 10 000 usuarios activos al día.

## 1. Requisitos

**Funcionales**

- Crear una tarea con un nombre
- Listar las tareas del usuario, filtradas por estado
- Cambiar el estado de una tarea
- Borrar una tarea

**No funcionales**

- No se pierde ninguna tarea
- 10k usuarios activos al día
- Lo que se escribe se lee al toque

**Asumimos**

- Cada usuario abre la app 20 veces y crea 5 tareas al día
- Cada tarea ocupa unos 300 B

## 2. Estimación

**Lecturas**

```
listados = 10k × 20 / 86 400 s       = 2.3 QPS, pico ×10 = 23 QPS
```

**Escrituras**

```
tareas   = 10k × 5 / 86 400 s        = 0.6 QPS, pico ×10 = 6 QPS
```

**Storage**

```
tareas   = 10k × 5 × 365 × 300 B     = 5.5 GB/año
```

- Todo entra en una sola máquina con Postgres, sin caché, sin réplicas y sin
  cola.
- El reto no es escalar, es no perder datos y no caerse.

## 3. API

```
POST   /tasks                         crear
GET    /tasks?status=&cursor=         listar y filtrar
GET    /tasks/{id}                    leer una tarea
PATCH  /tasks/{id}                    cambiar el estado
DELETE /tasks/{id}                    borrar
```

```
Tasks { id, user_id, name, status, created_at, updated_at }
Users { id, email, password_hash, created_at }

Índice  Tasks (user_id, status, id)
```

## 4. Arquitectura

![Arquitectura de la todo app](assets/todo-app-arquitectura.png)

**Abrir la app**

1. El navegador pide `app.ejemplo.com` a CloudFront.
2. CloudFront sirve el front estático (HTML, JS y CSS) desde S3.

**Crear o listar tareas**

1. El front llama a `api.ejemplo.com` con el JWT de la sesión.
2. API Gateway pasa la petición a la Lambda con FastAPI.
3. La Lambda lee o escribe en Postgres, usando el índice para el listado.

**Decisiones**

- Lambda y no Fargate porque el promedio es de 2.9 QPS, unos $15 al mes
  contra unos $35 fijos.
- Postgres y no DynamoDB porque el listado filtra, ordena y pagina con un solo
  índice.
- Cursor y no offset porque con offset la página 500 cuesta más que la 1.
- Sin caché porque a 23 QPS la base no es el cuello de botella.
- Para no perder tareas hay snapshot diario, y hay que probar que se restaura.
- Si la carga crece ×100 la API pasa a Fargate con ALB, y se suman RDS Proxy y
  una réplica de lectura.
