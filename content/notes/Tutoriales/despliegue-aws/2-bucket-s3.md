---
title: 2. Guardar fotos de pedidos en un bucket S3 desde Lambda
tags:
  - aws
  - lambda
  - s3
  - iam
  - terraform
  - despliegue
  - python
  - tutorial
---

La presente nota continúa [[Tutoriales/despliegue-aws/1-funcion-lambda|la nota anterior]]:
la misma función recibe ahora una foto del pedido por `POST` y la guarda en un
bucket S3.

El contenido se distribuye entonces de la siguiente manera:

1. [Bucket S3 y permiso de escritura](#1-bucket-s3-y-permiso-de-escritura)
2. [Setup del proyecto](#2-setup-del-proyecto)
3. [Despliegue del bucket con Terraform](#3-despliegue-del-bucket-con-terraform)
4. [Validación](#4-validación)
5. [Preguntas de entrevista](#5-preguntas-de-entrevista)

## 1. Bucket S3 y permiso de escritura

S3 guarda archivos (*objetos*) dentro de un *bucket*. Cada objeto se identifica
por una clave, como `photos/A100.jpg`. El bucket es privado: solo accede quien
tiene permiso.

Piezas nuevas respecto a la nota anterior:

- **Bucket S3**: guarda las fotos. Su nombre es único en todo AWS.
- **Permiso `s3:PutObject` en el rol**: la función puede escribir archivos en
  ese bucket y en ningún otro.
- **Ruta `POST /orders/{order_id}/photo`**: llega a la misma función;
  `event["routeKey"]` indica cuál de las dos rutas se llamó.
- **Variable de entorno `BUCKET`**: Terraform pasa el nombre del bucket a la
  función, que lo lee con `os.environ["BUCKET"]`.

![La función guarda la foto en S3](lambda-s3.png)

Con `content-type: image/jpeg`, API Gateway pasa la imagen en `event["body"]`
codificada en base64, y la función la decodifica antes de guardarla.

Sin el permiso de S3 en el rol, `put_object` falla con `AccessDenied`. A
diferencia de los logs, el error es visible: la petición responde
`500 Internal Server Error`.

Pasos de `terraform apply`:

![Lo que hace terraform apply con el bucket S3](terraform-s3.png)

## 2. Setup del proyecto

El proyecto continúa en la carpeta `tienda-lambda`. La función usa `boto3`, el
SDK de AWS para Python, que ya viene instalado en el runtime de Lambda.

Imagen de prueba en la carpeta, con el nombre `foto.jpg` (cualquier `.jpg`):

```bash
cd tienda-lambda
cp ~/Downloads/alguna-imagen.jpg foto.jpg
```

## 3. Despliegue del bucket con Terraform

Archivo `lambda_function.py`:

```python
# lambda_function.py
import base64
import json
import os

import boto3

s3 = boto3.client("s3")
BUCKET = os.environ["BUCKET"]  # Terraform pone aquí el nombre del bucket

ORDERS = {
    "A100": {"product": "Audífonos", "status": "en camino"},
    "A101": {"product": "Teclado", "status": "entregado"},
    "A102": {"product": "Monitor", "status": "preparando"},
}


def lambda_handler(event, context):
    # event["routeKey"] = "GET /orders/{order_id}" o "POST /orders/{order_id}/photo"
    order_id = event["pathParameters"]["order_id"]
    print(f"{event['routeKey']} {order_id}")

    if order_id not in ORDERS:
        return {"statusCode": 404, "body": json.dumps({"detail": "Pedido no encontrado"})}

    if event["routeKey"] == "POST /orders/{order_id}/photo":
        # Con content-type: image/jpeg, API Gateway pasa la imagen en base64
        image = base64.b64decode(event["body"])
        key = f"photos/{order_id}.jpg"
        s3.put_object(Bucket=BUCKET, Key=key, Body=image, ContentType="image/jpeg")
        return {"statusCode": 201, "body": json.dumps({"key": key})}

    return {"statusCode": 200, "body": json.dumps(ORDERS[order_id], ensure_ascii=False)}
```

Archivo `main.tf`:

```terraform
# main.tf
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

# Paso 1: crea el rol para la función
resource "aws_iam_role" "store_service" {
  name = "tienda-lambda-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Paso 2: le da a ese rol permiso de enviar sus print a CloudWatch
resource "aws_iam_role_policy_attachment" "store_service" {
  role       = aws_iam_role.store_service.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Paso 3: crea el grupo en CloudWatch donde se registran los print
resource "aws_cloudwatch_log_group" "store_service" {
  name              = "/aws/lambda/tienda"
  retention_in_days = 7
}

# Paso 4: crea el bucket S3 donde se guardan las fotos
resource "aws_s3_bucket" "photos" {
  bucket_prefix = "tienda-fotos-" # AWS agrega un sufijo para que el nombre sea único
  force_destroy = true            # destroy borra el bucket aunque tenga fotos
}

# Paso 5: le da al rol permiso de guardar fotos en el bucket
resource "aws_iam_role_policy" "store_service_s3" {
  name = "guardar-fotos"
  role = aws_iam_role.store_service.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "s3:PutObject"
      Resource = "${aws_s3_bucket.photos.arn}/*" # cualquier archivo dentro del bucket
    }]
  })
}

# Paso 6: crea la función en AWS Lambda con el código, el rol y el nombre del bucket
data "archive_file" "store_service" {
  type        = "zip"
  source_file = "lambda_function.py"
  output_path = "funcion.zip"
}

resource "aws_lambda_function" "store_service" {
  function_name    = "tienda"
  runtime          = "python3.13"
  handler          = "lambda_function.lambda_handler" # archivo.función
  role             = aws_iam_role.store_service.arn
  filename         = data.archive_file.store_service.output_path
  source_code_hash = data.archive_file.store_service.output_base64sha256

  environment {
    variables = {
      BUCKET = aws_s3_bucket.photos.bucket # os.environ["BUCKET"]
    }
  }

  depends_on = [aws_cloudwatch_log_group.store_service]
}

# Paso 7: crea la API pública de la tienda en API Gateway
resource "aws_apigatewayv2_api" "store_service" {
  name          = "tienda-api"
  protocol_type = "HTTP"
}

# Paso 8: conecta API Gateway con Lambda
resource "aws_apigatewayv2_integration" "store_service" {
  api_id                 = aws_apigatewayv2_api.store_service.id
  integration_type       = "AWS_PROXY" # pasa la petición completa como event
  integration_uri        = aws_lambda_function.store_service.invoke_arn
  payload_format_version = "2.0"
}

# Paso 9: crea la ruta GET /orders/{order_id}
resource "aws_apigatewayv2_route" "get_order" {
  api_id    = aws_apigatewayv2_api.store_service.id
  route_key = "GET /orders/{order_id}"
  target    = "integrations/${aws_apigatewayv2_integration.store_service.id}"
}

# Paso 10: crea la ruta POST /orders/{order_id}/photo hacia la misma función
resource "aws_apigatewayv2_route" "upload_photo" {
  api_id    = aws_apigatewayv2_api.store_service.id
  route_key = "POST /orders/{order_id}/photo"
  target    = "integrations/${aws_apigatewayv2_integration.store_service.id}"
}

# Paso 11: publica la API en una URL (stage); auto_deploy publica cada cambio
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.store_service.id
  name        = "$default"
  auto_deploy = true
}

# Paso 12: da permiso a API Gateway para ejecutar la función
resource "aws_lambda_permission" "store_service" {
  statement_id  = "api-gateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.store_service.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.store_service.execution_arn}/*/*"
}

# Paso 13: imprime la URL de la API y el nombre del bucket
output "url" {
  value = aws_apigatewayv2_api.store_service.api_endpoint
}

output "bucket" {
  value = aws_s3_bucket.photos.bucket
}
```

Creación de los recursos, con confirmación `yes`:

```bash
terraform apply
```

```text
Plan: 12 to add, 0 to change, 0 to destroy.
...
Apply complete! Resources: 12 added, 0 changed, 0 destroyed.

Outputs:

bucket = "tienda-fotos-20261103150211000000000001"
url = "https://abc123xyz.execute-api.us-east-1.amazonaws.com"
```

Si los recursos de la nota anterior siguen creados, el plan muestra solo los
cambios: `3 to add, 1 to change`.

## 4. Validación

Subida de la foto del pedido `A100`:

```bash
URL=$(terraform output -raw url)
curl -X POST $URL/orders/A100/photo \
  -H "content-type: image/jpeg" \
  --data-binary @foto.jpg
```

```text
{"key": "photos/A100.jpg"}
```

Contenido del bucket:

```bash
BUCKET=$(terraform output -raw bucket)
aws s3 ls s3://$BUCKET/photos/
```

```text
2026-11-03 15:05:42      48213 A100.jpg
```

Descarga de la foto para compararla con la original:

```bash
aws s3 cp s3://$BUCKET/photos/A100.jpg descargada.jpg
open descargada.jpg
```

Variaciones:

- `$URL/orders/Z999/photo`: responde el 404 de la función y no guarda nada.
- `curl $URL/orders/A100`: la ruta `GET` sigue respondiendo el pedido.
- Abrir `https://$BUCKET.s3.amazonaws.com/photos/A100.jpg` en el navegador:
  responde `AccessDenied`, porque el bucket es privado.
- Comentar el bloque `aws_iam_role_policy "store_service_s3"` y aplicar: la
  subida responde `Internal Server Error` y `aws logs tail /aws/lambda/tienda`
  muestra `AccessDenied` en `PutObject`.
- Cambiar `Resource` por `"${aws_s3_bucket.photos.arn}/otros/*"` y aplicar: el
  mismo `AccessDenied`, porque `photos/A100.jpg` queda fuera del permiso.

Borrado de los recursos con `terraform destroy` (`12 destroyed`);
`force_destroy` borra también las fotos.

## 5. Preguntas de entrevista

- **¿Qué es un bucket y qué es una clave en S3?**\
  El bucket es el contenedor con nombre único global; la clave es la ruta del objeto dentro de él, como `photos/A100.jpg`. No hay carpetas reales: `photos/` es parte de la clave.
- **¿Por qué el permiso apunta a `bucket/*` y no al bucket?**\
  `PutObject` actúa sobre objetos, y el ARN de un objeto es `arn-del-bucket/clave`. El ARN del bucket solo sirve para acciones sobre el bucket, como listarlo.
- **¿Por qué el nombre del bucket llega por variable de entorno?**\
  El nombre lo genera AWS al crear el bucket; la variable evita escribirlo en el código y permite usar otro bucket por entorno.
- **¿Qué pasa al subir una imagen de 20 MB por esta ruta?**\
  Falla: API Gateway acepta hasta 10 MB y Lambda hasta 6 MB por petición. Para archivos grandes, la función devuelve una *presigned URL* y el cliente sube directo a S3.
- **¿Qué es una presigned URL?**\
  Una URL temporal firmada con los permisos de quien la genera; permite subir o descargar un objeto privado sin credenciales de AWS.
- **¿Cómo se sirven las fotos al público sin abrir el bucket?**\
  Con CloudFront delante del bucket, que es el único con permiso de leerlo, o con presigned URLs de lectura.
