---
title: Chat con IA
tags:
  - system-design
  - aws
  - ia
  - entrevistas
---

Diseñe un asistente de chat con IA para el soporte de una tienda online. Un
usuario registrado abre una conversación, escribe preguntas y recibe respuestas
generadas por un LLM, que puede consultar el catálogo y el estado de sus
pedidos. El usuario puede ver el historial de sus conversaciones. Hay 100 000
usuarios activos al día, cada uno manda 10 mensajes, y cada respuesta tarda
unos 10 segundos en generarse.

## 1. Requisitos

**Funcionales**

- Abrir una conversación
- Enviar un mensaje y recibir la respuesta del LLM
- Consultar el catálogo y el estado de sus pedidos
- Ver el historial de sus conversaciones

**No funcionales**

- 100k usuarios activos al día, 10 mensajes cada uno
- Ningún mensaje se pierde, aunque el LLM falle o limite
- Un usuario solo ve sus propios pedidos
- Controlar el costo por usuario

**Asumimos**

- Cada respuesta tarda 10 s en generarse
- Cada llamada al LLM lleva unos 3k tokens de entrada (system prompt,
  historial y tools) y 300 de salida
- Cada mensaje ocupa 1 KB en promedio
- Mientras espera, el cliente muestra "escribiendo..." y consulta cada 2 s

## 2. Estimación

**Escrituras** (mensaje del usuario y respuesta del assistant)

```
mensajes     = 100k usuarios × 10 mensajes × 2 / 86 400 s
             = 23 QPS
```

**Lecturas**

```
historial    = 100k usuarios × 10 mensajes / 86 400 s
             = 11.6 QPS

polling      = 100k usuarios × 10 mensajes × 5 consultas / 86 400 s
             = 58 QPS, pico ×10 = 580 QPS
```

Cada respuesta tarda 10 s y el cliente consulta cada 2 s, así que son 5
consultas por mensaje.

**Llamadas al LLM en curso**

```
concurrencia = 100k usuarios × 10 mensajes × 10 s / 86 400 s
             = 116 a la vez, pico ×10 = 1 200
```

**Tokens**

```
entrada      = 100k usuarios × 10 mensajes × 3k tokens
             = 3 000M tokens/día

salida       = 100k usuarios × 10 mensajes × 300 tokens
             = 300M tokens/día

por minuto   = 3 300M tokens / 1 440 min
             = 2.3M TPM, pico ×10 = 23M TPM
```

**Storage**

```
mensajes     = 100k usuarios × 10 mensajes × 2 × 1 KB × 365 días
             = 730 GB/año
```

- Conversations Service recibe unas 80 QPS de promedio, así que va en Fargate.
- Postgres aguanta las 600 QPS del pico con índices, y el historial cabe en
  una sola base.
- El cuello de botella es la cuota de tokens de Bedrock, y la cola absorbe los
  picos que la superan.

## 3. API

```
POST   /conversations                         abrir una conversación (JWT)
GET    /conversations                         listar el historial (JWT)
POST   /conversations/{id}/messages           enviar un mensaje, responde 202 (JWT)
GET    /conversations/{id}/messages?after=    mensajes nuevos, para el polling (JWT)
```

```
Conversations { id, user_id (= cognito sub), title, created_at, updated_at, deleted_at }
Messages      { id, conversation_id, role, content, status, created_at }

Índice  Conversations (user_id, updated_at DESC)
Índice  Messages (conversation_id, created_at)
```

- `role` es `user` o `assistant`.
- `status` del mensaje del usuario es `pending`, `answered` o `failed`.
- Orders y Catalog ya existen en la tienda; el chat solo los consulta.

## 4. Arquitectura

![Arquitectura del chat con IA](assets/chat-con-ia-arquitectura.png)

**Enviar un mensaje**

1. El usuario hace login en Cognito y recibe un JWT.
2. `POST /conversations/{id}/messages` llega al ALB y pasa a
   Conversations Service.
3. Conversations Service guarda el mensaje como `pending`, lo encola en SQS con el `user_id`
   del JWT y responde `202`.
4. Customer Agent Service toma el mensaje, carga los últimos mensajes de la conversación y
   llama a Bedrock con las tools. Si el modelo pide una tool, la ejecuta contra
   Orders o Catalog.
5. Customer Agent Service guarda la respuesta del assistant y marca el mensaje como
   `answered`.
6. El cliente, que muestra "escribiendo...", consulta `GET ?after=` cada 2 s
   hasta ver la respuesta.

**Decisiones**

- Asíncrono con SQS porque nadie necesita ver la respuesta palabra por
  palabra, y la cola absorbe picos y reintenta cuando Bedrock limita.
- La concurrencia de Customer Agent Service se limita según la cuota de Bedrock; lo que
  no entra espera en la cola en lugar de fallar.
- Customer Agent Service en Fargate y no Lambda, porque cada llamada espera 10 s al LLM y
  Lambda cobra esa espera.
- SQS entrega al menos una vez, así que Customer Agent Service revisa el `status` antes de
  procesar y no responde dos veces el mismo mensaje.
- Si un mensaje falla varias veces, va a una DLQ y queda `failed`, y el usuario
  ve "intenta de nuevo".
- Dos servicios de Fargate con el mismo código y la misma imagen, porque
  Conversations Service escala con los requests y Customer Agent Service con
  los mensajes en la cola.
- Polling cada 2 s y no WebSocket porque es más simple y Postgres aguanta las
  580 QPS del pico.
- Las tools son funciones dentro de Customer Agent Service. El `user_id` viaja en la cola
  desde el JWT y nunca sale de los argumentos del LLM, así un prompt injection
  no puede leer pedidos de otro usuario.
- Al LLM se le mandan solo los últimos 20 mensajes, para acotar tokens y costo.
- El rate limit por usuario es una consulta a Postgres en Conversations
  Service.
