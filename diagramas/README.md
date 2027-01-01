# diagramas

Generadores de los diagramas de `content/AI/`. Los SVG se pasan a PNG con Chrome headless.

- `awsicons.py`, convierte íconos de `aws-architecture-icons.excalidrawlib` a SVG con `icon(nombre, x, y, alto)`
- `infra_privada.py`, escribe `content/AI/infra-privada.{svg,png}` directamente
- `guardrails.py` y `secure_by_design.py`, reciben la ruta del SVG de salida, por ejemplo
  `python3 guardrails.py ../content/AI/guardrails.svg`, y luego
  `google-chrome --headless --screenshot=<png> --window-size=<w>,<h> file://<svg>`
- `guardrails_excalidraw.py`, escribe la versión editable `.excalidraw`
- `agente_seguro_aws.py`, arquitectura AWS con las capas de secure by design, escribe `content/AI/agente-seguro-aws.{excalidraw,svg,png}`
- `estado_langgraph.py`, el estado pasando por los nodos del agente, escribe `content/Tutoriales/agente-soporte/estado-langgraph.{excalidraw,svg,png}`
- `lg_draw.py`, primitivas compartidas que dibujan cada diagrama de `agente-soporte` en `.excalidraw`, `.svg` y `.png`
- `agente_herramientas.py`, el ciclo agent → tools del agente con herramientas, escribe `content/Tutoriales/agente-soporte/agente-herramientas.{excalidraw,svg,png}`
- `humano_en_el_bucle.py`, el grafo con la pausa de `interrupt` y la reanudación, escribe `content/Tutoriales/agente-soporte/humano-en-el-bucle.{excalidraw,svg,png}`
- `rag.py`, indexación y consulta del agente con RAG, escribe `content/Tutoriales/agente-soporte/rag.{excalidraw,svg,png}`
- `mcp.py`, el agente usando herramientas de un servidor MCP por HTTP, escribe `content/Tutoriales/agente-soporte/mcp.{excalidraw,svg,png}`
- `lambda_api.py`, una función Lambda detrás de API Gateway, escribe `content/notes/Tutoriales/despliegue-aws/lambda-api.{excalidraw,svg,png}`
- `permisos_lambda.py`, las dos revisiones de permisos que cruza una petición a Lambda, escribe `content/notes/Tutoriales/despliegue-aws/permisos-lambda.{excalidraw,svg,png}`
- `terraform_lambda.py`, el flujo de pasos de `terraform apply` con el `main.tf` de Lambda, escribe `content/notes/Tutoriales/despliegue-aws/terraform-lambda.{excalidraw,svg,png}`
- `lambda_s3.py`, la función Lambda guardando fotos en un bucket S3, escribe `content/notes/Tutoriales/despliegue-aws/lambda-s3.{excalidraw,svg,png}`
- `terraform_s3.py`, el flujo de `terraform apply` con el bucket S3 (pasos nuevos punteados), escribe `content/notes/Tutoriales/despliegue-aws/terraform-s3.{excalidraw,svg,png}`
- `lambda_docker.py`, la imagen de Docker que va de la máquina local a ECR y de ECR a Lambda, escribe `content/notes/Tutoriales/despliegue-aws/lambda-docker.{excalidraw,svg,png}`
- `terraform_docker.py`, el flujo de `terraform apply` con la imagen de Docker (pasos nuevos punteados), escribe `content/notes/Tutoriales/despliegue-aws/terraform-docker.{excalidraw,svg,png}`
- `sagemaker_serverless.py`, el modelo que va de la máquina local a S3 y de S3 a un endpoint serverless de SageMaker, escribe `content/notes/Tutoriales/sagemaker/sagemaker-serverless.{excalidraw,svg,png}`
