# Chat Radio Leonida — Arquitectura (Chasis + Accesorios) y Checklist por Fases

Documento maestro y hoja de ruta ejecutable del **Chat Radio Leonida** (`locales/09-chat-vivo/`) en `https://www.cangel.games`, siguiendo la visión **Chasis + Accesorios (LEGO)** y los **Fundamentos Cangel** (**Lápiz de Carbón**, **Ley del Remolque**, **techo duro ≤ 350 líneas**, **cero `alert()`/`confirm()` nativos**, **cero 3D** y **98–100 Google PageSpeed** a **$0/mes**).

---

## 1. Filosofía: El Chasis y los Accesorios (LEGO)

> **El chat base es el chasis del carro:** sólido, estilo WhatsApp oscuro, efímero 24h y nunca se vuelve a reescribir.  
> **Emojis, fotos WebP, compartir puntos, cuentas Google, likes, rangos e IA son accesorios enchufables:** cada uno tiene su propio interruptor (`true/false`). Si un accesorio falla o se apaga, **el chasis del chat sigue rodando al 100%**.

### Decisiones de Diseño Cerradas (Sin Ambigüedades)
* **Vista única limpia (`Atlas`):** Se elimina la barra `Radar / Atlas / Satélite` y se fuerza siempre `data-vista="atlas"` (ignorando cualquier `gta6_vista_mapa` previo en `localStorage` para que ningún usuario recurrente quede atrapado en otra vista).
* **Fusión Contador en Vivo + Botón del Chat:** `#badge-en-vivo` pasa a `<button type="button">`: si `chatVivo: false`, actúa en modo pasivo (`● En vivo · N activos`); al recibir `chat:disponible` de **Chat Radio Leonida**, se muestra visible de inmediato (sin `hidden`) como **`● CHAT EN VIVO`** y añade `· N activos` (`1 activo` en singular) apenas llega el conteo (con píldora de respaldo automática si `enVivo: false`).
* **0 KB en carga inicial y 0 WebSockets en Etapa Lite:** Al abrir el mapa no se carga el panel ni se consulta el chat; al tocar la píldora se importa `chat-panel.js` vía `import()` y arranca `fetch()` nativo a 3 RPCs atómicos con polling incremental cada **4 s** usando `servidor_ahora` (pausado al cerrar el chat o cambiar de pestaña).
* **Escudo anti-spam `$0` en PostgreSQL y permisos Admin (`/admin`):** Efímero **24 horas** (excepto el **mensaje fijado por Admin**, que persiste en el banner superior hasta que el Admin lo desfije o borre), cooldown **6 s**, máx. **240 caracteres**, tope **80 msgs/24h** por `sesion_hash` (`gta6_cangel_sesion_hash`), anti-duplicado `< 30 s` (cuando hay texto), bloqueo de enlaces externos (solo `cangel.games` y `cangelgames.store`), tabla `chat_silenciados` y controles **Admin** en doble toque (**Borrar**, **Fijar/Desfijar**, **Silenciar 24h**). El Admin autenticado (`es_admin_cangel()`) lleva sello **`CANGEL`** y queda exento de cooldowns, topes diarios y silencios.
* **Cero deuda técnica:** `public.chat_mensajes` nace con las columnas `NULL` preparadas (`user_id`, `sala`, `url_imagen`, `ruta_storage`, `punto_id`, `punto_titulo`, `reply_to`, `eliminado_en`), permite texto vacío si hay foto o punto adjunto, y `chat-panel.js` expone **4 slots internos** (`slot-barra-izq`, `slot-previsualizacion`, `slot-burbuja-media`, `slot-burbuja-meta`) para atornillar accesorios sin modificar el chasis.

---

## 2. Estética Oscura Estilo WhatsApp, Medidas y Animación (`chat-vivo.css`)

Toda la estética se centraliza en variables CSS `--ch-*` al inicio de `chat-vivo.css` para poder ajustar colores, bordes o tonos oscuros en segundos sin tocar la lógica JS.

### Paleta en Escala de Oscuros (Variables `--ch-*`)
| Elemento | Color / Borde | Detalle visual |
| :--- | :--- | :--- |
| **Fondo de conversación** | `#0b1018` | Negro azulado profundo, alto contraste y lectura cómoda. |
| **Cabecera y barra inferior** | `#111824` · borde `1px solid rgba(255,255,255,0.08)` | Separación sutil respecto al lienzo de mensajes. |
| **Borde exterior del panel (PC)** | `1px solid rgba(56,189,248,0.24)` | Toque `Atlas` + sombra plana `0 18px 44px rgba(0,0,0,0.58)`. |
| **Burbuja de otros (izquierda)** | `#17202e` · borde `rgba(255,255,255,0.06)` | Radio `16px 16px 16px 4px`, hora `#8b9bb4` abajo-derecha; `@Apodo` multicolor automático estilo grupo de WhatsApp (paleta fija de 8 tonos legibles sobre oscuro: `#38bdf8`, `#4ade80`, `#c084fc`, `#fb7185`, `#2dd4bf`, `#60a5fa`, `#f472b6`, `#a3e635`). |
| **Burbuja propia (derecha)** | `#1d2b3f` · borde `rgba(56,189,248,0.24)` | Radio `16px 16px 4px 16px`, texto `#f1f5f9`, hora `#8b9bb4` abajo-derecha. |
| **Burbuja / Sello Admin `CANGEL`** | `#1f1b24` · borde `rgba(255,193,104,0.45)` | Sello compacto `CANGEL` en ámbar `#ffe3b0`. |
| **Banner aviso fijado (arriba)** | `#141d2b` · franja izq. `3px solid #ff2a85` | Compacto (1–2 líneas) debajo de la cabecera. |
| **Píldora fecha (`Hoy` / `Ayer`)** | `#161f2d` · texto `#94a3b8` (`0.7rem`) | Cápsula centrada `border-radius: 999px`. |
| **Input barra inferior (cápsula)** | `#0c121c` · borde `rgba(255,255,255,0.12)` | `border-radius: 999px`; foco `#38bdf8`; iconos SVG planos `1.8px` (cero 3D). |
| **Botón Enviar (circular `36×36`)** | `#ff2a85` (activo) / `#233044` (vacío) | Flecha SVG plana blanca, respuesta táctil `scale(0.95)`. |
| **Fotos en burbuja (Fase 5)** | Radio `12px` · hora `#fff` sobre degradado `rgba(0,0,0,0.65)` | Estilo WhatsApp limpio con hora superpuesta abajo-derecha + Lightbox al tocar. |
| **Chip ubicación `📍` (Fase 6)** | `#101826` · borde `1px solid rgba(255,42,133,0.38)` | Mini tarjeta clicable con icono `📍` + título del punto + flecha discreta. |

### Medidas, Capas (`z-index`) y Animaciones Fluidas (60 FPS GPU)
* **Capas `z-index`:** Panel **Chat Radio Leonida** en **`61`** (encima de **Tarjeta de Información** `52/55` y de la barra `.ta-barra` `60` en móvil `/admin`; debajo de mira central `62`, Lightbox tarjeta `80` y modales `85`), Lightbox de fotos del chat en **`82`** y toast del chat en **`94`**.
* **PC (`1440×900`):** Panel flotante abajo-derecha (`right: 16px; bottom: 106px`, encima de la píldora), `376px` de ancho × `min(540px, calc(100dvh - 130px))`, `border-radius: 18px`. **Animación:** abre en `240 ms` (`translate3d(0,18px,0) scale(0.96)` + `opacity: 0` → `0,0,0 scale(1)` + `opacity: 1`) y cierra en `180 ms` con `cubic-bezier(0.22, 1, 0.36, 1)`.
* **Móvil (`390×844`):** Hoja inferior (*bottom sheet*) ancho `100%`, alto `min(84dvh, 660px)` (adaptada al teclado virtual con `dvh`), esquinas superiores `18px 18px 0 0` + asa discreta + fondo `rgba(4,7,14,0.55)`. **Animación:** sube en `260 ms` (`translate3d(0,100%,0)` → `0`) y baja en `200 ms`.
* **Mensajes nuevos y accesibilidad:** Micro-entrada de `160 ms` (`translate3d(0,6px,0)` + `opacity: 0→1`) solo en mensajes recién llegados (no en carga inicial). Lightbox `scale(0.92→1)` en `220 ms`. Respeto total a `prefers-reduced-motion: reduce`.

### Copy Literal y Micro-Interacciones (Cero Invención)
* **Apodo por defecto:** `Anónimo` (máx. 24 chars, alineado con **Tarjeta de Información** y **Puntos de la Comunidad**).
* **Edición de `@Apodo`:** barra inline compacta bajo la cabecera al pulsar el botón de apodo (`input` + `Guardar` / `✕`, sin abrir otro modal).
* **Placeholder del input:** `Escribe en Radio Leonida…`
* **Estado vacío (sin mensajes en 24h):** `Nadie ha hablado en las últimas 24h. ¡Abre la conversación en Leonida!`
* **Botón `📍` sin marcador abierto (Fase 6):** visible atenuado; al pulsarlo muestra toast propio `Abre un marcador en el mapa para compartirlo`.
* **Tope de historial inicial:** `obtener_mensajes_chat` devuelve los últimos **100 mensajes** de las últimas 24h (mantiene `< 10 ms` y DOM liviano ante picos virales).

---

## 3. Estructura Modular y Límites de Líneas (`locales/09-chat-vivo/`)

| Archivo | Estimado | Techo duro | Responsabilidad única |
| :--- | :---: | :---: | :--- |
| `supabase-chat-lite.sql` | ~240–280 | *(SQL)* | Tablas (`chat_mensajes` con anclajes `NULL` + `eliminado_en`, `chat_silenciados`), índices, RLS, bucket `chat-imagenes` (Fase 5) y 3 RPCs. |
| `chat-vivo.css` | ~250–300 | **≤ 350** | Bloque `--ch-*`, estilos oscuros WhatsApp, animaciones GPU, 4 slots, Lightbox y móvil. |
| `chat-vivo.js` | ~65 | **≤ 120** | Orquestador: emite `chat:disponible`, cachea conteo/punto activo, píldora respaldo y carga `chat-panel.js` vía `import()`. |
| `chat-api.js` | ~120 | **≤ 180** | `fetch()` nativo a los 3 RPCs, `sesion_hash`, `@Apodo`, token Admin/`401` y polling incremental 4 s. |
| `chat-panel.js` | ~250–290 | **≤ 350** | Chasis UI: cabecera, banner fijado, burbujas, barra inferior, 4 slots, avisos propios y doble toque Admin. |
| `chat-emojis.js` | ~90–110 | **≤ 150** | Accesorio 1 (bajo demanda): ~48 emojis nativos Unicode (0 librerías). |
| `chat-fotos.js` | ~170–210 | **≤ 260** | Accesorio 2 (bajo demanda): compresor `<canvas>` `≤ 640 px` (ancho y alto) / `≤ 55 KB` WebP, preview, Lightbox y borrado Storage. |
| `chat-ubicacion.js` | ~80–100 | **≤ 150** | Accesorio 3 (bajo demanda): chip clicable `📍` conectado a `edificio:punto-solicitado`. |

*(Accesorios futuros en `chat.md` y `moderador.md`: Cuentas Google + Perfiles/WhatsApp privado + `edificio/config-supabase.js`, Likes `❤️` + Rangos permanentes, Salas auto-elásticas 50–80 personas y Moderador/Guía IA 24/7.)*

---

## 4. Checklist de Implementación por Fases

### Fase 1: Vista Única (`Atlas`) y Fusión de Píldora `Chat en Vivo · N activos`
- [x] **1.1** Dejar fija siempre la vista **`Atlas`** en `edificio/visor-mapa.js` (forzando `data-vista="atlas"` e ignorando `gta6_vista_mapa` en `localStorage`, bajando a ~325/350 líneas) y actualizar `index.html`, retirando únicamente la barra `Radar / Atlas / Satélite` y conservando intacta la barra de coordenadas y zoom (`X/Y · - · % · +`).
- [x] **1.2** Actualizar **Contador en Vivo** (`locales/08-en-vivo/en-vivo.js` ≤ 190 líneas y `en-vivo.css` ≤ 120 líneas): convertir `#badge-en-vivo` en `<button type="button">` aceptando `contexto` en `iniciarEnVivo`; en modo pasivo (`chatVivo: false`) muestra `● En vivo · N activos`, y al recibir `chat:disponible` se muestra de inmediato (sin `hidden`) como **`● CHAT EN VIVO · N activos`** (`1 activo` en singular), emitiendo `chat:alternar` al pulsarla y `en-vivo:conteo` al actualizar el conteo.
- [x] **1.3** 🛡️ **CONTROL DE CALIDAD (Vigilante + Visual PC/Móvil):** Ejecutar `node vigilante/auditor.js` (**0 errores**) y verificar en `http://localhost:5000` (PC `1440×900` y móvil `390×844`) el mapa fijo en `Atlas` (incluso con `gta6_vista_mapa='radar'` previo) y la píldora sin solapamientos sobre la barra de zoom/coords.

### Fase 2: Base de Datos, Escudo Anti-Spam y 3 RPCs del Chasis (Supabase)
- [x] **2.1** Crear `locales/09-chat-vivo/supabase-chat-lite.sql` con `public.chat_mensajes` (anclajes `NULL`: `user_id`, `sala`, `url_imagen`, `ruta_storage`, `punto_id`, `punto_titulo`, `reply_to`, `eliminado_en`, y `CHECK (char_length(trim(mensaje)) >= 1 OR url_imagen IS NOT NULL OR punto_id IS NOT NULL)`), `public.chat_silenciados`, índices `(sala, creado_en DESC)`, `(sala, eliminado_en DESC) WHERE eliminado = true`, índice único parcial de 1 mensaje fijado por `sala`, RLS cerrada + `REVOKE ALL` y 3 RPCs `SECURITY DEFINER`:
  * `obtener_mensajes_chat(p_sala, p_desde, p_sesion_hash)` → devuelve `{ fijado, mensajes, eliminados, servidor_ahora }`: `fijado` persiste hasta desfijar/borrar (aunque supere 24h), `mensajes` trae los últimos **100** activos de las últimas **24h** (incremental con booleano `es_mio` sin exponer jamás `sesion_hash` ni `user_id`) y `eliminados` lista los `id` borrados desde `p_desde` para retirarlos en vivo en ≤ 4 s.
  * `enviar_mensaje_chat(...)` → exige al menos texto (≤ 240 chars), foto o punto; valida cooldown **6 s**, tope **80 msgs/24h**, anti-duplicado `< 30 s` (solo con texto no vacío), bloqueo de enlaces externos (solo `cangel.games` / `cangelgames.store`) y tabla `chat_silenciados`. Si `es_admin_cangel()`, asigna sello **`CANGEL`** y queda exento de cooldowns, topes y silencios.
  * `admin_gestionar_chat(p_accion, p_mensaje_id, p_duracion_horas)` → exclusivo Admin (`es_admin_cangel()`): `borrar` (marca `eliminado = true`, `eliminado_en = now()` y devuelve `ruta_borrar` si tenía foto), `fijar` (reemplaza el fijado previo en la sala), `desfijar` y `silenciar` (24h, busca `sesion_hash` internamente y protege mensajes oficiales Admin).
- [x] **2.2** Ejecutar `supabase-chat-lite.sql` en **Supabase → SQL Editor (`Cangel Games`)** confirmando creación limpia de tablas, índices, RLS, bucket `chat-imagenes` y los 3 RPCs (`Success. No rows returned` verificado en `PRODUCTION`).
- [x] **2.3** Validar los 3 RPCs y RLS cerrada contra producción sin insertar datos basura (lectura 24h + `es_mio` + `eliminados`, bloqueo de enlaces externos, rechazo `NO_AUTORIZADO` sin sesión Admin y acceso REST directo denegado a tablas).

### Fase 3: Chasis del Chat Estilo WhatsApp Oscuro (`locales/09-chat-vivo/`)
- [x] **3.1** Crear `locales/09-chat-vivo/chat-vivo.js` (~65 líneas, techo ≤ 120, `0 KB` de red/polling en arranque: emite `chat:disponible`, escucha `chat:alternar`, mantiene en memoria `en-vivo:conteo` y el marcador activo de `iconos:seleccionado`/`tarjeta:cerrada` antes del 1er `import()`, ofrece píldora de respaldo si `enVivo: false` y carga `chat-panel.js` vía `import()` al 1er clic) + `chat-vivo.css` (~250–300 líneas, techo ≤ 350, variables `--ch-*`, paleta oscura de la Sección 2, animaciones GPU y `z-index` 61/82/94). Conectarlo en `edificio/central-locales.js` con `chatVivo: true` en `try / catch` y añadir emisión de `admin:estado-cambiado` al entrar/salir en `locales/03-tarjeta-info/tarjeta-admin.js` (2 líneas, quedando en 345/350).
- [x] **3.2** Crear `locales/09-chat-vivo/chat-api.js` (~120 líneas, techo ≤ 180: `fetch()` nativo a los 3 RPCs, reutiliza `gta6_cangel_sesion_hash`, `@Apodo` editable en `gta6_cangel_chat_apodo` precargado desde `gta6_cangel_alias_aporte` si existe, envía `Authorization: Bearer` si hay `gta6_cangel_admin_token` manejando `401` caducado limpiamente, y polling incremental cada **4 s** con `servidor_ahora` + sincronización de `eliminados`, pausado al cerrar el chat o cambiar de pestaña).
- [x] **3.3** Crear `locales/09-chat-vivo/chat-panel.js` (~250–290 líneas, techo ≤ 350): cabecera (`Radio Leonida · 24h · N activos` + barra inline para editar `@Apodo`, por defecto `Anónimo`), banner superior de aviso fijado persistente, separador `Hoy / Ayer`, burbujas izquierda/derecha según `es_mio` con hora, barra inferior en cápsula (`Escribe en Radio Leonida…`) con los **4 slots internos** (`slot-barra-izq`, `slot-previsualizacion`, `slot-burbuja-media`, `slot-burbuja-meta`), avisos propios sin `alert()`/`confirm()` y controles **Admin** (`/admin`, sincronizados en vivo con `admin:estado-cambiado`) en doble toque (**Borrar**, **Fijar/Desfijar**, **Silenciar 24h**).
- [x] **3.4** 🛡️ **CONTROL DE CALIDAD DEL CHASIS (Vigilante + Pruebas PC/Móvil + Centro Comercial):** Ejecutar `node vigilante/auditor.js` (**0 errores**, ≤ 350 líneas) y validar en `http://localhost:5000` y `/admin` (PC `1440×900` + móvil `390×844` sin solapamientos con `.ta-barra` ni **Tarjeta de Información**, animación fluida al abrir/cerrar, borrado en vivo en ≤ 4 s, pausa de polling y prueba LEGO apagando `chatVivo: false` y `enVivo: false`).

### Fase 4: Accesorio 1 — Selector Rápido de Emojis (`😊`)
- [x] **4.1** Crear `locales/09-chat-vivo/chat-emojis.js` (~90–110 líneas, techo ≤ 150: ~48 emojis nativos Unicode curados para GTA 6, `0` librerías externas, carga bajo demanda al pulsar `😊`) enchufado a `slot-barra-izq` con interruptor independiente `ACCESORIOS_CHAT.emojis`.
- [x] **4.2** 🛡️ **CONTROL DE CALIDAD:** Verificar inserción en la posición del cursor en PC/móvil, cierre con `Esc`/clic fuera, apagado limpio con `emojis: false` y `node vigilante/auditor.js` (**0 errores**).

### Fase 5: Accesorio 2 — Fotos WebP Ultracompactas (`≤ 55 KB`) + Lightbox (`📷`)
- [x] **5.1** ~~Crear bucket separado `chat-imagenes` en Supabase Storage (SQL idempotente: límite `150 KB`, solo `image/webp` y `image/jpeg`, subida controlada `chat/...` y borrado exclusivo Admin) y activar en `enviar_mensaje_chat` tope de **3 fotos/24h** y cooldown de **30 s** entre fotos por `sesion_hash` (Admin exento)~~ *(ejecutado en Supabase en 2.2)*. Registrada en `Markdown/vigilar/pendiente.md` la vigilancia periódica de archivos > 24h en `chat-imagenes`.
- [x] **5.2** Crear `locales/09-chat-vivo/chat-fotos.js` (~170–210 líneas, techo ≤ 260: compresor `<canvas>` propio acotando **ancho y alto ≤ 640 px** / **`≤ 55 KB` WebP** con respaldo JPG y sin EXIF, vista previa en `slot-previsualizacion`, imagen `loading="lazy"` con hora superpuesta estilo WhatsApp en `slot-burbuja-media`, visor Lightbox `z-index: 82`, borrado físico en Storage al eliminar desde `/admin` e interruptores `fotos: true` y `fotosVisitantes: true/false`).
- [x] **5.3** 🛡️ **CONTROL DE CALIDAD:** Verificar compresión `≤ 55 KB` (horizontal y vertical), lightbox en PC/móvil, borrado físico en Storage desde `/admin`, apagado `fotos: false` sin afectar el Chasis y `node vigilante/auditor.js` (**0 errores**).

### Fase 6: Accesorio 3 — Compartir Punto del Mapa (`📍`)
- [x] **6.1** Crear `locales/09-chat-vivo/chat-ubicacion.js` (~80–100 líneas, techo ≤ 150) enchufado a `slot-barra-izq` y `slot-burbuja-media` con interruptor `ubicacion: true`: toma el marcador abierto en la **Tarjeta de Información** (cacheado por `chat-vivo.js` aunque se abriera antes del 1er clic al chat; si no hay ninguno abierto, el botón `📍` queda atenuado y avisa con toast `Abre un marcador en el mapa para compartirlo`), permite adjuntarlo como chip clicable que emite `edificio:punto-solicitado` (enfocando el mapa y abriendo el punto oficial o comunitario `com_...`) y minimiza/cierra el chat tanto en **móvil como en PC** para no tapar la tarjeta.
- [x] **6.2** 🛡️ **CONTROL DE CALIDAD:** Validar salto desde burbuja hacia un marcador oficial y hacia un punto comunitario `com_...` en PC/móvil, apagado `ubicacion: false` y `node vigilante/auditor.js` (**0 errores**).
