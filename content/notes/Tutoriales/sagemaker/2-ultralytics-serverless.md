---
title: 2. Servir un modelo de detección de Ultralytics en un endpoint serverless
tags:
  - aws
  - sagemaker
  - ultralytics
  - yolo
  - docker
  - terraform
  - computer-vision
  - mlops
  - python
  - tutorial
---

Tutorial sobre desplegar un modelo de detección de objetos de Ultralytics (YOLO) en un endpoint serverless de SageMaker, con una imagen de Docker propia. Continúa [[Tutoriales/sagemaker/1-endpoint-serverless|la nota anterior]], donde el contenedor era el de AWS. El contenido se distribuye de la siguiente manera:

1. [Modelo propio en un contenedor propio](#1-modelo-propio-en-un-contenedor-propio)
2. [Setup del proyecto](#2-setup-del-proyecto)
3. [Servidor de inferencia e imagen de Docker](#3-servidor-de-inferencia-e-imagen-de-docker)
4. [Despliegue del endpoint con Terraform](#4-despliegue-del-endpoint-con-terraform)
5. [Validación](#5-validación)
6. [Preguntas de entrevista](#6-preguntas-de-entrevista)

## 1. Modelo propio en un contenedor propio

AWS no ofrece un contenedor con Ultralytics, así que la imagen se construye con un `Dockerfile` y se sube a ECR. SageMaker no impone el framework, solo un contrato: el contenedor debe escuchar en el puerto `8080` y responder a dos rutas.

- **`GET /ping`**: SageMaker la llama hasta recibir `200`; recién entonces envía tráfico.
- **`POST /invocations`**: recibe el cuerpo de `invoke_endpoint` (aquí, los bytes de una imagen) y devuelve la respuesta.

Piezas del despliegue:

- **`serve.py`**: servidor FastAPI que implementa esas dos rutas y carga el modelo YOLO una sola vez al arrancar.
- **`Dockerfile`**: instala PyTorch para CPU, Ultralytics y FastAPI, y deja los pesos (`yolov8n.pt`) dentro de la imagen.
- **Model**: a diferencia de la nota anterior, solo lleva la imagen. No hay `model.tar.gz` ni `model_data_url`, porque los pesos ya están dentro.

> [!WARNING] Límites de serverless
> Serverless no tiene GPU, así que el modelo corre en CPU: sirve un modelo pequeño como `yolov8n`, no uno grande. El primer request después de un tiempo sin tráfico tarda unos 30 segundos, porque debe arrancar el contenedor y cargar PyTorch. Además, una cuenta nueva tiene un límite de 3072 MB de memoria por endpoint serverless, aunque el máximo del servicio es 6144 MB.

## 2. Setup del proyecto

Docker en ejecución (Docker Desktop o Colima) y credenciales de AWS activas (`aws login`). La imagen de prueba es la de ejemplo de Ultralytics.

```bash
mkdir yolo-sagemaker && cd yolo-sagemaker
uv init --bare
uv add "boto3[crt]"
curl -L -o bus.jpg https://ultralytics.com/images/bus.jpg
touch serve.py invocar.py Dockerfile main.tf
```

Estructura final del proyecto, con los archivos que se crean en las secciones siguientes:

```text
yolo-sagemaker/
├── pyproject.toml   # dependencias
├── bus.jpg          # imagen de prueba
├── serve.py         # servidor del modelo
├── Dockerfile       # imagen del contenedor
├── main.tf          # infraestructura
└── invocar.py       # cliente
```

## 3. Servidor de inferencia e imagen de Docker

En el archivo `serve.py`, escribir el contenido:

```python
import io

import uvicorn
from fastapi import FastAPI, Request, Response
from PIL import Image
from ultralytics import YOLO

# Carga el modelo
model = YOLO("yolov8n.pt")

app = FastAPI()


@app.get("/ping")
def ping() -> Response:
    # Indica que el servidor está listo
    return Response(status_code=200)


@app.post("/invocations")
async def invocations(request: Request) -> dict:
    # Lee la imagen recibida
    image = Image.open(io.BytesIO(await request.body())).convert("RGB")
    result = model.predict(image, conf=0.25, verbose=False)[0]

    detections = [
        {
            "label": result.names[int(box.cls)],
            "confidence": round(float(box.conf), 3),
            "box": [round(v, 1) for v in box.xyxy[0].tolist()],  # x1, y1, x2, y2
        }
        for box in result.boxes
    ]
    return {"detections": detections}


# Inicia el servidor
uvicorn.run(app, host="0.0.0.0", port=8080)
```

En el archivo `Dockerfile`, escribir el contenido:

```dockerfile
FROM python:3.12-slim

# Dependencias del sistema
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Instala PyTorch para CPU
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir ultralytics fastapi uvicorn

WORKDIR /app

# Descarga los pesos del modelo
RUN python -c "from ultralytics import YOLO; YOLO('yolov8n.pt')"

COPY serve.py .

# Inicia el servidor
ENTRYPOINT ["python", "serve.py"]
```

Construcción de la imagen para la prueba local:

```bash
# Para probar en Mac
docker build -t yolo-sagemaker .

# Para probar en Linux
docker build --platform linux/amd64 -t yolo-sagemaker .
```

Prueba local de la imagen, igual que la ejecuta SageMaker, con el argumento `serve`:

```bash
# Para probar en Mac
docker run --rm -p 8080:8080 yolo-sagemaker serve

# Para probar en Linux
docker run --rm --platform linux/amd64 -p 8080:8080 yolo-sagemaker serve
```

En otra terminal, la ruta `/ping` y una detección:

```bash
curl -i localhost:8080/ping
curl -X POST localhost:8080/invocations -H "content-type: image/jpeg" --data-binary @bus.jpg
```

```text
HTTP/1.1 200 OK
{"detections":[{"label":"bus","confidence":0.873,"box":[22.9,231.3,805.0,756.8]},{"label":"person","confidence":0.866,"box":[48.6,398.6,245.3,902.7]},...]}
```

## 4. Despliegue del endpoint con Terraform

En el archivo `main.tf`, escribir el contenido:

```terraform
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

# Credenciales temporales de ECR
data "aws_ecr_authorization_token" "token" {}

provider "docker" {
  registry_auth {
    address  = data.aws_ecr_authorization_token.token.proxy_endpoint
    username = data.aws_ecr_authorization_token.token.user_name
    password = data.aws_ecr_authorization_token.token.password
  }
}

# Paso 1: crea el repositorio en ECR
resource "aws_ecr_repository" "yolo" {
  name         = "yolo-sagemaker"
  force_delete = true # destroy borra el repositorio aunque tenga imágenes
}

# Paso 2: construye la imagen
resource "docker_image" "yolo" {
  name = "${aws_ecr_repository.yolo.repository_url}:latest"
  build {
    context  = "."
    platform = "linux/amd64"
  }
  # Reconstruye si cambian los archivos
  triggers = {
    code       = filesha256("serve.py")
    dockerfile = filesha256("Dockerfile")
  }
}

# Paso 3: sube la imagen al repositorio
resource "docker_registry_image" "yolo" {
  name = docker_image.yolo.name
  triggers = {
    image_id = docker_image.yolo.image_id
  }
}

# Paso 4: crea el rol de SageMaker
resource "aws_iam_role" "sagemaker" {
  name = "yolo-sagemaker-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "sagemaker.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Paso 5: permiso para descargar la imagen
resource "aws_iam_role_policy" "pull_image" {
  name = "descargar-imagen"
  role = aws_iam_role.sagemaker.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["ecr:GetAuthorizationToken", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
      Resource = "*"
    }]
  })
}

# Paso 6: permiso para escribir logs
resource "aws_iam_role_policy_attachment" "logs" {
  role       = aws_iam_role.sagemaker.name
  policy_arn = "arn:aws:iam::aws:policy/CloudWatchLogsFullAccess"
}

# Paso 7: crea el Model
resource "aws_sagemaker_model" "yolo" {
  name               = "yolo"
  execution_role_arn = aws_iam_role.sagemaker.arn

  primary_container {
    # Imagen del contenedor
    image = "${aws_ecr_repository.yolo.repository_url}@${docker_registry_image.yolo.sha256_digest}"
  }

  depends_on = [aws_iam_role_policy.pull_image]
}

# Paso 8: crea la Endpoint Config
resource "aws_sagemaker_endpoint_configuration" "yolo" {
  name = "yolo"

  production_variants {
    variant_name = "AllTraffic"
    model_name   = aws_sagemaker_model.yolo.name

    serverless_config {
      memory_size_in_mb = 3072
      max_concurrency   = 2
    }
  }
}

# Paso 9: crea el Endpoint
resource "aws_sagemaker_endpoint" "yolo" {
  name                 = "yolo"
  endpoint_config_name = aws_sagemaker_endpoint_configuration.yolo.name
}

output "endpoint" {
  value = aws_sagemaker_endpoint.yolo.name
}
```

Con Colima, el provider de Docker necesita saber dónde está el socket:

```bash
export DOCKER_HOST=unix://$HOME/.colima/default/docker.sock
```

Descarga de los providers, plan y creación de los recursos:

```bash
terraform init
terraform plan -out=tfplan
terraform apply tfplan
```

```text
Plan: 9 to add, 0 to change, 0 to destroy.
...
docker_registry_image.yolo: Creation complete after 46s
...
aws_sagemaker_endpoint.yolo: Creation complete after 7m40s [id=yolo]

Outputs:

endpoint = "yolo"
```

La imagen pesa unos 2.5 GB, por eso la subida a ECR y la creación del endpoint tardan varios minutos.

## 5. Validación

En el archivo `invocar.py`, escribir el contenido:

```python
import json

import boto3

runtime = boto3.client("sagemaker-runtime", region_name="us-east-1")

with open("bus.jpg", "rb") as f:
    image = f.read()

# Envía la imagen al endpoint
response = runtime.invoke_endpoint(
    EndpointName="yolo",
    ContentType="image/jpeg",
    Body=image,
)

for detection in json.loads(response["Body"].read())["detections"]:
    print(detection)
```

Ejecución del archivo:

```bash
uv run invocar.py
```

```text
{'label': 'bus', 'confidence': 0.873, 'box': [22.9, 231.3, 805.0, 756.8]}
{'label': 'person', 'confidence': 0.866, 'box': [48.6, 398.6, 245.3, 902.7]}
{'label': 'person', 'confidence': 0.853, 'box': [669.5, 392.2, 809.7, 877.0]}
{'label': 'person', 'confidence': 0.825, 'box': [221.5, 405.8, 345.0, 857.5]}
{'label': 'person', 'confidence': 0.261, 'box': [0.0, 550.5, 63.0, 873.4]}
{'label': 'stop sign', 'confidence': 0.255, 'box': [0.1, 254.5, 32.6, 324.9]}
```

La primera llamada, con el contenedor frío, tardó unos 30 segundos; las siguientes, alrededor de 1 segundo.

Variaciones:

- `aws logs tail /aws/sagemaker/Endpoints/yolo`: los logs del contenedor, donde aparecen los `GET /ping` y cada `POST /invocations`.
- Cambiar `conf=0.25` a `0.5` en `serve.py` y aplicar: el plan reconstruye la imagen y quedan solo las detecciones más seguras.
- Subir `memory_size_in_mb` a `6144` (si la cuenta lo permite): más memoria también da más CPU, y baja la latencia.
- Agregar `provisioned_concurrency = 1` dentro de `serverless_config`: mantiene el contenedor listo y elimina el cold start, con cobro mientras esté activo.
- Cambiar `yolov8n.pt` por `yolov8s.pt` en el `Dockerfile`: más preciso y más lento en CPU.

Borrado de los recursos con `terraform destroy` (`9 destroyed`); `force_delete` borra también las imágenes de ECR.

## 6. Preguntas de entrevista

- **¿Cuándo hace falta una imagen propia en SageMaker?**\
  Cuando el framework o las dependencias no están en los contenedores de AWS, como Ultralytics, o cuando hace falta control total del entorno y del servidor de inferencia.
- **¿Qué contrato debe cumplir un contenedor propio?**\
  Escuchar en el puerto `8080`, responder `200` a `GET /ping` y procesar `POST /invocations`. SageMaker lo ejecuta con el argumento `serve`.
- **¿Por qué los pesos van dentro de la imagen?**\
  Para no descargarlos en cada cold start. Si el modelo cambia con frecuencia, conviene sacarlos a S3 con `model_data_url` y reconstruir la imagen solo cuando cambie el código.
- **¿Por qué PyTorch para CPU?**\
  Serverless no tiene GPU, y la versión CPU pesa mucho menos, lo que acelera la descarga de la imagen y el cold start.
- **¿Por qué la imagen se construye para `linux/amd64`?**\
  La imagen debe coincidir con la arquitectura donde corre el endpoint. Un Mac con Apple Silicon construye `arm64` por defecto, así que se indica `--platform linux/amd64` para que no falle al arrancar por una arquitectura distinta.
- **¿Cómo se reduce el cold start de un modelo de visión?**\
  Con `provisioned_concurrency`, con una imagen más ligera, con un modelo más pequeño y exportándolo a ONNX para evitar cargar PyTorch completo.
- **¿Cuándo dejaría de servir serverless para este modelo?**\
  Con tráfico constante, con modelos más grandes que necesiten GPU, con imágenes de más de 4 MB o con latencia de segundos como requisito. Ahí corresponde un endpoint con instancias GPU o inferencia asíncrona.
- **¿Qué pasa si el endpoint queda en `Failed`?**\
  Se revisan los logs del contenedor en CloudWatch. Para descartar un problema del contenedor, se prueba la imagen en local con `docker run`, igual que la ejecuta SageMaker.
- **¿Qué se devuelve y cómo se interpreta una detección?**\
  Una lista con la clase, la confianza y la caja `x1, y1, x2, y2` en píxeles. La confianza se filtra con un umbral, que se ajusta según se prefiera precisión o recall.
