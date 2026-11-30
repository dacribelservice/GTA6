/**
 * 🟢 CONTADOR EN VIVO (en-vivo.js <= 190 líneas)
 * Registra visitantes activos vía Supabase RPC con fetch() nativo (0 KB de SDK,
 * 0 WebSockets) y fusiona su píldora con Chat Radio Leonida cuando está activo.
 */

const SUPABASE_URL = 'https://ktnrjoewhhfjbmqyxfij.supabase.co';
const SUPABASE_KEY = 'sb_publishable_mi9MnkRKfMlhk7YUi3rgaQ_hp6Ni393';
const INTERVALO_MS = 55_000, MIN_REPING_MS = 10_000;
const CLAVE_SESION = 'gta6_cangel_sesion_vivo', PATRON_SESION = /^[a-zA-Z0-9_-]{8,64}$/;

let elPill = null, elBadge = null, elEtiqueta = null, elSep = null, elNum = null, elUnidad = null;
let ctxRef = null, timerLatido = 0, ultimoPingMs = 0, sesionId = '';
let iniciado = false, chatDisponible = false, chatAbierto = false, conteoActual = 0;

const emitir = (ev, det = {}) => (typeof ctxRef?.emitir === 'function'
  ? ctxRef.emitir(ev, det) : window.dispatchEvent(new CustomEvent(ev, { detail: det })));
const escuchar = (ev, cb) => (typeof ctxRef?.escuchar === 'function'
  ? ctxRef.escuchar(ev, cb) : window.addEventListener(ev, (e) => cb(e.detail)));

function crearIdSeguro() {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  return `cg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function obtenerSesionId() {
  try {
    const guardado = localStorage.getItem(CLAVE_SESION);
    if (guardado && PATRON_SESION.test(guardado)) return guardado;
    const nuevo = crearIdSeguro();
    localStorage.setItem(CLAVE_SESION, nuevo);
    return nuevo;
  } catch { return crearIdSeguro(); }
}

function cabecerasRpc() {
  const h = { 'Content-Type': 'application/json', apikey: SUPABASE_KEY };
  if (SUPABASE_KEY.startsWith('eyJ')) h.Authorization = `Bearer ${SUPABASE_KEY}`;
  return h;
}

function actualizarTitulo() {
  if (!elPill) return;
  if (conteoActual >= 1) {
    const suf = conteoActual === 1 ? 'activo' : 'activos';
    elPill.title = chatDisponible
      ? `Abrir Chat Radio Leonida (${conteoActual} ${suf})`
      : `${conteoActual} ${conteoActual === 1 ? 'jugador activo' : 'jugadores activos'} en Leonida ahora`;
    return;
  }
  elPill.title = chatDisponible ? 'Abrir Chat Radio Leonida en vivo' : 'Jugadores activos en Leonida';
}

function activarModoChat() {
  if (chatDisponible || !elPill) return;
  chatDisponible = true;
  elPill.disabled = false;
  elPill.classList.add('ev-chat');
  elPill.setAttribute('aria-label', 'Abrir Chat Radio Leonida en vivo');
  elPill.setAttribute('aria-expanded', String(chatAbierto));
  if (elEtiqueta) elEtiqueta.textContent = 'Chat en vivo';
  elPill.hidden = false;
  actualizarTitulo();
}

function montarInsignia() {
  const existente = document.getElementById('badge-en-vivo');
  if (existente) {
    elPill = existente;
  } else {
    elPill = document.createElement('button');
    elPill.type = 'button';
    elPill.id = 'badge-en-vivo';
    elPill.className = 'barra-edificio ev-pill';
    elPill.setAttribute('aria-live', 'polite');
    elPill.disabled = true;
    elPill.hidden = true;
    elPill.innerHTML =
      `<span class="ev-badge-chat" id="ev-badge-chat" aria-hidden="true" hidden></span>` +
      `<span class="ev-punto" aria-hidden="true"></span>` +
      `<span class="ev-etiqueta" id="ev-etiqueta">En vivo</span>` +
      `<span class="ev-sep" id="ev-sep" aria-hidden="true" hidden>·</span>` +
      `<span class="ev-num" id="ev-num" hidden>1</span>` +
      `<span class="ev-unidad" id="ev-unidad" hidden>activo</span>`;

    (document.getElementById('edificio-mapa') || document.body).appendChild(elPill);
    elPill.addEventListener('click', () => {
      if (chatDisponible) emitir('chat:alternar', { conteo: conteoActual });
    });
  }
  elBadge = elPill.querySelector('#ev-badge-chat');
  elEtiqueta = elPill.querySelector('#ev-etiqueta');
  elSep = elPill.querySelector('#ev-sep');
  elNum = elPill.querySelector('#ev-num');
  elUnidad = elPill.querySelector('#ev-unidad');
}

function pintarConteo(total) {
  const n = Number(total);
  if (!Number.isFinite(n) || n < 1 || !elPill || !elNum || !elUnidad) return;
  conteoActual = Math.max(1, Math.round(n));
  elNum.textContent = conteoActual.toLocaleString('es');
  elUnidad.textContent = conteoActual === 1 ? 'activo' : 'activos';
  if (elSep) elSep.hidden = false;
  elNum.hidden = false;
  elUnidad.hidden = false;
  actualizarTitulo();
  elPill.hidden = false;
  emitir('en-vivo:conteo', { total: conteoActual });
}

async function enviarPing() {
  if (document.visibilityState === 'hidden' || !sesionId) return;
  ultimoPingMs = Date.now();
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ping_en_vivo`, {
      method: 'POST', headers: cabecerasRpc(), body: JSON.stringify({ p_sesion: sesionId })
    });
    if (res.ok) pintarConteo(await res.json());
  } catch { /* Aislamiento silencioso: el mapa sigue al 100% */ }
}

function avisarSalida() {
  if (!sesionId) return;
  try {
    fetch(`${SUPABASE_URL}/rest/v1/rpc/salir_en_vivo`, {
      method: 'POST', headers: cabecerasRpc(), body: JSON.stringify({ p_sesion: sesionId }), keepalive: true
    }).catch(() => {});
  } catch {}
}

const detenerLatido = () => { if (timerLatido) { clearInterval(timerLatido); timerLatido = 0; } };
const iniciarLatido = () => { detenerLatido(); timerLatido = window.setInterval(enviarPing, INTERVALO_MS); };

function manejarVisibilidad() {
  if (document.visibilityState === 'hidden') return detenerLatido();
  if (Date.now() - ultimoPingMs >= MIN_REPING_MS) enviarPing();
  iniciarLatido();
}

export function iniciarEnVivo(contexto = null) {
  if (iniciado || !SUPABASE_URL || !SUPABASE_KEY) return;
  iniciado = true;
  ctxRef = contexto;
  sesionId = obtenerSesionId();
  montarInsignia();

  escuchar('chat:disponible', activarModoChat);
  escuchar('chat:estado', (det) => {
    chatAbierto = Boolean(det?.abierto);
    if (!elPill || !chatDisponible) return;
    elPill.classList.toggle('ev-abierto', chatAbierto);
    elPill.setAttribute('aria-expanded', String(chatAbierto));
  });
  escuchar('chat:sin-leer', (det) => {
    if (!elBadge) return;
    const n = Math.max(0, Math.round(Number(det?.total) || 0));
    elBadge.textContent = n > 99 ? '99+' : String(n);
    elBadge.hidden = n < 1;
  });
  escuchar('en-vivo:solicitar-conteo', () => {
    if (conteoActual >= 1) emitir('en-vivo:conteo', { total: conteoActual });
  });
  escuchar('iconos:seleccionado', () => elPill?.classList.add('ev-tarjeta-abierta'));
  escuchar('tarjeta:cerrada', () => elPill?.classList.remove('ev-tarjeta-abierta'));

  document.addEventListener('visibilitychange', manejarVisibilidad);
  window.addEventListener('pagehide', avisarSalida);

  const arrancar = () => { if (document.visibilityState !== 'hidden') { enviarPing(); iniciarLatido(); } };
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(arrancar, { timeout: 1500 });
  else window.setTimeout(arrancar, 1200);
}
