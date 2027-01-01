---
title: 3. Qué tener en cuenta al desplegar un modelo en SageMaker
tags:
  - aws
  - sagemaker
  - terraform
  - docker
  - mlops
  - despliegue
---

Resumen de los problemas reales que aparecieron al desplegar los endpoints de las notas anteriores ([[Tutoriales/sagemaker/1-endpoint-serverless|scikit-learn]] y [[Tutoriales/sagemaker/2-ultralytics-serverless|Ultralytics]]). Ninguno es un error de lógica del modelo, todos son detalles del entorno y del servicio, y cada uno costó varios minutos de espera por un endpoint que tarda en crearse. Conocerlos de antemano es lo que separa un despliegue de práctica de uno listo para producción. El contenido se distribuye de la siguiente manera:

1. [Cuotas y límites de la cuenta](#1-cuotas-y-límites-de-la-cuenta)
2. [Entorno de desarrollo y de producción](#2-entorno-de-desarrollo-y-de-producción)
3. [Actualización de un endpoint](#3-actualización-de-un-endpoint)
4. [Credenciales y herramientas](#4-credenciales-y-herramientas)
5. [Tiempos y costos](#5-tiempos-y-costos)
6. [Orden de trabajo recomendado](#6-orden-de-trabajo-recomendado)
7. [Preguntas de entrevista](#7-preguntas-de-entrevista)

## 1. Cuotas y límites de la cuenta

Cada servicio tiene límites que no aparecen hasta que el despliegue falla, y revisarlos antes ahorra un ciclo completo.

- **Memoria de serverless.** El máximo del servicio es 6144 MB, pero la cuenta usada tenía un límite de 3072 MB. Pedir 4096 MB hizo fallar la creación del endpoint, y el límite se aumenta con una solicitud de cuota.
- **Tamaño de la petición.** Un endpoint serverless acepta hasta 4 MB por petición, así que una imagen grande o un video no caben en el cuerpo.
- **Tiempo de respuesta.** Cada petición tiene un máximo de 60 segundos.
- **Sin GPU.** Serverless corre solo en CPU, por lo que el modelo debe ser pequeño o estar optimizado para CPU.

## 2. Entorno de desarrollo y de producción

Lo que funciona en la laptop no garantiza que funcione dentro del contenedor del endpoint.

- **Versión de la librería.** Un modelo de scikit-learn guardado con una versión puede no cargar con otra. Se entrena y se sirve con la misma versión, y la imagen de SageMaker se elige según esa versión.
- **Dependencias que no compilan en la laptop.** `scikit-learn==1.2.2` no compiló en un Mac, y la solución fue entrenar con la versión que sí tiene paquete precompilado.
- **Instalación dentro del contenedor.** El contenedor de scikit-learn de AWS ejecuta `pip install` sobre el código del modelo al arrancar, y falló con `Permission denied` porque el usuario no puede escribir en esa ruta. Se resolvió con las variables de entorno `PIP_TARGET` y `PYTHONPATH` en el Model.
- **Arquitectura del procesador.** Un Mac con Apple Silicon es `arm64` y el endpoint corre `amd64`. Construir la imagen para `amd64` en el Mac usa emulación y tarda mucho. En un proyecto real la imagen la construye un pipeline de CI en una máquina `amd64`, y la laptop queda para probar en local.
- **Recursos de Docker.** Colima con 2 GiB de memoria se cayó al construir la imagen con PyTorch, y se resolvió con 4 CPU y 8 GiB.
- **Tamaño de la imagen.** Con PyTorch la imagen pesó 2.7 GB. Exportar el modelo a ONNX y servirlo con ONNX Runtime la dejó en 464 MB, y con la instancia caliente la latencia fue de unos 0.5 s.

## 3. Actualización de un endpoint

Cambiar el modelo no actualiza el endpoint por sí solo, y es donde más intentos fallidos hubo.

- **El endpoint se actualiza cuando cambia su Endpoint Config.** Si solo cambia la imagen del Model y la config conserva el nombre, el endpoint sigue con la versión anterior.
- **Nombres con versión.** La Endpoint Config y el Model llevan un nombre distinto en cada versión, por ejemplo `yolo-onnx` y `yolo-ort`. Con el mismo nombre, Terraform intenta crear el recurso nuevo antes de borrar el viejo y SageMaker responde que el modelo ya existe.
- **Orden de reemplazo.** Por defecto Terraform borra la config vieja antes de actualizar el endpoint, y SageMaker responde `Could not find endpoint configuration`. Se evita con `lifecycle { create_before_destroy = true }` en la Endpoint Config.
- **Endpoint en estado `Failed`.** No se puede actualizar. Se borra con `aws sagemaker delete-endpoint` y se vuelve a crear.
- **Imagen por digest.** El Model referencia la imagen como `repositorio@sha256:...` y no como `:latest`. Cada imagen nueva tiene otro digest, y eso hace que Terraform detecte el cambio y reemplace el Model.

```terraform
resource "aws_sagemaker_endpoint_configuration" "yolo" {
  # el nombre cambia con cada versión del modelo
  name = "yolo-ort"

  lifecycle {
    create_before_destroy = true
  }
}
```

## 4. Credenciales y herramientas

Los problemas pequeños de configuración también consumen tiempo, porque se descubren recién al ejecutar.

- **Sesión de AWS.** La sesión de `aws login` expira, y los comandos fallan con `Your session has expired`. Se renueva con `aws login`.
- **Dependencia del cliente.** Las credenciales de `aws login` requieren `boto3[crt]`, y sin él boto3 lanza `MissingDependencyException`.
- **Proveedor de Docker en Terraform.** Con Colima, el proveedor necesita `DOCKER_HOST=unix:///Users/<usuario>/.colima/default/docker.sock`.
- **Plan antes de apply.** Se guarda el plan con `terraform plan -out=tfplan`, se revisa y luego se ejecuta `terraform apply tfplan`. Es la forma de ver qué se reemplaza antes de esperar varios minutos.

## 5. Tiempos y costos

- **Creación del endpoint.** Tardó 7 minutos con 40 segundos, y la actualización también toma varios minutos. No se acelera, por lo que no se itera desplegando.
- **Cold start.** La primera petición después de un tiempo sin tráfico tardó unos 30 segundos con PyTorch, porque se arranca el contenedor y se carga el modelo. Con la instancia caliente, la respuesta tarda menos de 1 segundo.
- **Costo de serverless.** Sin tráfico no hay cobro de cómputo. Se paga por el tiempo de las peticiones.
- **Costo de ECR.** La imagen guardada sí cuesta por almacenamiento, unos $0.10 por GB al mes. Una imagen de 2.5 GB son unos $0.25 al mes.
- **Limpieza.** Al terminar se ejecuta `terraform destroy`, que borra el endpoint, el repositorio y el rol.

## 6. Orden de trabajo recomendado

1. Probar la imagen en local con `docker run` y `curl`, donde cada intento toma segundos.
2. Revisar las cuotas y las versiones antes de desplegar.
3. Ejecutar `terraform plan -out=tfplan` y revisar qué se reemplaza.
4. Aplicar el plan y esperar el endpoint una sola vez.
5. Si falla, revisar los logs en CloudWatch antes de cambiar algo.

## 7. Preguntas de entrevista

- **¿Por qué no se prueba cada cambio desplegando?**\
  Crear o actualizar un endpoint tarda varios minutos. La imagen se prueba en local con `docker run`, y el despliegue se hace cuando el cambio ya está validado.

- **¿Qué pasa si se cambia la imagen del Model pero no la Endpoint Config?**\
  El endpoint sigue con la versión anterior. El endpoint se actualiza cuando cambia su Endpoint Config, por eso se versiona su nombre.

- **¿Cómo se evita el error al reemplazar una Endpoint Config con Terraform?**\
  Con `create_before_destroy` en la Endpoint Config, para que la nueva exista antes de borrar la vieja, y con nombres distintos para el Model y la config en cada versión.

- **¿Qué se hace con un endpoint en estado `Failed`?**\
  Se revisan los logs en CloudWatch, se borra con `delete-endpoint` y se vuelve a crear, porque no se puede actualizar.

- **¿Qué límites tiene un endpoint serverless?**\
  Sin GPU, memoria entre 1024 y 6144 MB (sujeta a la cuota de la cuenta), 4 MB por petición y 60 segundos por respuesta.

- **¿Por qué la imagen se construye en CI y no en la laptop?**\
  Una laptop `arm64` construye para `amd64` por emulación, que es lenta. Un pipeline de CI en una máquina `amd64` es más rápido, reproducible y deja el despliegue sin pasos manuales.

- **¿Cómo se reduce el tamaño de la imagen y el cold start de un modelo de PyTorch?**\
  Exportando el modelo a ONNX y sirviéndolo con ONNX Runtime, sin PyTorch en la imagen final, con una construcción en dos etapas.

- **¿Cuánto cuesta mantener un endpoint serverless sin tráfico?**\
  El cómputo no cuesta sin peticiones. Sí cuesta el almacenamiento de la imagen en ECR, y se borra todo con `terraform destroy`.
