---
title: Acortador de URLs
tags:
  - system-design
  - aws
  - entrevistas
---

Diseñe un acortador de URLs. Un usuario registrado pega una URL larga y recibe
una corta, como `ejem.pl/aB3x9`. Cualquier persona que abra la corta, sin
cuenta, es redirigida a la larga. Los links no expiran. Hay 50 000 usuarios
activos al día y cada uno crea 2 links.

## 1. Requisitos

**Funcionales**

- Crear un link corto a partir de una URL larga (solo usuarios registrados)
- Redirigir el link corto a la URL larga (cualquier persona, sin cuenta)
- Listar los links que creó el usuario

**No funcionales**

- 50k usuarios activos al día, 2 links cada uno
- Alta disponibilidad, porque si el servicio cae se rompen todos los links
- Redirección rápida, `p95` bajo 100 ms
- Un link creado no se pierde nunca y dos links nunca comparten el mismo código

**Asumimos**

- Los links no se modifican, no se borran y no expiran
- Cada link recibe 10 clics en toda su vida
- Cada usuario ve su lista 4 veces al día
- Cada link ocupa unos 300 B

## 2. Estimación

**Lecturas**

```
redirecciones = 50k × 2 × 10 / 86 400 s   = 11.6 QPS
lista         = 50k × 4 / 86 400 s        = 2.3 QPS
```

**Escrituras**

```
links         = 50k × 2 / 86 400 s        = 1.2 QPS
```

**Storage**

```
links         = 50k × 2 × 300 B × 365     = 11 GB/año, 55 GB en 5 años
```

- 15 QPS de promedio y 30 QPS en pico, así que la API va en Fargate.
- 55 GB en 5 años caben en una sola Postgres, sin caché ni réplicas.

## 3. API

```
POST   /urls                          crear un link (JWT)
GET    /urls                          listar mis links (JWT)
GET    /{short}                       redirigir con 302 (público)
```

```
Urls  { id, user_id, original, short, created_at }
Users { id (= cognito sub), email, created_at }

Índice  Urls (short) único
Índice  Urls (user_id, created_at DESC)
```

## 4. Arquitectura

![Arquitectura del acortador de URLs](assets/acortador-de-urls-arquitectura.png)

El diagrama se edita en `assets/acortador-de-urls-arquitectura.excalidraw`.

**Crear un link**

1. El usuario hace login en Cognito y recibe un JWT.
2. El front, servido por CloudFront desde S3, llama a `POST /urls` con el JWT.
3. El ALB pasa la petición a Fargate, que genera el código y lo guarda en
   Postgres.

**Abrir un link**

1. El visitante abre `ejem.pl/aB3x9`.
2. El ALB pasa la petición a Fargate, que busca el `short` por su índice.
3. Fargate responde `302` con la URL larga en `Location`.

**Decisiones**

- `302` y no `301` para que cada clic pase por el servicio y un link se pueda
  bloquear al instante.
- Dos tareas de Fargate, aunque una basta, para seguir arriba si una cae o
  durante un despliegue.
- RDS Multi-AZ porque si la base cae se rompen todos los links.
- Fargate en subred pública, sin NAT, con un security group que solo acepta
  tráfico del ALB.
