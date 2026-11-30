-- ============================================================================
-- CHAT RADIO LEONIDA (FASE 2 + BUCKET FASE 5) — CANGEL GAMES (GTA 6)
-- Ejecutar completo en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Requisitos previos activos: public.es_admin_cangel()
-- Nota: 100% idempotente (puedes volver a ejecutarlo sin romper datos).
-- ============================================================================

-- 1) BUCKET STORAGE SEPARADO: chat-imagenes (WebP/JPEG <= 150 KB) + RLS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-imagenes',
  'chat-imagenes',
  true,
  153600,
  ARRAY['image/webp', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "chat_imagenes_lectura_publica" ON storage.objects;
CREATE POLICY "chat_imagenes_lectura_publica"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'chat-imagenes');

DROP POLICY IF EXISTS "chat_imagenes_subida_controlada" ON storage.objects;
CREATE POLICY "chat_imagenes_subida_controlada"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'chat-imagenes'
  AND name ~ '^chat/[a-zA-Z0-9_-]{1,40}/[0-9]{10,16}_[a-z0-9]{4,10}\.(webp|jpg|jpeg)$'
);

DROP POLICY IF EXISTS "chat_imagenes_admin_todo" ON storage.objects;
CREATE POLICY "chat_imagenes_admin_todo"
ON storage.objects FOR ALL
TO authenticated
USING (bucket_id = 'chat-imagenes' AND public.es_admin_cangel())
WITH CHECK (bucket_id = 'chat-imagenes' AND public.es_admin_cangel());

-- 2) TABLA PRINCIPAL: public.chat_mensajes (Chasis + anclajes NULL sin deuda)
CREATE TABLE IF NOT EXISTS public.chat_mensajes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sala text NOT NULL DEFAULT 'general' CHECK (sala ~ '^[a-z0-9_-]{1,40}$'),
  autor_alias text NOT NULL DEFAULT 'Anónimo' CHECK (char_length(autor_alias) BETWEEN 1 AND 24),
  mensaje text NOT NULL DEFAULT '' CHECK (char_length(mensaje) <= 240),
  es_oficial boolean NOT NULL DEFAULT false,
  fijado boolean NOT NULL DEFAULT false,
  eliminado boolean NOT NULL DEFAULT false,
  eliminado_en timestamptz NULL,
  sesion_hash text NOT NULL CHECK (char_length(sesion_hash) BETWEEN 8 AND 80),
  user_id uuid NULL,
  url_imagen text NULL CHECK (
    url_imagen IS NULL
    OR url_imagen LIKE 'https://ktnrjoewhhfjbmqyxfij.supabase.co/storage/v1/object/public/chat-imagenes/%'
  ),
  ruta_storage text NULL CHECK (
    ruta_storage IS NULL
    OR char_length(ruta_storage) BETWEEN 5 AND 160
  ),
  punto_id text NULL CHECK (
    punto_id IS NULL
    OR punto_id ~ '^[a-zA-Z0-9_-]{1,100}$'
  ),
  punto_titulo text NULL CHECK (
    punto_titulo IS NULL
    OR char_length(punto_titulo) BETWEEN 1 AND 100
  ),
  reply_to uuid NULL REFERENCES public.chat_mensajes(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_chat_contenido CHECK (
    char_length(trim(mensaje)) >= 1
    OR url_imagen IS NOT NULL
    OR punto_id IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_chat_mensajes_sala_fecha
  ON public.chat_mensajes (sala, creado_en DESC)
  WHERE eliminado = false;

CREATE INDEX IF NOT EXISTS idx_chat_mensajes_eliminados
  ON public.chat_mensajes (sala, eliminado_en DESC)
  WHERE eliminado = true;

CREATE INDEX IF NOT EXISTS idx_chat_mensajes_sesion_fecha
  ON public.chat_mensajes (sesion_hash, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_chat_mensajes_user
  ON public.chat_mensajes (user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_chat_mensajes_un_fijado
  ON public.chat_mensajes (sala)
  WHERE fijado = true AND eliminado = false;

ALTER TABLE public.chat_mensajes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chat_mensajes FROM anon, authenticated;

-- 3) TABLA ANTI-ABUSO: public.chat_silenciados
CREATE TABLE IF NOT EXISTS public.chat_silenciados (
  sesion_hash text PRIMARY KEY CHECK (char_length(sesion_hash) BETWEEN 8 AND 80),
  hasta timestamptz NOT NULL,
  motivo text NOT NULL DEFAULT 'Moderación Admin' CHECK (char_length(motivo) <= 120),
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_silenciados_hasta
  ON public.chat_silenciados (hasta);

ALTER TABLE public.chat_silenciados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chat_silenciados FROM anon, authenticated;

-- 4) RPC 1: obtener_mensajes_chat(p_sala, p_desde, p_sesion_hash)
-- Devuelve fijado persistente + últimos 100 mensajes 24h (incremental con es_mio) + eliminados.
CREATE OR REPLACE FUNCTION public.obtener_mensajes_chat(
  p_sala text DEFAULT 'general',
  p_desde timestamptz DEFAULT NULL,
  p_sesion_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sala text := lower(trim(coalesce(p_sala, 'general')));
  v_sesion text := trim(coalesce(p_sesion_hash, ''));
  v_ahora timestamptz := now();
  v_fijado jsonb := NULL;
  v_mensajes jsonb := '[]'::jsonb;
  v_eliminados jsonb := '[]'::jsonb;
BEGIN
  IF v_sala !~ '^[a-z0-9_-]{1,40}$' THEN v_sala := 'general'; END IF;
  IF char_length(v_sesion) < 8 OR char_length(v_sesion) > 80 THEN v_sesion := ''; END IF;

  SELECT jsonb_build_object(
    'id', m.id,
    'autor_alias', m.autor_alias,
    'mensaje', m.mensaje,
    'es_oficial', m.es_oficial,
    'fijado', m.fijado,
    'es_mio', (v_sesion <> '' AND m.sesion_hash = v_sesion),
    'url_imagen', m.url_imagen,
    'punto_id', m.punto_id,
    'punto_titulo', m.punto_titulo,
    'reply_to', m.reply_to,
    'creado_en', m.creado_en
  )
    INTO v_fijado
    FROM public.chat_mensajes m
   WHERE m.sala = v_sala
     AND m.fijado = true
     AND m.eliminado = false
   LIMIT 1;

  IF p_desde IS NULL THEN
    SELECT coalesce(jsonb_agg(sub.obj ORDER BY sub.creado_en ASC), '[]'::jsonb)
      INTO v_mensajes
      FROM (
        SELECT
          m.creado_en,
          jsonb_build_object(
            'id', m.id,
            'autor_alias', m.autor_alias,
            'mensaje', m.mensaje,
            'es_oficial', m.es_oficial,
            'fijado', m.fijado,
            'es_mio', (v_sesion <> '' AND m.sesion_hash = v_sesion),
            'url_imagen', m.url_imagen,
            'punto_id', m.punto_id,
            'punto_titulo', m.punto_titulo,
            'reply_to', m.reply_to,
            'creado_en', m.creado_en
          ) AS obj
          FROM public.chat_mensajes m
         WHERE m.sala = v_sala
           AND m.eliminado = false
           AND m.creado_en > v_ahora - interval '24 hours'
         ORDER BY m.creado_en DESC
         LIMIT 100
      ) sub;
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'autor_alias', m.autor_alias,
      'mensaje', m.mensaje,
      'es_oficial', m.es_oficial,
      'fijado', m.fijado,
      'es_mio', (v_sesion <> '' AND m.sesion_hash = v_sesion),
      'url_imagen', m.url_imagen,
      'punto_id', m.punto_id,
      'punto_titulo', m.punto_titulo,
      'reply_to', m.reply_to,
      'creado_en', m.creado_en
    ) ORDER BY m.creado_en ASC), '[]'::jsonb)
      INTO v_mensajes
      FROM (
        SELECT *
          FROM public.chat_mensajes
         WHERE sala = v_sala
           AND eliminado = false
           AND creado_en > GREATEST(p_desde, v_ahora - interval '24 hours')
         ORDER BY creado_en ASC
         LIMIT 100
      ) m;

    SELECT coalesce(jsonb_agg(m.id), '[]'::jsonb)
      INTO v_eliminados
      FROM public.chat_mensajes m
     WHERE m.sala = v_sala
       AND m.eliminado = true
       AND m.eliminado_en > p_desde;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'sala', v_sala,
    'servidor_ahora', v_ahora,
    'fijado', v_fijado,
    'mensajes', v_mensajes,
    'eliminados', v_eliminados
  );
END;
$$;

-- 5) RPC 2: enviar_mensaje_chat(...)
-- Escudo anti-spam $0: 6s cooldown, 240 chars, 80 msgs/24h, anti-duplicado <30s,
-- bloqueo enlaces externos (solo cangel.games / cangelgames.store), 3 fotos/24h + 30s.
-- Admin autenticado (es_admin_cangel()) lleva sello CANGEL y queda exento de topes.
CREATE OR REPLACE FUNCTION public.enviar_mensaje_chat(
  p_mensaje text DEFAULT '',
  p_autor_alias text DEFAULT 'Anónimo',
  p_sesion_hash text DEFAULT '',
  p_sala text DEFAULT 'general',
  p_url_imagen text DEFAULT NULL,
  p_ruta_storage text DEFAULT NULL,
  p_punto_id text DEFAULT NULL,
  p_punto_titulo text DEFAULT NULL,
  p_reply_to uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base constant text := 'https://ktnrjoewhhfjbmqyxfij.supabase.co/storage/v1/object/public/chat-imagenes/';
  v_es_admin boolean := public.es_admin_cangel();
  v_sala text := lower(trim(coalesce(p_sala, 'general')));
  v_mensaje text := left(trim(regexp_replace(coalesce(p_mensaje, ''), '[[:cntrl:]]+', ' ', 'g')), 240);
  v_alias text := left(trim(regexp_replace(coalesce(p_autor_alias, ''), '[[:cntrl:]]+', '', 'g')), 24);
  v_sesion text := trim(coalesce(p_sesion_hash, ''));
  v_url text := nullif(trim(coalesce(p_url_imagen, '')), '');
  v_ruta text := nullif(trim(coalesce(p_ruta_storage, '')), '');
  v_punto_id text := nullif(trim(coalesce(p_punto_id, '')), '');
  v_punto_titulo text := nullif(left(trim(regexp_replace(coalesce(p_punto_titulo, ''), '[[:cntrl:]]+', ' ', 'g')), 100), '');
  v_user_id uuid := NULL;
  v_match record;
  v_host text;
  v_sil_hasta timestamptz;
  v_ultimo record;
  v_total_24h integer;
  v_fotos_24h integer;
  v_ultima_foto timestamptz;
  v_nuevo public.chat_mensajes%ROWTYPE;
BEGIN
  IF v_sala !~ '^[a-z0-9_-]{1,40}$' THEN v_sala := 'general'; END IF;

  IF v_es_admin THEN
    v_user_id := auth.uid();
    IF v_alias = '' THEN v_alias := 'CANGEL'; END IF;
    IF char_length(v_sesion) < 8 OR char_length(v_sesion) > 80 THEN v_sesion := 'admin_oficial'; END IF;
  ELSE
    IF v_alias = '' OR lower(v_alias) IN ('cangel', 'cangel games', 'admin', 'administrador') THEN
      v_alias := 'Anónimo';
    END IF;
    IF char_length(v_sesion) < 8 OR char_length(v_sesion) > 80 THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'SESION_INVALIDA', 'mensaje', 'Sesión no válida.');
    END IF;
  END IF;

  IF (v_url IS NULL) <> (v_ruta IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'RUTA_INVALIDA', 'mensaje', 'Datos de imagen incompletos.');
  END IF;
  IF v_ruta IS NOT NULL THEN
    IF v_ruta !~ '^chat/[a-zA-Z0-9_-]{1,40}/[0-9]{10,16}_[a-z0-9]{4,10}\.(webp|jpg|jpeg)$'
       OR v_url <> (v_base || v_ruta) THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'RUTA_INVALIDA', 'mensaje', 'Ruta de imagen no permitida.');
    END IF;
  END IF;

  IF v_punto_id IS NOT NULL THEN
    IF v_punto_id !~ '^[a-zA-Z0-9_-]{1,100}$' THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'PUNTO_INVALIDO', 'mensaje', 'Marcador no válido.');
    END IF;
    IF v_punto_titulo IS NULL THEN v_punto_titulo := 'Punto en Leonida'; END IF;
  ELSE
    v_punto_titulo := NULL;
  END IF;

  IF v_mensaje = '' AND v_url IS NULL AND v_punto_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'MENSAJE_VACIO', 'mensaje', 'Escribe un mensaje antes de enviar.');
  END IF;

  IF NOT v_es_admin THEN
    -- Bloqueo de enlaces externos (solo permite cangel.games y cangelgames.store)
    IF v_mensaje <> '' THEN
      FOR v_match IN
        SELECT m[1] AS tok
          FROM regexp_matches(
            v_mensaje,
            '(https?://[^\s]+|www\.[^\s]+|([a-z0-9][a-z0-9-]*\.)+(com|net|org|io|gg|me|tv|co|es|ly|be|xyz|info|biz|app|dev|site|online|store|games|link|live|club|shop|vip|pro|cc|ru|br|mx|ar|cl|pe)(?![a-z0-9-])(/[^\s]*)?)',
            'gi'
          ) AS m
      LOOP
        v_host := lower(regexp_replace(v_match.tok, '^https?://', '', 'i'));
        v_host := regexp_replace(v_host, '^www\.', '', 'i');
        v_host := split_part(regexp_replace(v_host, '[/?#:)\].,;!*]+.*$', ''), '/', 1);
        IF v_host NOT IN ('cangel.games', 'cangelgames.store') THEN
          RETURN jsonb_build_object(
            'ok', false,
            'codigo', 'ENLACE_BLOQUEADO',
            'mensaje', 'Solo se permiten enlaces de cangel.games y cangelgames.store.'
          );
        END IF;
      END LOOP;
    END IF;

    -- Verificar silencio activo
    SELECT hasta INTO v_sil_hasta
      FROM public.chat_silenciados
     WHERE sesion_hash = v_sesion AND hasta > now();
    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', false,
        'codigo', 'SILENCIADO',
        'mensaje', 'Tu chat está silenciado temporalmente por moderación.'
      );
    END IF;

    -- Cooldown 6 s y anti-duplicado < 30 s
    SELECT creado_en, mensaje INTO v_ultimo
      FROM public.chat_mensajes
     WHERE sesion_hash = v_sesion
     ORDER BY creado_en DESC
     LIMIT 1;
    IF FOUND THEN
      IF v_ultimo.creado_en > now() - interval '6 seconds' THEN
        RETURN jsonb_build_object(
          'ok', false,
          'codigo', 'COOLDOWN',
          'mensaje', 'Espera unos segundos antes de enviar otro mensaje.'
        );
      END IF;
      IF v_mensaje <> '' AND lower(v_ultimo.mensaje) = lower(v_mensaje)
         AND v_ultimo.creado_en > now() - interval '30 seconds' THEN
        RETURN jsonb_build_object(
          'ok', false,
          'codigo', 'DUPLICADO',
          'mensaje', 'Ya enviaste ese mismo mensaje hace un momento.'
        );
      END IF;
    END IF;

    -- Tope 80 mensajes / 24h
    SELECT count(*) INTO v_total_24h
      FROM public.chat_mensajes
     WHERE sesion_hash = v_sesion
       AND creado_en > now() - interval '24 hours';
    IF v_total_24h >= 80 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'codigo', 'LIMITE_DIARIO',
        'mensaje', 'Alcanzaste el límite de 80 mensajes en 24 horas.'
      );
    END IF;

    -- Escudo fotos (Fase 5): 30 s cooldown + máx. 3 fotos / 24h
    IF v_url IS NOT NULL THEN
      SELECT max(creado_en), count(*) INTO v_ultima_foto, v_fotos_24h
        FROM public.chat_mensajes
       WHERE sesion_hash = v_sesion
         AND url_imagen IS NOT NULL
         AND creado_en > now() - interval '24 hours';
      IF v_ultima_foto IS NOT NULL AND v_ultima_foto > now() - interval '30 seconds' THEN
        RETURN jsonb_build_object(
          'ok', false,
          'codigo', 'COOLDOWN_FOTO',
          'mensaje', 'Espera 30 segundos antes de enviar otra foto.'
        );
      END IF;
      IF v_fotos_24h >= 3 THEN
        RETURN jsonb_build_object(
          'ok', false,
          'codigo', 'LIMITE_FOTOS',
          'mensaje', 'Alcanzaste el límite de 3 fotos cada 24 horas.'
        );
      END IF;
    END IF;
  END IF;

  INSERT INTO public.chat_mensajes (
    sala, autor_alias, mensaje, es_oficial, sesion_hash, user_id,
    url_imagen, ruta_storage, punto_id, punto_titulo, reply_to
  ) VALUES (
    v_sala, v_alias, v_mensaje, v_es_admin, v_sesion, v_user_id,
    v_url, v_ruta, v_punto_id, v_punto_titulo, p_reply_to
  )
  RETURNING * INTO v_nuevo;

  RETURN jsonb_build_object(
    'ok', true,
    'mensaje', jsonb_build_object(
      'id', v_nuevo.id,
      'autor_alias', v_nuevo.autor_alias,
      'mensaje', v_nuevo.mensaje,
      'es_oficial', v_nuevo.es_oficial,
      'fijado', v_nuevo.fijado,
      'es_mio', true,
      'url_imagen', v_nuevo.url_imagen,
      'punto_id', v_nuevo.punto_id,
      'punto_titulo', v_nuevo.punto_titulo,
      'reply_to', v_nuevo.reply_to,
      'creado_en', v_nuevo.creado_en
    )
  );
END;
$$;

-- 6) RPC 3: admin_gestionar_chat(p_accion, p_mensaje_id, p_duracion_horas)
-- Exclusivo Admin (/admin): borrar, fijar, desfijar y silenciar (24h).
CREATE OR REPLACE FUNCTION public.admin_gestionar_chat(
  p_accion text,
  p_mensaje_id uuid,
  p_duracion_horas integer DEFAULT 24
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_accion text := lower(trim(coalesce(p_accion, '')));
  v_horas integer := LEAST(168, GREATEST(1, coalesce(p_duracion_horas, 24)));
  v_msg record;
  v_hasta timestamptz;
BEGIN
  IF NOT public.es_admin_cangel() THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'NO_AUTORIZADO', 'mensaje', 'Acceso restringido al administrador.');
  END IF;

  IF p_mensaje_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ID_INVALIDO', 'mensaje', 'Mensaje no especificado.');
  END IF;

  IF v_accion = 'borrar' THEN
    UPDATE public.chat_mensajes
       SET eliminado = true, fijado = false, eliminado_en = now()
     WHERE id = p_mensaje_id AND eliminado = false
    RETURNING id, ruta_storage INTO v_msg;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'NO_ENCONTRADO', 'mensaje', 'Mensaje no encontrado.');
    END IF;
    RETURN jsonb_build_object('ok', true, 'accion', 'borrar', 'id', v_msg.id, 'ruta_borrar', v_msg.ruta_storage);

  ELSIF v_accion = 'fijar' THEN
    SELECT id, sala INTO v_msg
      FROM public.chat_mensajes
     WHERE id = p_mensaje_id AND eliminado = false
     FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'NO_ENCONTRADO', 'mensaje', 'Mensaje no encontrado.');
    END IF;

    UPDATE public.chat_mensajes
       SET fijado = false
     WHERE sala = v_msg.sala AND fijado = true AND id <> v_msg.id;

    UPDATE public.chat_mensajes
       SET fijado = true
     WHERE id = v_msg.id;

    RETURN jsonb_build_object('ok', true, 'accion', 'fijar', 'id', v_msg.id);

  ELSIF v_accion = 'desfijar' THEN
    UPDATE public.chat_mensajes
       SET fijado = false
     WHERE id = p_mensaje_id AND fijado = true
    RETURNING id INTO v_msg;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'NO_ENCONTRADO', 'mensaje', 'No hay mensaje fijado con ese ID.');
    END IF;
    RETURN jsonb_build_object('ok', true, 'accion', 'desfijar', 'id', v_msg.id);

  ELSIF v_accion = 'silenciar' THEN
    SELECT id, sesion_hash, es_oficial INTO v_msg
      FROM public.chat_mensajes
     WHERE id = p_mensaje_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'NO_ENCONTRADO', 'mensaje', 'Mensaje no encontrado.');
    END IF;
    IF v_msg.es_oficial THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'PROTEGIDO', 'mensaje', 'No se puede silenciar un mensaje oficial.');
    END IF;

    v_hasta := now() + make_interval(hours => v_horas);
    INSERT INTO public.chat_silenciados (sesion_hash, hasta)
    VALUES (v_msg.sesion_hash, v_hasta)
    ON CONFLICT (sesion_hash) DO UPDATE
      SET hasta = GREATEST(public.chat_silenciados.hasta, EXCLUDED.hasta),
          creado_en = now();

    RETURN jsonb_build_object('ok', true, 'accion', 'silenciar', 'id', v_msg.id, 'hasta', v_hasta);
  END IF;

  RETURN jsonb_build_object('ok', false, 'codigo', 'ACCION_INVALIDA', 'mensaje', 'Acción no reconocida.');
END;
$$;

-- 7) PERMISOS ESTRICTOS SOBRE LOS 3 RPCs
REVOKE ALL ON FUNCTION public.obtener_mensajes_chat(text, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_mensajes_chat(text, timestamptz, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.enviar_mensaje_chat(
  text, text, text, text, text, text, text, text, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enviar_mensaje_chat(
  text, text, text, text, text, text, text, text, uuid
) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_gestionar_chat(text, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_gestionar_chat(text, uuid, integer) TO authenticated;
