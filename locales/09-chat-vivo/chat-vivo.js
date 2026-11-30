/**
 * 💬 CHAT RADIO LEONIDA — ORQUESTADOR (chat-vivo.js <= 120 líneas)
 * 0 KB de red/polling al abrir el mapa: emite chat:disponible para fusionarse con
 * Contador en Vivo, cachea conteo y marcador activo, y carga chat-panel.js vía import().
 */

let ctxRef = null, panelApi = null, btnRespaldo = null;
let conteoActivos = 0, puntoActivo = null, cargando = false, iniciado = false;

function montarRespaldo(contexto) {
  if (btnRespaldo || document.getElementById('badge-en-vivo')) return;
  btnRespaldo = document.createElement('button');
  btnRespaldo.type = 'button';
  btnRespaldo.id = 'chat-pill-respaldo';
  btnRespaldo.className = 'barra-edificio ch-pill-respaldo';
  btnRespaldo.setAttribute('aria-label', 'Abrir Chat Radio Leonida en vivo');
  btnRespaldo.setAttribute('aria-expanded', 'false');
  btnRespaldo.innerHTML = `<span class="ch-pill-dot" aria-hidden="true"></span><span>Chat en vivo</span>`;
  btnRespaldo.addEventListener('click', () => contexto.emitir('chat:alternar', { conteo: conteoActivos }));
  const controles = document.getElementById('controles-edificio');
  if (controles) controles.prepend(btnRespaldo);
  else {
    btnRespaldo.classList.add('ch-pill-flotante');
    (document.getElementById('edificio-mapa') || document.body).appendChild(btnRespaldo);
  }
}

async function alternarChat() {
  if (panelApi) return panelApi.alternar();
  if (cargando) return;
  cargando = true;
  try {
    const mod = await import('./chat-panel.js');
    panelApi = mod.crearPanelChat({
      contexto: ctxRef,
      obtenerConteo: () => conteoActivos,
      obtenerPuntoActivo: () => puntoActivo,
      onEstado: (abierto) => {
        ctxRef?.emitir('chat:estado', { abierto });
        if (btnRespaldo) {
          btnRespaldo.classList.toggle('ch-abierto', abierto);
          btnRespaldo.setAttribute('aria-expanded', String(abierto));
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
    panelApi?.actualizarPuntoActivo?.(puntoActivo);
  });

  contexto.escuchar('tarjeta:cerrada', () => {
    puntoActivo = null;
    panelApi?.actualizarPuntoActivo?.(null);
  });

  contexto.escuchar('chat:alternar', alternarChat);

  if (document.getElementById('badge-en-vivo')) {
    contexto.emitir('chat:disponible', {});
    contexto.emitir('en-vivo:solicitar-conteo', {});
  } else {
    montarRespaldo(contexto);
  }
}
