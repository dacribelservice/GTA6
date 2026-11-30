/**
 * 📍 CHAT RADIO LEONIDA — ACCESORIO 3: COMPARTIR PUNTO (chat-ubicacion.js <= 150 líneas)
 * Carga bajo demanda con interruptor ACCESORIOS_CHAT.ubicacion. Permite adjuntar el
 * marcador abierto en Tarjeta de Información como chip clicable vía edificio:punto-solicitado.
 */

import { esc } from './chat-api.js';

const SVG_PIN = '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.6-6-11a6 6 0 1 1 12 0c0 5.4-6 11-6 11Z"/><circle cx="12" cy="10" r="2.2"/></svg>';
const SVG_IR = '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';
const SVG_X = '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

export function enchufarAccesorioUbicacion(panelApi, { contexto = null } = {}) {
  let puntoAdjunto = null, nodoPrev = null;

  const btnPin = panelApi.slots.crearBtnSlot(
    SVG_PIN, 'Compartir marcador abierto', 'Compartir punto del mapa', () => {
      const activo = panelApi.obtenerPuntoActivo?.();
      if (!activo?.id) {
        panelApi.mostrarToast('Abre un marcador en el mapa para compartirlo');
        return;
      }
      puntoAdjunto = { id: activo.id, titulo: activo.titulo };
      pintarPreview();
    }
  );

  function actualizarEstadoBoton(punto) {
    const hay = Boolean(punto?.id);
    btnPin.classList.toggle('ch-slot-atenuado', !hay);
    btnPin.classList.toggle('ch-slot-activo', Boolean(puntoAdjunto));
    btnPin.title = hay ? `Compartir: ${punto.titulo}` : 'Abre un marcador en el mapa para compartirlo';
  }

  function limpiar() {
    puntoAdjunto = null;
    nodoPrev?.remove(); nodoPrev = null;
    actualizarEstadoBoton(panelApi.obtenerPuntoActivo?.());
    panelApi.actualizarEstadoEnviar();
  }

  function pintarPreview() {
    nodoPrev?.remove();
    if (!puntoAdjunto) return;
    nodoPrev = Object.assign(document.createElement('div'), { className: 'ch-prev-punto' });
    nodoPrev.innerHTML =
      `<span class="ch-chip-ico">${SVG_PIN}</span>` +
      `<div class="ch-prev-info"><strong>${esc(puntoAdjunto.titulo)}</strong><span>Punto listo para compartir</span></div>` +
      `<button type="button" class="ch-btn-icono" aria-label="Quitar punto">${SVG_X}</button>`;
    nodoPrev.querySelector('button').addEventListener('click', limpiar);
    panelApi.slots.previsualizacion.appendChild(nodoPrev);
    actualizarEstadoBoton(panelApi.obtenerPuntoActivo?.());
    panelApi.actualizarEstadoEnviar();
  }

  panelApi.slots.registrarPunto((p) => actualizarEstadoBoton(p));
  actualizarEstadoBoton(panelApi.obtenerPuntoActivo?.());

  panelApi.slots.registrarMedia((slotMedia, m) => {
    if (!m.punto_id) return;
    const esCom = String(m.punto_id).startsWith('com_');
    const chip = Object.assign(document.createElement('button'), { type: 'button', className: 'ch-chip-punto' });
    chip.setAttribute('aria-label', `Ver ${m.punto_titulo || 'punto'} en el mapa`);
    chip.innerHTML =
      `<span class="ch-chip-ico">${SVG_PIN}</span>` +
      `<span class="ch-chip-txt"><strong>${esc(m.punto_titulo || 'Punto en Leonida')}</strong><small>${esCom ? 'Comunidad · Ver en mapa' : 'Ver en mapa'}</small></span>` +
      `<span class="ch-chip-ir">${SVG_IR}</span>`;
    chip.addEventListener('click', () => {
      panelApi.cerrar();
      contexto?.emitir('edificio:punto-solicitado', { id: m.punto_id });
    });
    slotMedia.appendChild(chip);
  });

  panelApi.slots.registrarAdjunto({
    tieneAdjunto: () => Boolean(puntoAdjunto),
    prepararEnvio: async () => (puntoAdjunto ? { puntoId: puntoAdjunto.id, puntoTitulo: puntoAdjunto.titulo } : {}),
    limpiar
  });
}
