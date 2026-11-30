/**
 * 🔌 CHAT RADIO LEONIDA — CLIENTE API NATIVO (chat-api.js <= 180 líneas)
 * Conecta mediante fetch() a los 3 RPCs de Supabase (0 SDK, 0 WebSockets),
 * gestiona sesion_hash, @Apodo editable, token Admin (/admin) con manejo de 401
 * y polling incremental cada 4 s pausado automáticamente al ocultar o cerrar.
 */

export const CONFIG_CHAT = {
  url: 'https://ktnrjoewhhfjbmqyxfij.supabase.co',
  key: 'sb_publishable_mi9MnkRKfMlhk7YUi3rgaQ_hp6Ni393',
  salaDefecto: 'general',
  intervaloMs: 4000
};

const CLAVE_SESION = 'gta6_cangel_sesion_hash';
const CLAVE_APODO = 'gta6_cangel_chat_apodo';
const CLAVE_ALIAS_PREVIO = 'gta6_cangel_alias_aporte';
const CLAVE_TOKEN_ADMIN = 'gta6_cangel_admin_token';
const CLAVE_VISTO = 'gta6_cangel_chat_visto_en';

export function leerVistoChat() {
  try { return localStorage.getItem(CLAVE_VISTO) || null; } catch { return null; }
}

export function guardarVistoChat(iso) {
  if (!iso) return;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return;
  try {
    const prev = localStorage.getItem(CLAVE_VISTO);
    const prevMs = prev ? Date.parse(prev) : 0;
    if (!Number.isFinite(prevMs) || ms >= prevMs) localStorage.setItem(CLAVE_VISTO, String(iso));
  } catch {}
}

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export function obtenerSesionChat() {
  try {
    let h = localStorage.getItem(CLAVE_SESION);
    if (!h || h.length < 8) {
      h = `cg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CLAVE_SESION, h);
    }
    return h;
  } catch {
    return `cg_tmp_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function leerApodoChat() {
  try {
    const propio = String(localStorage.getItem(CLAVE_APODO) || '').trim();
    if (propio) return propio.slice(0, 24);
    const previo = String(localStorage.getItem(CLAVE_ALIAS_PREVIO) || '').trim();
    if (previo) return previo.slice(0, 24);
  } catch {}
  return 'Anónimo';
}

export function guardarApodoChat(apodo) {
  const limpio = String(apodo || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 24);
  const final = limpio || 'Anónimo';
  try {
    if (limpio) localStorage.setItem(CLAVE_APODO, limpio);
    else localStorage.removeItem(CLAVE_APODO);
  } catch {}
  return final;
}

export function obtenerTokenAdmin() {
  try { return sessionStorage.getItem(CLAVE_TOKEN_ADMIN) || ''; } catch { return ''; }
}

export const esSesionAdmin = () => Boolean(obtenerTokenAdmin());

function limpiarTokenAdminCaducado() {
  try { sessionStorage.removeItem(CLAVE_TOKEN_ADMIN); } catch {}
  window.dispatchEvent(new CustomEvent('admin:estado-cambiado', { detail: { activo: false } }));
}

async function llamarRpcChat(nombreRpc, payload = {}, usarAdmin = false) {
  const token = usarAdmin ? obtenerTokenAdmin() : '';
  const headers = { 'Content-Type': 'application/json', apikey: CONFIG_CHAT.key };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${CONFIG_CHAT.url}/rest/v1/rpc/${nombreRpc}`, {
    method: 'POST', headers, body: JSON.stringify(payload)
  });
  const dato = await res.json().catch(() => null);

  if (token && (res.status === 401 || dato?.codigo === 'NO_AUTORIZADO')) {
    limpiarTokenAdminCaducado();
    throw new Error('Tu sesión Admin venció. Vuelve a entrar en /admin.');
  }
  if (!res.ok) throw new Error(dato?.mensaje || dato?.message || `Error HTTP ${res.status}`);
  return dato;
}

export function obtenerMensajesChat({ sala = CONFIG_CHAT.salaDefecto, desde = null } = {}) {
  return llamarRpcChat('obtener_mensajes_chat', {
    p_sala: sala,
    p_desde: desde,
    p_sesion_hash: obtenerSesionChat()
  }, false);
}

export async function enviarMensajeChat({
  mensaje = '', autorAlias = '', sala = CONFIG_CHAT.salaDefecto,
  urlImagen = null, rutaStorage = null, puntoId = null, puntoTitulo = null, replyTo = null
} = {}) {
  const dato = await llamarRpcChat('enviar_mensaje_chat', {
    p_mensaje: mensaje,
    p_autor_alias: autorAlias || leerApodoChat(),
    p_sesion_hash: obtenerSesionChat(),
    p_sala: sala,
    p_url_imagen: urlImagen,
    p_ruta_storage: rutaStorage,
    p_punto_id: puntoId,
    p_punto_titulo: puntoTitulo,
    p_reply_to: replyTo
  }, true);
  if (!dato?.ok) throw new Error(dato?.mensaje || 'No se pudo enviar tu mensaje.');
  return dato.mensaje;
}

export async function adminGestionarChat({ accion, mensajeId, duracionHoras = 24 }) {
  if (!esSesionAdmin()) throw new Error('Necesitas sesión Admin (/admin).');
  const dato = await llamarRpcChat('admin_gestionar_chat', {
    p_accion: accion,
    p_mensaje_id: mensajeId,
    p_duracion_horas: duracionHoras
  }, true);
  if (!dato?.ok) throw new Error(dato?.mensaje || 'No se pudo completar la acción Admin.');
  return dato;
}

export function borrarFotoChatStorage(ruta) {
  const token = obtenerTokenAdmin();
  if (!ruta || !token) return;
  fetch(`${CONFIG_CHAT.url}/storage/v1/object/chat-imagenes/${ruta}`, {
    method: 'DELETE',
    headers: { apikey: CONFIG_CHAT.key, Authorization: `Bearer ${token}` }
  }).catch(() => {});
}

export function crearPollerChat({ intervaloMs = CONFIG_CHAT.intervaloMs, onTick }) {
  let activo = false, timer = 0, enCurso = false;

  const ejecutar = async () => {
    if (!activo || enCurso || document.visibilityState === 'hidden') return;
    enCurso = true;
    try { await onTick(); } catch {} finally { enCurso = false; }
  };

  const programar = () => {
    clearInterval(timer);
    if (activo && document.visibilityState !== 'hidden') {
      timer = window.setInterval(ejecutar, intervaloMs);
    }
  };

  const onVisibilidad = () => {
    if (document.visibilityState === 'hidden') { clearInterval(timer); timer = 0; return; }
    if (activo) { ejecutar(); programar(); }
  };
  document.addEventListener('visibilitychange', onVisibilidad);

  return {
    iniciar: () => { if (activo) return; activo = true; programar(); },
    detener: () => { activo = false; clearInterval(timer); timer = 0; }
  };
}
