---
title: 1. Publicar un modelo de scikit-learn en un endpoint serverless de SageMaker
tags:
  - aws
  - sagemaker
  - terraform
  - scikit-learn
  - machine-learning
  - mlops
  - python
  - tutorial
---

Tutorial sobre desplegar un clasificador de dígitos de scikit-learn en SageMaker, el contenido se distribuye de la siguiente manera:

1. [Modelo, contenedor y endpoint](#1-modelo-contenedor-y-endpoint)
2. [Setup del proyecto](#2-setup-del-proyecto)
3. [Entrenamiento y empaquetado del modelo](#3-entrenamiento-y-empaquetado-del-modelo)
4. [Despliegue del endpoint con Terraform](#4-despliegue-del-endpoint-con-terraform)
5. [Validación](#5-validación)
6. [Preguntas de entrevista](#6-preguntas-de-entrevista)

## 1. Modelo, contenedor y endpoint

SageMaker separa tres piezas:

- **Model**: une una imagen de contenedor con un `model.tar.gz` guardado en S3.
- **Endpoint Config**: define cómo se sirve, con instancias fijas o con `serverless_config`.
- **Endpoint**: URL que se invoca con `invoke_endpoint`.

Piezas del despliegue:

- **`model.tar.gz`**: comprimido que contiene el modelo entrenado (`model.joblib`) y el código que el contenedor utiliza para ejecutarlo (`code/inference.py`).
- **Imagen `sagemaker-scikit-learn`**: imagen con la librería `scikit-learn` instalada, lista para servir el modelo.
- **`serverless_config`**: parámetros de configuración que permiten definir la memoria y la concurrencia. Sin servidores fijos: se paga por uso, con cold start y sin GPU.

> [!WARNING] El modelo debe entrenarse con la misma versión de scikit-learn (`1.9`) que tiene la imagen. Un `.joblib` entrenado con otra versión puede fallar al cargarse.

![El modelo de la máquina local a S3 y de S3 a un endpoint serverless](sagemaker-serverless.png)

## 2. Setup del proyecto

```bash
mkdir digitos-sagemaker && cd digitos-sagemaker
uv init --bare
uv add scikit-learn==1.9.0 joblib "boto3[crt]"
mkdir code
```

## 3. Entrenamiento y empaquetado del modelo

En `train.py` escriba lo siguiente para entrenar el modelo:

```python
# train.py
import joblib
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from sklearn.svm import SVC

# data = 1797 imágenes de dígitos de 8x8 píxeles, aplanadas a 64 valores
# target = el dígito de cada imagen (0 a 9)
data, target = load_digits(return_X_y=True)
x_train, x_test, y_train, y_test = train_test_split(data, target, random_state=0)

# fit aprende a partir del 75% de las imágenes
model = SVC().fit(x_train, y_train)

# score mide el accuracy con el 25% que el modelo no vio
print("accuracy:", model.score(x_test, y_test))

joblib.dump(model, "model.joblib")
```

```bash
uv run train.py
```

```text
accuracy: 0.9911111111111112
```

Escribir en `code/inference.py`, las funciones siguientes que el contenedor espera
recibir para ejecutar:

```python
# code/inference.py
import json
import os

import joblib
import numpy as np


def model_fn(model_dir: str):
    # model_dir = /opt/ml/model, donde SageMaker descomprime model.tar.gz
    return joblib.load(os.path.join(model_dir, "model.joblib"))


def input_fn(request_body: str, content_type: str):
    # request_body = '{"instances": [[0.0, 0.0, 5.0, ...64 valores]]}'
    if content_type != "application/json":
        raise ValueError(f"Content type no soportado: {content_type}")
    return np.array(json.loads(request_body)["instances"], dtype=np.float64)


def predict_fn(data, model):
    return model.predict(data)


def output_fn(prediction, accept: str):
    return json.dumps({"predictions": prediction.tolist()}), "application/json"
```

Cree el archivo `package.py`, que empaqueta el modelo y el código en `model.tar.gz`:

```python
# package.py
import tarfile

# SageMaker espera model.tar.gz con los archivos en la raíz, sin carpeta envolvente
with tarfile.open("model.tar.gz", "w:gz") as tar:
    tar.add("model.joblib")
    tar.add("code/inference.py")
print("model.tar.gz listo")
```

```bash
uv run package.py
```

```text
model.tar.gz listo
```

## 4. Despliegue del endpoint con Terraform

Archivo `main.tf`:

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

# Paso 1: crea el bucket S3 donde vive el modelo
resource "aws_s3_bucket" "models" {
  bucket_prefix = "digitos-modelo-"
  force_destroy = true
}

# Paso 2: sube model.tar.gz al bucket; etag cambia si el archivo cambia
resource "aws_s3_object" "model" {
  bucket = aws_s3_bucket.models.id
  key    = "digitos/model.tar.gz"
  source = "model.tar.gz"
  etag   = filemd5("model.tar.gz")
}

# Paso 3: crea el rol que SageMaker asume para descargar el modelo y la imagen
resource "aws_iam_role" "sagemaker" {
  name = "digitos-sagemaker-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "sagemaker.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Paso 4: permiso de leer el modelo en S3
resource "aws_iam_role_policy" "read_model" {
  name = "leer-modelo"
  role = aws_iam_role.sagemaker.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "s3:GetObject"
      Resource = "${aws_s3_bucket.models.arn}/*"
    }]
  })
}

# Paso 5: permiso de descargar la imagen desde ECR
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

# Paso 6: permiso de escribir logs en CloudWatch
resource "aws_iam_role_policy_attachment" "logs" {
  role       = aws_iam_role.sagemaker.name
  policy_arn = "arn:aws:iam::aws:policy/CloudWatchLogsFullAccess"
}

# Paso 7: crea el Model, que une la imagen del contenedor con el modelo de S3
resource "aws_sagemaker_model" "digits" {
  name               = "digitos"
  execution_role_arn = aws_iam_role.sagemaker.arn

  primary_container {
    image          = "683313688378.dkr.ecr.us-east-1.amazonaws.com/sagemaker-scikit-learn:1.9-0-cpu-py3"
    model_data_url = "s3://${aws_s3_bucket.models.id}/${aws_s3_object.model.key}"
    environment = {
      SAGEMAKER_PROGRAM          = "inference.py"
      SAGEMAKER_SUBMIT_DIRECTORY = "/opt/ml/model/code"
      # El contenedor ejecuta pip install sobre code/ sin permiso en su venv;
      # PIP_TARGET lo redirige a /tmp y PYTHONPATH agrega ambas rutas al import
      PIP_TARGET = "/tmp/inference"
      PYTHONPATH = "/opt/ml/model/code:/tmp/inference"
    }
  }

  depends_on = [aws_iam_role_policy.read_model, aws_iam_role_policy.pull_image]
}

# Paso 8: crea la Endpoint Config; serverless_config reemplaza a instance_type
resource "aws_sagemaker_endpoint_configuration" "digits" {
  name = "digitos"

  production_variants {
    variant_name = "AllTraffic"
    model_name   = aws_sagemaker_model.digits.name

    serverless_config {
      memory_size_in_mb = 2048
      max_concurrency   = 2
    }
  }
}

# Paso 9: crea el Endpoint, lo que se invoca
resource "aws_sagemaker_endpoint" "digits" {
  name                 = "digitos"
  endpoint_config_name = aws_sagemaker_endpoint_configuration.digits.name
}

output "endpoint" {
  value = aws_sagemaker_endpoint.digits.name
}
```

Ejecución del archivo terraform:

```bash
terraform init
terraform apply
```

```text
Plan: 9 to add, 0 to change, 0 to destroy.
...
aws_sagemaker_endpoint.digits: Still creating... [01m40s elapsed]
aws_sagemaker_endpoint.digits: Creation complete after 1m49s [id=digitos]

Apply complete! Resources: 9 added, 0 changed, 0 destroyed.

Outputs:

endpoint = "digitos"
```

## 5. Validación

Archivo `invocar.py`:

```python
# invocar.py
import json

import boto3
from sklearn.datasets import load_digits

data, target = load_digits(return_X_y=True)
runtime = boto3.client("sagemaker-runtime", region_name="us-east-1")

# Tres imágenes de 8x8 aplanadas a 64 valores
images = [data[i].tolist() for i in (0, 1, 2)]

response = runtime.invoke_endpoint(
    EndpointName="digitos",
    ContentType="application/json",
    Body=json.dumps({"instances": images}),
)
print(json.loads(response["Body"].read()))
print("esperado:", target[:3].tolist())
```

Ejecución del archivo:

```bash
uv run invocar.py
```

```text
{'predictions': [0, 1, 2]}
esperado: [0, 1, 2]
```

Variaciones:

- `aws logs tail /aws/sagemaker/Endpoints/digitos`: los logs del contenedor, el primer lugar donde mirar cuando el endpoint queda en `Failed`.
- Invocar justo después de unos minutos sin tráfico y comparar el tiempo con la siguiente invocación: la primera incluye el cold start.
- Cambiar `memory_size_in_mb` a `4096` y aplicar: la Endpoint Config cambia y SageMaker actualiza el endpoint sin borrarlo.
- Agregar `provisioned_concurrency = 1` dentro de `serverless_config`: mantiene una instancia lista y elimina el cold start, con cobro mientras esté activa.
- Cambiar `input_fn` para aceptar `text/csv` y probar con `--content-type text/csv`.

Borrado de los recursos con `terraform destroy` (`9 destroyed`); `force_destroy` borra también el modelo del bucket.

## 6. Preguntas de entrevista

- **¿Qué diferencia hay entre Model, Endpoint Config y Endpoint?**\
  El Model une la imagen con los artefactos del modelo. La Endpoint Config define el hardware o el modo serverless. El Endpoint es el recurso que sirve tráfico y se puede actualizar cambiando de Endpoint Config sin tiempo fuera de servicio.
- **¿Cuándo conviene serverless y cuándo instancias?**\
  Serverless para tráfico esporádico o impredecible, porque se paga por uso y escala a cero, a cambio de cold start, sin GPU y con 6 GB de memoria como máximo. Instancias para tráfico constante, baja latencia sostenida, GPU o modelos grandes.
- **¿Cómo se reduce el cold start?**\
  Con `provisioned_concurrency`, con un modelo más pequeño que descargue más rápido y con una imagen ligera. La métrica `OverheadLatency` de CloudWatch lo mide.
- **¿Qué contiene `model.tar.gz`?**\
  Los artefactos del modelo y, si hay lógica propia, `code/inference.py`. SageMaker lo descomprime en `/opt/ml/model`.
- **¿Para qué sirven `model_fn`, `input_fn`, `predict_fn` y `output_fn`?**\
  `model_fn` carga el modelo una vez al arrancar. Las otras tres corren por cada petición: deserializar la entrada, predecir y serializar la salida.
- **¿Por qué se fija la versión de scikit-learn al entrenar?**\
  Un modelo serializado con `joblib` depende de la versión de la librería; entrenar y servir con la misma evita errores al cargarlo.
- **¿Cómo se diagnostica un endpoint en `Failed`?**\
  Con los logs del contenedor en CloudWatch, en el grupo `/aws/sagemaker/Endpoints/<nombre>`. Los errores más comunes son permisos del rol, ruta del modelo y dependencias del script.
- **¿Qué límites tiene un endpoint serverless?**\
  Sin GPU, memoria de 1 a 6 GB, payload de 4 MB, 60 segundos por invocación, sin VPC ni multi-model endpoints.
- **¿Qué modos de inferencia ofrece SageMaker y cuándo se usa cada uno?**\
  Tiempo real (endpoint con instancias, latencia baja y constante), serverless (tráfico esporádico), asíncrono (payloads grandes o procesos largos, con cola y resultado en S3) y batch transform (procesar un conjunto completo sin endpoint permanente).
- **¿Por qué SageMaker y no una Lambda con el modelo dentro?**\
  Lambda sirve para modelos pequeños, pero SageMaker aporta contenedores de inferencia, escalado propio, métricas de modelo, GPU y despliegues graduales. Con modelos de visión, la GPU lo decide.
- **¿Cómo se actualiza el modelo sin tiempo fuera de servicio?**\
  Se crea una Endpoint Config nueva con el modelo nuevo y el endpoint cambia a ella; SageMaker mantiene el anterior hasta que el nuevo responde. Para más control se usa blue/green con tráfico gradual y rollback automático por alarmas de CloudWatch.
- **¿Cómo se prueba un modelo nuevo con tráfico real?**\
  Con varias `production_variants` y pesos de tráfico (A/B, por ejemplo 90% y 10%). Serverless admite una sola variante; para esto hace falta un endpoint con instancias.
- **¿Qué se monitorea en producción?**\
  Latencia, errores e invocaciones en CloudWatch, y la calidad del modelo con Model Monitor: deriva de los datos de entrada (data drift) y de las predicciones frente a la línea base del entrenamiento.
- **¿Cómo se versiona y se despliega en un flujo de CI/CD?**\
  El artefacto se versiona en S3 o en el Model Registry de SageMaker, con aprobación manual o automática, y un pipeline (CodePipeline, GitHub Actions) ejecuta `terraform apply` con el modelo aprobado.
- **¿Cómo se asegura el endpoint?**\
  Rol con permisos mínimos (solo leer el modelo y descargar la imagen), cifrado del bucket con KMS, invocación solo para roles autorizados con `sagemaker:InvokeEndpoint`, y VPC con endpoints privados en endpoints con instancias, porque serverless no la admite.
- **¿Cómo se controla el costo?**\
  Serverless para cargas esporádicas, instancias más pequeñas o Savings Plans para cargas constantes, autoscaling por invocaciones y borrar los endpoints que no se usan, que cobran por hora aunque no reciban tráfico.
- **¿Qué cambia si el modelo es de visión y no scikit-learn?**\
  El contenedor (PyTorch o TensorFlow), el tamaño del modelo y del payload (imágenes) y, casi siempre, la necesidad de GPU. Con eso se pasa a un endpoint con instancias GPU o asíncrono, y serverless deja de servir.
