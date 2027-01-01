---
title: Retiros de saldo
tags:
  - system-design
  - aws
  - pagos
  - concurrencia
  - entrevistas
---

Diseñe el sistema de retiros de una plataforma de pagos a contractors, como
Deel. Cada contractor tiene un saldo que crece cuando las empresas para las
que trabaja le pagan sus facturas. El contractor puede ver su saldo y pedir un retiro a su cuenta de
banco, que se paga a través de un proveedor de pagos externo y tarda de minutos
a días en confirmarse. Hay 500 000 contractors activos, cada uno recibe 4 pagos
y pide 2 retiros al mes, y revisa su saldo 5 veces al día. Un retiro nunca se
puede pagar dos veces y el saldo nunca puede quedar negativo.

## 1. Requisitos

**Funcionales**

- Ver el saldo y el historial de movimientos
- Pedir un retiro a la cuenta de banco
- Ver el estado de un retiro (`pending`, `processing`, `paid`, `failed`)
- Si el banco rechaza el retiro, el dinero vuelve al saldo

**No funcionales**

- Un retiro no se paga dos veces, aunque la app del contractor reintente o el proveedor
  mande el mismo webhook varias veces
- El saldo nunca queda negativo, aunque lleguen dos retiros al mismo tiempo
- Cada movimiento de dinero queda registrado para auditoría
- Los montos son exactos, sin errores de redondeo

**Asumimos**

- A fin de mes los retiros se concentran, pico ×20
- Cada movimiento ocupa unos 300 B

## 2. Estimación

**Escrituras**

```
retiros      = 500k contractors × 2 retiros / 2 592 000 s
             = 0.4 QPS, pico ×20 = 8 QPS

pagos        = 500k contractors × 4 pagos / 2 592 000 s
             = 0.8 QPS
```

**Lecturas**

```
saldo        = 500k contractors × 5 consultas / 86 400 s
             = 29 QPS, pico ×10 = 290 QPS
```

**Storage** (cada retiro escribe 2 movimientos, el débito y su posible reverso)

```
movimientos  = 500k contractors × (4 pagos + 2 retiros × 2) × 12 meses × 300 B
             = 14.4 GB/año
```

- 30 QPS de promedio, así que la API va en Fargate.
- Todo cabe en una sola Postgres. El reto no es la escala, es la
  concurrencia y no perder ni duplicar dinero.

## 3. API

```
GET    /balance                       saldo actual (JWT)
GET    /ledger?cursor=                historial de movimientos (JWT)
POST   /withdrawals                   pedir un retiro, responde 202 (JWT + Idempotency-Key)
GET    /withdrawals/{id}              estado del retiro (JWT)
POST   /webhooks/provider             confirmación del proveedor (firma HMAC)
```

```
accounts
  id               uuid          PK
  contractor_id    uuid          único
  currency         char(3)
  balance_cents    bigint        >= 0
  updated_at       timestamptz

withdrawals
  id               uuid          PK
  account_id       uuid          FK accounts
  amount_cents     bigint
  status           text          índice (status, created_at)
  idempotency_key  text          único (account_id, idempotency_key)
  provider_ref     text
  failure_code     text
  created_at       timestamptz
  updated_at       timestamptz

ledger
  id               bigint        PK
  account_id       uuid          FK accounts, índice (account_id, created_at)
  amount_cents     bigint
  type             text
  withdrawal_id    uuid          FK withdrawals
  created_at       timestamptz
```

- `status` es `pending`, `processing`, `paid` o `failed`, y `type` es
  `credit`, `debit` o `reversal`.
- Los montos van en centavos, nunca en `float`, y el `debit` es negativo.

## 4. Arquitectura

![Arquitectura de retiros de saldo](assets/retiros-arquitectura.png)

**El proveedor de pagos**

El proveedor (Wise, Stripe, Payoneer) conecta con los bancos de cada país. Deel
tiene dinero en su cuenta del proveedor y le pide transferencias por API.

- `POST /payouts` con `Idempotency-Key: <withdrawal.id>` crea el pago y
  responde al instante `{ "id": "po_123", "status": "pending" }`. El `po_123`
  se guarda en `withdrawals.provider_ref`, y la misma key devuelve el mismo
  pago sin crear otro.
- Cuando el banco termina, de minutos a días después, el proveedor llama a
  `POST /webhooks/provider` con `paid` o `failed` y un código de error, firmado
  con HMAC.
- `GET /payouts/po_123` devuelve el estado cuando Deel lo consulte.

**Retirar $800 a su banco**

1. El contractor tiene $1,000 en `accounts.balance_cents` y aprieta "Retirar
   $800".
2. Payouts Service, en una sola transacción
   - En `withdrawals` inserta `amount_cents = 800` y `status = pending`

     ```sql
     INSERT INTO withdrawals (account_id, amount_cents, status, idempotency_key)
     VALUES ($account_id, 80000, 'pending', $idempotency_key);
     ```

   - En `accounts` actualiza `balance_cents = balance_cents - 800`, solo si el
     saldo alcanza

     ```sql
     UPDATE accounts
     SET balance_cents = balance_cents - 80000
     WHERE id = $account_id AND balance_cents >= 80000;
     ```

   - En `ledger` inserta `type = debit` y `amount_cents = -800`

     ```sql
     INSERT INTO ledger (account_id, type, amount_cents, withdrawal_id)
     VALUES ($account_id, 'debit', -80000, $withdrawal_id);
     ```

3. Payout Worker
   - En `withdrawals` selecciona y bloquea un retiro donde `status = pending`,
     saltando los que ya bloqueó otro worker

     ```sql
     SELECT id, account_id, amount_cents
     FROM withdrawals
     WHERE status = 'pending'
     ORDER BY created_at
     LIMIT 1
     FOR UPDATE SKIP LOCKED;
     ```

   - En `withdrawals` actualiza `status = processing`

     ```sql
     UPDATE withdrawals
     SET status = 'processing'
     WHERE id = $withdrawal_id;
     ```

   - le pide al proveedor que transfiera $800 desde la cuenta de Deel a la del
     contractor
4. El proveedor transfiere y avisa a Deel con un webhook.
5. Payouts Service, en `withdrawals` actualiza `status = paid`, solo si
   `status = processing`

   ```sql
   UPDATE withdrawals
   SET status = 'paid'
   WHERE id = $withdrawal_id AND status = 'processing';
   ```

**Decisiones**

- `UPDATE` atómico para el saldo, porque la base revisa y descuenta en un solo
  paso y dos retiros simultáneos no pueden pasar los dos. `SELECT ... FOR
  UPDATE` serviría si hubiera que leer el saldo y aplicar reglas en el código
  antes de escribir.
- Idempotencia en dos niveles. El `Idempotency-Key` evita que un reintento de
  la app cree dos retiros, y `withdrawal.id` evita que un reintento del worker
  pague dos veces en el proveedor.
- La tabla `withdrawals` hace de cola con `SKIP LOCKED`, porque a 8 QPS no
  hace falta SQS. Varios workers toman retiros distintos sin pisarse.
- El ledger nunca se edita, solo se le agregan filas. El saldo es la suma del
  ledger guardada en `balance_cents` para leerla rápido.

## 5. Preguntas de seguimiento

- **¿Qué pasa si llegan dos retiros de $800 con saldo de $1,000?**\
  Los dos ejecutan el `UPDATE` atómico, Postgres bloquea la fila para el
  segundo hasta que el primero hace commit, y el segundo ve $200 y afecta 0
  filas.
- **¿Por qué no leer el saldo, restar en el código y guardar?**\
  Porque entre la lectura y la escritura otra petición puede leer el mismo
  saldo, y las dos restan sobre $1,000.
- **¿Qué es una clave de idempotencia?**\
  Un id que manda la app del contractor para que repetir la misma petición dé el mismo
  resultado sin ejecutar la acción dos veces.
- **¿Por qué un ledger y no solo la columna de saldo?**\
  Porque deja el historial de cada movimiento para auditar y permite
  recalcular el saldo si algo falla.
- **¿Qué pasa si el banco rechaza el retiro?**\
  El saldo ya se descontó, así que hay que devolverlo. En una transacción, en
  `withdrawals` actualiza `status = failed` y `failure_code` solo si
  `status = processing`, en `accounts` suma los $800 a `balance_cents`, y en
  `ledger` inserta un `reversal` de +800. No se borra nada. Si el error es
  reintentable, el worker reintenta con el mismo `withdrawal.id`.

  ```sql
  UPDATE withdrawals
  SET status = 'failed', failure_code = $code
  WHERE id = $withdrawal_id AND status = 'processing';

  UPDATE accounts
  SET balance_cents = balance_cents + 80000
  WHERE id = $account_id;

  INSERT INTO ledger (account_id, type, amount_cents, withdrawal_id)
  VALUES ($account_id, 'reversal', 80000, $withdrawal_id);
  ```

- **¿Qué pasa si el worker se cae después de pedirle el pago al proveedor?**\
  El retiro queda en `processing` y no se sabe si el proveedor lo recibió. Si
  lo recibió, el webhook llega a Payouts Service y lo marca `paid`. Si no, se
  vuelve a mandar con el mismo `withdrawal.id`, y el proveedor devuelve el pago
  existente en vez de crear otro. Nunca se devuelve el saldo sin que el
  proveedor confirme `failed`.
- **¿Qué pasa si el webhook nunca llega?**\
  Un job de reconciliación corre cada 15 minutos, toma los retiros en
  `processing` con `updated_at` de hace más de una hora y consulta
  `GET /payouts/{provider_ref}`. Aplica el mismo `UPDATE` condicionado a
  `status = processing` que el webhook, así no importa cuál llegue primero.

  ```sql
  SELECT id, provider_ref
  FROM withdrawals
  WHERE status = 'processing' AND updated_at < now() - interval '1 hour';
  ```

- **¿Qué pasa si el webhook llega repetido o alguien manda uno falso?**\
  Payouts Service recalcula `HMAC-SHA256(secreto, timestamp + body)` con el
  secreto que solo conocen Deel y el proveedor, y lo compara con el header de
  firma. Si no coincide o el timestamp tiene más de 5 minutos, responde 401 y no
  toca la base. Si es válido, aplica el `UPDATE` condicionado a
  `status = processing`. Un duplicado afecta 0 filas y responde 200 igual, para
  que el proveedor deje de reintentar.
- **¿Qué cambia si crece ×100?**\
  Retiros pasan a 800 QPS en pico. Se agrega SQS con el patrón outbox y se
  particiona por `account_id`, porque los retiros de cuentas distintas no
  chocan entre sí.
