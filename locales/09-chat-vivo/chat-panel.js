/**
 * 💬 CHAT RADIO LEONIDA — CHASIS UI ESTILO WHATSAPP (chat-panel.js <= 350 líneas)
 * Cabecera, barra inline @Apodo, aviso fijado persistente, separador Hoy/Ayer,
 * burbujas izq/der, apodos multicolor, 4 slots LEGO y controles Admin en doble toque.
 */

import {
  esc, leerApodoChat, guardarApodoChat, guardarVistoChat, esSesionAdmin,
  obtenerMensajesChat, enviarMensajeChat, adminGestionarChat,
  borrarFotoChatStorage, crearPollerChat
} from './chat-api.js';

export const ACCESORIOS_CHAT = { emojis: true, fotos: true, fotosVisitantes: true, ubicacion: true };

const PALETA_APODOS = ['#38bdf8', '#4ade80', '#c084fc', '#fb7185', '#2dd4bf', '#60a5fa', '#f472b6', '#a3e635', '#f97316', '#22d3ee', '#a78bfa', '#34d399', '#e879f9', '#fb923c', '#818cf8', '#f87171'];
const colorApodo = (a) => {
  let h = 0; const s = String(a || '').toLowerCase();
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETA_APODOS[h % PALETA_APODOS.length];
};

const SVG = {
  lapiz: '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  cerrar: '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  enviar: '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
  emoji: '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><circle cx="9" cy="9.5" r=".7" fill="currentColor"/><circle cx="15" cy="9.5" r=".7" fill="currentColor"/></svg>',
  pin: '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/></svg>'
};
const TEXTO_VACIO = 'Nadie ha hablado en las últimas 24h. ¡Abre la conversación en Leonida!';
const CONFIRMAR_ADM = { borrar: '¿Borrar?', fijar: '¿Fijar?', desfijar: '¿Desfijar?', silenciar: '¿Silenciar?' };

let toastEl = null, timerToast = 0;

export function mostrarToastChat(mensaje, esError = false) {
  if (!toastEl) {
    toastEl = Object.assign(document.createElement('div'), { className: 'ch-toast' });
    toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = String(mensaje || '');
  toastEl.classList.toggle('ch-error', Boolean(esError));
  toastEl.classList.add('ch-mostrar');
  clearTimeout(timerToast);
  timerToast = window.setTimeout(() => toastEl?.classList.remove('ch-mostrar'), 3200);
}

const claveDia = (f) => `${f.getFullYear()}-${f.getMonth()}-${f.getDate()}`;
function etiquetaDia(iso) {
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return 'Hoy';
  const hoy = new Date(), ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  if (claveDia(f) === claveDia(hoy)) return 'Hoy';
  return claveDia(f) === claveDia(ayer) ? 'Ayer' : f.toLocaleDateString('es', { day: '2-digit', month: '2-digit' });
}
const horaCorta = (iso) => {
  const f = new Date(iso);
  return Number.isNaN(f.getTime()) ? '' : f.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
};

export function crearPanelChat({ contexto, obtenerConteo, obtenerPuntoActivo, onEstado }) {
  const mensajesMap = new Map(), ordenIds = [], timersArmado = new WeakMap();
  const renderMediaHooks = [], renderMetaHooks = [], adjuntos = [], cerrarHooks = [], puntoHooks = [];
  let abierto = false, enviando = false, cargadoInicial = false;
  let fijadoActual = null, ultimoServidor = null, apodoActual = leerApodoChat(), ultimoDiaPintado = '';

  const raiz = Object.assign(document.createElement('div'), { id: 'local-chat-vivo' });
  raiz.innerHTML =
    `<div class="ch-backdrop" data-ch-cerrar></div>` +
    `<section class="ch-panel" role="dialog" aria-label="Chat Radio Leonida">` +
      `<span class="ch-asa" aria-hidden="true"></span>` +
      `<header class="ch-cabecera">` +
        `<div class="ch-id-wrap"><div class="ch-titulo-fila"><span class="ch-pill-dot" aria-hidden="true"></span><h2 class="ch-titulo">Radio Leonida</h2></div><span class="ch-sub" data-ch-sub>24h</span></div>` +
        `<button type="button" class="ch-btn-apodo" data-ch-apodo-btn title="Cambiar @Apodo"><span data-ch-apodo-txt></span>${SVG.lapiz}</button>` +
        `<button type="button" class="ch-btn-icono" data-ch-cerrar aria-label="Cerrar chat">${SVG.cerrar}</button>` +
      `</header>` +
      `<form class="ch-apodo-bar" data-ch-apodo-bar hidden>` +
        `<input class="ch-apodo-input" type="text" maxlength="24" placeholder="Tu @Apodo (máx. 24)" data-ch-apodo-input>` +
        `<button type="submit" class="ch-apodo-ok">Guardar</button>` +
        `<button type="button" class="ch-btn-icono" data-ch-apodo-cerrar aria-label="Cancelar">${SVG.cerrar}</button>` +
      `</form>` +
      `<div class="ch-fijado" data-ch-fijado hidden></div>` +
      `<div class="ch-lista" data-ch-lista aria-live="polite"><p class="ch-vacio">Cargando Radio Leonida…</p></div>` +
      `<div class="ch-preview" data-slot="previsualizacion"></div>` +
      `<form class="ch-barra-inf" data-ch-form>` +
        `<div class="ch-slot-izq" data-slot="barra-izq"></div>` +
        `<textarea class="ch-input" rows="1" maxlength="240" autocomplete="off" placeholder="Escribe en Radio Leonida…" data-ch-input></textarea>` +
        `<button type="submit" class="ch-enviar" disabled aria-label="Enviar mensaje" data-ch-enviar>${SVG.enviar}</button>` +
      `</form>` +
    `</section>`;
  document.body.appendChild(raiz);

  const q = (s) => raiz.querySelector(s);
  const panel = q('.ch-panel'), elSub = q('[data-ch-sub]'), elApodoTxt = q('[data-ch-apodo-txt]');
  const elApodoBar = q('[data-ch-apodo-bar]'), elApodoInput = q('[data-ch-apodo-input]');
  const elFijado = q('[data-ch-fijado]'), elLista = q('[data-ch-lista]');
  const elPreview = q('[data-slot="previsualizacion"]'), elSlotIzq = q('[data-slot="barra-izq"]');
  const elForm = q('[data-ch-form]'), elInput = q('[data-ch-input]'), elEnviar = q('[data-ch-enviar]');

  const pintarApodo = () => { elApodoTxt.textContent = `@${apodoActual}`; };
  pintarApodo();

  function actualizarConteo(n) {
    const num = Number(n);
    elSub.textContent = Number.isFinite(num) && num >= 1 ? `24h · ${num.toLocaleString('es')} ${num === 1 ? 'activo' : 'activos'}` : '24h';
  }
  actualizarConteo(obtenerConteo?.());

  const actualizarEstadoEnviar = () => { elEnviar.disabled = enviando || (!elInput.value.trim() && !adjuntos.some((p) => Boolean(p.tieneAdjunto?.()))); };
  const ajustarAltoInput = () => { elInput.style.height = 'auto'; elInput.style.height = `${Math.min(elInput.scrollHeight, 112)}px`; };

  const estaCercaFondo = () => (elLista.scrollHeight - elLista.scrollTop - elLista.clientHeight) < 110;
  const bajarAlFondo = (suave = false) => requestAnimationFrame(() => elLista.scrollTo({ top: elLista.scrollHeight, behavior: suave ? 'smooth' : 'auto' }));

  function pintarBannerFijado() {
    if (!fijadoActual) { elFijado.hidden = true; elFijado.innerHTML = ''; return; }
    const autor = fijadoActual.es_oficial ? 'CANGEL · Aviso fijado' : `@${fijadoActual.autor_alias} · Fijado`;
    const resumen = fijadoActual.mensaje || (fijadoActual.punto_titulo ? `📍 ${fijadoActual.punto_titulo}` : '📷 Foto fijada');
    const btnDesf = esSesionAdmin() ? `<button type="button" class="ch-adm-btn ch-adm-fijar" data-ch-adm="desfijar" data-ch-id="${esc(fijadoActual.id)}">Desfijar</button>` : '';
    elFijado.innerHTML = `${SVG.pin}<div class="ch-fijado-body"><span class="ch-fijado-lbl">${esc(autor)}</span><span class="ch-fijado-txt">${esc(resumen)}</span></div>${btnDesf}`;
    elFijado.hidden = false;
  }

  function crearNodoMensaje(m, animar = false) {
    const art = document.createElement('article');
    art.className = `ch-msg${m.es_mio ? ' ch-mio' : ''}${m.es_oficial ? ' ch-oficial' : ''}${animar ? ' ch-msg-nuevo' : ''}`;
    art.dataset.msgId = m.id;
    if (!m.es_mio && !m.es_oficial) art.style.setProperty('--ch-u', colorApodo(m.autor_alias));
    const autorHtml = (!m.es_mio || m.es_oficial)
      ? `<div class="ch-autor-fila"><span class="ch-autor">@${esc(m.autor_alias)}</span>${m.es_oficial ? '<span class="ch-sello">CANGEL</span>' : ''}</div>` : '';
    const esFij = fijadoActual?.id === m.id;
    const admHtml = esSesionAdmin()
      ? `<div class="ch-admin-bar"><button type="button" class="ch-adm-btn ch-adm-fijar" data-ch-adm="${esFij ? 'desfijar' : 'fijar'}" data-ch-id="${esc(m.id)}">${esFij ? 'Desfijar' : 'Fijar'}</button>` +
        `<button type="button" class="ch-adm-btn" data-ch-adm="borrar" data-ch-id="${esc(m.id)}">Borrar</button>` +
        `${m.es_oficial ? '' : `<button type="button" class="ch-adm-btn" data-ch-adm="silenciar" data-ch-id="${esc(m.id)}">Silenciar 24h</button>`}</div>` : '';

    art.innerHTML =
      `<div class="ch-burbuja">${autorHtml}<div class="ch-media" data-slot="burbuja-media"></div>` +
      `${m.mensaje ? `<p class="ch-texto">${esc(m.mensaje)}</p>` : ''}` +
      `<div class="ch-meta" data-slot="burbuja-meta"><span class="ch-hora">${esc(horaCorta(m.creado_en))}</span></div></div>${admHtml}`;
    const sMedia = art.querySelector('[data-slot="burbuja-media"]'), sMeta = art.querySelector('[data-slot="burbuja-meta"]');
    for (const fn of renderMediaHooks) fn(sMedia, m);
    for (const fn of renderMetaHooks) fn(sMeta, m);
    return art;
  }

  function agregarConSeparador(frag, m, animar) {
    const dia = etiquetaDia(m.creado_en);
    if (dia !== ultimoDiaPintado) {
      ultimoDiaPintado = dia;
      const sep = Object.assign(document.createElement('span'), { className: 'ch-sep-fecha', textContent: dia });
      frag.appendChild(sep);
    }
    frag.appendChild(crearNodoMensaje(m, animar));
  }

  function repintarTodo(irAlFondo = false) {
    elLista.innerHTML = ''; ultimoDiaPintado = '';
    if (!ordenIds.length) { elLista.innerHTML = `<p class="ch-vacio">${TEXTO_VACIO}</p>`; return; }
    const frag = document.createDocumentFragment();
    for (const id of ordenIds) { const m = mensajesMap.get(id); if (m) agregarConSeparador(frag, m, false); }
    elLista.appendChild(frag);
    if (irAlFondo) bajarAlFondo(false);
  }

  function incorporarMensajes(lista, animar = false) {
    if (!Array.isArray(lista) || !lista.length) return false;
    const seguir = estaCercaFondo(), frag = document.createDocumentFragment();
    let agregados = 0, hayPropio = false;
    for (const m of lista) {
      if (!m?.id || mensajesMap.has(m.id)) continue;
      mensajesMap.set(m.id, m); ordenIds.push(m.id); agregados++;
      if (m.es_mio) hayPropio = true;
      agregarConSeparador(frag, m, animar);
    }
    if (!agregados) return false;
    elLista.querySelector('.ch-vacio')?.remove();
    elLista.appendChild(frag);
    if (seguir || hayPropio) bajarAlFondo(animar);
    return true;
  }

  function aplicarEliminados(ids) {
    if (!Array.isArray(ids) || !ids.length) return;
    let cambio = false;
    for (const id of ids) {
      if (fijadoActual?.id === id) { fijadoActual = null; pintarBannerFijado(); }
      if (!mensajesMap.has(id)) continue;
      mensajesMap.delete(id);
      const idx = ordenIds.indexOf(id);
      if (idx >= 0) ordenIds.splice(idx, 1);
      elLista.querySelector(`[data-msg-id="${CSS.escape(id)}"]`)?.remove();
      cambio = true;
    }
    if (cambio && !ordenIds.length) repintarTodo(false);
  }

  async function sincronizar(esInicial = false) {
    const dato = await obtenerMensajesChat({ desde: esInicial ? null : ultimoServidor });
    if (!dato?.ok) return;
    if (dato.servidor_ahora) { ultimoServidor = dato.servidor_ahora; guardarVistoChat(ultimoServidor); }
    const prevFij = fijadoActual?.id || null;
    fijadoActual = dato.fijado || null;
    pintarBannerFijado();
    if (esInicial) {
      mensajesMap.clear(); ordenIds.length = 0;
      for (const m of dato.mensajes || []) { mensajesMap.set(m.id, m); ordenIds.push(m.id); }
      cargadoInicial = true; repintarTodo(true); return;
    }
    aplicarEliminados(dato.eliminados);
    incorporarMensajes(dato.mensajes, true);
    if (prevFij !== (fijadoActual?.id || null) && esSesionAdmin()) repintarTodo(false);
  }

  const poller = crearPollerChat({ onTick: () => sincronizar(false) });

  function restaurarBtnAdmin(btn, fallback) {
    btn.disabled = false; btn.dataset.armado = ''; btn.classList.remove('ch-armado');
    btn.textContent = btn.dataset.txtBase || fallback;
  }

  async function manejarAccionAdmin(btn) {
    const accion = btn.dataset.chAdm, id = btn.dataset.chId;
    if (!accion || !id) return;
    if (btn.dataset.armado !== '1') {
      btn.dataset.armado = '1'; btn.dataset.txtBase = btn.textContent;
      btn.classList.add('ch-armado'); btn.textContent = CONFIRMAR_ADM[accion] || '¿Confirmar?';
      clearTimeout(timersArmado.get(btn));
      timersArmado.set(btn, window.setTimeout(() => restaurarBtnAdmin(btn, accion), 4000));
      return;
    }
    clearTimeout(timersArmado.get(btn)); btn.disabled = true;
    try {
      const res = await adminGestionarChat({ accion, mensajeId: id });
      if (accion === 'borrar') {
        if (res.ruta_borrar) borrarFotoChatStorage(res.ruta_borrar);
        aplicarEliminados([id]); mostrarToastChat('Mensaje borrado.');
      } else if (accion === 'fijar' || accion === 'desfijar') {
        fijadoActual = accion === 'fijar' ? (mensajesMap.get(id) || fijadoActual) : null;
        pintarBannerFijado(); repintarTodo(false);
        mostrarToastChat(accion === 'fijar' ? 'Mensaje fijado en la cabecera.' : 'Aviso desfijado.');
      } else if (accion === 'silenciar') {
        mostrarToastChat('Usuario silenciado por 24 horas.'); restaurarBtnAdmin(btn, 'Silenciar 24h');
      }
    } catch (err) {
      restaurarBtnAdmin(btn, accion); mostrarToastChat(err.message || 'No se pudo completar la acción.', true);
    }
  }

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    const texto = elInput.value.trim();
    if (!texto && !adjuntos.some((p) => Boolean(p.tieneAdjunto?.()))) return;
    enviando = true; for (const fn of cerrarHooks) fn(); actualizarEstadoEnviar();
    try {
      const extras = {};
      for (const p of adjuntos) Object.assign(extras, (await p.prepararEnvio?.()) || {});
      if (!texto && !extras.urlImagen && !extras.puntoId) return;
      const nuevo = await enviarMensajeChat({ mensaje: texto, autorAlias: apodoActual, ...extras });
      elInput.value = ''; ajustarAltoInput();
      for (const p of adjuntos) p.limpiar?.();
      incorporarMensajes([nuevo], true);
      if (nuevo?.creado_en && (!ultimoServidor || nuevo.creado_en > ultimoServidor)) { ultimoServidor = nuevo.creado_en; guardarVistoChat(ultimoServidor); }
    } catch (err) { mostrarToastChat(err.message || 'No se pudo enviar tu mensaje.', true); }
    finally { enviando = false; actualizarEstadoEnviar(); }
  }

  function crearBtnSlot(svg, title, aria, onClick) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'ch-btn-slot', title, innerHTML: svg });
    b.setAttribute('aria-label', aria); b.addEventListener('click', onClick);
    elSlotIzq.appendChild(b);
    return b;
  }

  if (ACCESORIOS_CHAT.emojis) {
    let picker = null;
    const btnEm = crearBtnSlot(SVG.emoji, 'Emojis', 'Abrir selector de emojis', async () => {
      if (!picker) {
        try {
          const m = await import('./chat-emojis.js');
          picker = m.crearSelectorEmojis({ contenedorBarra: elForm, boton: btnEm, input: elInput, onLimite: (t) => mostrarToastChat(t, true) });
          cerrarHooks.push(() => picker.cerrar());
        } catch { return mostrarToastChat('No se pudo cargar el selector de emojis.', true); }
      }
      picker.alternar();
    });
    btnEm.classList.add('ch-solo-pc'); btnEm.setAttribute('aria-expanded', 'false');
  }

  function ajustarTecladoMovil() {
    const vv = window.visualViewport, s = panel.style;
    if (!abierto || !vv || window.innerWidth > 640) { s.removeProperty('--ch-teclado'); s.removeProperty('--ch-vh'); return; }
    const tec = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    s.setProperty('--ch-teclado', tec > 60 ? `${tec}px` : '0px'); s.setProperty('--ch-vh', tec > 60 ? `${Math.max(220, Math.round(vv.height - 12))}px` : '84dvh');
    if (tec > 60) bajarAlFondo(false);
  }

  function abrir() {
    if (abierto) return;
    abierto = true; raiz.classList.add('ch-abierto'); onEstado?.(true); ajustarTecladoMovil();
    sincronizar(!cargadoInicial)
      .catch(() => mostrarToastChat('No se pudo conectar con Radio Leonida.', true))
      .finally(() => { if (abierto) poller.iniciar(); });
  }
  function cerrar() {
    if (!abierto) return;
    abierto = false; elApodoBar.hidden = true; for (const fn of cerrarHooks) fn();
    if (ultimoServidor) guardarVistoChat(ultimoServidor);
    raiz.classList.remove('ch-abierto'); poller.detener(); ajustarTecladoMovil(); onEstado?.(false);
  }

  panel.addEventListener('pointerdown', (e) => e.stopPropagation());
  raiz.addEventListener('click', (e) => {
    if (e.target.closest('[data-ch-cerrar]')) return cerrar();
    if (e.target.closest('[data-ch-apodo-btn]')) {
      elApodoBar.hidden = !elApodoBar.hidden;
      if (!elApodoBar.hidden) { elApodoInput.value = apodoActual === 'Anónimo' ? '' : apodoActual; elApodoInput.focus(); }
      return;
    }
    if (e.target.closest('[data-ch-apodo-cerrar]')) { elApodoBar.hidden = true; return; }
    const adm = e.target.closest('[data-ch-adm]');
    if (adm) manejarAccionAdmin(adm);
  });
  elApodoBar.addEventListener('submit', (e) => {
    e.preventDefault(); apodoActual = guardarApodoChat(elApodoInput.value);
    pintarApodo(); elApodoBar.hidden = true; mostrarToastChat(`Apodo actualizado a @${apodoActual}`);
  });
  elInput.addEventListener('input', () => { actualizarEstadoEnviar(); ajustarAltoInput(); });
  elInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !window.matchMedia?.('(hover: none), (pointer: coarse)').matches) { e.preventDefault(); enviar(e); } });
  elForm.addEventListener('submit', enviar);
  window.visualViewport?.addEventListener('resize', ajustarTecladoMovil); window.visualViewport?.addEventListener('scroll', ajustarTecladoMovil);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto) cerrar(); });
  contexto?.escuchar('admin:estado-cambiado', () => { pintarBannerFijado(); if (cargadoInicial) repintarTodo(false); });

  return {
    abrir, cerrar, alternar: () => (abierto ? cerrar() : abrir()),
    actualizarConteo, actualizarPuntoActivo: (p) => puntoHooks.forEach((fn) => fn(p)), obtenerPuntoActivo,
    slots: {
      barraIzq: elSlotIzq, previsualizacion: elPreview, form: elForm, crearBtnSlot,
      registrarMedia: (fn) => renderMediaHooks.push(fn), registrarMeta: (fn) => renderMetaHooks.push(fn),
      registrarAdjunto: (p) => adjuntos.push(p), registrarCerrar: (fn) => cerrarHooks.push(fn),
      registrarPunto: (fn) => puntoHooks.push(fn)
    },
    input: elInput, mostrarToast: mostrarToastChat, actualizarEstadoEnviar
  };
}
