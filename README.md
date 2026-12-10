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
- El contenedor de la aplicación se ejecuta con un usuario sin privilegios (`node`).

## Decisiones técnicas

- **Modelo de embeddings**: el guion propone `sentence-transformers/paraphrase-multilingual-MiniLM-L6-v2`,
  pero ese modelo no existe en HuggingFace ("Repository Not Found"). Si se configura, Open WebUI sigue
  usando sin avisar el modelo por defecto, `all-MiniLM-L6-v2`, que está entrenado solo en inglés.
  Usamos el multilingüe real: `paraphrase-multilingual-MiniLM-L12-v2`.
- **Modelo de lenguaje**: el `qwen3:4b` que descarga Ollama es la versión *Qwen3 4B Thinking 2507*,
  que siempre razona antes de responder (`/no_think` y `enable_thinking=false` no tienen efecto).
- **Generación de consultas desactivada** (`ENABLE_RETRIEVAL_QUERY_GENERATION=false`): por defecto,
  Open WebUI pide al modelo que reformule la pregunta antes de buscar en la base. Con un modelo que
  siempre razona, esa llamada extra elevaba cada respuesta a 30-60 s. Sin ella baja a unos 6-8 s y
  las respuestas siguen siendo correctas, también en preguntas de seguimiento.
- **Versión fijada de Open WebUI** (`v0.13.5`), para que la configuración automática y el script
  de inicialización no dejen de funcionar si cambia la API.
- **Modo de llamada a función "Heredado" (Legacy)**: en modo nativo, el modelo decide por sí mismo
  qué archivo de la base consultar. En nuestras pruebas leyó solo el de licencias y respondió que la
  documentación "no menciona" el límite de dispositivos (son 3). En modo Legacy, Open WebUI recupera
  los fragmentos relevantes y los añade al contexto antes de llamar al modelo, y la respuesta es
  correcta. La aplicación lo usa siempre (`params.function_calling: "legacy"`) y en Open WebUI lo
  dejamos como valor por defecto del modelo (Administración → Modelos → Parámetros avanzados).

## Capturas de pantalla

### TextGen con el modelo cargado

![TextGen con Qwen3-4B cargado y la API activa](screenshots/01_textgen.png)

### Conexión de Open WebUI con TextGen

![Conexión OpenAI-compatible hacia TextGen en Open WebUI](screenshots/02_conexion_textgen.png)

### Base de conocimiento

![Base de conocimiento "Soporte técnico de NovaTask Software" con los 5 documentos](screenshots/03_base_conocimiento.png)

### Chat con RAG y sin RAG

Misma pregunta en Open WebUI, con la base de conocimiento adjunta (izquierda) y sin ella (derecha):

| Con RAG | Sin RAG |
|---|---|
| ![Respuesta con RAG](screenshots/04_chat_con_rag.png) | ![Respuesta sin RAG](screenshots/05_chat_sin_rag.png) |

### Aplicación web

![Página principal del centro de soporte de NovaTask](screenshots/06_web_inicio.png)

![El asistente responde con la fuente consultada](screenshots/07_web_respuesta.png)

![El asistente reconoce que el precio no aparece en la documentación](screenshots/08_web_sin_informacion.png)

## Ejemplos de preguntas y respuestas

Respuestas reales obtenidas desde la aplicación web (API de Open WebUI con la base de conocimiento,
modelo `Qwen3-4B-Ollama.gguf` servido por TextGen). Los tiempos dependen del equipo donde se ejecute TextGen.

| Pregunta | Respuesta del sistema | Documento | Tiempo |
|---|---|---|---|
| ¿Cuántos dispositivos puedo usar con una misma cuenta? | Cada usuario puede iniciar sesión en un máximo de 3 dispositivos a la vez. | `02_faq_soporte.txt` | 6,0 s |
| ¿Qué significa el error NT-204? | El error NT-204 significa que la licencia ha caducado. Para resolverlo, renueva la licencia desde el portal de clientes. | `03_codigos_error.txt` | 6,7 s |
| ¿Cuál es el tiempo de primera respuesta para una incidencia crítica? | El tiempo de primera respuesta para una incidencia crítica es de 1 hora. | `04_politica_soporte_sla.txt` | 7,4 s |
| ¿Cuál es el horario de soporte? | El horario de soporte es de lunes a viernes, de 9:00 a 18:00 (hora peninsular española), fuera de festivos nacionales. | `04_politica_soporte_sla.txt` | 18,5 s |
| ¿Con cuánta antelación debo cancelar la renovación de la licencia Pro? | Debes avisar con al menos 15 días de antelación. | `05_licencias_y_planes.txt` | 8,3 s |
| **¿Cuánto cuesta el plan Pro?** | La información sobre el precio del plan Pro no se menciona en la documentación proporcionada. Te sugerimos contactar al soporte técnico directamente para obtener detalles sobre los precios y planes disponibles. | *(no está en los documentos)* | 8,3 s |

La última pregunta es intencionada: ningún documento incluye precios, y el sistema lo reconoce
en lugar de inventar una cifra.

### Conversación con preguntas de seguimiento

La aplicación envía el historial, así que entiende preguntas que dependen de la anterior:

| Pregunta | Respuesta del sistema |
|---|---|
| ¿Qué incluye el plan Enterprise? | El plan Enterprise incluye usuarios ilimitados, gestor de cuenta dedicado y soporte telefónico prioritario. |
| ¿Y el plan Free? | El plan Free incluye hasta 3 proyectos y 5 usuarios, sin soporte telefónico. |

### Comparación con el modelo sin RAG

Las mismas preguntas, enviadas al mismo modelo sin la base de conocimiento:

| Pregunta | Sin RAG | Con RAG |
|---|---|---|
| ¿Cuántos dispositivos puedo usar con una misma cuenta? | ❌ "Puedes usar el producto en **un número ilimitado** de dispositivos si tienes una suscripción activa." | ✅ Un máximo de 3 dispositivos a la vez. |
| ¿Qué significa el error NT-204? | ⚠️ "El error NT-204 no se encuentra documentado en las guías oficiales de NovaTask." | ✅ La licencia ha caducado; hay que renovarla desde el portal de clientes. |

Sin RAG, el modelo no conoce la documentación interna y llega a inventar datos. Con RAG, responde
con la información exacta de los documentos.

## Equipo

[![David](https://img.shields.io/badge/GitHub-David-181717?logo=github)](https://github.com/DDDBBBPPP)
[![Cristian](https://img.shields.io/badge/GitHub-Cristian_Sánchez-181717?logo=github)](https://github.com/csanlag861-dev)
[![Ester](https://img.shields.io/badge/GitHub-Ester_Castellano-181717?logo=github)](https://github.com/escastel)