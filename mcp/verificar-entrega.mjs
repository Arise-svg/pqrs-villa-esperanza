// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Verificacion de entrega (SOLO LECTURA).
//
// Uso, desde la carpeta mcp:   node verificar-entrega.mjs
//
// Abre una transaccion READ ONLY con la conexion administrativa del
// .env (DATABASE_URL) y la CA del proyecto, imprime las comprobaciones de
// los criterios de aceptacion y hace ROLLBACK. No modifica datos y no
// imprime credenciales, nombres, documentos, correos ni telefonos.
// =====================================================================

import { crearPool } from './conexion.js';

const RADICADOS_PRUEBA = ['PQRS-2026-0043', 'PQRS-2026-0044'];

const pool = crearPool('DATABASE_URL', { pool: { max: 1, application_name: 'verificar-entrega' } });
const cliente = await pool.connect();

function titulo(texto) {
  console.log('\n== ' + texto);
}

try {
  await cliente.query('begin transaction read only');

  titulo('Conteos generales');
  const conteos = await cliente.query(`
    select (select count(*) from pqrs)                         as pqrs,
           (select count(*) from pqrs where anonima)           as anonimas,
           (select count(*) from respuestas)                   as respuestas,
           (select count(*) from eventos)                      as eventos,
           (select count(*) from alertas)                      as alertas,
           (select count(*) from bitacora_agente)              as bitacora,
           (select count(*) - count(distinct radicado) from pqrs) as radicados_duplicados`);
  console.table(conteos.rows);

  titulo('Criterio 3: fuga de datos en radicaciones anonimas (debe ser 0)');
  const fuga = await cliente.query(`
    select count(*) as fuga_de_datos
      from pqrs
     where anonima
       and (ciudadano is not null or documento is not null
            or correo_ciudadano is not null or telefono is not null)`);
  console.table(fuga.rows);

  titulo('Pruebas integrales 0043 y 0044 (sin datos personales)');
  const pruebas = await cliente.query(`
    select radicado, tipo, dependencia, anonima,
           ciudadano is null        as nombre_nulo,
           documento is null        as documento_nulo,
           correo_ciudadano is null as correo_nulo,
           telefono is null         as telefono_nulo,
           prioridad, estado, clasificado_por, confianza, escalada, dias_plazo,
           to_char((fecha_radicacion at time zone 'UTC') at time zone 'America/Bogota',
                   'YYYY-MM-DD HH24:MI') as radicada_colombia,
           to_char(fecha_limite, 'YYYY-MM-DD') as fecha_limite
      from pqrs
     where radicado = any($1)
     order by radicado`, [RADICADOS_PRUEBA]);
  console.table(pruebas.rows);

  titulo('Bitacora del agente de 0043 y 0044');
  const bitacora = await cliente.query(`
    select radicado, modelo, confianza, escalada,
           salida_json ->> 'tipo'        as tipo_crudo,
           salida_json ->> 'dependencia' as dependencia_cruda,
           left(motivo, 90)              as motivo
      from bitacora_agente
     where radicado = any($1)
     order by id`, [RADICADOS_PRUEBA]);
  console.table(bitacora.rows);

  titulo('Criterio 1: dias habiles desde un viernes (funcion de la base)');
  const viernes = await cliente.query(`
    select 'Viernes 2026-11-06 + 15'  as caso, sumar_dias_habiles(date '2026-11-06', 15)::text as obtenido, '2026-11-30' as esperado
    union all
    select 'Viernes 2026-12-04 + 10', sumar_dias_habiles(date '2026-12-04', 10)::text, '2026-12-21'
    union all
    select 'Viernes 2026-12-04 + 15', sumar_dias_habiles(date '2026-12-04', 15)::text, '2026-12-29'
    union all
    select 'Viernes 2026-12-18 + 15', sumar_dias_habiles(date '2026-12-18', 15)::text, '2027-01-13'
    union all
    select 'Habiles 2026-11-30 a 2026-12-07', dias_habiles_entre(date '2026-11-30', date '2026-12-07')::text, '5'`);
  console.table(viernes.rows.map((f) => ({ ...f, ok: f.obtenido === f.esperado })));

  titulo('Criterio 1: PQRS reales radicadas un viernes (fecha limite guardada vs recalculada)');
  const reales = await cliente.query(`
    with base as (
      select radicado, tipo, dias_plazo, fecha_limite,
             ((fecha_radicacion at time zone 'UTC') at time zone 'America/Bogota')::date as dia_radicacion
        from pqrs)
    select radicado, tipo, to_char(dia_radicacion, 'YYYY-MM-DD Dy') as radicada,
           dias_plazo, fecha_limite::text as fecha_limite,
           sumar_dias_habiles(dia_radicacion, dias_plazo)::text as recalculada
      from base
     where extract(isodow from dia_radicacion) = 5
     order by dia_radicacion desc
     limit 5`);
  console.table(reales.rows.map((f) => ({ ...f, coincide: f.fecha_limite === f.recalculada })));

  titulo('Destinatarios de dependencias (solo dominio, sin direcciones)');
  const destinos = await cliente.query(`
    select codigo, split_part(correo_notificacion, '@', 2) as dominio,
           position('+' in correo_notificacion) > 0 as es_alias
      from dependencias order by codigo`);
  console.table(destinos.rows);

  titulo('Alertas registradas por fecha (cron de las 7:00)');
  const alertas = await cliente.query(`
    select to_char((fecha_envio at time zone 'UTC') at time zone 'America/Bogota', 'YYYY-MM-DD') as dia,
           count(*) as alertas
      from alertas group by 1 order by 1`);
  console.table(alertas.rows);
} catch (error) {
  console.error('Error de verificacion:', error.message);
  process.exitCode = 1;
} finally {
  await cliente.query('rollback').catch(() => {});
  cliente.release();
  await pool.end();
}
