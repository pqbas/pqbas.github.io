---
title: 3. Empaquetar la función de Lambda como imagen de Docker
tags:
  - aws
  - lambda
  - docker
  - ecr
  - terraform
  - despliegue
  - python
  - tutorial
---

La presente nota continúa [[Tutoriales/despliegue-aws/2-bucket-s3|la nota anterior]]:
la misma función, con las mismas rutas y el mismo bucket, se empaqueta como
imagen de Docker en lugar de `.zip`. Lambda la descarga desde ECR, el registro
de imágenes de AWS.

El contenido se distribuye entonces de la siguiente manera:

1. [Imagen de Docker en ECR](#1-imagen-de-docker-en-ecr)
2. [Despliegue de la imagen con Terraform](#2-despliegue-de-la-imagen-con-terraform)
3. [Validación](#3-validación)
4. [Preguntas de entrevista](#4-preguntas-de-entrevista)

## 1. Imagen de Docker en ECR

Una imagen de Docker contiene el sistema operativo, el runtime de Python y el
código. El `Dockerfile` describe cómo construirla; `docker build` la crea y
`docker push` la sube a un repositorio de ECR. Lambda ejecuta un contenedor de
esa imagen por cada entorno, igual que antes con el `.zip`.

Piezas nuevas respecto a la nota anterior:

- **`Dockerfile`**: parte de la imagen base de AWS para Lambda con Python 3.13,
  que ya trae `boto3` y el cliente que conecta el contenedor con Lambda.
- **Repositorio ECR `tienda`**: guarda las imágenes. Cada imagen se identifica
  por su *digest* (`sha256:...`), un hash de su contenido.
- **Función con `package_type = "Image"`**: Lambda recibe `image_uri` en lugar
  de `filename`; `runtime` y `handler` pasan al `Dockerfile`.
- **Provider `kreuzwerker/docker`**: Terraform ejecuta el `docker build` y el
  `docker push` dentro del mismo `terraform apply`.

![La imagen de Docker de la máquina local a ECR y de ECR a Lambda](lambda-docker.png)

La imagen se construye para `linux/arm64`, la arquitectura de los Mac con Apple
Silicon y de las Lambda `arm64` (Graviton). La función declara la misma
arquitectura; si no coinciden, la función no arranca.

Pasos de `terraform apply`:

![Lo que hace terraform apply con la imagen de Docker](terraform-docker.png)

## 2. Despliegue de la imagen con Terraform

El proyecto continúa en la carpeta `tienda-lambda`. `lambda_function.py` queda igual que en la nota anterior.

Archivo `Dockerfile`:

```dockerfile
# Dockerfile
FROM public.ecr.aws/lambda/python:3.13

# LAMBDA_TASK_ROOT = /var/task, la carpeta donde Lambda busca el código
COPY lambda_function.py ${LAMBDA_TASK_ROOT}

# archivo.función que Lambda ejecuta por cada petición
CMD ["lambda_function.lambda_handler"]
```

Archivo `.dockerignore`, para que `docker build` no copie al contexto los
providers de Terraform ni la foto:

```text
.terraform/
*.tfstate*
*.jpg
```

Construcción y prueba local de la imagen:

```bash
docker build -t tienda .
docker run --rm -p 9000:8080 -e BUCKET=prueba tienda # Ctrl+C lo detiene
```

La imagen base incluye un emulador de Lambda en el puerto `8080`. En otra
terminal, invocación con un `event` como el que envía API Gateway:

```bash
curl localhost:9000/2015-03-31/functions/function/invocations \
  -d '{"routeKey": "GET /orders/{order_id}", "pathParameters": {"order_id": "A100"}}'
```

```text
{"statusCode": 200, "body": "{\"product\": \"Audífonos\", \"status\": \"en camino\"}"}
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
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

# Usuario y contraseña temporales de ECR, para que Terraform haga docker push
data "aws_ecr_authorization_token" "token" {}

provider "docker" {
  registry_auth {
    address  = data.aws_ecr_authorization_token.token.proxy_endpoint
    username = data.aws_ecr_authorization_token.token.user_name
    password = data.aws_ecr_authorization_token.token.password
  }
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

# Paso 6: crea el repositorio en ECR donde se guarda la imagen
resource "aws_ecr_repository" "store_service" {
  name         = "tienda"
  force_delete = true # destroy borra el repositorio aunque tenga imágenes
}

# Paso 7: construye la imagen con el Dockerfile (docker build)
resource "docker_image" "store_service" {
  name = "${aws_ecr_repository.store_service.repository_url}:latest"
  build {
    context  = "."
    platform = "linux/arm64"
  }
  # Si el código o el Dockerfile cambian, Terraform construye la imagen de nuevo
  triggers = {
    code       = filesha256("lambda_function.py")
    dockerfile = filesha256("Dockerfile")
  }
}

# Paso 8: sube la imagen al repositorio (docker push)
resource "docker_registry_image" "store_service" {
  name = docker_image.store_service.name
  triggers = {
    image_id = docker_image.store_service.image_id
  }
}

# Paso 9: crea la función en AWS Lambda a partir de la imagen
resource "aws_lambda_function" "store_service" {
  function_name = "tienda"
  package_type  = "Image"
  architectures = ["arm64"] # la misma plataforma del build
  role          = aws_iam_role.store_service.arn
  # repositorio@sha256:...; cada imagen nueva tiene otro digest y Lambda se actualiza
  image_uri = "${aws_ecr_repository.store_service.repository_url}@${docker_registry_image.store_service.sha256_digest}"

  environment {
    variables = {
      BUCKET = aws_s3_bucket.photos.bucket # os.environ["BUCKET"]
    }
  }

  depends_on = [aws_cloudwatch_log_group.store_service]
}

# Paso 10: crea la API pública de la tienda en API Gateway
resource "aws_apigatewayv2_api" "store_service" {
  name          = "tienda-api"
  protocol_type = "HTTP"
}

# Paso 11: conecta API Gateway con Lambda
resource "aws_apigatewayv2_integration" "store_service" {
  api_id                 = aws_apigatewayv2_api.store_service.id
  integration_type       = "AWS_PROXY" # pasa la petición completa como event
  integration_uri        = aws_lambda_function.store_service.invoke_arn
  payload_format_version = "2.0"
}

# Paso 12: crea la ruta GET /orders/{order_id}
resource "aws_apigatewayv2_route" "get_order" {
  api_id    = aws_apigatewayv2_api.store_service.id
  route_key = "GET /orders/{order_id}"
  target    = "integrations/${aws_apigatewayv2_integration.store_service.id}"
}

# Paso 13: crea la ruta POST /orders/{order_id}/photo hacia la misma función
resource "aws_apigatewayv2_route" "upload_photo" {
  api_id    = aws_apigatewayv2_api.store_service.id
  route_key = "POST /orders/{order_id}/photo"
  target    = "integrations/${aws_apigatewayv2_integration.store_service.id}"
}

# Paso 14: publica la API en una URL (stage); auto_deploy publica cada cambio
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.store_service.id
  name        = "$default"
  auto_deploy = true
}

# Paso 15: da permiso a API Gateway para ejecutar la función
resource "aws_lambda_permission" "store_service" {
  statement_id  = "api-gateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.store_service.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.store_service.execution_arn}/*/*"
}

# Paso 16: imprime la URL de la API y el nombre del bucket
output "url" {
  value = aws_apigatewayv2_api.store_service.api_endpoint
}

output "bucket" {
  value = aws_s3_bucket.photos.bucket
}
```

Descarga del provider de Docker, nuevo en esta nota:

```bash
terraform init
```

Creación de los recursos, con confirmación `yes`:

```bash
terraform apply
```

```text
Plan: 15 to add, 0 to change, 0 to destroy.
...
docker_image.store_service: Creating...
docker_registry_image.store_service: Creating...
...
Apply complete! Resources: 15 added, 0 changed, 0 destroyed.

Outputs:

bucket = "tienda-fotos-20261103230512000000000001"
url = "https://abc123xyz.execute-api.us-east-1.amazonaws.com"
```

## 3. Validación

Las mismas peticiones de la nota anterior:

```bash
URL=$(terraform output -raw url)
curl $URL/orders/A100
curl -X POST $URL/orders/A100/photo \
  -H "content-type: image/jpeg" \
  --data-binary @foto.jpg
```

```text
{"product": "Audífonos", "status": "en camino"}
{"key": "photos/A100.jpg"}
```

Imagen en el repositorio; Lambda → `tienda` → Image muestra el mismo digest:

```bash
aws ecr describe-images --repository-name tienda \
  --query 'imageDetails[].[imageTags[0], imageDigest, imageSizeInBytes]'
```

```text
[
    [
        "latest",
        "sha256:3f9a...",
        199402113
    ]
]
```

Variaciones:

- Agregar `A103` a `ORDERS` y aplicar: el plan reconstruye la imagen, la sube y
  muestra `1 to change` en la función por el nuevo digest.
- Repetir `terraform apply` sin cambios: `No changes`, porque los `triggers` no
  cambiaron y no hay build.
- `aws logs tail /aws/lambda/tienda` después de la primera petición:
  `Init Duration` del cold start, para compararlo con el de la nota 1.
- Cambiar `platform` a `linux/amd64` sin cambiar `architectures` y aplicar: la
  petición responde `Internal Server Error` y los logs muestran
  `exec format error`.
- Agregar `RUN pip install requests` al `Dockerfile` antes del `COPY` y
  aplicar: la librería queda dentro de la imagen, sin capas ni `.zip` aparte.

Borrado de los recursos con `terraform destroy` (`15 destroyed`);
`force_delete` borra también las imágenes de ECR.

## 4. Preguntas de entrevista

- **¿Cuándo conviene una imagen en lugar de un `.zip`?**\
  Cuando las dependencias pasan los 250 MB del `.zip` (la imagen admite hasta 10 GB), cuando hacen falta librerías del sistema o cuando el mismo contenedor se usa en local, en CI y en otros servicios como ECS.
- **¿Por qué `image_uri` usa el digest y no el tag `latest`?**\
  El tag es una etiqueta movible; el digest identifica una imagen exacta. Con el digest, cada imagen nueva cambia `image_uri` y Terraform actualiza la función.
- **¿Qué aporta la imagen base `public.ecr.aws/lambda/python`?**\
  El runtime de Python, `boto3` y el cliente que recibe los `event` de Lambda y llama al handler. Una imagen propia necesita instalar ese cliente.
- **¿Necesita el rol de la función permiso para leer ECR?**\
  No. Quien crea la función necesita leer la imagen, y Lambda la descarga al desplegar; el rol de ejecución solo define lo que hace el código.
- **¿Por qué `arm64`?**\
  Las Lambda `arm64` (Graviton) cuestan cerca de 20% menos por segundo, y en un Mac con Apple Silicon la imagen se construye sin emulación.
- **¿Por qué el `COPY` del código va al final del `Dockerfile`?**\
  Docker guarda cada instrucción como una capa en caché; si solo cambia el código, se reutilizan las capas anteriores y el build es más rápido.
