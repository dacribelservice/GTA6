/**
 * 💬 CHAT RADIO LEONIDA — ORQUESTADOR (chat-vivo.js <= 170 líneas)
 * 0 KB en el pintado inicial: emite chat:disponible para fusionarse con Contador en Vivo,
 * vigila incrementalmente mensajes sin leer (12 s mientras está cerrado) y carga chat-panel.js al 1er clic.
 */

const INTERVALO_SIN_LEER_MS = 12_000;
const idsSinLeer = new Set();
let ctxRef = null, panelApi = null, btnRespaldo = null, badgeRespaldo = null, apiModulo = null;
let conteoActivos = 0, sinLeer = 0, puntoActivo = null, ultimoServidor = null, cursorSinLeer = null;
let cargando = false, iniciado = false, chatAbierto = false, chequeando = false, timerVigilia = 0;

const cargarApi = () => apiModulo || (apiModulo = import('./chat-api.js'));

function pintarSinLeer(total) {
  sinLeer = chatAbierto ? 0 : Math.max(0, Math.round(Number(total) || 0));
  ctxRef?.emitir('chat:sin-leer', { total: sinLeer });
  if (!badgeRespaldo) return;
  badgeRespaldo.textContent = sinLeer > 99 ? '99+' : String(sinLeer);
  badgeRespaldo.hidden = sinLeer < 1;
}

function reiniciarSinLeer() {
  idsSinLeer.clear(); cursorSinLeer = null; pintarSinLeer(0);
}

async function comprobarSinLeer() {
  if (chatAbierto || chequeando || document.visibilityState === 'hidden') return;
  chequeando = true;
  try {
    const api = await cargarApi();
    const esIncremental = Boolean(cursorSinLeer);
    const dato = await api.obtenerMensajesChat({ desde: esIncremental ? cursorSinLeer : api.leerVistoChat() });
    if (dato?.servidor_ahora) ultimoServidor = dato.servidor_ahora;
    if (!chatAbierto && dato?.ok) {
      if (!esIncremental) idsSinLeer.clear();
      for (const m of dato.mensajes || []) if (m?.id && !m.es_mio) idsSinLeer.add(m.id);
      for (const id of dato.eliminados || []) idsSinLeer.delete(id);
      if (dato.servidor_ahora) cursorSinLeer = dato.servidor_ahora;
      pintarSinLeer(idsSinLeer.size);
    }
  } catch {} finally { chequeando = false; }
}

const detenerVigilia = () => { if (timerVigilia) { clearInterval(timerVigilia); timerVigilia = 0; } };
function iniciarVigilia() {
  detenerVigilia();
  if (!chatAbierto && document.visibilityState !== 'hidden') {
    timerVigilia = window.setInterval(comprobarSinLeer, INTERVALO_SIN_LEER_MS);
  }
}

function montarRespaldo(contexto) {
  if (btnRespaldo || document.getElementById('badge-en-vivo')) return;
  btnRespaldo = document.createElement('button');
  btnRespaldo.type = 'button';
  btnRespaldo.id = 'chat-pill-respaldo';
  btnRespaldo.className = 'barra-edificio ch-pill-respaldo';
  btnRespaldo.setAttribute('aria-label', 'Abrir Chat Radio Leonida en vivo');
  btnRespaldo.setAttribute('aria-expanded', 'false');
  btnRespaldo.innerHTML = `<span class="ch-badge-sin-leer" aria-hidden="true" hidden></span><span class="ch-pill-dot" aria-hidden="true"></span><span>Chat en vivo</span>`;
  badgeRespaldo = btnRespaldo.querySelector('.ch-badge-sin-leer');
  btnRespaldo.addEventListener('click', () => contexto.emitir('chat:alternar', { conteo: conteoActivos }));
  (document.getElementById('edificio-mapa') || document.body).appendChild(btnRespaldo);
}

async function alternarChat() {
  if (panelApi) return panelApi.alternar();
  if (cargando) return;
  cargando = true;
  reiniciarSinLeer();
  try {
    const mod = await import('./chat-panel.js');
    panelApi = mod.crearPanelChat({
      contexto: ctxRef,
      obtenerConteo: () => conteoActivos,
      obtenerPuntoActivo: () => puntoActivo,
      onEstado: (abierto) => {
        chatAbierto = Boolean(abierto);
        reiniciarSinLeer();
        if (ultimoServidor) cargarApi().then((a) => a.guardarVistoChat(ultimoServidor)).catch(() => {});
        if (chatAbierto) detenerVigilia(); else iniciarVigilia();
        ctxRef?.emitir('chat:estado', { abierto: chatAbierto });
        if (btnRespaldo) {
          btnRespaldo.classList.toggle('ch-abierto', chatAbierto);
          btnRespaldo.setAttribute('aria-expanded', String(chatAbierto));
        }
      }
    });
    if (mod.ACCESORIOS_CHAT?.fotos) {
      try {
        const mf = await import('./chat-fotos.js');
        mf.enchufarAccesorioFotos(panelApi, {
          fotosVisitantes: mod.ACCESORIOS_CHAT.fotosVisitantes, contexto: ctxRef
        });
      } catch {}
    }
    if (mod.ACCESORIOS_CHAT?.ubicacion) {
      try {
        const mu = await import('./chat-ubicacion.js');
        mu.enchufarAccesorioUbicacion(panelApi, { contexto: ctxRef });
      } catch {}
    }
    panelApi.abrir();
  } catch (err) {
    console.warn('[Chat Radio Leonida] No se pudo cargar el panel:', err.message);
  } finally {
    cargando = false;
  }
}

export function iniciarChatVivo(contexto) {
  if (iniciado || !contexto) return;
  iniciado = true;
  ctxRef = contexto;

  contexto.escuchar('en-vivo:conteo', (det) => {
    const n = Number(det?.total);
    if (!Number.isFinite(n) || n < 1) return;
    conteoActivos = Math.round(n);
    panelApi?.actualizarConteo(conteoActivos);
  });

  contexto.escuchar('iconos:seleccionado', (det) => {
    const u = det?.ubicacion;
    if (!u?.id) return;
    puntoActivo = {
      id: String(u.id),
      titulo: String(u.titulo || 'Punto en Leonida'),
      region: String(u.region || 'Leonida'),
      esComunidad: Boolean(u.esComunidad)
    };
    btnRespaldo?.classList.add('ch-pill-frente');
    panelApi?.actualizarPuntoActivo?.(puntoActivo);
  });

  contexto.escuchar('tarjeta:cerrada', () => {
    puntoActivo = null;
    btnRespaldo?.classList.remove('ch-pill-frente');
    panelApi?.actualizarPuntoActivo?.(null);
  });

  contexto.escuchar('chat:alternar', alternarChat);

  if (document.getElementById('badge-en-vivo')) {
    contexto.emitir('chat:disponible', {});
    contexto.emitir('en-vivo:solicitar-conteo', {});
  } else {
    montarRespaldo(contexto);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') return detenerVigilia();
    if (!chatAbierto) { comprobarSinLeer(); iniciarVigilia(); }
  });
  const arrancar = () => { if (!chatAbierto && document.visibilityState !== 'hidden') { comprobarSinLeer(); iniciarVigilia(); } };
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(arrancar, { timeout: 1800 });
  else window.setTimeout(arrancar, 1500);
}
