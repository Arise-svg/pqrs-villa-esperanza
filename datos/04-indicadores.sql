-- =====================================================================
-- Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
-- Archivo 04 de 4: indicadores
--
-- Los cuatro indicadores que exige el caso:
--   1. Porcentaje de PQRS respondidas dentro del plazo
--   2. PQRS por tipo y por dependencia
--   3. Tiempo promedio de respuesta
--   4. Numero de PQRS vencidas
-- Quedan como vistas para que los consuman el tablero, el reporte y la
-- herramienta estadisticas_pqrs del servidor MCP sin repetir el calculo.
-- =====================================================================

drop view if exists vi_tablero cascade;
drop view if exists vi_por_vencer cascade;
drop view if exists vi_vencidas cascade;
drop view if exists vi_por_dependencia cascade;
drop view if exists vi_por_tipo cascade;
drop view if exists vi_cumplimiento cascade;
drop function if exists estadisticas_pqrs(date, date) cascade;

-- ---------------------------------------------------------------------
-- 1. Cumplimiento del plazo legal
-- ---------------------------------------------------------------------
create or replace view vi_cumplimiento as
select
    count(*) filter (where fecha_respuesta is not null)                      as respondidas,
    count(*) filter (where respondida_a_tiempo)                              as a_tiempo,
    count(*) filter (where fecha_respuesta is not null and not respondida_a_tiempo) as fuera_de_plazo,
    round(
        100.0 * count(*) filter (where respondida_a_tiempo)
        / nullif(count(*) filter (where fecha_respuesta is not null), 0)
    , 1)                                                                     as porcentaje_a_tiempo
from v_pqrs_estado;

-- ---------------------------------------------------------------------
-- 2a. PQRS por tipo
-- ---------------------------------------------------------------------
create or replace view vi_por_tipo as
select
    tipo,
    count(*)                                                as total,
    count(*) filter (where estado = 'respondida')           as respondidas,
    count(*) filter (where vencida)                         as vencidas,
    round(avg(dias_habiles_respuesta), 1)                   as promedio_dias_habiles
from v_pqrs_estado
group by tipo
order by total desc;

-- ---------------------------------------------------------------------
-- 2b. PQRS por dependencia
-- ---------------------------------------------------------------------
create or replace view vi_por_dependencia as
select
    dependencia,
    count(*)                                                as total,
    count(*) filter (where estado <> 'respondida')          as abiertas,
    count(*) filter (where vencida)                         as vencidas,
    count(*) filter (where not vencida and estado <> 'respondida'
                       and dias_habiles_restantes <= 3)     as por_vencer,
    round(
        100.0 * count(*) filter (where respondida_a_tiempo)
        / nullif(count(*) filter (where fecha_respuesta is not null), 0)
    , 1)                                                    as porcentaje_a_tiempo,
    round(avg(dias_habiles_respuesta), 1)                   as promedio_dias_habiles
from v_pqrs_estado
group by dependencia
order by vencidas desc, total desc;

-- ---------------------------------------------------------------------
-- 3. PQRS vencidas sin responder
-- ---------------------------------------------------------------------
create or replace view vi_vencidas as
select radicado, tipo, dependencia, asunto, fecha_radicacion::date as radicada,
       fecha_limite, abs(dias_habiles_restantes) as dias_habiles_de_mora
from v_pqrs_estado
where vencida
order by dias_habiles_de_mora desc;

-- ---------------------------------------------------------------------
-- 4. PQRS por vencer: insumo de la alerta de los 3 dias habiles
-- ---------------------------------------------------------------------
create or replace view vi_por_vencer as
select radicado, tipo, dependencia, asunto, fecha_limite,
       dias_habiles_restantes, prioridad, alerta_enviada
from v_pqrs_estado
where estado <> 'respondida'
  and not vencida
  and dias_habiles_restantes <= 3
order by dias_habiles_restantes, dependencia;

-- ---------------------------------------------------------------------
-- 5. Resumen de una sola fila para el tablero
-- ---------------------------------------------------------------------
create or replace view vi_tablero as
select
    (select count(*) from pqrs)                                              as total_pqrs,
    (select count(*) from v_pqrs_estado where estado <> 'respondida')        as abiertas,
    (select count(*) from v_pqrs_estado where vencida)                       as vencidas,
    (select count(*) from vi_por_vencer)                                     as por_vencer_3_dias,
    (select porcentaje_a_tiempo from vi_cumplimiento)                        as porcentaje_a_tiempo,
    (select round(avg(dias_habiles_respuesta), 1) from v_pqrs_estado)        as promedio_dias_habiles,
    (select count(*) from pqrs where anonima)                                as anonimas,
    (select count(*) from pqrs where escalada)                               as escaladas;

-- ---------------------------------------------------------------------
-- 6. Funcion que usa la herramienta estadisticas_pqrs del servidor MCP.
--    Devuelve un solo json para no armar el reporte en JavaScript.
-- ---------------------------------------------------------------------
create or replace function estadisticas_pqrs(p_desde date, p_hasta date)
returns jsonb
language sql
stable
as $$
    with base as (
        select * from v_pqrs_estado
         where fecha_radicacion::date between p_desde and p_hasta
    )
    select jsonb_build_object(
        'periodo', jsonb_build_object('desde', p_desde, 'hasta', p_hasta),
        'total', (select count(*) from base),
        'abiertas', (select count(*) from base where estado <> 'respondida'),
        'vencidas', (select count(*) from base where vencida),
        'porcentaje_a_tiempo', (
            select round(100.0 * count(*) filter (where respondida_a_tiempo)
                   / nullif(count(*) filter (where fecha_respuesta is not null), 0), 1)
            from base),
        'promedio_dias_habiles', (select round(avg(dias_habiles_respuesta), 1) from base),
        'por_tipo', (select jsonb_object_agg(tipo, n)
                       from (select tipo, count(*) n from base group by tipo) t),
        'por_dependencia', (select jsonb_object_agg(dependencia, n)
                       from (select dependencia, count(*) n from base group by dependencia) d)
    );
$$;

-- ---------------------------------------------------------------------
-- Consultas de verificacion
-- ---------------------------------------------------------------------
select * from vi_tablero;
select * from vi_cumplimiento;
select * from vi_por_tipo;
select * from vi_por_dependencia;
select * from vi_vencidas;
select * from vi_por_vencer;

-- Criterio de aceptacion 4: "que PQRS de Salud vencen esta semana"
select radicado, asunto, fecha_limite, dias_habiles_restantes
  from v_pqrs_estado
 where dependencia = 'Salud'
   and estado <> 'respondida'
   and fecha_limite between current_date and current_date + 6
 order by fecha_limite;

-- Estadisticas de noviembre
select estadisticas_pqrs(date '2026-11-01', date '2026-11-30');
