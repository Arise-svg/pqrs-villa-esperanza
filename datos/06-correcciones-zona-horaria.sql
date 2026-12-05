-- Caso 3: Oficina de PQRS - Alcaldia de Villa Esperanza
-- 06-correcciones-zona-horaria.sql
-- Consolidacion de las modificaciones verificadas individualmente el 04-12-2026.
-- Requisitos: esquema public y scripts 01-05 (05 es opcional para datos de prueba),
-- RLS de 01b-activar-rls.sql, PostgreSQL >= 15, roles Supabase existentes.
-- Ejecutar como postgres. No ejecuta INSERT, UPDATE, DELETE ni nextval directamente.
-- No refresca los datos ni modifica los registros o la secuencia existentes.
-- Los seis objetos exportados se revisaron; el trigger ya existe y no se recrea.
-- El cuerpo de las otras seis vistas no cambio; se ajustan solo sus permisos.
-- Las marcas timestamp without time zone se interpretan como UTC.
-- No incluye correos reales, secretos, ni configuracion de destinatarios de prueba.
-- Archivo consolidado: pendiente de prueba integral en una instalacion separada.

BEGIN;
SET LOCAL search_path TO public, pg_catalog;

-- 1. Funciones de radicacion y escritura (definiciones exportadas).

CREATE OR REPLACE FUNCTION public.siguiente_radicado()
 RETURNS text
 LANGUAGE sql
AS $function$

    SELECT
        'PQRS-' ||
        TO_CHAR(
            NOW() AT TIME ZONE 'America/Bogota',
            'YYYY'
        ) ||
        '-' ||
        LPAD(nextval('seq_radicado')::text, 4, '0');

$function$;

CREATE OR REPLACE FUNCTION public.fn_pqrs_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_plazo integer;
    v_fecha_colombia date;

BEGIN

    IF NEW.radicado IS NULL THEN
        NEW.radicado := siguiente_radicado();
    END IF;

    SELECT dias_plazo INTO v_plazo
    FROM tipos_pqrs
    WHERE tipo = NEW.tipo;

    IF v_plazo IS NULL THEN
        RAISE EXCEPTION 'Tipo de PQRS no valido: %', NEW.tipo;
    END IF;

    NEW.dias_plazo := COALESCE(NEW.dias_plazo, v_plazo);

    -- Convertir la fecha UTC a la fecha local de Colombia.
    v_fecha_colombia := (
        (NEW.fecha_radicacion AT TIME ZONE 'UTC')
        AT TIME ZONE 'America/Bogota'
    )::date;

    -- Calcular el vencimiento usando el calendario colombiano.
    IF NEW.fecha_limite IS NULL THEN

        NEW.fecha_limite := sumar_dias_habiles(
            v_fecha_colombia,
            NEW.dias_plazo
        );

        IF NEW.fecha_limite IS NULL THEN
            RAISE EXCEPTION
                'La fecha % esta fuera del calendario cargado',
                v_fecha_colombia;
        END IF;

    END IF;

    -- Anonimato: se borra cualquier dato identificable antes de guardar.
    IF NEW.anonima THEN
        NEW.ciudadano        := NULL;
        NEW.documento        := NULL;
        NEW.correo_ciudadano := NULL;
        NEW.telefono         := NULL;
    END IF;

    NEW.actualizado_en := NOW();

    RETURN NEW;

END;
$function$;

-- 2. Vistas con correcciones de fecha colombiana.

CREATE OR REPLACE VIEW public.v_pqrs_estado AS
SELECT p.radicado,
    p.fecha_radicacion,
    p.tipo,
    p.dependencia,
    d.nombre AS dependencia_nombre,
    p.asunto,
    p.canal,
    p.anonima,
    p.ciudadano,
    p.correo_ciudadano,
    p.prioridad,
    p.estado,
    p.dias_plazo,
    p.fecha_limite,
    p.fecha_respuesta,
    p.responsable,
    p.escalada,
    p.alerta_enviada,
    dias_habiles_entre((now() AT TIME ZONE 'America/Bogota'::text)::date, p.fecha_limite) AS dias_habiles_restantes,
    p.fecha_respuesta IS NULL AND p.fecha_limite < (now() AT TIME ZONE 'America/Bogota'::text)::date AS vencida,
        CASE
            WHEN p.fecha_respuesta IS NOT NULL THEN dias_habiles_entre(((p.fecha_radicacion AT TIME ZONE 'UTC'::text) AT TIME ZONE 'America/Bogota'::text)::date, p.fecha_respuesta)
            ELSE NULL::integer
        END AS dias_habiles_respuesta,
        CASE
            WHEN p.fecha_respuesta IS NOT NULL THEN p.fecha_respuesta <= p.fecha_limite
            ELSE NULL::boolean
        END AS respondida_a_tiempo
   FROM pqrs p
     JOIN dependencias d ON d.codigo = p.dependencia;

CREATE OR REPLACE VIEW public.vi_vencidas AS
SELECT radicado,
    tipo,
    dependencia,
    asunto,
    ((fecha_radicacion AT TIME ZONE 'UTC'::text) AT TIME ZONE 'America/Bogota'::text)::date AS radicada,
    fecha_limite,
    abs(dias_habiles_restantes) AS dias_habiles_de_mora
   FROM v_pqrs_estado
  WHERE vencida
  ORDER BY (abs(dias_habiles_restantes)) DESC;

-- 3. Estadisticas por periodo (definicion exportada).
CREATE OR REPLACE FUNCTION public.estadisticas_pqrs(p_desde date, p_hasta date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$

    WITH base AS (
        SELECT *
        FROM public.v_pqrs_estado
        WHERE (
            (fecha_radicacion AT TIME ZONE 'UTC')
            AT TIME ZONE 'America/Bogota'
        )::date BETWEEN p_desde AND p_hasta
    )

    SELECT jsonb_build_object(

        'periodo',
        jsonb_build_object(
            'desde', p_desde,
            'hasta', p_hasta
        ),

        'total',
        (SELECT count(*) FROM base),

        'abiertas',
        (SELECT count(*) FROM base
         WHERE estado <> 'respondida'),

        'vencidas',
        (SELECT count(*) FROM base
         WHERE vencida),

        'porcentaje_a_tiempo',
        (
            SELECT round(
                100.0 * count(*) FILTER (
                    WHERE respondida_a_tiempo
                )
                / NULLIF(
                    count(*) FILTER (
                        WHERE fecha_respuesta IS NOT NULL
                    ), 0
                ), 1
            )
            FROM base
        ),

        'promedio_dias_habiles',
        (
            SELECT round(avg(dias_habiles_respuesta), 1)
            FROM base
        ),

        'por_tipo',
        (
            SELECT jsonb_object_agg(tipo, n)
            FROM (
                SELECT tipo, count(*) AS n
                FROM base
                GROUP BY tipo
            ) AS t
        ),

        'por_dependencia',
        (
            SELECT jsonb_object_agg(dependencia, n)
            FROM (
                SELECT dependencia, count(*) AS n
                FROM base
                GROUP BY dependencia
            ) AS d
        )

    );

$function$;

-- 4. Valores predeterminados UTC y configuracion del trigger.
ALTER TABLE public.pqrs
    ALTER COLUMN fecha_radicacion SET DEFAULT (NOW() AT TIME ZONE 'UTC'),
    ALTER COLUMN actualizado_en SET DEFAULT (NOW() AT TIME ZONE 'UTC');

ALTER FUNCTION public.fn_pqrs_before_write() SET TimeZone TO 'UTC';

-- El trigger trg_pqrs_before_write del esquema 01 se conserva:
-- BEFORE INSERT OR UPDATE ON public.pqrs FOR EACH ROW
-- EXECUTE FUNCTION public.fn_pqrs_before_write().

-- 5. Proteccion de las ocho vistas. No se alteran sus columnas.

ALTER VIEW public.v_pqrs_estado SET (security_invoker = true);
ALTER VIEW public.v_pqrs_publica SET (security_invoker = true);
ALTER VIEW public.vi_cumplimiento SET (security_invoker = true);
ALTER VIEW public.vi_por_dependencia SET (security_invoker = true);
ALTER VIEW public.vi_por_tipo SET (security_invoker = true);
ALTER VIEW public.vi_por_vencer SET (security_invoker = true);
ALTER VIEW public.vi_tablero SET (security_invoker = true);
ALTER VIEW public.vi_vencidas SET (security_invoker = true);
REVOKE ALL PRIVILEGES ON TABLE
    public.v_pqrs_estado,
    public.v_pqrs_publica,
    public.vi_cumplimiento,
    public.vi_por_dependencia,
    public.vi_por_tipo,
    public.vi_por_vencer,
    public.vi_tablero,
    public.vi_vencidas
FROM PUBLIC, anon, authenticated;

-- 6. Restringir ejecucion directa de funciones internas auditadas.
REVOKE EXECUTE ON FUNCTION public.estadisticas_pqrs(date, date)
FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.fn_pqrs_before_write()
FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.siguiente_radicado()
FROM PUBLIC, anon, authenticated;

-- No se revocan los permisos directos de postgres y service_role.
-- No se cambian las politicas RLS ni se crean permisos nuevos.
COMMIT;
