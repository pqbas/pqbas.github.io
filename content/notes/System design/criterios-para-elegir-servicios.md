---
title: Criterios para elegir servicios
tags:
  - system-design
  - aws
  - costos
  - entrevistas
---

Reglas simples para decidir qué servicio usar a partir de los números de la
estimación. Se parte siempre del default más simple y se cambia solo si un
número o una restricción lo obliga. Los números de entrada salen de
[[System design/constantes-para-estimar|las constantes para estimar]].

## 1. La regla corta

| Pieza          | Default                    | Se cambia cuando                                     |
| -------------- | -------------------------- | ---------------------------------------------------- |
| Cómputo        | Lambda                     | El promedio pasa de 10 RPS, o hay una restricción    |
| Base de datos  | Una Postgres administrada  | Hace falta disponibilidad, lecturas o escrituras     |
| Disco de RDS   | gp3                        | Se necesitan más IOPS de las que da gp3              |
| Caché          | Ninguna                    | Postgres se acerca a su límite de lecturas           |

## 2. Cómputo: Lambda, Fargate o EC2

Se decide con el **RPS promedio del día**, no con el pico. El promedio ya
descuenta las horas sin tráfico, que es justo donde Lambda no cobra.

| RPS promedio              | Servicio | Por qué                                                     |
| ------------------------- | -------- | ----------------------------------------------------------- |
| Menos de 10               | Lambda   | Cuesta menos que una tarea encendida y no hay nada que administrar |
| Entre 10 y 50, sostenido  | Fargate  | El costo fijo ya es menor que pagar por invocación          |
| Más de 50, constante 24/7 | EC2      | La tarifa plana es la más barata con la CPU bien usada; a cambio, administras el servidor |

De dónde sale el corte de 10 RPS:

```text
Lambda  ≈ $5 × RPS promedio al mes   (512 MB, 100 ms, con API Gateway HTTP)
Fargate ≈ $35 fijo al mes            (1 tarea de 0.5 vCPU + ALB)
        ≈ $55 fijo al mes            (2 tareas, por disponibilidad)

Se cruzan entre 7 y 11 RPS → se redondea a 10
```

Cada RPS sostenido son unas 2.6 millones de peticiones al mes.

Restricciones que mandan sobre el RPS:

| Restricción                                       | Servicio            |
| ------------------------------------------------- | ------------------- |
| Procesos de más de 15 minutos                     | Fargate             |
| Conexiones abiertas permanentes, como WebSockets propios | Fargate      |
| GPU, control del sistema operativo o software especial | EC2            |

Cuántas instancias de Lambda hay abiertas a la vez sale de la ley de Little,
no del RPS:

```text
instancias simultáneas = RPS × duración de la petición
2.9 RPS × 0.1 s ≈ 0.29 → una sola instancia caliente atiende todo
```

## 3. Base de datos

El default es **una sola Postgres administrada** (RDS, Aurora o Neon), siempre
como servicio aparte de la API. Se elige otra tecnología solo con un motivo:

| Necesidad                                        | Servicio                        |
| ------------------------------------------------ | ------------------------------- |
| Accesos simples por clave a escala enorme        | DynamoDB                        |
| Caché, sesiones, contadores                      | Redis, al lado de Postgres      |
| Escrituras masivas, como logs o métricas         | Cassandra o ScyllaDB            |
| Búsqueda de texto avanzada                       | OpenSearch                      |
| Analítica sobre muchos datos                     | Snowflake, BigQuery o Redshift  |

Se agregan más bases en este orden, cada una por un motivo concreto:

| Paso | Qué se agrega               | Cuándo                                                   |
| ---- | --------------------------- | -------------------------------------------------------- |
| 1    | Réplica en espera, Multi-AZ | La app no puede caerse horas; suele ser lo primero en producción |
| 2    | Réplicas de lectura         | Las lecturas pasan de 3 000 a 5 000/s aun con índices, caché y una máquina grande |
| 3    | Particionar, *sharding*     | Las escrituras saturan la principal o los datos pasan de unos 10 TB |

Por tamaño casi nunca hace falta otra base:

| Tamaño        | Qué hacer                                                     |
| ------------- | ------------------------------------------------------------- |
| Menos de 1 TB | Una base, sin pensarlo                                        |
| 1 a 10 TB     | Una base, con particionado de tablas dentro de Postgres       |
| Más de 10 TB  | Repartir entre bases o mover lo histórico a un *warehouse*    |

La RAM se elige aparte: los datos que se consultan seguido y sus índices
deberían caber en memoria.

## 4. Disco de RDS

**gp3** es el default:

| Qué                     | Valor                                         |
| ----------------------- | --------------------------------------------- |
| Tamaño                  | De 20 GB a 64 TB; solo crece, nunca se achica |
| IOPS base               | 3 000 bajo 400 GB, 12 000 desde 400 GB        |
| Rendimiento base        | 125 MB/s bajo 400 GB, 500 MB/s desde 400 GB   |
| Precio                  | Unos $0.115/GB al mes, el doble con Multi-AZ  |

Se cambia a io2 solo si una base muy cargada necesita más IOPS de las que da
gp3. La instancia también limita: una `micro` no sostiene las IOPS del disco.

## 5. Caché

Sin caché al inicio. Redis entra solo si pasa una de estas cosas:

- Postgres se acerca a su límite de lecturas
- Hace falta guardar sesiones o limitar peticiones por usuario

Si cada usuario lee solo sus datos y estos cambian seguido, la caché se
reutiliza poco y obliga a invalidar en cada escritura.

## 6. Aplicado a la todo-app

| Dato                 | Valor          | Decisión                                   |
| -------------------- | -------------- | ------------------------------------------ |
| RPS promedio         | 2.9            | Lambda, unos $15 al mes                     |
| Datos en 5 años      | unos 27 GB     | Una Postgres con 20 a 50 GB de gp3          |
| Disponibilidad       | No perder datos | Multi-AZ y backups automáticos             |
| Lecturas por segundo | 23 en el pico  | Sin caché ni réplicas                       |

## 7. De dónde salen

| Fuente                                                        | Qué aporta                                    |
| ------------------------------------------------------------- | --------------------------------------------- |
| Precios públicos de AWS, us-east-1                            | Los costos de Lambda, Fargate, ALB, RDS y gp3 |
| BBVA, *Economics of Serverless*                               | El punto de quiebre entre Lambda y servidores |
| AWS, *A FinOps Guide to Comparing Containers and Serverless Functions for Compute* | Cuándo conviene cada modelo de cómputo |

Los precios cambian; los cortes de 10 y 50 RPS son aproximados y sirven para
decidir rápido, no para presupuestar.
