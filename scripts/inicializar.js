// Inicialización automática de Open WebUI para NovaTask.
//
// Hace, mediante la API de Open WebUI, lo que en la práctica se hace a mano:
//   1. Obtiene una clave API (la del .env si es válida; si no, inicia sesión y la genera).
//   2. Crea la base de conocimiento si no existe.
//   3. Sube e indexa los documentos de docs/ que falten o hayan cambiado.
//   4. Escribe OWUI_KEY, KB_ID y, si está vacío, MODELO en el archivo .env.
//
// Es seguro ejecutarlo varias veces: no duplica la base ni los documentos.
// Uso:  docker compose run --rm setup

const fs = require('node:fs');
const path = require('node:path');

const OWUI_URL = process.env.OWUI_URL || 'http://open-webui:8080';
const EMAIL = process.env.WEBUI_ADMIN_EMAIL;
const PASSWORD = process.env.WEBUI_ADMIN_PASSWORD;
const KB_NOMBRE = process.env.KB_NOMBRE || 'Soporte técnico de NovaTask Software';
const KB_DESCRIPCION = 'Documentación de soporte técnico de NovaTask para la práctica de RAG';
const DIR_DOCS = path.join(__dirname, '..', 'docs');
const RUTA_ENV = path.join(__dirname, '..', '.env');
const ESPERA_INDEXADO_MS = 10 * 60_000;

const log = (...m) => console.log('·', ...m);
const dormir = ms => new Promise(r => setTimeout(r, ms));

// ---------- .env ----------

function leerEnv() {
  if (!fs.existsSync(RUTA_ENV) || fs.statSync(RUTA_ENV).isDirectory()) {
    throw Error(
      'No existe el archivo .env. Créalo antes con:  Copy-Item .env.example .env  (PowerShell)  o  cp .env.example .env' +
      (fs.existsSync(RUTA_ENV) ? '\n  Docker ha creado una carpeta ".env" vacía: bórrala primero.' : '')
    );
  }
  return fs.readFileSync(RUTA_ENV, 'utf8');
}

function valorEnv(texto, clave) {
  const linea = texto.split(/\r?\n/).find(l => l.startsWith(clave + '='));
  return linea ? linea.slice(clave.length + 1).trim().replace(/^["']|["']$/g, '') : '';
}

function escribirEnv(texto, cambios) {
  const salto = texto.includes('\r\n') ? '\r\n' : '\n';
  const lineas = texto.split(/\r?\n/);
  for (const [clave, valor] of Object.entries(cambios)) {
    const i = lineas.findIndex(l => l.startsWith(clave + '='));
    if (i >= 0) lineas[i] = `${clave}=${valor}`;
    else lineas.push(`${clave}=${valor}`);
  }
  fs.writeFileSync(RUTA_ENV, lineas.join(salto));
}

// ---------- API ----------

async function api(ruta, { token, metodo = 'GET', json, form } = {}) {
  const r = await fetch(OWUI_URL + ruta, {
    method: metodo,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(json && { 'Content-Type': 'application/json' })
    },
    body: json ? JSON.stringify(json) : form
  });
  const texto = await r.text();
  let datos;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  if (!r.ok) {
    const detalle = datos?.detail || texto.slice(0, 200);
    const error = Error(`${metodo} ${ruta} → HTTP ${r.status}: ${detalle}`);
    error.status = r.status;
    throw error;
  }
  return datos;
}

async function claveValida(clave) {
  if (!clave) return false;
  try { await api('/api/models', { token: clave }); return true; } catch { return false; }
}

async function obtenerClave(claveActual) {
  if (await claveValida(claveActual)) {
    log('La clave API del .env es válida; se reutiliza.');
    return claveActual;
  }
  if (!EMAIL || !PASSWORD) {
    throw Error('No hay una clave API válida en .env y faltan WEBUI_ADMIN_EMAIL / WEBUI_ADMIN_PASSWORD para iniciar sesión.');
  }
  log(`Iniciando sesión como ${EMAIL}...`);
  let sesion;
  try {
    sesion = await api('/api/v1/auths/signin', { metodo: 'POST', json: { email: EMAIL, password: PASSWORD } });
  } catch (e) {
    throw Error(
      `No se pudo iniciar sesión (${e.message}).\n` +
      '  Si Open WebUI ya tenía usuarios antes de poner WEBUI_ADMIN_EMAIL en .env, la cuenta no se crea sola:\n' +
      '  usa las credenciales de tu cuenta existente o pon una clave API en OWUI_KEY.'
    );
  }
  const token = sesion.token;
  try {
    const existente = await api('/api/v1/auths/api_key', { token });
    if (existente?.api_key) { log('Se reutiliza la clave API existente de la cuenta.'); return existente.api_key; }
  } catch { /* la cuenta todavía no tiene clave */ }
  try {
    const nueva = await api('/api/v1/auths/api_key', { token, metodo: 'POST' });
    log('Clave API generada.');
    return nueva.api_key;
  } catch (e) {
    throw Error(`No se pudo generar la clave API (${e.message}). Comprueba que las claves API están habilitadas en Administración → Ajustes → Autenticación.`);
  }
}

async function obtenerBase(token) {
  const respuesta = await api('/api/v1/knowledge/', { token });
  const bases = Array.isArray(respuesta) ? respuesta : respuesta?.items || [];
  const existente = bases.find(b => b.name === KB_NOMBRE);
  if (existente) { log(`Base de conocimiento existente: "${KB_NOMBRE}".`); return existente.id; }
  const nueva = await api('/api/v1/knowledge/create', {
    token, metodo: 'POST', json: { name: KB_NOMBRE, description: KB_DESCRIPCION }
  });
  log(`Base de conocimiento creada: "${KB_NOMBRE}".`);
  return nueva.id;
}

async function archivosDeBase(token, kbId) {
  const respuesta = await api(`/api/v1/knowledge/${kbId}/files`, { token });
  const lista = Array.isArray(respuesta) ? respuesta : respuesta?.items || [];
  return new Map(lista.map(f => [f.filename || f.meta?.name, { id: f.id, hash: f.meta?.file_hash }]));
}

const sha256 = datos => require('node:crypto').createHash('sha256').update(datos).digest('hex');
const TIPOS = { '.txt': 'text/plain', '.md': 'text/markdown', '.pdf': 'application/pdf' };

async function esperarIndexado(token, fileId, nombre) {
  const limite = Date.now() + ESPERA_INDEXADO_MS;
  while (Date.now() < limite) {
    const { status, error } = await api(`/api/v1/files/${fileId}/process/status`, { token });
    if (status === 'completed') return;
    if (status === 'failed') {
      throw Error(
        `Falló el indexado de ${nombre}: ${error || 'sin detalle'}.\n` +
        '  Revisa el log con  docker compose logs open-webui  (lo habitual es que no se haya\n' +
        '  podido descargar el modelo de embeddings: hace falta conexión a internet la primera vez).'
      );
    }
    await dormir(2000);
  }
  throw Error(`Se agotó el tiempo esperando el indexado de ${nombre}.`);
}

async function subirDocumentos(token, kbId) {
  const documentos = fs.readdirSync(DIR_DOCS).filter(f => /\.(txt|md|pdf)$/i.test(f)).sort();
  if (!documentos.length) throw Error(`No hay documentos en ${DIR_DOCS}`);
  const yaEnBase = await archivosDeBase(token, kbId);

  for (const nombre of documentos) {
    const contenido = fs.readFileSync(path.join(DIR_DOCS, nombre));
    const enBase = yaEnBase.get(nombre);
    if (enBase) {
      if (!enBase.hash || enBase.hash === sha256(contenido)) { log(`${nombre}: ya está en la base.`); continue; }
      await api(`/api/v1/knowledge/${kbId}/file/remove`, { token, metodo: 'POST', json: { file_id: enBase.id } });
      log(`${nombre}: ha cambiado, se reemplaza la versión anterior.`);
    }
    const form = new FormData();
    const tipo = TIPOS[path.extname(nombre).toLowerCase()] || 'application/octet-stream';
    form.append('file', new Blob([contenido], { type: tipo }), nombre);
    const archivo = await api('/api/v1/files/', { token, metodo: 'POST', form });
    process.stdout.write(`· ${nombre}: subido, indexando... `);
    await esperarIndexado(token, archivo.id, nombre);
    await api(`/api/v1/knowledge/${kbId}/file/add`, { token, metodo: 'POST', json: { file_id: archivo.id } });
    console.log('añadido a la base.');
  }
}

async function comprobarModelos(token, modeloEnv) {
  const respuesta = await api('/api/models', { token });
  const ids = (respuesta?.data || []).map(m => m.id);
  if (!ids.length) {
    console.warn('⚠ Open WebUI no ve ningún modelo: carga el modelo en TextGen (con --api) y vuelve a ejecutar este script.');
    return null;
  }
  log(`Modelos disponibles: ${ids.join(', ')}`);
  if (modeloEnv && ids.includes(modeloEnv)) return null;
  if (modeloEnv) {
    console.warn(`⚠ MODELO=${modeloEnv} no aparece en Open WebUI. Se cambia a ${ids[0]}.`);
  }
  return ids[0];
}

// ---------- Programa principal ----------

(async () => {
  const env = leerEnv();
  log(`Conectando con Open WebUI en ${OWUI_URL}`);

  const clave = await obtenerClave(valorEnv(env, 'OWUI_KEY'));
  const kbId = await obtenerBase(clave);
  await subirDocumentos(clave, kbId);
  const modelo = await comprobarModelos(clave, valorEnv(env, 'MODELO'));

  const cambios = { OWUI_KEY: clave, KB_ID: kbId, ...(modelo && { MODELO: modelo }) };
  escribirEnv(leerEnv(), cambios);
  log(`.env actualizado (${Object.keys(cambios).join(', ')}).`);
  console.log('\n✔ Listo. Arranca la aplicación con:  docker compose up -d --build app');
})().catch(e => {
  console.error('\n✖ ' + e.message);
  process.exit(1);
});
