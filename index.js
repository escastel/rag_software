// Lógica del chatbot en el navegador.
// El historial vive aquí, en el cliente, y se envía completo al servidor en cada pregunta.

const chat = document.querySelector('#chat');
const formulario = document.querySelector('#formulario');
const campo = document.querySelector('#pregunta');
const botonEnviar = document.querySelector('#enviar');
const botonNueva = document.querySelector('#nueva');
const seccionSoporte = document.querySelector('#soporte');
const botonesPregunta = document.querySelectorAll('[data-pregunta]'); // chips, documentación y planes

// En móvil no se enfoca el cuadro de texto automáticamente (abriría el teclado en cada respuesta)
const puedeEnfocar = matchMedia('(hover: hover) and (pointer: fine)').matches;
const sinAnimaciones = matchMedia('(prefers-reduced-motion: reduce)').matches;

let historial = [];   // [{ role: 'user' | 'assistant', content: '...' }]
let enviando = false;

// ---------- Utilidades ----------

function escaparHtml(texto) {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// Formato mínimo y seguro: se escapa todo el HTML y solo se permiten **negrita** y `código`
function formatear(texto) {
  return escaparHtml(texto)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function quitarReferencias(texto) {
  return texto
    .replace(/\[(\d+)\]/g, '')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function fuentesCitadas(texto, fuentes) {
  const indices = [...texto.matchAll(/\[(\d+)\]/g)].map(([, numero]) => Number(numero));
  return [...new Set(indices)]
    .map(indice => fuentes[indice - 1])
    .filter(Boolean);
}

function bajarScroll() {
  chat.scrollTop = chat.scrollHeight;
}

function enfocarCampo() {
  if (puedeEnfocar) campo.focus({ preventScroll: true });
}

// ---------- Pintado de mensajes ----------

function crearMensaje(rol, quien) {
  const fila = document.createElement('div');
  fila.className = `msg msg-${rol}`;

  const etiqueta = document.createElement('span');
  etiqueta.className = 'quien';
  etiqueta.textContent = quien;

  const burbuja = document.createElement('div');
  burbuja.className = 'burbuja';

  fila.append(etiqueta, burbuja);
  return { fila, burbuja };
}

function anadirFuentes(fila, fuentes) {
  fuentes.forEach(fuente => {
    const detalles = document.createElement('details');
    detalles.className = 'fuentes';

    const resumen = document.createElement('summary');
    resumen.textContent = fuente.nombre;
    detalles.append(resumen);

    const lista = document.createElement('ul');
    const item = document.createElement('li');
    const nombre = document.createElement('strong');
    nombre.textContent = fuente.nombre;
    const fragmento = document.createElement('span');
    fragmento.textContent = fuente.fragmento ? `“${fuente.fragmento}…”` : '';
    item.append(nombre, fragmento);
    lista.append(item);
    detalles.append(lista);
    fila.append(detalles);
  });
}

function anadirMensaje(rol, texto, fuentes = []) {
  const { fila, burbuja } = crearMensaje(rol, rol === 'user' ? 'Tú' : 'Asistente');
  if (rol === 'user') burbuja.textContent = texto;
  else {
    const fuentesDisponibles = Array.isArray(fuentes) ? fuentes : [];
    burbuja.innerHTML = formatear(quitarReferencias(texto));
    anadirFuentes(fila, fuentesCitadas(texto, fuentesDisponibles));
  }
  chat.append(fila);
  bajarScroll();
}

function anadirError(texto) {
  const { fila, burbuja } = crearMensaje('bot', 'Sistema');
  fila.classList.add('msg-error');
  burbuja.textContent = texto;
  chat.append(fila);
  bajarScroll();
}

function mostrarEscribiendo() {
  const { fila, burbuja } = crearMensaje('bot', 'Asistente');
  fila.classList.add('escribiendo');
  fila.setAttribute('role', 'status');
  burbuja.innerHTML =
    '<span class="punto"></span><span class="punto"></span><span class="punto"></span>' +
    '<span class="txt">Escribiendo…</span>';
  chat.append(fila);
  bajarScroll();
  return fila;
}

function mostrarBienvenida() {
  const { fila, burbuja } = crearMensaje('bot', 'Asistente');
  burbuja.textContent =
    'Hola, soy el asistente de soporte de NovaTask. Puedo ayudarte con instalación, ' +
    'cuentas, códigos de error, tiempos de respuesta y licencias. ¿En qué te ayudo?';
  chat.append(fila);
}

// ---------- Estado ----------

function fijarEnviando(valor) {
  enviando = valor;
  campo.disabled = valor;
  botonEnviar.disabled = valor;
  botonNueva.disabled = valor;
  botonesPregunta.forEach(b => (b.disabled = valor));
  formulario.setAttribute('aria-busy', String(valor));
  if (!valor) enfocarCampo();
}

// ---------- Acciones ----------

async function enviar(texto) {
  const pregunta = texto.trim();
  if (!pregunta || enviando) return;

  fijarEnviando(true);
  campo.value = '';
  anadirMensaje('user', pregunta);
  historial.push({ role: 'user', content: pregunta });
  const indicador = mostrarEscribiendo();

  try {
    const r = await fetch('/preguntar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mensajes: historial })
    });
    const datos = await r.json();
    if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);

    indicador.remove();
    historial.push({ role: 'assistant', content: datos.respuesta });
    anadirMensaje('assistant', datos.respuesta, datos.fuentes);
  } catch (e) {
    indicador.remove();
    historial.pop();            // el historial no queda con una pregunta sin respuesta
    campo.value = pregunta;     // se devuelve la pregunta al cuadro para reintentar
    anadirError(`No se pudo obtener respuesta (${e.message}). Inténtalo de nuevo.`);
  } finally {
    fijarEnviando(false);
  }
}

// Un botón de pregunta fuera del chat (documentación, planes) primero lleva al asistente
function preguntar(boton) {
  if (enviando) return;
  if (!boton.closest('#panel-chat')) {
    seccionSoporte.scrollIntoView({ behavior: sinAnimaciones ? 'auto' : 'smooth', block: 'start' });
  }
  enviar(boton.dataset.pregunta);
}

function nuevaConversacion() {
  if (enviando) return;
  historial = [];
  chat.replaceChildren();
  mostrarBienvenida();
  campo.value = '';
  enfocarCampo();
}

// ---------- Menú: resaltar la sección visible ----------

const enlaces = [...document.querySelectorAll('.nav a.enlace')];
const secciones = enlaces
  .map(a => document.querySelector(a.getAttribute('href')))
  .filter(Boolean);

function marcarEnlace(id) {
  enlaces.forEach(a => {
    const activo = a.getAttribute('href') === `#${id}`;
    a.classList.toggle('activo', activo);
    if (activo) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}

const observador = new IntersectionObserver(entradas => {
  entradas.forEach(e => { if (e.isIntersecting) marcarEnlace(e.target.id); });
}, { rootMargin: '-45% 0px -50% 0px' });
secciones.forEach(s => observador.observe(s));

// Al llegar al final de la página, la última sección (más corta) queda marcada
addEventListener('scroll', () => {
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) {
    marcarEnlace(secciones[secciones.length - 1].id);
  }
}, { passive: true });

// ---------- Eventos ----------

formulario.addEventListener('submit', e => {
  e.preventDefault();
  enviar(campo.value);
});

botonNueva.addEventListener('click', nuevaConversacion);
botonesPregunta.forEach(boton => boton.addEventListener('click', () => preguntar(boton)));

mostrarBienvenida();
enfocarCampo();
