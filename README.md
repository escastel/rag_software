# NovaTask Software — Asistente de soporte técnico con RAG

Proyecto del Máster de FP en Inteligencia Artificial y Big Data.

## Descripción

Aplicación web de soporte técnico de una empresa de software ficticia.
El usuario puede realizar consultas sobre el producto NovaTask y obtener
respuestas basadas en su documentación mediante un sistema RAG.

## Tecnologías

- HTML, CSS y JavaScript: interfaz web.
- Node.js: servidor de la aplicación.
- Open WebUI: sistema RAG y API.
- TextGen: ejecución del modelo de lenguaje.
- Docker y Docker Compose: infraestructura y despliegue.

## Requisitos

- Git.
- Docker Desktop.
- TextGen (versión portable) y Ollama con el modelo `qwen3:4b`, o un `.gguf` equivalente.

No es necesario instalar Node.js localmente.

## Instalación y configuración

### 1. Clonar el repositorio

```bash
git clone https://github.com/escastel/rag_software.git
cd rag_software
```

### 2. Preparar TextGen (solo la primera vez)

Copia el modelo desde Ollama e instala los parámetros de arranque
([textgen/CMD_FLAGS.txt](textgen/CMD_FLAGS.txt)), para que TextGen arranque con la API
activa y el modelo `Qwen3-4B-Ollama.gguf` ya cargado:

```powershell
powershell -ExecutionPolicy Bypass -File textgen\preparar_textgen.ps1 -TextGen "C:\ruta\a\textgen"
```

Arranca TextGen y comprueba que la API responde y muestra el modelo:

```powershell
Invoke-RestMethod http://127.0.0.1:5000/v1/models
```

### 3. Configurar el archivo .env

```powershell
Copy-Item .env.example .env      # Linux/macOS: cp .env.example .env
```

Edita `WEBUI_ADMIN_EMAIL` y `WEBUI_ADMIN_PASSWORD`. Con ellas se crea la cuenta de
administrador de Open WebUI. `OWUI_KEY` y `KB_ID` se rellenan solas en el paso 5.

### 4. Levantar Open WebUI

```bash
docker compose up -d open-webui
```

La primera vez, Open WebUI se configura solo a partir de [docker-compose.yml](docker-compose.yml):

- Cuenta de administrador con los datos del `.env`.
- Conexión con TextGen (`http://host.docker.internal:5000/v1`, con el encabezado `Host: 127.0.0.1:5000`).
- Embeddings multilingües `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.
- Claves API habilitadas.

> Esta configuración solo se aplica cuando el volumen de Open WebUI está vacío.
> En una instalación existente se mantiene lo configurado desde la interfaz.

### 5. Inicializar el RAG

```bash
docker compose run --rm setup
```

El script [scripts/inicializar.js](scripts/inicializar.js) usa la API de Open WebUI para:

- Generar la clave API.
- Crear la base de conocimiento "Soporte técnico de NovaTask Software".
- Subir e indexar los documentos de `docs/`.
- Escribir `OWUI_KEY`, `KB_ID` y `MODELO` en el `.env`.

Se puede ejecutar varias veces sin duplicar nada. La primera vez tarda unos minutos
porque descarga el modelo de embeddings.

### 6. Comprobar el RAG en Open WebUI (opcional)

Entra en http://localhost:3000 con la cuenta del `.env`, abre un chat, escribe `#`,
selecciona la base de conocimiento y haz una pregunta.

### 7. Levantar la aplicación

```bash
docker compose up -d --build app
```

Acceder a http://localhost:3001.

### 8. Comprobar los servicios

```bash
docker compose ps
docker compose logs -f
```

### 9. Detener los servicios

```bash
docker compose down
```

Los datos de Open WebUI se conservan mediante un volumen persistente.

No utilizar docker compose down -v si se quieren conservar los datos.

## Arquitectura

```text
Usuario
   |
Aplicación web (Node.js)
   |
API de Open WebUI
   |
RAG y base de conocimiento
   |
TextGen (modelo de lenguaje)
```

## Seguridad

- Las credenciales se almacenan en el archivo .env.
- El archivo .env no se sube a GitHub.
- El token de Open WebUI se utiliza únicamente desde el backend.
- Los puertos de la aplicación y Open WebUI se publican en localhost.

## Capturas de pantalla

Pendiente de incorporar las capturas del sistema funcionando.

## Ejemplos de preguntas y respuestas

Pendiente de incorporar los resultados reales de las pruebas del RAG.

## Equipo

Pendiente de incorporar los nombres y responsabilidades de los integrantes.