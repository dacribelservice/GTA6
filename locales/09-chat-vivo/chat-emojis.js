/**
 * 😊 CHAT RADIO LEONIDA — ACCESORIO 1: EMOJIS (chat-emojis.js <= 150 líneas)
 * Carga 100% bajo demanda al pulsar el botón 😊 (0 librerías externas).
 * ~48 emojis Unicode curados para GTA 6 / Leonida con inserción en cursor.
 */

const EMOJIS_LEONIDA = [
  '😂', '🤣', '🔥', '😎', '🤩', '😱', '🤯', '🫡',
  '👏', '🙌', '👍', '👎', '🤝', '💪', '👀', '💀',
  '❤️', '🩷', '💜', '🩵', '💯', '⚡', '✨', '🎯',
  '🌴', '🌅', '🏖️', '🐊', '🦩', '🌊', '🌃', '🎉',
  '🚗', '🏎️', '🏍️', '🚁', '🛥️', '✈️', '🚔', '🚨',
  '💰', '💵', '💎', '🔫', '🗺️', '📍', '🎮', '📻'
];

function insertarEnCursor(input, emoji) {
  const actual = input.value || '';
  const ini = typeof input.selectionStart === 'number' ? input.selectionStart : actual.length;
  const fin = typeof input.selectionEnd === 'number' ? input.selectionEnd : actual.length;
  const nuevo = actual.slice(0, ini) + emoji + actual.slice(fin);
  const max = Number(input.maxLength) > 0 ? input.maxLength : 240;
  if (nuevo.length > max) return false;
  input.value = nuevo;
  const pos = ini + emoji.length;
  try { input.focus(); input.setSelectionRange(pos, pos); } catch {}
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

export function crearSelectorEmojis({ contenedorBarra, boton, input, onLimite }) {
  let abierto = false;

  const pop = document.createElement('div');
  pop.className = 'ch-emojis-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Selector de emojis');
  pop.hidden = true;

  const frag = document.createDocumentFragment();
  for (const em of EMOJIS_LEONIDA) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ch-emoji-item';
    b.textContent = em;
    b.setAttribute('aria-label', `Insertar ${em}`);
    b.dataset.emoji = em;
    frag.appendChild(b);
  }
  pop.appendChild(frag);
  contenedorBarra.appendChild(pop);

  function cerrar() {
    if (!abierto) return;
    abierto = false;
    pop.hidden = true;
    boton.classList.remove('ch-slot-activo');
    boton.setAttribute('aria-expanded', 'false');
  }

  function abrir() {
    if (abierto) return;
    abierto = true;
    pop.hidden = false;
    boton.classList.add('ch-slot-activo');
    boton.setAttribute('aria-expanded', 'true');
  }

  pop.addEventListener('pointerdown', (e) => e.stopPropagation());
  pop.addEventListener('click', (e) => {
    const item = e.target.closest('[data-emoji]');
    if (!item) return;
    if (!insertarEnCursor(input, item.dataset.emoji)) {
      onLimite?.('Alcanzaste el límite de 240 caracteres.');
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!abierto) return;
    if (pop.contains(e.target) || boton.contains(e.target)) return;
    cerrar();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && abierto) {
      e.stopImmediatePropagation();
      cerrar();
      input.focus();
    }
  }, true);

  return {
    abrir,
    cerrar,
    alternar: () => (abierto ? cerrar() : abrir()),
    estaAbierto: () => abierto
  };
}
