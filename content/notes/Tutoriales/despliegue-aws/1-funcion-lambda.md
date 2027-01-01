---
title: 1. Desplegar una función en AWS Lambda con API Gateway y Terraform
tags:
  - aws
  - lambda
  - api-gateway
  - terraform
  - despliegue
  - python
  - tutorial
---

La presente nota es el primer tutorial de la serie de despliegue en AWS: la
consulta de pedidos de la tienda como función de Lambda detrás de API Gateway,
descrita en Terraform. Cada nota siguiente agrega un concepto.

El contenido se distribuye entonces de la siguiente manera:

1. [Función Lambda detrás de API Gateway](#1-función-lambda-detrás-de-api-gateway)
2. [Setup de la cuenta](#2-setup-de-la-cuenta)
3. [Despliegue de la función con Terraform](#3-despliegue-de-la-función-con-terraform)
4. [Validación](#4-validación)
5. [Preguntas de entrevista](#5-preguntas-de-entrevista)

## 1. Función Lambda detrás de API Gateway

Lambda ejecuta una función de Python por cada petición, sin servidor que
administrar; el cobro es por ejecución. La función recibe la
petición como un diccionario (`event`) y devuelve otro (`statusCode`, `body`).

Piezas del despliegue:

- **Rol IAM**: lo que la función puede hacer; por ahora, escribir logs en
  CloudWatch.
- **Función Lambda**: el código, subido como `.zip`.
- **API Gateway**: la URL pública. Cada ruta, como `GET /orders/{order_id}`,
  convierte la petición en un `event` y llama a la función.

![Una función Lambda detrás de API Gateway](lambda-api.png)

AWS revisa dos permisos en cada petición:

1. **Invocación desde API Gateway**: la política de la función indica quién
   puede ejecutarla, solo `tienda-api`. Sin ella, la respuesta es
   `500 Internal Server Error`.
2. **Escritura de logs**: el rol indica qué puede hacer la función. Sin ese
   permiso, la función responde, pero los logs se pierden.

![Las dos revisiones de permisos de una petición](permisos-lambda.png)

Terraform compara `main.tf` con lo que existe en AWS y crea, cambia o borra lo
necesario. Pasos de `terraform apply`:

![Lo que hace terraform apply, paso a paso](terraform-lambda.png)

## 2. Setup de la cuenta

Inicio de sesión en la AWS CLI; Terraform usa las mismas credenciales:

```bash
aws login
aws sts get-caller-identity
```

```text
{
    "UserId": "AIDA...",
    "Account": "123456789012",
    "Arn": "arn:aws:iam::123456789012:user/..."
}
```

Presupuesto con aviso por correo cuando el gasto del mes pasa 4 USD, en su
propia carpeta para que siga activo al borrar la función. Archivo
`presupuesto/main.tf`, con el correo propio:

```terraform
# main.tf
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

resource "aws_budgets_budget" "limite" {
  name         = "limite-5-usd"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Correo cuando el gasto real del mes pasa el 80% (4 USD)
  notification {
    notification_type          = "ACTUAL"
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    subscriber_email_addresses = ["su-correo@gmail.com"]
  }
}
```

```bash
cd presupuesto
terraform init
terraform apply
cd ..
```

## 3. Despliegue de la función con Terraform

Carpeta del proyecto:

```bash
mkdir tienda-lambda
cd tienda-lambda
```

Archivo `lambda_function.py`:

```python
# lambda_function.py
import json

ORDERS = {
    "A100": {"product": "Audífonos", "status": "en camino"},
    "A101": {"product": "Teclado", "status": "entregado"},
    "A102": {"product": "Monitor", "status": "preparando"},
}


def lambda_handler(event, context):
    # API Gateway llena {order_id} de la ruta GET /orders/{order_id}
    # event["pathParameters"] = {"order_id": "A100"}
    order_id = event["pathParameters"]["order_id"]
    print(f"Consultando el pedido {order_id}")

    if order_id not in ORDERS:
        return {"statusCode": 404, "body": json.dumps({"detail": "Pedido no encontrado"})}

    return {"statusCode": 200, "body": json.dumps(ORDERS[order_id], ensure_ascii=False)}
```

Archivo `main.tf`, en la misma carpeta:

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

# Paso 4: crea la función en AWS Lambda con el código comprimido y el rol
data "archive_file" "store_service" {
  type        = "zip"
  source_file = "lambda_function.py"
  output_path = "funcion.zip"
}

resource "aws_lambda_function" "store_service" {
  function_name = "tienda"
  runtime       = "python3.13"
  handler       = "lambda_function.lambda_handler" # archivo.función
  role          = aws_iam_role.store_service.arn
  filename      = data.archive_file.store_service.output_path
  # Si el código cambia, el hash cambia y Terraform sube la versión nueva
  source_code_hash = data.archive_file.store_service.output_base64sha256

  depends_on = [aws_cloudwatch_log_group.store_service]
}

# Paso 5: crea la API pública de la tienda en API Gateway
resource "aws_apigatewayv2_api" "store_service" {
  name          = "tienda-api"
  protocol_type = "HTTP"
}

# Paso 6: conecta API Gateway con Lambda
resource "aws_apigatewayv2_integration" "store_service" {
  api_id                 = aws_apigatewayv2_api.store_service.id
  integration_type       = "AWS_PROXY" # pasa la petición completa como event
  integration_uri        = aws_lambda_function.store_service.invoke_arn
  payload_format_version = "2.0"
}

# Paso 7: crea la ruta GET /orders/{order_id}
resource "aws_apigatewayv2_route" "get_order" {
  api_id    = aws_apigatewayv2_api.store_service.id
  route_key = "GET /orders/{order_id}"
  target    = "integrations/${aws_apigatewayv2_integration.store_service.id}"
}

# Paso 8: publica la API en una URL (stage); auto_deploy publica cada cambio
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.store_service.id
  name        = "$default"
  auto_deploy = true
}

# Paso 9: da permiso a API Gateway para ejecutar la función
resource "aws_lambda_permission" "store_service" {
  statement_id  = "api-gateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.store_service.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.store_service.execution_arn}/*/*"
}

# Paso 10: imprime la URL de la API
output "url" {
  value = aws_apigatewayv2_api.store_service.api_endpoint
}
```

Archivo `.gitignore`:

```text
.terraform/
*.tfstate*
funcion.zip
```

Descarga de los providers, solo la primera vez:

```bash
terraform init
```

Vista previa de lo que se va a crear:

```bash
terraform plan
```

```text
  # aws_lambda_function.store_service will be created
  + resource "aws_lambda_function" "store_service" {
      + function_name = "tienda"
      + runtime       = "python3.13"
      ...
Plan: 10 to add, 0 to change, 0 to destroy.
```

Creación de los recursos, con confirmación `yes`:

```bash
terraform apply
```

```text
Apply complete! Resources: 10 added, 0 changed, 0 destroyed.

Outputs:

url = "https://abc123xyz.execute-api.us-east-1.amazonaws.com"
```

`terraform.tfstate` guarda qué recursos creó Terraform; así sabe qué cambiar o
borrar después. En la consola, Lambda → `tienda` → Configuration → Permissions
muestra los dos permisos: el rol `tienda-lambda-role` y la regla `api-gateway`.

## 4. Validación

```bash
URL=$(terraform output -raw url)
curl $URL/orders/A100
```

```text
{"product": "Audífonos", "status": "en camino"}
```

Los `print` van a CloudWatch Logs:

```bash
aws logs tail /aws/lambda/tienda
```

```text
2026-11-03T15:02:11 START RequestId: 8f1c... Version: $LATEST
2026-11-03T15:02:11 Consultando el pedido A100
2026-11-03T15:02:11 END RequestId: 8f1c...
2026-11-03T15:02:11 REPORT RequestId: 8f1c...  Duration: 1.52 ms  Billed Duration: 2 ms  Memory Size: 128 MB  Init Duration: 98.31 ms
```

Variaciones:

- `$URL/orders/Z999`: responde el 404 de la función.
- `$URL/returns`: responde `{"message":"Not Found"}` desde API Gateway, sin
  llamar a la función.
- Repetir el `curl`: `Init Duration` desaparece de los logs; solo aparece en el
  *cold start*, cuando AWS prepara el entorno.
- Agregar `A103` a `ORDERS` y ejecutar `terraform apply`: el plan muestra
  `1 to change`.
- Comentar el bloque `aws_lambda_permission` y aplicar: el `curl` responde
  `500 Internal Server Error`.
- Agregar `raise Exception("falla")` en `lambda_handler` y aplicar: el traceback
  aparece en los logs.

Borrado de los recursos con `terraform destroy` (`10 destroyed`); el
presupuesto sigue activo porque tiene su propio state.

## 5. Preguntas de entrevista

- **¿Qué es un cold start y cuándo ocurre?**\
  El tiempo que tarda AWS en crear el entorno de la función; ocurre en la primera petición o cuando hay más tráfico que entornos disponibles.
- **¿Por qué el diccionario `ORDERS` no sirve para guardar datos nuevos?**\
  La función no tiene estado: cada entorno tiene su copia en memoria y AWS los destruye cuando quiere. Los datos se guardan fuera, por ejemplo en DynamoDB.
- **¿Para qué sirve el rol de ejecución?**\
  Define a qué servicios de AWS puede acceder la función; sin permisos, ni siquiera puede escribir logs.
- **¿Qué guarda el archivo `terraform.tfstate` y dónde vive en un equipo?**\
  La relación entre cada `resource` y el recurso real en AWS; en un equipo se guarda en un bucket S3 compartido, no en la laptop.
- **¿Qué pasa si alguien cambia un recurso a mano en la consola?**\
  El siguiente `terraform plan` detecta la diferencia (*drift*) y `apply` lo devuelve a lo que dice el código.
- **¿Cuándo no conviene Lambda?**\
  Procesos largos o siempre encendidos, como WebSockets o un modelo grande cargado en GPU; ahí conviene un contenedor o una instancia.
- **¿Por qué poner API Gateway delante de Lambda?**\
  Da rutas hacia una o varias funciones, además de autenticación, límites de tráfico y dominio propio.
- **¿Qué diferencia hay entre un 404 de API Gateway y uno de la función?**\
  El de API Gateway (`{"message":"Not Found"}`) significa que la ruta no existe y la función nunca se ejecutó; el de la función lo devuelve su código.
