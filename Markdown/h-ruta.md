# Hoja de Ruta — Mejoras y Soporte Táctil Móvil (`edificio/visor-mapa.js`)

Este documento registra las tareas técnicas puntuales de optimización y experiencia móvil fuera de la checklist principal (`mapa.word.md`), respetando la **Regla de Oro (≤ 250 líneas por archivo)** y los límites específicos de cada componente.

---

## Fase 1: Zoom Táctil con Dos Dedos (*Pinch-to-Zoom*) y Estabilidad Móvil
*Objetivo: Permitir acercar, alejar y mover el mapa con dos dedos en teléfonos y tablets a 60 FPS sin saltos ni reinicios de zoom.*

- [x] **1.1** Implementar rastreo multi-toque (`Map` por `pointerId`) en `edificio/visor-mapa.js` (**≤ 200 líneas**) usando Pointer Events nativos (0 librerías) para distinguir entre arrastre con 1 dedo y pellizco con 2 dedos.
- [x] **1.2** Calcular en tiempo real la distancia entre ambos dedos (`Math.hypot`) y su punto medio `(mx, my)` para ejecutar zoom + desplazamiento simultáneo en `requestAnimationFrame` a 60 FPS, recalibrando el origen al soltar un dedo para evitar saltos.
- [x] **1.3** Ajustar el evento `resize` en `edificio/visor-mapa.js` (**≤ 200 líneas**) para actualizar `rectCache` sin resetear la posición ni el zoom actual cuando se abre el teclado del buscador o cambia la barra de direcciones en celular.
- [x] **1.4** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando que `edificio/visor-mapa.js` sigue con **≤ 200 líneas** y todo el proyecto marca **0 errores**.
- [x] **1.5** 🛡️ **CONTROL DE CALIDAD (Run & Test Móvil + PC):** Probar en `http://localhost:5000` (emulación táctil móvil y escritorio) el pellizco de 2 dedos, transición a 1 dedo sin saltos, apertura del teclado del buscador sin perder el zoom y **0 errores** en consola.
- [x] **1.6** Subir copia de seguridad a **GitHub** (`git push`) para desplegar en **Vercel** y confirmar el funcionamiento del pellizco en un celular real.

---

## Fase 2: Visibilidad Total en Modo Atlas y Nitidez Retina 1:1 en Celular (iOS / WebKit + PC)
*Objetivo: Evitar que las teselas HD tapen los iconos al pasar de 132% en modo Atlas, y eliminar por completo el desenfoque/pixelado tanto de los iconos SVG como del mapa HD al hacer zoom profundo en iPhone (WebKit) y escritorio, manteniendo 60 FPS y 0 librerías.*

### Bloque A — Aislamiento de Capas (`z-index` / *Stacking Context* en Modo Atlas)
- [x] **2.1** Corregir el apilamiento de capas en `edificio/edificio.css`: aplicar `isolation: isolate; z-index: 1;` sobre `#capa-terreno` (para encapsular las teselas HD `z-index: 13..16` incluso cuando `--filtro-mapa: none` en modo **Atlas**), `z-index: 20` en `#capa-regiones-etiquetas`, `z-index: 2` en `#capa-iconos` y `z-index: 3` en `#capa-pines`.
- [x] **2.2** Verificar que en los 3 modos visuales (**Atlas**, **Radar** y **Satélite**) todos los iconos y etiquetas de región permanezcan siempre visibles por encima de las teselas HD a partir de `132%` y hasta el zoom máximo.

### Bloque B — Iconos SVG y Etiquetas en Resolución Nativa 1:1 (Fin del Desenfoque de Iconos en iOS)
- [x] **2.3** Sacar `#capa-iconos`, `#capa-pines` y `#capa-regiones-etiquetas` fuera de la transformación `scale()` de `#lienzo-mapa` en `index.html` y `edificio/edificio.css`, ubicándolos como capas hermanas dentro de `#escenario-mapa` a escala nativa `1:1` de pantalla (sin `will-change: transform` + `scale(16)` heredado del padre).
- [x] **2.4** En `edificio/visor-mapa.js`, incluir `tx`, `ty`, `escala` y `tamanoBase` dentro del evento `edificio:vista-cambiada` (emitido en cada frame de `requestAnimationFrame` durante arrastre/pellizco/animación) y reposicionar las etiquetas de región en píxeles reales de pantalla: `px = tx + (reg.x / 100) * TAMANO_BASE * escala`, `py = ty + (reg.y / 100) * TAMANO_BASE * escala`.
- [x] **2.5** Actualizar `locales/01-iconos-mapa/iconos-mapa.js` y `locales/01-iconos-mapa/iconos-mapa.css` para posicionar únicamente los pines visibles (*Viewport Culling*) en coordenadas de pantalla `1:1` mediante `transform: translate3d(px, py, 0) translate(-50%, -50%)`, eliminando la contra-escala `--factor-pin` (`scale(0.95 / escala)`) que encogía los iconos a ~1.7px y los pixelaba en WebKit/iOS.
- [x] **2.6** Confirmar que el estado `:hover`, `.seleccionado`, `.resaltado`, los tooltips (`::after`) y el toque táctil sobre cada pin funcionan con nitidez vectorial Retina 100% en cualquier nivel de zoom (de 42% al zoom máximo).

### Bloque C — Mapa Base y Teselas HD en Resolución Real 1:1 (Fin del Desenfoque del Mapa en iOS)
- [x] **2.7** Reemplazar en `edificio/visor-mapa.js` y `edificio/edificio.css` el renderizado de `#lienzo-mapa` con `transform: scale(16)` + teselas `<img>` encogidas a `8.35px × 8.35px` por renderizado en **resolución real de pantalla (`<canvas>` 2D a `width * devicePixelRatio` o capa de teselas en tamaño real `tam * escala` sin `scale` gigante en el padre)**, para que iOS WebKit dibuje los `256×256` píxeles nativos de cada tesela directamente sobre los píxeles Retina sin aplastarlos ni estirarlos en GPU y sin costuras (*seams*) entre bloques.
- [x] **2.8** Mantener los 3 modos de color (**Atlas**, **Radar**, **Satélite**) aplicados de forma fluida y acelerada por GPU sobre la capa del terreno (`filter: var(--filtro-mapa)` aislado solo en el terreno, nunca afectando a los iconos ni a la UI).
- [x] **2.9** Optimizar la selección del nivel de tesela `z` en `edificio/visor-mapa.js` considerando `Math.min(window.devicePixelRatio || 1, 2)` para cargar la tesela nítida a tiempo en pantallas Retina, gestionar una caché ligera en memoria de imágenes cargadas (evitando descargas repetidas o >1.000 peticiones al hacer zoom rápido) y calibrar `ZOOM_MAX` (verificando si existe `z=17` o fijando el techo óptimo para `z=16` sin sobre-estiramiento).
- [x] **2.10** Garantizar que la animación suave de `enfocarCoordenada` / `centrarMapaInicial` / botones `➕`/`➖` / doble clic y el pellizco de 2 dedos (*pinch-to-zoom*) mantengan sincronizados terreno + iconos + etiquetas en el mismo `requestAnimationFrame` a 60 FPS sin desfase visual.

### Bloque D — Control de Calidad y Despliegue
- [x] **2.11** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ajustar el margen en `vigilante/auditor.js` si algún archivo supera por poco las 250 líneas según el nuevo criterio de `.agents/skills/fundamentos-cangel/SKILL.md` (o dividir limpiamente si excede +100 líneas) y ejecutar `node vigilante/auditor.js` confirmando **0 errores**.
- [x] **2.12** 🛡️ **CONTROL DE CALIDAD (Run & Test Móvil + PC):** Probar en `http://localhost:5000` (viewport móvil `390×844` DPR 3× y escritorio `1440×900`):
  * Iconos visibles al 100% en modo **Atlas**, **Radar** y **Satélite** a `120%`, `160%`, `400%`, `800%` y zoom máximo.
  * Nitidez total en bordes SVG de iconos y detalles de calles/edificios en teselas HD sin costuras ni borrosidad.
  * Movimiento con 1 dedo, pellizco de 2 dedos, buscador/filtros y `resize` sin reinicio de zoom y con **0 errores** en consola.
- [x] **2.13** 🛡️ **CONTROL DE CALIDAD (Prueba del Centro Comercial):** Apagar temporalmente `iconosMapa: false` y `menuFiltros: false` por separado en `edificio/central-locales.js` confirmando que el mapa HD sigue funcionando al 100% sin fallos, y volver a encenderlos.
- [x] **2.14** Subir copia de seguridad a **GitHub** (`git push`) para desplegar en **Vercel** y validar directamente en un iPhone real la nitidez del mapa, los iconos y la visibilidad en modo Atlas.

---

## Fase 3: Integración de Dominio Oficial (`cangel.games`) y Vista Previa en WhatsApp / Redes Sociales (Open Graph)
*Objetivo: Configurar la previsualización enriquecida al compartir el enlace oficial `https://www.cangel.games` en WhatsApp, Telegram, Facebook y Twitter/X, mostrando la imagen promocional oficial de GTA VI, branding de CANGEL GAMES, título y descripción sin ralentizar la carga ni violar la Regla de Oro (≤ 250 líneas).*

### Bloque A — Configuración de Dominio y DNS en Producción
- [x] **3.1** Enlazar el dominio personalizado `cangel.games` en Namecheap hacia Vercel mediante registro `A` (`Host: @` -> `76.76.21.21`) con TTL automático.
- [x] **3.2** Configurar el subdominio `www.cangel.games` en Namecheap mediante registro `CNAME` (`Host: www` -> `cname.vercel-dns.com.`) y establecer la redirección `308` en Vercel.
- [x] **3.3** Validar propagación DNS global y emisión exitosa del certificado de seguridad SSL/TLS (`HTTPS` emitido por Let's Encrypt para `www.cangel.games` con código de respuesta `200 OK`).

### Bloque B — Preparación y Optimización de la Imagen Open Graph
- [x] **3.4** Procesar la imagen promocional oficial de GTA VI (`media_1795148090753_8870c004.jpg`) y guardarla en `recursos/og-share.jpg`.
- [x] **3.5** Ajustar dimensiones exactas a proporción recomendada de `1200 × 630 px` (aspect ratio 1.91:1) y comprimir a un peso menor a 300 KB (requisito estricto del rastreador de WhatsApp para no omitir la miniatura).
- [x] **3.6** Asegurar compatibilidad cruzada de formato (`image/jpeg`) legible por los bots de WhatsApp, Telegram, Discord, iMessage, Facebook y Twitter/X.

### Bloque C — Implementación de Metadatos en `index.html` (≤ 120 líneas)
- [x] **3.7** Agregar en el `<head>` de `index.html` las etiquetas estándar de Open Graph con URL absoluta HTTPS:
  * `<meta property="og:type" content="website">`
  * `<meta property="og:url" content="https://www.cangel.games/">`
  * `<meta property="og:site_name" content="CANGEL GAMES">`
  * `<meta property="og:title" content="GTA 6 - Mapa Interactivo de Leonida | CANGEL GAMES">`
  * `<meta property="og:description" content="Explora el mapa interactivo de GTA VI en alta definición: 2532 marcadores IGN, 76 categorías, coleccionables y filtros en tiempo real.">`
  * `<meta property="og:image" content="https://www.cangel.games/recursos/og-share.jpg">`
  * `<meta property="og:image:secure_url" content="https://www.cangel.games/recursos/og-share.jpg">`
  * `<meta property="og:image:type" content="image/jpeg">`
  * `<meta property="og:image:width" content="1200">`
  * `<meta property="og:image:height" content="630">`
- [x] **3.8** Incorporar metaetiquetas para Twitter Cards:
  * `<meta name="twitter:card" content="summary_large_image">`
  * `<meta name="twitter:title" content="GTA 6 - Mapa Interactivo de Leonida | CANGEL GAMES">`
  * `<meta name="twitter:description" content="Mapa interactivo de GTA VI en Leonida con marcadores y coleccionables en alta definición.">`
  * `<meta name="twitter:image" content="https://www.cangel.games/recursos/og-share.jpg">`
- [x] **3.9** Definir `<meta name="theme-color" content="#ff2a85">` para tintar la barra de estado del navegador móvil con el color neón característico de Vice City.

### Bloque D — Control de Calidad, Despliegue y Validación
- [x] **3.10** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` y confirmar que `index.html` permanece dentro del límite (≤ 120 líneas) y todo el proyecto arroja **0 errores**.
- [x] **3.11** 🛡️ **CONTROL DE CALIDAD (Depuradores de Redes Sociales):**
  * Subir copia de seguridad a **GitHub** (`git push`) para despliegue automático en **Vercel**.
  * Inspeccionar la URL `https://www.cangel.games` con herramientas de depuración OG (Facebook Sharing Debugger / OpenGraph.xyz) verificando que el scraper obtiene respuesta 200 y detecta título, imagen y dimensiones.
- [x] **3.12** 🛡️ **CONTROL DE CALIDAD (Prueba Real en WhatsApp):**
  * Pegar el enlace `https://www.cangel.games` en una conversación de WhatsApp (móvil y web).
  * Confirmar que aparece la tarjeta interactiva con la imagen de GTA VI, título y descripción sin demoras ni errores de carga.

---

## Fase 4: Tarjeta de Información con Fotos Oficiales y Aportes Comunitarios (`locales/03-tarjeta-info/` + Supabase)
*Objetivo: Al tocar cualquier marcador del mapa, abrir la **Tarjeta de Información** con la foto real del punto (subida por CANGEL o aportada por jugadores), permitir a los usuarios subir fotos a revisión (*"La revisaremos para aceptarla"*), incluir la opción segura **"Esta foto no es / Sugerir otra"** y habilitar un panel de aprobación en 1 clic para el administrador, manteniendo **98–100 en Google PageSpeed** y **\$0/mes**.*

### Bloque A — Base de Datos, Almacenamiento y Cuenta Admin en Supabase (\$0/mes)
- [x] **4.1** Crear la cuenta única provisional de Administrador (`fowy.info@gmail.com`) directamente en **Supabase → Authentication → Users** (con registro público desactivado y **sin escribir jamás contraseñas en código ni en GitHub**).
- [x] **4.2** Crear el bucket público `fotos-puntos` en **Supabase Storage** con restricciones de seguridad (solo imágenes WebP/JPEG/PNG ≤ 500 KB, bloqueo de archivos no válidos y borrado/reemplazo restringido al usuario Admin autenticado).
- [x] **4.3** Crear la tabla `public.fotos_puntos` (`id`, `punto_id`, `url_imagen`, `ruta_storage`, `autor_alias`, `es_oficial`, `estado`: `pendiente`/`aprobada`/`rechazada`, `reportes_incorrecta`, `reemplaza_a`, `sesion_hash`, `creado_en`) con índice `(punto_id, estado)` y RLS cerrada.
- [x] **4.4** Crear funciones RPC atómicas (`SECURITY DEFINER`) en PostgreSQL:
  * `obtener_foto_punto(p_punto_id)` → devuelve la foto aprobada activa del marcador en < 10 ms.
  * `proponer_foto_punto(...)` → valida tope anti-spam diario por sesión (máx. 5 envíos/día), guarda la foto como `pendiente` y registra el reporte si proviene de *"Esta foto no es"*.
  * `admin_gestionar_foto(...)` → valida la sesión oficial de **Supabase Auth (`auth.uid()`)** del Admin para listar pendientes, **Aprobar** (reemplazando la anterior), **Rechazar** (limpiando el archivo) o publicar una **Foto Oficial** al instante.

### Bloque B — Módulo Tarjeta de Información, Medidas Fijas y Compresión Automática (`locales/03-tarjeta-info/`)
- [x] **4.5** Crear `locales/03-tarjeta-info/tarjeta-info.css` con diseño minimalista plano (sin 3D, sin `alert()` nativos, `< 1.5 KB` de CSS puro y 0 librerías), adaptado a móvil/PC y sincronizado con los 3 temas del mapa (**Radar**, **Atlas** y **Satélite**):
  * **Marco fijo panorámico `16:9` (`aspect-ratio: 16 / 9`)** reservado desde el arranque para garantizar **cero saltos de diseño (`CLS = 0`)** y encuadre uniforme con `object-fit: cover` centrado.
  * **Marco degradado oficial GTA 6 (`2 px`):** Borde fino con el degradado Vice City / Leonida (`#3454d1` azul índigo → `#8a3ab9` violeta → `#ff2a85` rosa Vice → `#ff6b52` coral → `#ffc168` ámbar) rodeando la foto `16:9` y el visor ampliado, con **halo sutil estático** (sin animaciones infinitas ni `blur()` animado que consuman batería o bajen FPS).
  * **Destello elegante de cristal (1 sola pasada):** Al terminar de aparecer la foto, un reflejo diagonal blanco suave (`opacidad ~25%`) recorre la imagen una única vez (`~650 ms`, solo `transform` en GPU) y se apaga.
  * **Animaciones fluidas aceleradas por GPU (`transform` + `opacity` a 60 FPS):**
    * Entrada de la **Tarjeta de Información** (`260 ms`, `cubic-bezier(0.22, 1, 0.36, 1)`): deslizamiento + `scale(0.96 → 1)` en PC y hoja inferior (*bottom sheet*) en móvil.
    * Revelación de la foto (`280 ms`): fondo de espera limpio dentro del marco degradado mientras descarga, seguido de *fade-in* suave + micro-ajuste (`scale(1.03 → 1)`).
    * **Visor en grande / Lightbox (`240 ms`):** Al tocar la foto se abre completa sin recortes con su marco degradado GTA 6 (`scale(0.92 → 1)`), cerrando con clic fuera o tecla `Esc`.
    * **Accesibilidad:** Respetar automáticamente `prefers-reduced-motion: reduce`.
- [x] **4.6** Crear `locales/03-tarjeta-info/tarjeta-info.js` conectado a `#local-tarjeta-info` (escuchando `iconos:seleccionado` y emitiendo `tarjeta:cerrada`), cargando fotos **solo al hacer clic en un marcador** (**0 KB** en la carga inicial + caché en memoria de la sesión para no repetir consultas):
  * Muestra título, categoría, región, descripción, botón **"Copiar enlace directo"** (`#punto=id`) y la foto aprobada con crédito (*"Foto oficial CANGEL"* o *"Aportada por @Alias"*).
  * Si el punto aún no tiene foto aprobada, muestra el marco `16:9` limpio con el llamado: **"Subir foto de este lugar"**.
- [x] **4.7** Crear compresor automático nativo en cliente (`<canvas>`, **0 librerías externas**, carga bajo demanda al pulsar *"Subir foto"* o *"Esta foto no es"*):
  * **Filtro de entrada:** Acepta únicamente imágenes reales (`JPG`, `PNG`, `WebP`, `AVIF`) y rechaza videos, documentos o archivos mayores a `15 MB` antes de procesar.
  * **Redimensionado inteligente:** Reduce automáticamente capturas 4K/HD a un ancho máximo de **`1200 px`** manteniendo nitidez total.
  * **Compresión adaptativa a `WebP`:** Comprime a calidad `0.80` (objetivo **60 KB – 150 KB**); si supera **`180 KB`**, reintenta automáticamente en pasos (`0.70`, `0.60`) hasta quedar liviana, con respaldo automático a `JPEG` si el navegador no soporta `WebP`.
  * **Limpieza de privacidad (EXIF):** Al redibujar en `<canvas>`, elimina automáticamente metadatos ocultos del archivo (GPS, cámara o modelo de teléfono).
  * **Vista previa `16:9`:** Muestra al usuario cómo queda encuadrada su foto comprimida y su peso final antes de pulsar **"Enviar"**.

### Bloque C — Flujo Comunitario: Subir Foto y "Esta foto no es"
- [x] **4.8** Flujo **"Subir imagen"** para visitantes: selector de archivo + apodo opcional (sin registro obligatorio), progreso ligero y aviso limpio propio (*toast*): **"¡Gracias! Recibimos tu foto, la revisaremos para aceptarla."**
- [x] **4.9** Flujo **"Esta foto no es / Sugerir otra"**: visible cuando ya existe una foto aprobada; permite marcar que no corresponde y adjuntar la foto correcta, enviándola a **revisión** (nunca reemplaza en vivo sin aprobación del administrador).

### Bloque D — Inicio de Sesión Provisional `/admin` y Panel de Moderación en 1 Clic (100% Desechable)
- [x] **4.10** Habilitar la ruta provisional `/admin` (`https://www.cangel.games/admin` en `vercel.json` y `http://localhost:5000/admin` en `vigilante/auditor.js`) apuntando a `index.html`, de modo que si en el futuro se reemplaza por un sistema completo de cuentas, basta quitar esa regla sin afectar nada más.
- [x] **4.11** Crear el archivo aislado y removible `locales/03-tarjeta-info/tarjeta-admin.js` (cargado bajo demanda únicamente al abrir `/admin` o con sesión Admin activa — **0 KB** para visitantes normales):
  * Muestra un **modal limpio de Correo y Contraseña** validado directamente contra Supabase Auth (`fetch()` nativo, sin SDK pesado) con botón **"Cerrar sesión Admin"**.
- [x] **4.12** Cola visual de moderación (móvil y PC): muestra cada envío pendiente comparando **Foto actual vs. Foto propuesta**, nombre del marcador, apodo del usuario y botones de 1 toque (**Aprobar** / **Rechazar**).
- [x] **4.13** Subida directa de Administrador: al estar autenticado desde `/admin`, cada **Tarjeta de Información** habilita **"Subir foto oficial"** para publicar la imagen aprobada al instante sin pasar por revisión.

### Bloque E — Conexión y Control de Calidad
- [x] **4.14** Encender `tarjetaInfo: true` en `edificio/central-locales.js` dentro de su cortacircuitos aislado (`try / catch`).
- [x] **4.15** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** y respeto estricto al techo duro de **≤ 350 líneas** por archivo.
- [x] **4.16** 🛡️ **CONTROL DE CALIDAD (Pruebas Reales Móvil + PC):** Probar en `http://localhost:5000` y `http://localhost:5000/admin`: clic en marcador → subir foto como visitante (aviso de revisión) → entrar por `/admin` con modal correo/contraseña → aprobar foto → ver foto en vivo → probar *"Esta foto no es"* → apagar `tarjetaInfo: false` verificando que el mapa sigue operando al 100%.

---

## Fase 5: Optimización Móvil de Dimensiones y Compresión Ligera (`locales/03-tarjeta-info/compresor-imagen.js`)
*Objetivo: Calibrar las dimensiones máximas de las fotografías al tamaño real óptimo para móvil y visor ampliado (`960 × 540 px` en `16:9`) y reducir el peso objetivo a `≤ 100 KB`, logrando ~`45–75 KB` en WebP (Chrome/Android/PC) y ~`70–95 KB` en respaldo JPG (iPhone/Safari) para casi duplicar la capacidad del 1 GB gratuito de Supabase y acelerar la apertura en 4G.*

- [x] **5.1** Ajustar en `locales/03-tarjeta-info/compresor-imagen.js` el ancho máximo `MAX_ANCHO_PX` de `1200 px` → **`960 px`** (manteniendo nitidez Retina 2.6× sobre la **Tarjeta de Información** y excelente calidad en el visor en grande).
- [x] **5.2** Ajustar el tope adaptativo `OBJETIVO_BYTES` de `180 KB` → **`100 KB`** (manteniendo los pasos de compresión automática `WebP` y el respaldo `JPEG` para Safari/iOS sin perder legibilidad ni metadatos EXIF limpios).
- [x] **5.3** 🛡️ **CONTROL DE CALIDAD (Vigilante + Prueba Real):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** y validar en `http://localhost:5000` que una foto de prueba reduce sus dimensiones a `≤ 960 px` y su peso final queda en el rango objetivo (`~45–95 KB`).

---

# Hoja de Ruta — Puntos de la Comunidad y Verificación Social (❤️ / ✕)
*Objetivo: Permitir que los jugadores propongan puntos nuevos no registrados (con mira central, categorías existentes + "Otro", icono SVG plano y foto opcional) en una sección **Comunidad** 100% separada y apagada por defecto, con botones funcionales **❤️ Confirmar** y **✕ No existe** (auto-ocultado por reportes negativos) y estructura preparada (`user_id UUID NULL`) para el futuro Inicio de Sesión, perfiles y rangos, manteniendo **98–100 PageSpeed** y **\$0/mes**.*

## Fase 6: Base de Datos y RPCs Atómicos en Supabase (Preparado para Futuro Login)
- [x] **6.1** Crear `locales/07-puntos-comunidad/supabase-comunidad.sql` con `public.puntos_comunidad` (`id` tipo `com_...`, `titulo`, `descripcion`, `categoria_id`, `icono_id`, `color`, `region`, `x`, `y`, `autor_alias`, `user_id UUID NULL`, `url_imagen_propuesta`, `ruta_storage_propuesta`, `estado`: `pendiente`/`aprobado`/`oculto_reportes`/`rechazado`, `verificado_admin`, `corazones_count`, `reportes_count`, `sesion_hash`, `creado_en`) y `public.votos_puntos_comunidad` (`id`, `punto_id`, `sesion_hash`, `user_id UUID NULL`, `tipo`: `confirmar`/`reportar`, `UNIQUE (punto_id, sesion_hash)`), RLS cerrada y 4 RPCs (`SECURITY DEFINER`): `obtener_puntos_comunidad()`, `proponer_punto_comunidad(...)` (tope 5/día y validación de coordenadas/ruta Storage), `votar_punto_comunidad(...)` (actualiza contadores < 10 ms y auto-oculta a `oculto_reportes` si `reportes_count - corazones_count >= 5`) y `admin_gestionar_punto(...)` (valida `es_admin_cangel()`; al aprobar inserta también la foto opcional en `fotos_puntos`, al rechazar devuelve `ruta_borrar` y soporta `reactivar` / crear directo en vivo).
- [x] **6.2** Ejecutar `supabase-comunidad.sql` en el SQL Editor de Supabase (`Cangel Games`) confirmando creación limpia de tablas, índices, políticas RLS y los 4 RPCs.
- [x] **6.3** Validar los 4 RPCs con pruebas controladas confirmando lectura pública solo de aprobados, bloqueo de spam diario, auto-ocultado por reportes negativos, inserción atómica de foto al aprobar y acceso exclusivo de Admin.

## Fase 7: Sección Comunidad Separada en Menú de Filtros y Capa de Marcadores
- [x] **7.1** Añadir en `recursos/iconos/lamina-iconos.svg` los iconos SVG planos faltantes (trazo fino `1.5–2 px`, cero 3D): `icono-helipuerto` y `icono-comunidad-otro` (`< 1 KB` extra).
- [x] **7.2** Crear el módulo aislado `locales/07-puntos-comunidad/puntos-comunidad.js` y `puntos-comunidad.css` (techo duro ≤ 350 líneas por archivo) e integrarlo con interruptor independiente (`puntosComunidad: true` en `try / catch`) en `edificio/central-locales.js`.
- [x] **7.3** Cargar los puntos `aprobados` en 1 solo RPC diferido tras el pintado inicial (0 impacto en LCP/FCP) y renderizarlos en `#capa-pines` a resolución nativa 1:1 sincronizados con `edificio:vista-cambiada` (arrastre, pellizco y 3 vistas Radar/Atlas/Satélite), **apagados por defecto** y 100% separados de los 2.532 marcadores oficiales.
- [x] **7.4** Incorporar en el **Menú de Filtros** la sección dedicada **Comunidad (Aportes de Jugadores)** aparte de las categorías oficiales —apagada por defecto, con contador en vivo, interruptor de visibilidad, búsqueda integrada, botón **`+ Proponer punto`** y aviso honesto: *"Puntos creados por la comunidad · Su veracidad puede estar sin confirmar"*— auto-activándose si el usuario abre un enlace directo `#punto=com_...` y abriendo la **Tarjeta de Información** (autor `@Alias` + fotos).

## Fase 8: Creador de Puntos Bajo Demanda con Mira Central (+ Proponer Punto)
- [x] **8.1** Agregar el botón flotante discreto **`+ Proponer punto`** en el mapa (sin estorbar **Contador en Vivo**, controles ni `/admin`) y conectarlo junto al botón de la sección **Comunidad** para cargar bajo demanda (`import()`, **0 KB** inicial) `locales/07-puntos-comunidad/creador-puntos.js` y `creador-puntos.css`.
- [x] **8.2** Implementar el modo **mira central fija** (compatible con 1 dedo, pellizco de 2 dedos y ratón) calculando `(x, y)` desde `edificio:vista-cambiada` (sin modificar `edificio/visor-mapa.js`), con controles **"Colocar aquí"** y **"Cancelar"**.
- [x] **8.3** Construir el modal minimalista sin `alert()` nativos con selector de **Categoría** (las 76 existentes + **`Otro`**), galería plana de **Iconos SVG** (preseleccionado por categoría y editable libremente), **Título corto**, **Descripción**, **Región**, **Apodo opcional** y **Foto opcional** (vista previa `16:9` usando `compresor-imagen.js`: ≤ 960 px, ≤ 100 KB, WebP/JPG y EXIF limpio).
- [x] **8.4** Conectar el envío (subida opcional al bucket `fotos-puntos` + RPC `proponer_punto_comunidad`): los visitantes envían a revisión (`pendiente`) con aviso propio (*"¡Gracias! Recibimos tu punto, lo revisaremos para publicarlo en Comunidad"*) y el Admin autenticado en `/admin` publica punto y foto aprobados al instante.

## Fase 9: Verificación Social (❤️ Confirmar / ✕ No existe) en Tarjeta de Información
- [x] **9.1** Mostrar en la **Tarjeta de Información** de los puntos comunitarios (vía evento `tarjeta:abierta`) el aviso de veracidad, la insignia de estado (*"Sin confirmar"*, *"Confirmado por la comunidad"* con ≥ 5 `❤️` y mayoría positiva, *"En duda"* si `✕` supera a `❤️`, o *"Verificado por CANGEL"*) y los botones planos **`❤️ Confirmar (N)`** y **`✕ No existe (N)`** con borde degradado GTA 6.
- [x] **9.2** Conectar ambos botones al RPC `votar_punto_comunidad` con actualización instantánea de contadores, 1 voto único por sesión (permite cambiar entre `❤️` y `✕` o retirar voto, nunca inflar) y persistencia ligera del voto propio al reabrir la tarjeta.
- [x] **9.3** Al alcanzarse el margen negativo (`reportes_count - corazones_count >= 5`), retirar el marcador del mapa en vivo (estado `oculto_reportes`), cerrar su tarjeta con aviso limpio y enviarlo automáticamente a la cola de revisión en `/admin`.

## Fase 10: Moderación en `/admin`, Auditoría del Vigilante y Pruebas Reales
- [x] **10.1** Crear el submódulo aislado `locales/07-puntos-comunidad/comunidad-admin.js` (0 KB para visitantes, manteniendo `tarjeta-admin.js` debajo de 350 líneas) e integrar en `/admin` la pestaña **Puntos** junto a **Fotos**, mostrando pendientes + `oculto_reportes`, miniatura de la foto propuesta, contador total y botones de 1 toque: **"Ver en mapa"**, **"Aprobar"**, **"Verificar CANGEL"**, **"Reactivar"** y **"Rechazar"** (borrando la foto en Storage si se rechaza).
- [x] **10.2** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y cumplimiento del techo duro **≤ 350 líneas** en todos los archivos.
- [x] **10.3** 🛡️ **CONTROL DE CALIDAD (Prueba del Centro Comercial + Móvil/PC):** Probar en `http://localhost:5000` y `http://localhost:5000/admin` todo el flujo (proponer punto con mira central + foto opcional → aviso de revisión → aprobar en `/admin` → encender sección **Comunidad** → verificar punto y foto en la **Tarjeta de Información** → votar `❤️` y `✕` + probar auto-ocultado y reactivación → apagar `puntosComunidad: false` verificando el mapa al 100%).
- [x] **10.4** 🛡️ **CONTROL DE CALIDAD (Despliegue y PageSpeed):** Con orden expresa de Cristian, respaldar en GitHub (`git push`), validar en `https://www.cangel.games` (móvil real + PC) y confirmar **98–100** en Google PageSpeed Insights.

---

## Fase 11: Eliminación Directa Admin desde la Tarjeta de Información (Fotos y Puntos Publicados)
*Objetivo: Permitir que el Administrador autenticado en `/admin` elimine en 2 toques seguros (sin `confirm()` nativo) tanto una fotografía ya aprobada como un punto comunitario publicado directamente desde su **Tarjeta de Información**, limpiando automáticamente el archivo en Supabase Storage (`fotos-puntos`) sin dejar basura ni superar el techo de 350 líneas.*

- [x] **11.1** Actualizar `locales/03-tarjeta-info/supabase-fotos.sql` añadiendo la acción `'eliminar_aprobada'` en el RPC `public.admin_gestionar_foto` (valida `es_admin_cangel()`, desactiva la foto aprobada activa del marcador y devuelve `ruta_borrar` para limpiar Storage) y ejecutar el bloque SQL en **Supabase → SQL Editor (`Cangel Games`)**.
- [x] **11.2** Extraer los controles Admin inyectados en la **Tarjeta de Información** al submódulo aislado `locales/03-tarjeta-info/tarjeta-admin-acciones.js` (0 KB para visitantes, manteniendo `tarjeta-admin.js` holgado ≤ 350 líneas) con **Subir foto oficial (Admin)**, **Eliminar foto actual (Admin)** (visible solo si el punto tiene foto aprobada) y **Eliminar punto comunitario (Admin)** (visible solo en puntos `com_...`, conectado a `admin_gestionar_punto('rechazar')`).
- [x] **11.3** Implementar confirmación limpia de **doble toque** (1er clic: *"¿Confirmar borrado?"* durante 4 s; 2do clic: ejecuta borrado en BD + limpieza física del archivo en bucket `fotos-puntos`, refresca la **Tarjeta de Información** o retira el punto del mapa en vivo y muestra aviso propio sin `alert()`/`confirm()`).
- [x] **11.4** 🛡️ **CONTROL DE CALIDAD (Vigilante + Prueba Real en `/admin`):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y techo ≤ 350 líneas; validar en `http://localhost:5000/admin` la eliminación de una foto publicada y de un punto comunitario de prueba confirmando limpieza en vivo y en Storage.

---

## Fase 12: Blindaje Anti-Estiramiento del `<canvas>`, Centrado Inicial y Caché Fresca en Safari iOS (`edificio/visor-mapa.js`, `edificio/edificio.css` y `vercel.json`)
*Objetivo: Eliminar el estiramiento vertical del mapa base, el desfase respecto a los **Iconos del Mapa** y el centrado inicial corrido hacia arriba en iPhone Safari (cuando se abre o recarga la web con el teclado iOS abierto o cambia la barra flotante sin emitir `window.resize`), además de evitar que Safari retenga JS/CSS viejos durante 1 hora tras cada despliegue, manteniendo 60 FPS, 0 librerías y el techo duro ≤ 350 líneas.*

- [x] **12.1** Ajustar `#edificio-mapa` en `edificio/edificio.css` (≤ 160 líneas): reemplazar `width: 100vw;` por `width: 100%;` y añadir `height: 100dvh;` inmediatamente después de `height: 100vh;` (respaldo clásico + altura dinámica real adaptada a la barra flotante de Safari iOS sin micro-desbordes horizontales).
- [x] **12.2** Blindar `redimensionarCanvas()` y `dibujarTerreno()` en `edificio/visor-mapa.js` (≤ 350 líneas, usando **exactamente la misma fuente de medida** `elEscenario.getBoundingClientRect()` en ambos sitios para evitar discrepancias de subpíxeles que recreen el buffer GPU a 60 FPS):
  * Añadir guard `if (!rect.width || !rect.height) return;` en `redimensionarCanvas()` para impedir que el `<canvas>` se reduzca a `1×1` o guarde un `rectCache` vacío en segundo plano (`pageshow` / *bfcache*).
  * Antes de pintar en `dibujarTerreno()`, comprobar si `Math.round(rectActual.width * dpr)` / `Math.round(rectActual.height * dpr)` difiere de `elCanvas.width / height` (o de `rectCache`); cuando haya diferencia, invocar `redimensionarCanvas()` completo para actualizar **juntos** `elCanvas.width / height`, `dprCanvas` y `rectCache` (evitando estelas por `clearRect` incompleto y cortes de *Viewport Culling* en teselas HD e **Iconos del Mapa**).
- [x] **12.3** Registrar calibración automática ante cambios silenciosos de Safari iOS en `iniciarVisorMapa()` (`edificio/visor-mapa.js`):
  * Conectar `ResizeObserver` sobre `#escenario-mapa`, `window.visualViewport?.addEventListener('resize', actualizarViewport)` y `window.addEventListener('pageshow', actualizarViewport)`.
  * Medir siempre el tamaño real de `#escenario-mapa` (nunca `visualViewport.height`) para no deformar el `<canvas>` cuando el usuario abre el teclado dentro de **Menú de Filtros** o **Chat Radio Leonida**.
- [x] **12.4** Proteger el centrado inicial en arranque con teclado abierto sin romper la Fase 1.3 (`edificio/visor-mapa.js`):
  * Mantener una bandera ligera `enVistaInicial = true` que pasa a `false` en cuanto el usuario interactúa (arrastre, pellizco, zoom, doble clic, rueda) o se enfoca un enlace compartido (`#punto=` / `enfocarCoordenada`).
  * Si `actualizarViewport()` detecta un cambio de tamaño real mientras `enVistaInicial === true`, recalcular `centrarMapaInicial(false)` para centrar mapa e **Iconos del Mapa** en la pantalla completa; si el usuario ya interactuó, conservar intactos su zoom y posición actual.
- [x] **12.5** Actualizar la regla de caché en `vercel.json` para `/(edificio|locales|datos)/(.*)` cambiando `public, max-age=3600, stale-while-revalidate=86400` por `public, max-age=0, must-revalidate` (validación instantánea vía `ETag`/`304 Not Modified` para que Safari iOS tome al instante cualquier actualización de JS/CSS sin esperar 1 hora, conservando intacta la caché larga de `/recursos/mapa/` y `/recursos/iconos/`).
- [x] **12.6** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y techo duro **≤ 350 líneas** en `edificio/visor-mapa.js` y todos los archivos del proyecto.
- [x] **12.7** 🛡️ **CONTROL DE CALIDAD (Prueba Real iPhone Safari + PC):** Validado en `http://localhost:5000` (PC `1440×900` + móvil `390×420 → 390×844` + rotación + **Chat Radio Leonida**) y en iPhone Safari real tras despliegue:
  * Abrir y recargar `cangel.games` desde la barra URL con el teclado iOS abierto: mapa centrado y en proporción 1:1 exacta sin estirarse ni desfasarse al arrastrar junto a los **Iconos del Mapa**.
  * Abrir el teclado en **Menú de Filtros** y en **Chat Radio Leonida** tras mover/acercar el mapa: el zoom y la posición no se reinician ni se estira el `<canvas>`.
  * Rotar el teléfono y volver desde segundo plano (*bfcache*) confirmando proporción 1:1 y 60 FPS sin estelas ni errores en consola, y comprobar tras desplegar que los encabezados de `/(edificio|locales|datos)/(.*)` responden con `max-age=0, must-revalidate`.

---

## Fase 13: Escritura Multi-Línea Estilo WhatsApp y Blindaje Cero Auto-Zoom en Todos los Dispositivos (`locales/09-chat-vivo/` y `edificio/edificio.css`)
*Objetivo: Permitir que la caja de escritura de **Chat Radio Leonida** salte de línea y crezca automáticamente hasta 4–5 líneas sin esconder texto, eliminar definitivamente el zoom automático al escribir en cualquier dispositivo táctil (iPhone, iPad, tablets y Android) manteniendo **100/100 PageSpeed**, y ajustar el panel del chat encima del teclado móvil sin superar el techo duro de 350 líneas.*

- [x] **13.1** Cambiar el campo de mensaje en `locales/09-chat-vivo/chat-panel.js` (≤ 350 líneas) de `<input type="text">` a `<textarea rows="1" maxlength="240" data-ch-input>`:
  * Añadir auto-crecimiento en 3 líneas (`ajustarAltoInput()`: resetea a `'auto'` y ajusta a `Math.min(scrollHeight, 112)px`) ejecutado al evento `input` (incluyendo inserción desde emojis en `chat-emojis.js`) y reseteado a 1 línea al enviar.
  * Manejar la tecla `Enter`: en PC (`pointer: fine` / no táctil) `Enter` sin `Shift` envía el mensaje y `Shift + Enter` inserta salto de línea; en celular/tablet `Enter` salta de línea y se envía con el botón rosa de flecha (igual que WhatsApp).
- [x] **13.2** Adaptar la barra inferior multi-línea en `locales/09-chat-vivo/chat-vivo.css` (≤ 350 líneas):
  * Cambiar `.ch-barra-inf` a `align-items: flex-end;` para mantener emojis, cámara, pin y botón enviar alineados abajo cuando el texto crece.
  * Actualizar `.ch-input` con `border-radius: 18px; resize: none; overflow-y: auto; line-height: 1.35; max-height: 112px;` (cápsula limpia en 1 línea y crecimiento suave hasta 4–5 líneas visibles).
- [x] **13.3** Eliminar el zoom automático al enfocar cualquier campo de texto en todos los dispositivos táctiles (iPhone, iPad, tablets y Android, vertical y horizontal) sin usar `user-scalable=no` (protegiendo el **100/100 PageSpeed**):
  * En `locales/09-chat-vivo/chat-vivo.css`, fijar `font-size: 16px` en `.ch-input` y `.ch-apodo-input` para dispositivos táctiles.
  * En `edificio/edificio.css` (≤ 160 líneas), añadir un blindaje global `@media (hover: none), (pointer: coarse), (max-width: 1024px)` que fuerce `font-size: 16px !important;` en todos los `input` de texto/búsqueda/correo/clave, `textarea` y `select` (cubriendo **Chat Radio Leonida**, **Menú de Filtros**, **Tarjeta de Información**, **Puntos de la Comunidad** y futuros módulos).
- [x] **13.4** Acomodar el panel móvil de **Chat Radio Leonida** encima del teclado virtual en `locales/09-chat-vivo/chat-panel.js` y `locales/09-chat-vivo/chat-vivo.css`:
  * Sincronizar con `window.visualViewport` (`resize` / `scroll`) mientras el chat esté abierto en móvil, actualizando la altura/desplazamiento del panel (`--ch-vh` / `bottom`) y manteniendo visible el último mensaje al abrir el teclado, restaurando al cerrarlo.
- [x] **13.5** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y techo duro **≤ 350 líneas** en `chat-panel.js`, `chat-vivo.css` y `edificio.css`.

---

## Fase 14: Insignia de Mensajes Sin Leer (`1–9` Círculo → `10–99` / `99+` Cápsula) en Chat Radio Leonida
*Objetivo: Mostrar en la esquina superior izquierda de la píldora **Chat en Vivo** un globo rojo con número blanco indicando la cantidad de mensajes sin leer (incluyendo los acumulados de las últimas 24h en la primera visita, con tope `99+`), que se estire automáticamente de círculo a cápsula al pasar a 2+ dígitos y se borre al instante al abrir y cerrar **Chat Radio Leonida**, manteniendo **0 KB en el pintado inicial**, **0 SQL extra** y **techo duro ≤ 350 líneas**.*

- [x] **14.1** Añadir persistencia ligera de lectura (`gta6_cangel_chat_visto_en`) en `locales/09-chat-vivo/chat-api.js` (≤ 180 líneas): `leerVistoChat()` y `guardarVistoChat(iso)` (avanzando siempre de forma monotónica para no retroceder la marca de visto), y actualizarla desde `locales/09-chat-vivo/chat-panel.js` (≤ 350 líneas) al sincronizar, enviar mensaje y cerrar el chat.
- [x] **14.2** Implementar el verificador diferido de mensajes sin leer en `locales/09-chat-vivo/chat-vivo.js` (≤ 150 líneas):
  * Carga diferida tras el pintado inicial (`requestIdleCallback` / `1500 ms`) importando únicamente `chat-api.js` (sin cargar `chat-panel.js` hasta el 1er clic), reutilizando `obtener_mensajes_chat` cada **60 s** solo cuando el chat está cerrado y la pestaña visible.
  * En la primera visita (`visto_en` vacío), cuenta los mensajes acumulados de las últimas 24h (excluyendo los propios `es_mio`); emite `chat:sin-leer` con el total y actualiza también la píldora de respaldo si **Contador en Vivo** está apagado.
  * Al abrir o cerrar el chat, limpia inmediatamente el contador a `0` y guarda la última marca de servidor vista para que el globo rojo desaparezca y solo vuelva a aparecer con mensajes nuevos posteriores.
- [x] **14.3** Renderizar la insignia roja con número blanco en la esquina superior izquierda de `#badge-en-vivo` (`locales/08-en-vivo/en-vivo.js` ≤ 190 líneas y `en-vivo.css` ≤ 160 líneas) y en la píldora de respaldo (`locales/09-chat-vivo/chat-vivo.css` ≤ 350 líneas):
  * Cambiar `contain` de la píldora a `contain: layout style; overflow: visible;` para que el globo rojo flote limpio sobre la esquina (`top: -7px; left: -6px`) sin recortarse.
  * Estilo círculo → cápsula (`min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: #ef4444; color: #fff;`), mostrando `1–9` como círculo perfecto, `10–99` y `99+` como cápsula estirada, y oculto (`hidden`) cuando es `0`.
- [x] **14.4** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y techo duro **≤ 350 líneas** en todos los archivos del proyecto.

---

## Fase 15: Notificación Rápida de Mensajes Sin Leer (12 s + Conteo Incremental de ~90% Ahorro)
*Objetivo: Reducir el tiempo de aparición del globo rojo de **Chat Radio Leonida** (de ~30 s promedio a **~6 s promedio**, máx. 12 s) evitando re-descargar mensajes acumulados en cada ciclo mediante conteo incremental por cursor `ultimoServidor`, manteniendo **0 KB en el pintado inicial**, **0 SQL extra** y **\$0/mes** en Supabase.*

- [x] **15.1** Ajustar `INTERVALO_SIN_LEER_MS` en `locales/09-chat-vivo/chat-vivo.js` (≤ 170 líneas) de `60_000 ms` → **`12_000 ms`** (12 segundos) mientras el chat está cerrado y la pestaña visible (pausado al abrir el chat o al ocultar la pestaña).
- [x] **15.2** Convertir `comprobarSinLeer()` en **lectura incremental** dentro de `locales/09-chat-vivo/chat-vivo.js`:
  * **1er chequeo al arrancar (o tras cerrar el chat):** consulta con `desde = leerVistoChat()` para obtener el acumulado real de las últimas 24h (excluyendo `es_mio`) y guarda `cursorSinLeer = dato.servidor_ahora`.
  * **Chequeos siguientes cada 12 s:** consulta únicamente con `desde = cursorSinLeer` (~120 bytes cuando no hay novedades), suma los nuevos mensajes (`sinLeer + nuevos`, sin duplicar por `id` si hubiera solapamiento y restando los `eliminados` recientes) y avanza `cursorSinLeer = dato.servidor_ahora`.
  * Al abrir o cerrar **Chat Radio Leonida**, reinicia `sinLeer = 0` y limpia `cursorSinLeer` para que el siguiente ciclo tras cerrar parta limpio desde el nuevo `visto_en`.
- [x] **15.3** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y techo duro **≤ 350 líneas** en todos los archivos del proyecto.

---

## Fase 16: Burbujas con Nube Tintada y Borde de Color por Usuario en Chat Radio Leonida (`locales/09-chat-vivo/`)
*Objetivo: Aplicar a cada usuario de **Chat Radio Leonida** la misma estética de nube oscura tintada + borde fino de color que distingue a los mensajes oficiales, manteniendo los mensajes propios (derecha) en celeste fino y los de `CANGEL` en dorado exclusivo, respetando el techo duro ≤ 350 líneas.*

- [x] **16.1** En `locales/09-chat-vivo/chat-panel.js` (≤ 350 líneas), asignar la variable CSS `--ch-u` (color asignado desde `PALETA_APODOS`) al `<article class="ch-msg">` de cada usuario que no sea propio ni oficial, dejando limpio el `<span class="ch-autor">` sin `style` inline.
- [x] **16.2** En `locales/09-chat-vivo/chat-vivo.css` (≤ 350 líneas), pintar `.ch-burbuja` de otros usuarios con nube tintada oscura (`color-mix(in srgb, var(--ch-u) 10%, #141c29)`) y borde fino luminoso (`color-mix(in srgb, var(--ch-u) 44%, transparent)` con respaldo estándar), usar `var(--ch-u, var(--ch-apodo))` en `.ch-autor`, realzar el borde celeste fino de las burbujas propias a la derecha (`rgba(56, 189, 248, 0.44)`) y conservar intacto el dorado exclusivo de `.ch-oficial` (`CANGEL`).
- [x] **16.3** 🛡️ **CONTROL DE CALIDAD (Vigilante):** Ejecutar `node vigilante/auditor.js` confirmando **0 errores** (`Exit code: 0`) y techo duro **≤ 350 líneas** en todos los archivos del proyecto.