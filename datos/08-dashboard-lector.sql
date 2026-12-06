-- PQRS Villa Esperanza | Migracion 08 revisada v2
-- Corrige SQLSTATE 42809: separar seleccion de objetos y comprobacion ACL.
-- Ejecutar una sola vez, completa, en Supabase SQL Editor como postgres.
-- Crea el rol NOLOGIN y la funcion; no asigna contrasena ni activa acceso.
-- No modifica tablas, vistas, politicas RLS, funciones existentes ni datos.
-- Si una comprobacion falla, la transaccion no se confirma.
-- El propietario postgres conserva sus privilegios; SECURITY DEFINER expone
-- una salida fija de indicadores, no SQL arbitrario.
-- Revision estatica; pendiente de ejecutar y verificar en Supabase real.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog, public, pg_temp;

DO $$
DECLARE
    v_propietario text;
    v_vistas      integer;
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION 'Ejecutar como postgres';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dashboard_lector') THEN
        RAISE EXCEPTION 'El rol dashboard_lector ya existe; no se reutiliza';
    END IF;
    IF to_regprocedure('public.fn_dashboard_pqrs()') IS NOT NULL THEN
        RAISE EXCEPTION 'La funcion ya existe; no se sobrescribe';
    END IF;
    SELECT tableowner INTO v_propietario
      FROM pg_tables
     WHERE schemaname = 'public' AND tablename = 'pqrs';

    IF v_propietario IS NULL THEN
        RAISE EXCEPTION 'No existe public.pqrs';
    END IF;

    -- La funcion queda como propiedad de quien ejecuta la migracion. Debe
    -- ser el propietario de las tablas para leerlas sin depender de RLS.
    IF v_propietario <> current_user THEN
        RAISE EXCEPTION 'Ejecutar como el propietario de public.pqrs (%), no como %',
            v_propietario, current_user;
    END IF;

    IF EXISTS (
        SELECT 1
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relname IN ('pqrs', 'dependencias', 'calendario', 'festivos')
           AND c.relforcerowsecurity
    ) THEN
        RAISE EXCEPTION 'Hay tablas con FORCE ROW LEVEL SECURITY: la funcion no veria filas';
    END IF;

    SELECT count(*) INTO v_vistas
      FROM pg_views
     WHERE schemaname = 'public'
       AND viewname IN ('vi_tablero', 'vi_cumplimiento', 'vi_por_tipo',
                        'vi_por_dependencia', 'vi_vencidas');
    IF v_vistas <> 5 THEN
        RAISE EXCEPTION 'Faltan vistas de indicadores: se encontraron % de 5', v_vistas;
    END IF;

    IF NOT (has_table_privilege('public.vi_tablero', 'SELECT')
        AND has_table_privilege('public.vi_cumplimiento', 'SELECT')
        AND has_table_privilege('public.vi_por_tipo', 'SELECT')
        AND has_table_privilege('public.vi_por_dependencia', 'SELECT')
        AND has_table_privilege('public.vi_vencidas', 'SELECT')) THEN
        RAISE EXCEPTION 'El rol % no puede leer las cinco vistas', current_user;
    END IF;
END
$$;

CREATE FUNCTION public.fn_dashboard_pqrs()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET "TimeZone" = 'UTC'
AS $$
    SELECT jsonb_build_object(
        'version_esquema', '1.0',
        'generado_en', now(),
        'tablero', (
            SELECT to_jsonb(t)
              FROM (SELECT total_pqrs, abiertas, vencidas, por_vencer_3_dias,
                           porcentaje_a_tiempo, promedio_dias_habiles,
                           anonimas, escaladas
                      FROM public.vi_tablero) t
        ),
        'cumplimiento', (
            SELECT to_jsonb(c)
              FROM (SELECT respondidas, a_tiempo, fuera_de_plazo, porcentaje_a_tiempo
                      FROM public.vi_cumplimiento) c
        ),
        'por_tipo', COALESCE((
            SELECT jsonb_agg(to_jsonb(x) ORDER BY x.total DESC, x.tipo)
              FROM (SELECT tipo, total, respondidas, vencidas, promedio_dias_habiles
                      FROM public.vi_por_tipo) x
        ), '[]'::jsonb),
        'por_dependencia', COALESCE((
            SELECT jsonb_agg(to_jsonb(x) ORDER BY x.total DESC, x.dependencia)
              FROM (SELECT dependencia, total, abiertas, vencidas, por_vencer,
                           porcentaje_a_tiempo, promedio_dias_habiles
                      FROM public.vi_por_dependencia) x
        ), '[]'::jsonb),
        'vencidas', COALESCE((
            SELECT jsonb_agg(to_jsonb(x)
                             ORDER BY x.dias_habiles_de_mora DESC NULLS LAST, x.radicado)
              FROM (SELECT radicado, dependencia, tipo,
                           to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite,
                           dias_habiles_de_mora
                      FROM public.vi_vencidas) x
        ), '[]'::jsonb)
    );
$$;

COMMENT ON FUNCTION public.fn_dashboard_pqrs() IS
    'Indicadores PQRS de solo lectura, salida limitada. Migracion 08.';

CREATE ROLE dashboard_lector
    NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
    NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3;

ALTER ROLE dashboard_lector SET default_transaction_read_only = on;
ALTER ROLE dashboard_lector SET statement_timeout = '10s';
ALTER ROLE dashboard_lector SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE dashboard_lector SET search_path = pg_catalog, public;
COMMENT ON ROLE dashboard_lector IS
    'Rol de indicadores PQRS, pendiente de activacion y prueba de conexion.';

-- Retirar permisos por defecto de la funcion NUEVA exclusivamente.
REVOKE ALL ON FUNCTION public.fn_dashboard_pqrs() FROM PUBLIC;
DO $$
DECLARE v_rol text;
BEGIN
    FOREACH v_rol IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_rol) THEN
            EXECUTE format('REVOKE ALL ON FUNCTION public.fn_dashboard_pqrs() FROM %I', v_rol);
        END IF;
    END LOOP;
END $$;
GRANT USAGE ON SCHEMA public TO dashboard_lector;
GRANT EXECUTE ON FUNCTION public.fn_dashboard_pqrs() TO dashboard_lector;

-- Comprobaciones efectivas antes de COMMIT: abortar ante permisos inesperados.
DO $$
DECLARE
    v_role oid := 'dashboard_lector'::regrole;
    v_func oid := 'public.fn_dashboard_pqrs()'::regprocedure;
    v_obj text;
    v_rel record;
    v_datos jsonb;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE oid = v_role AND
        (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR
         rolreplication OR rolinherit OR rolcanlogin OR rolconnlimit <> 3))
       OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = v_role) THEN
        RAISE EXCEPTION 'Atributos o membresias inesperadas del rol';
    END IF;

    SELECT n.nspname INTO v_obj FROM pg_namespace n
    WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
      AND has_schema_privilege(v_role, n.oid, 'CREATE') LIMIT 1;
    IF FOUND THEN RAISE EXCEPTION 'CREATE inesperado en esquema %', v_obj; END IF;
    IF has_database_privilege(v_role, current_database(), 'CREATE') THEN
        RAISE EXCEPTION 'CREATE inesperado en la base de datos';
    END IF;
    IF NOT has_database_privilege(v_role, current_database(), 'CONNECT') THEN
        RAISE EXCEPTION 'Falta CONNECT a la base de datos';
    END IF;

    -- Separar la seleccion de objetos de las llamadas de privilegios.
    -- El optimizador puede reordenar condiciones AND en un WHERE.
    FOR v_rel IN
        SELECT c.oid AS objeto_oid, c.relname AS nombre
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','f')
    LOOP
        IF has_table_privilege(v_role, v_rel.objeto_oid,
               'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
           OR has_any_column_privilege(v_role, v_rel.objeto_oid,
               'SELECT, INSERT, UPDATE, REFERENCES') THEN
            RAISE EXCEPTION 'Privilegio directo inesperado sobre public.%', v_rel.nombre;
        END IF;
    END LOOP;

    FOR v_rel IN
        SELECT c.oid AS objeto_oid, c.relname AS nombre
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'S'
    LOOP
        IF has_sequence_privilege(v_role, v_rel.objeto_oid, 'USAGE, SELECT, UPDATE') THEN
            RAISE EXCEPTION 'Privilegio inesperado sobre secuencia public.%', v_rel.nombre;
        END IF;
    END LOOP;

    -- Las tres funciones invoker ya auditadas conservan sus permisos PUBLIC.
    SELECT p.oid::regprocedure::text INTO v_obj FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.oid <> v_func
      AND NOT (NOT p.prosecdef AND p.oid IN (
        'public.dias_habiles_entre(date,date)'::regprocedure,
        'public.sumar_dias_habiles(date,integer)'::regprocedure,
        'public.fn_respuesta_cierra_pqrs()'::regprocedure))
      AND has_function_privilege(v_role, p.oid, 'EXECUTE') LIMIT 1;
    IF FOUND THEN RAISE EXCEPTION 'Funcion public inesperadamente ejecutable: %', v_obj; END IF;

    SELECT format('%I.%I', n.nspname, p.proname) INTO v_obj
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
      AND p.prosecdef AND p.oid <> v_func
      AND has_schema_privilege(v_role, n.oid, 'USAGE')
      AND has_function_privilege(v_role, p.oid, 'EXECUTE') LIMIT 1;
    IF FOUND THEN RAISE EXCEPTION 'SECURITY DEFINER adicional accesible: %', v_obj; END IF;

    IF NOT has_function_privilege(v_role, v_func, 'EXECUTE')
       OR NOT has_schema_privilege(v_role, 'public', 'USAGE') THEN
        RAISE EXCEPTION 'Faltan permisos para la funcion del dashboard';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_proc p
        CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
        WHERE p.oid = v_func AND a.grantee NOT IN (p.proowner, v_role)) THEN
        RAISE EXCEPTION 'ACL inesperada de la nueva funcion';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles r
        WHERE r.rolname IN ('anon','authenticated','service_role')
          AND has_function_privilege(r.oid, v_func, 'EXECUTE')) THEN
        RAISE EXCEPTION 'Un rol API conserva EXECUTE sobre la nueva funcion';
    END IF;

    -- Prueba de lectura con el propietario, no prueba de login del nuevo rol.
    v_datos := public.fn_dashboard_pqrs();
    IF v_datos IS NULL OR v_datos->>'version_esquema' IS DISTINCT FROM '1.0'
       OR jsonb_typeof(v_datos->'tablero') IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_datos->'cumplimiento') IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_datos->'por_tipo') IS DISTINCT FROM 'array'
       OR jsonb_typeof(v_datos->'por_dependencia') IS DISTINCT FROM 'array'
       OR jsonb_typeof(v_datos->'vencidas') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Contrato JSON inesperado';
    END IF;
END $$;

COMMIT;

-- Confirmacion: el rol debe permanecer NOLOGIN. No muestra secretos.
SELECT r.rolname, r.rolcanlogin, r.rolsuper, r.rolbypassrls,
       r.rolconnlimit, r.rolconfig,
       has_function_privilege(r.oid, 'public.fn_dashboard_pqrs()'::regprocedure, 'EXECUTE') AS ejecuta_dashboard,
       (SELECT count(*) FROM public.pqrs) AS pqrs,
       (SELECT count(*) FROM public.respuestas) AS respuestas,
       (SELECT count(*) FROM public.eventos) AS eventos,
       (SELECT count(*) FROM public.alertas) AS alertas,
       (SELECT count(*) FROM public.bitacora_agente) AS bitacora
FROM pg_roles r WHERE r.rolname = 'dashboard_lector';
