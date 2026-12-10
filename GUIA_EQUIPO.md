# NovaTask — Guía de instalación y continuación del proyecto

Repositorio: https://github.com/escastel/rag_software

La infraestructura Docker está preparada. Cada integrante puede montar su propia instalación siguiendo estos pasos. No hace falta instalar Node.js en Windows.

## 1. Preparar el entorno (Windows)

Abrir Docker Desktop y esperar a que esté operativo. En PowerShell:

```powershell
git clone https://github.com/escastel/rag_software.git
cd rag_software
```

Si ya tenéis el repositorio clonado, entrar en su carpeta y ejecutar `git pull` en lugar de clonarlo de nuevo.

## 2. Arrancar TextGen

Abrir TextGen en Windows, cargar el modelo y activar la API compatible con OpenAI en el puerto 5000. Mantener TextGen abierto durante las pruebas.

Comprobar desde PowerShell:

```powershell
Invoke-RestMethod http://127.0.0.1:5000/v1/models
```

Guardar el identificador exacto (`id`) del modelo que devuelve la API. Si no responde, revisar que la API esté activada y el puerto sea correcto.

## 3. Arrancar Open WebUI

Desde la raíz del repositorio:

```powershell
docker compose up -d open-webui
docker compose ps
```

Esperar a que termine de inicializarse (la primera vez puede tardar varios minutos). Abrir http://localhost:3000 y crear la cuenta de administrador si es necesario.

Si no abre, consultar `docker compose logs --tail=100 open-webui`. Si el puerto 3000 está ocupado por una instalación anterior, detener ese contenedor antes de arrancar el nuevo. No borrar sus volúmenes.

## 4. Conectar Open WebUI con TextGen

En Administración > Ajustes > Conexiones, añadir una conexión compatible con OpenAI:

- URL: `http://host.docker.internal:5000/v1`
- Autorización: ninguna, si TextGen no exige clave.
- Tipo de API: Chat Completions, si aparece esta opción.
- Encabezado personalizado: `{"Host":"127.0.0.1:5000"}`.

Guardar y comprobar que el modelo aparece en Open WebUI. Si falla, revisar la API de TextGen, el encabezado Host y la conectividad desde Docker. No usar localhost como URL de TextGen dentro del contenedor.

## 5. Preparar el RAG

En los ajustes de documentos de Open WebUI, seleccionar SentenceTransformers y el modelo de embeddings `sentence-transformers/paraphrase-multilingual-MiniLM-L6-v2`. La primera descarga requiere Internet.

Crear una base de conocimiento llamada `Soporte técnico de NovaTask Software` y subir los documentos de `docs/` cuando estén disponibles. Esperar a que se indexen. Probar una pregunta desde un chat con esa colección adjunta, antes de probar la aplicación propia.

## 6. Obtener credenciales y configurar .env

Habilitar las claves API en los ajustes de administración de Open WebUI y generar una clave desde los ajustes de la cuenta.

```powershell
Copy-Item .env.example .env
```

Editar `.env` con el token real. Para consultar las colecciones y modelos, ejecutar en PowerShell (sustituir el texto por vuestro token):

```powershell
$headers = @{ Authorization = 'Bearer TU_TOKEN_API' }
Invoke-RestMethod -Uri 'http://localhost:3000/api/v1/knowledge/' -Headers $headers | ConvertTo-Json -Depth 10
Invoke-RestMethod -Uri 'http://localhost:3000/api/models' -Headers $headers | ConvertTo-Json -Depth 10
```

Copiar el `id` de la colección NovaTask y el `id` exacto del modelo disponible en Open WebUI. El archivo debe quedar así, sustituyendo los valores de ejemplo:

```dotenv
OWUI_URL=http://open-webui:8080
OWUI_KEY=TU_TOKEN_API
KB_ID=ID_DE_LA_COLECCION
MODELO=ID_DEL_MODELO
APP_PORT=3001
```

No subir `.env` a GitHub ni compartir el token. Cada instalación nueva tendrá sus propios identificadores y credenciales.

## 7. Para el compañero que desarrolla la aplicación

Crear `server.js` e `index.html` en la raíz, siguiendo la guía de la práctica. El Dockerfile ya está preparado para Node.js 22 sin dependencias externas.

- Leer la configuración mediante `process.env` (Docker Compose ya inyecta las variables).
- Escuchar en `0.0.0.0`, puerto `process.env.APP_PORT || 3001`.
- Servir el HTML desde Node.js y realizar las peticiones a Open WebUI desde el backend, nunca desde el navegador con el token.
- Enviar un POST a `${process.env.OWUI_URL}/api/chat/completions`, con `Authorization: Bearer <token>` y `Content-Type: application/json`.
- Ejemplo de cuerpo de la petición (sustituir los valores por las variables correspondientes):

```json
{
  "model": "ID_DEL_MODELO",
  "stream": false,
  "messages": [{"role": "user", "content": "¿Qué significa el error NT-204?"}],
  "files": [{"type": "collection", "id": "ID_DE_LA_COLECCION"}],
  "params": {"function_calling": "legacy"}
}
```

Extraer la respuesta de `choices[0].message.content`. Añadir un mensaje de sistema que indique que debe responder en español basándose en la documentación y reconocer cuando no dispone de información. Gestionar errores de la API. Si se añaden dependencias npm, adaptar el Dockerfile para instalarlas.

## 8. Arrancar la aplicación completa

Cuando existan `server.js`, `index.html`, los documentos indexados y el `.env` configurado:

```powershell
docker compose up -d --build
docker compose ps
```

Abrir http://localhost:3001. Probar preguntas con respuesta en los documentos y alguna cuya respuesta no figure en ellos. Si se modifica el código, repetir `docker compose up -d --build app`. Si solo se modifica `.env`, ejecutar `docker compose up -d app` para aplicar los cambios.

## 9. Para el compañero encargado de documentación

Guardar los documentos fuente en `docs/`. Completar el README con integrantes, capturas del sistema funcionando y ejemplos reales de preguntas y respuestas, incluyendo una pregunta sin información disponible. No incluir tokens en capturas ni archivos.

## 10. Comandos útiles

```powershell
docker compose ps
docker compose logs --tail=100 open-webui
docker compose logs --tail=100 app
docker compose down
```

`docker compose down` conserva los datos de Open WebUI. No añadir `-v` salvo que queráis eliminar la base de conocimiento y la configuración local.

## Estado de entrega de infraestructura

Los seis archivos de infraestructura están preparados. Se ha validado `docker compose config` y se ha comprobado la creación y el arranque del contenedor de Open WebUI. La configuración de TextGen, el acceso a la interfaz, la indexación y las pruebas de integración quedan a cargo del equipo que continúe el proyecto. No se ha verificado todavía el funcionamiento de extremo a extremo. La imagen Open WebUI utiliza la etiqueta `main` de la práctica, por lo que su versión puede variar entre instalaciones.
