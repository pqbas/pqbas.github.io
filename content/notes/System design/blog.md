---
title: Plataforma de blogs
tags:
  - system-design
  - aws
  - entrevistas
---

Diseñe una plataforma de blogs. Un autor registrado escribe posts con título,
texto e imágenes, y puede editarlos o borrarlos. Cualquier persona, sin cuenta,
puede leer los posts y ver la lista de los más recientes de cada autor. Hay 10
000 autores que publican 1 post por semana cada uno y 1 millón de lectores al
día que leen 3 posts cada uno.

## 1. Requisitos

**Funcionales**

- Crear, editar y borrar un blog (solo autores registrados)
- Subir imágenes al blog
- Leer un blog (cualquier persona, sin cuenta)
- Listar los blogs más recientes de cada autor

**No funcionales**

- 10k autores publican 1 blog a la semana
- 1M lectores leen 3 blogs al día
- Asumimos 3 imágenes por blog

## 2. Estimación

**Lecturas** (90% de cache hit en el CDN)

```
blogs    = 1M × 3 / 86 400 s       = 35 QPS   → 3.5 QPS al backend
imágenes = 1M × 3 × 3 / 86 400 s   = 105 QPS  → 10.5 QPS a S3
```

**Escrituras**

```
blogs    = 10k / 604 800 s         = 0.02 QPS
imágenes = 10k × 3 / 604 800 s     = 0.05 QPS
```

**Storage**

```
blogs    = 10k × 52 × 500 B        = 0.26 GB/año
imágenes = 10k × 3 × 52 × 1 MB     = 1.56 TB/año
```

- Es un sistema de muchas lecturas y pocas escrituras, así que el CDN cachea los
  blogs y las imágenes y se lleva la mayor parte del tráfico.
- Los blogs caben de sobra en una sola Postgres y las imágenes van a S3.

## 3. API

```
POST   /blogs                         crear (JWT)
PATCH  /blogs/{id}                    editar (JWT)
DELETE /blogs/{id}                    borrar (JWT)
GET    /blogs/{id}                    leer (público, cacheado)
GET    /blogs                         últimos blogs (público, cacheado)
GET    /authors/{id}/blogs?cursor=    blogs de un autor (público, cacheado)
POST   /uploads                       devuelve presigned URLs (JWT)
```

```
Blogs   { id, author_id, title, content, image_keys[], created_at, updated_at, deleted_at }
Authors { id (= cognito sub), email, created_at }

Índice  Blogs (author_id, created_at DESC)
```

## 4. Arquitectura

![Arquitectura de la plataforma de blogs](assets/blog-arquitectura.png)

El diagrama se edita en `assets/blog-arquitectura.excalidraw`.

**Leer un blog**

1. El navegador pide `GET /blogs/{id}` al CDN.
2. Si el CDN lo tiene cacheado (90%), responde sin tocar el backend.
3. Si no, pasa a API Gateway, Lambda y Postgres, y el CDN guarda la respuesta.
4. Las imágenes las sirve el CDN desde S3, con cache largo porque no cambian.

**Crear un blog**

1. El autor hace login en Cognito y recibe un JWT.
2. `POST /uploads` devuelve una presigned URL por imagen.
3. El navegador sube cada imagen con `PUT` directo a S3, sin pasar por Lambda.
4. `POST /blogs` guarda el blog con sus `image_keys` en Postgres.

**Decisiones**

- Lambda porque al backend le llegan pocas QPS después del CDN.
- API Gateway valida el JWT de Cognito, así los lectores no necesitan cuenta.
- Al editar o borrar un blog se invalida su ruta en el CDN.
- Con Lambda y Postgres conviene RDS Proxy para no agotar las conexiones.
