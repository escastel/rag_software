const http = require('node:http');
const fs = require('node:fs');

const MODELO = process.env.MODELO || 'Qwen3-4B-Ollama.gguf';
const BASE = process.env.KB_ID;
const OWUI_URL = process.env.OWUI_URL || 'http://open-webui:8080';
const OWUI_KEY = process.env.OWUI_KEY;
const MAX_MENSAJES = 10;
const MAX_CARACTERES = 2000;
const MAX_CUERPO = 100_000;
const PUERTO = Number(process.env.APP_PORT) || 3001;
const TIEMPO_MAXIMO = Number(process.env.OWUI_TIMEOUT_MS) || 120_000;

class ErrorCliente extends Error {
  constructor(mensaje, codigo = 400) {
    super(mensaje);
    this.codigo = codigo;
  }
}

const INSTRUCCIONES =
  'Eres el asistente de soporte técnico de NovaTask Software. ' +
  'Responde siempre en español, de forma clara y breve, usando solo la documentación recuperada. ' +
  'Si la documentación no contiene la información, dilo claramente y sugiere contactar con soporte.';

const ESTATICOS = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.js': ['index.js', 'text/javascript; charset=utf-8']
};

function enviarJson(res, codigo, objeto) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(objeto));
}

async function leerCuerpo(req) {
  const partes = [];
  let tamano = 0;
  for await (const parte of req) {
    tamano += parte.length;
    if (tamano > MAX_CUERPO) throw new ErrorCliente('Petición demasiado grande', 413);
    partes.push(parte);
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8'));
  } catch {
    throw new ErrorCliente('El cuerpo de la petición no es JSON válido');
  }
}

function limpiarHistorial(mensajes) {
  if (!Array.isArray(mensajes)) throw new ErrorCliente('Formato de mensajes no válido');
  const limpios = mensajes
    .filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_CARACTERES) }))
    .slice(-MAX_MENSAJES);
  if (!limpios.length || limpios[limpios.length - 1].role !== 'user') {
    throw new ErrorCliente('El último mensaje debe ser del usuario');
  }
  return limpios;
}

function limpiarRespuesta(texto) {
  let limpio = String(texto || '').replace(/<think>[\s\S]*?<\/think>/g, '');
  const cierre = limpio.lastIndexOf('</think>');
  if (cierre !== -1) limpio = limpio.slice(cierre + '</think>'.length);
  const apertura = limpio.indexOf('<think>');
  if (apertura !== -1) limpio = limpio.slice(0, apertura);
  return limpio.trim();
}

async function leerRespuestaOwui(r) {
  const texto = await r.text();
  if (!r.ok) {
    const pista = {
      401: ' (revisa OWUI_KEY y que las claves API estén habilitadas)',
      403: ' (la clave API no tiene permisos)',
      404: ' (revisa MODELO y KB_ID)'
    }[r.status] || '';
    console.error(`Open WebUI respondió ${r.status}: ${texto.slice(0, 500)}`);
    throw new ErrorCliente(`Open WebUI: HTTP ${r.status}${pista}`, 502);
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErrorCliente('Open WebUI devolvió una respuesta que no es JSON', 502);
  }
}

function extraerFuentes(datos) {
  const vistos = new Map();
  for (const s of datos.sources || []) {
    const documentos = s.document || [];
    const metadatos = s.metadata || [];
    documentos.forEach((texto, i) => {
      const meta = metadatos[i] || {};
      const nombre = meta.name || meta.source || s.source?.name || 'Documento';
      if (!vistos.has(nombre)) {
        vistos.set(nombre, { nombre, fragmento: String(texto).replace(/\s+/g, ' ').slice(0, 220) });
      }
    });
  }
  return [...vistos.values()];
}

http.createServer(async (req, res) => {
  if (req.method === 'GET' && ESTATICOS[req.url]) {
    const [archivo, tipo] = ESTATICOS[req.url];
    res.writeHead(200, { 'Content-Type': tipo });
    return res.end(fs.readFileSync(archivo));
  }

  if (req.method !== 'POST' || req.url !== '/preguntar') {
    res.writeHead(404);
    return res.end('No encontrado');
  }

  if (!OWUI_KEY) {
    return enviarJson(res, 503, { error: 'Falta configurar OWUI_KEY en el archivo .env' });
  }
  if (!BASE) {
    return enviarJson(res, 503, { error: 'Falta configurar KB_ID en el archivo .env' });
  }

  try {
    const { mensajes } = await leerCuerpo(req);
    const historial = limpiarHistorial(mensajes);

    const r = await fetch(`${OWUI_URL}/api/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OWUI_KEY}`
      },
      body: JSON.stringify({
        model: MODELO,
        stream: false,
        messages: [{ role: 'system', content: INSTRUCCIONES }, ...historial],
        files: [{ type: 'collection', id: BASE }],
        params: { function_calling: 'legacy' }
      }),
      signal: AbortSignal.timeout(TIEMPO_MAXIMO)
    });

    const datos = await leerRespuestaOwui(r);

    enviarJson(res, 200, {
      respuesta: limpiarRespuesta(datos.choices?.[0]?.message?.content) || 'Sin respuesta',
      fuentes: extraerFuentes(datos)
    });
  } catch (e) {
    if (e instanceof ErrorCliente) {
      return enviarJson(res, e.codigo, { error: e.message });
    }
    if (e.name === 'TimeoutError') {
      return enviarJson(res, 504, { error: `Open WebUI no respondió en ${TIEMPO_MAXIMO / 1000} s` });
    }
    if (e.message === 'fetch failed') {
      return enviarJson(res, 502, { error: `No se puede conectar con Open WebUI en ${OWUI_URL}` });
    }
    console.error(e);
    enviarJson(res, 500, { error: e.message });
  }
}).listen(PUERTO, '0.0.0.0', () => console.log(`Servidor escuchando en el puerto ${PUERTO}`));