---
title: App de notas
tags:
  - system-design
  - aws
  - entrevistas
---

Diseñe una app de notas. Cada usuario crea notas con un título y un texto, ve
la lista de sus notas y puede borrarlas. Hay 20 000 usuarios activos al día.
Cada uno abre la app 10 veces y crea 3 notas al día.

## 1. Requisitos

**Funcionales**

- Crear una nota con título y texto
- Listar las notas del usuario
- Borrar una nota

**No funcionales**

- No se pierde ninguna nota
- Cada usuario solo ve sus notas
- 20k usuarios activos al día

**Asumimos**

- También se pueden editar notas
- Cada vez que abre la app hace 1 lectura, el listado
- Cada nota creada es 1 escritura
- Solo texto, sin imágenes
- Cada nota ocupa unos 1 KB
- Pico ×10 el promedio

## 2. Estimación

**Lecturas**

```
listados = 20k × 10 / 86 400 s       = 2.3 QPS, pico ×10 = 23 QPS
```

**Escrituras**

```
notas    = 20k × 3 / 86 400 s        = 0.7 QPS, pico ×10 = 7 QPS
```

**Storage**

```
notas    = 20k × 3 × 365 × 1 KB      = 21.9 GB/año
```

- Todo entra en una sola Postgres, sin caché y sin réplicas.

## 3. API

```
POST   /api/notes                     crear
GET    /api/notes?cursor=             listar
GET    /api/notes/{id}                leer una nota
PATCH  /api/notes/{id}                editar
DELETE /api/notes/{id}                borrar
```

```
Notes { id, user_id, title, content, created_at, updated_at }
Users { id, email, created_at }

Índice  Notes (user_id, created_at)
```

## 4. Arquitectura

![Arquitectura de la app de notas](assets/app-de-notas-arquitectura.png)

El diagrama se edita en `assets/app-de-notas-arquitectura.excalidraw`.

**Abrir la app**

1. El navegador pide el front a CloudFront.
2. CloudFront sirve el front estático (HTML, JS y CSS) desde S3.

**Crear o listar notas**

1. El usuario inicia sesión en Cognito y recibe un JWT.
2. El front llama a API Gateway con el JWT.
3. API Gateway valida la firma del JWT con las llaves públicas de Cognito.
4. Si es válido, pasa la petición con el `user_id` a la Lambda.
5. La Lambda lee o escribe en Postgres (Neon).

**Decisiones**

- **Lambda:** el tráfico es bajo y esporádico, unos 3 QPS de promedio. Sale unos
  $15 al mes, contra unos $35 fijos de Fargate, y no hay servidores que
  administrar.
- **Pasaría a Fargate** si el promedio supera 10 QPS. Ahí Lambda cuesta unos
  $50 y Fargate se mantiene entre $35 y $55.
- **Postgres:** cada nota pertenece a un usuario, y el listado se filtra por
  `user_id`, se ordena y se pagina con un solo índice.
- **Neon:** es Postgres serverless y se paga por uso. Trae pooler de conexiones,
  así que no hace falta RDS Proxy, y restauración a cualquier punto en el
  tiempo. Va en la misma región de AWS que la Lambda.
- **Sin caché:** Postgres aguanta de 3 000 a 5 000 lecturas/s y el pico es de
  23 QPS, unas 100 veces de margen.
- **Sin CDN para las notas:** cada nota la lee solo su dueño, así que casi todo
  sería *miss*, y cachear datos privados es riesgoso. El CDN solo sirve el
  front.
