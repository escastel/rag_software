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
- TextGen instalado con un modelo de lenguaje disponible.

No es necesario instalar Node.js localmente.

## Instalación y configuración

### 1. Clonar el repositorio

```bash
git clone https://github.com/escastel/rag_software.git
cd rag_software
```

### 2. Iniciar TextGen

Abrir TextGen, cargar el modelo de lenguaje y activar su API.

Comprobar que la API responde en:

http://localhost:5000/v1/models

### 3. Levantar Open WebUI

```bash
docker compose up -d open-webui
```

Acceder a http://localhost:3000.

Crear una cuenta de administrador si es la primera ejecución.

### 4. Configurar Open WebUI

- Acceder al panel de administración.
- Añadir una conexión compatible con OpenAI.
- Introducir la URL http://host.docker.internal:5000/v1.
- Seleccionar autorización Ninguno si TextGen no requiere clave.
- Configurar el encabezado Host: 127.0.0.1:5000.
- Verificar y guardar la conexión.
- Comprobar que aparece el modelo cargado en TextGen.

### 5. Configurar el RAG

En los ajustes de documentos, configurar el motor de embeddings
SentenceTransformers con el modelo:

sentence-transformers/paraphrase-multilingual-MiniLM-L6-v2

Crear una base de conocimiento e incorporar los documentos de la
carpeta docs/.

Esperar a que termine su procesamiento y comprobar que el RAG responde
correctamente desde Open WebUI.

### 6. Configurar las variables de entorno

En PowerShell:

```powershell
Copy-Item .env.example .env
```

En Linux o macOS:

```bash
cp .env.example .env
```

Editar el archivo .env:

```dotenv
OWUI_URL=http://open-webui:8080
OWUI_KEY=TU_TOKEN_API
KB_ID=ID_DE_TU_BASE_DE_CONOCIMIENTO
MODELO=IDENTIFICADOR_DE_TU_MODELO
APP_PORT=3001
```

La clave API debe generarse desde Open WebUI, habilitando previamente
el uso de claves API en los ajustes de administración.

El identificador de la base de conocimiento y el modelo deben
corresponder a la instalación local.

### 7. Levantar la aplicación

```bash
docker compose up -d --build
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