/**
 * 📷 CHAT RADIO LEONIDA — ACCESORIO 2: FOTOS WEBP + LIGHTBOX (chat-fotos.js <= 260 líneas)
 * Compresor <canvas> propio (<= 640 px ancho y alto / <= 55 KB WebP, respaldo JPG, sin EXIF),
 * subida al bucket chat-imagenes, vista previa en slot, hora estilo WhatsApp y Lightbox z-index 82.
 */

import { CONFIG_CHAT, esc, esSesionAdmin } from './chat-api.js';

const TIPOS_OK = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_ENTRADA = 15 * 1024 * 1024;
const MAX_LADO = 640;
const OBJETIVO_BYTES = 55 * 1024;
const MAX_BUCKET_BYTES = 148 * 1024;
const CAL_WEBP = [0.78, 0.68, 0.58, 0.48, 0.38];
const CAL_JPEG = [0.78, 0.66, 0.54, 0.44];

const SVG_CAM = '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.4-2h5.2L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="3.4"/></svg>';
const SVG_X = '<svg class="ch-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

let soporteWebP = null, lightboxEl = null, lightboxImg = null;

const fmtPeso = (b) => (b < 1024 ? `${Math.round(b)} B` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const horaFoto = (iso) => {
  const f = new Date(iso);
  return Number.isNaN(f.getTime()) ? '' : f.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
};
const aBlob = (canvas, mime, q) => new Promise((r) => { try { canvas.toBlob((b) => r(b || null), mime, q); } catch { r(null); } });

async function hayWebP() {
  if (soporteWebP !== null) return soporteWebP;
  const c = Object.assign(document.createElement('canvas'), { width: 2, height: 2 });
  const b = await aBlob(c, 'image/webp', 0.8);
  soporteWebP = Boolean(b && b.type === 'image/webp');
  return soporteWebP;
}

function decodificarImg(archivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, fin: () => {} }); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen seleccionada.')); };
    img.src = url;
  });
}

async function abrirBitmap(archivo) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(archivo);
      return { src: bmp, w: bmp.width, h: bmp.height, fin: () => bmp.close() };
    } catch {}
  }
  return decodificarImg(archivo);
}

function escalarLados(wOrig, hOrig) {
  const w = Math.max(1, Number(wOrig) || 1), h = Math.max(1, Number(hOrig) || 1);
  const mayor = Math.max(w, h);
  if (mayor <= MAX_LADO) return { ancho: w, alto: h };
  const f = MAX_LADO / mayor;
  return { ancho: Math.max(1, Math.round(w * f)), alto: Math.max(1, Math.round(h * f)) };
}

function redibujarSinExif(fuente, ancho, alto, fondoOscuro) {
  const c = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
  const ctx = c.getContext('2d', { alpha: !fondoOscuro });
  if (!ctx) throw new Error('No se pudo preparar el compresor de imagen.');
  if (fondoOscuro) { ctx.fillStyle = '#0b1018'; ctx.fillRect(0, 0, ancho, alto); }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fuente, 0, 0, ancho, alto);
  return c;
}

async function comprimirPaso(canvas, mime, calidades) {
  let mejor = null;
  for (const q of calidades) {
    const blob = await aBlob(canvas, mime, q);
    if (!blob) continue;
    mejor = { blob, q };
    if (blob.size <= OBJETIVO_BYTES) return mejor;
  }
  return mejor;
}

export async function comprimirFotoChat(archivo) {
  if (!archivo || !(archivo instanceof Blob)) throw new Error('Selecciona una imagen válida.');
  if (!TIPOS_OK.has(String(archivo.type || '').toLowerCase())) throw new Error('Solo imágenes JPG, PNG, WebP o AVIF.');
  if (archivo.size <= 0 || archivo.size > MAX_ENTRADA) throw new Error('La imagen debe pesar menos de 15 MB.');

  const img = await abrirBitmap(archivo);
  try {
    const { ancho, alto } = escalarLados(img.w, img.h);
    const usaWebP = await hayWebP();
    const mime = usaWebP ? 'image/webp' : 'image/jpeg';
    let res = await comprimirPaso(redibujarSinExif(img.src, ancho, alto, !usaWebP), mime, usaWebP ? CAL_WEBP : CAL_JPEG);
    if (!res && usaWebP) res = await comprimirPaso(redibujarSinExif(img.src, ancho, alto, true), 'image/jpeg', CAL_JPEG);
    if (!res?.blob) throw new Error('No se pudo comprimir la imagen.');
    if (res.blob.size > MAX_BUCKET_BYTES) throw new Error('La foto sigue pesando más de 148 KB. Prueba con otra.');

    const mimeFinal = res.blob.type || mime;
    const ext = mimeFinal === 'image/webp' ? 'webp' : 'jpg';
    const previewUrl = URL.createObjectURL(res.blob);
    return {
      blob: res.blob, mime: mimeFinal, extension: ext, ancho, alto,
      textoPeso: `${fmtPeso(archivo.size)} → ${fmtPeso(res.blob.size)} · ${ext.toUpperCase()}`,
      previewUrl, liberar: () => URL.revokeObjectURL(previewUrl)
    };
  } finally { img.fin(); }
}

function abrirLightboxChat(url) {
  if (!lightboxEl) {
    lightboxEl = Object.assign(document.createElement('div'), { className: 'ch-lightbox' });
    lightboxEl.setAttribute('role', 'dialog'); lightboxEl.setAttribute('aria-modal', 'true');
    lightboxEl.setAttribute('aria-label', 'Imagen ampliada del chat');
    lightboxEl.innerHTML = `<button type="button" class="ch-btn-icono ch-lb-cerrar" aria-label="Cerrar imagen">${SVG_X}</button><img alt="Imagen del chat">`;
    lightboxImg = lightboxEl.querySelector('img');
    const cerrarLb = () => lightboxEl?.classList.remove('ch-abierto');
    lightboxEl.addEventListener('click', (e) => { if (e.target === lightboxEl || e.target.closest('.ch-lb-cerrar')) cerrarLb(); });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && lightboxEl?.classList.contains('ch-abierto')) { e.stopImmediatePropagation(); cerrarLb(); }
    }, true);
    document.body.appendChild(lightboxEl);
  }
  lightboxImg.src = url;
  requestAnimationFrame(() => lightboxEl.classList.add('ch-abierto'));
}

async function subirFotoChat(comp) {
  const sufijo = Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, 'a').padEnd(4, '0');
  const ruta = `chat/${CONFIG_CHAT.salaDefecto}/${Date.now()}_${sufijo}.${comp.extension}`;
  const res = await fetch(`${CONFIG_CHAT.url}/storage/v1/object/chat-imagenes/${ruta}`, {
    method: 'POST',
    headers: { apikey: CONFIG_CHAT.key, 'Content-Type': comp.mime, 'x-upsert': 'false' },
    body: comp.blob
  });
  if (!res.ok) throw new Error('No se pudo subir la foto al chat.');
  return { rutaStorage: ruta, urlImagen: `${CONFIG_CHAT.url}/storage/v1/object/public/chat-imagenes/${ruta}` };
}

export function enchufarAccesorioFotos(panelApi, { fotosVisitantes = true, contexto = null } = {}) {
  let pendiente = null, nodoPrev = null;

  const inputFile = Object.assign(document.createElement('input'), {
    type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', hidden: true
  });
  panelApi.slots.form.appendChild(inputFile);

  const btnCam = panelApi.slots.crearBtnSlot(SVG_CAM, 'Enviar foto (≤ 55 KB)', 'Adjuntar foto al chat', () => inputFile.click());
  const actualizarPermiso = () => { btnCam.hidden = !(fotosVisitantes || esSesionAdmin()); };
  actualizarPermiso();
  contexto?.escuchar('admin:estado-cambiado', actualizarPermiso);

  function limpiar() {
    if (pendiente) { pendiente.liberar(); pendiente = null; }
    nodoPrev?.remove(); nodoPrev = null;
    panelApi.actualizarEstadoEnviar();
  }

  function pintarPreview(comp) {
    nodoPrev?.remove();
    nodoPrev = Object.assign(document.createElement('div'), { className: 'ch-prev-foto' });
    nodoPrev.innerHTML =
      `<img src="${comp.previewUrl}" alt="Vista previa">` +
      `<div class="ch-prev-info"><strong>Foto lista (${comp.ancho}×${comp.alto})</strong><span>${esc(comp.textoPeso)}</span></div>` +
      `<button type="button" class="ch-btn-icono" aria-label="Quitar foto">${SVG_X}</button>`;
    nodoPrev.querySelector('button').addEventListener('click', limpiar);
    panelApi.slots.previsualizacion.appendChild(nodoPrev);
    panelApi.actualizarEstadoEnviar();
  }

  inputFile.addEventListener('change', async () => {
    const archivo = inputFile.files?.[0]; inputFile.value = '';
    if (!archivo) return;
    btnCam.disabled = true;
    try {
      const comp = await comprimirFotoChat(archivo);
      if (pendiente) pendiente.liberar();
      pendiente = comp;
      pintarPreview(comp);
    } catch (err) {
      panelApi.mostrarToast(err.message || 'No se pudo procesar la foto.', true);
    } finally { btnCam.disabled = false; }
  });

  panelApi.slots.registrarMedia((slotMedia, m) => {
    if (!m.url_imagen) return;
    const soloFoto = !m.mensaje && !m.punto_id;
    if (soloFoto) slotMedia.closest('.ch-burbuja')?.classList.add('ch-solo-foto');
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'ch-foto-btn' });
    btn.setAttribute('aria-label', 'Ver fotografía en grande');
    btn.innerHTML =
      `<img class="ch-foto-img" src="${esc(m.url_imagen)}" alt="Foto en Radio Leonida" loading="lazy" decoding="async">` +
      `${soloFoto ? `<span class="ch-foto-hora">${esc(horaFoto(m.creado_en))}</span>` : ''}`;
    btn.addEventListener('click', () => abrirLightboxChat(m.url_imagen));
    slotMedia.appendChild(btn);
  });

  panelApi.slots.registrarAdjunto({
    tieneAdjunto: () => Boolean(pendiente),
    prepararEnvio: async () => (pendiente ? subirFotoChat(pendiente) : {}),
    limpiar
  });
}
