-- =====================================================================
-- Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
-- Archivo 05: refrescar las fechas de los datos de prueba
--
-- PARA QUE SIRVE
-- Los 35 registros de prueba se construyeron alrededor del 2 de diciembre
-- de 2026. Las vistas calculan los dias restantes contra current_date, asi
-- que a medida que pasan los dias el escenario se degrada: lo que estaba
-- por vencer se vence, y llega un momento en que la consulta
-- "que PQRS de Salud vencen esta semana" no devuelve nada.
--
-- Este archivo corre todas las fechas hacia adelante un numero entero de
-- SEMANAS, de modo que el escenario vuelve a quedar como fue disenado.
-- Se redondea a la semana mas cercana. Semanas completas y no dias sueltos para que cada PQRS conserve su dia
-- de la semana: la que se radico un viernes sigue radicada un viernes, que
-- es lo que necesita el primer criterio de aceptacion.
--
-- CUANDO CORRERLO
-- El mismo dia de la sustentacion, antes de empezar. Tambien antes de
-- grabar el video. No es obligatorio para que el sistema funcione: es para
-- que la demostracion muestre un escenario vivo.
--
-- QUE NO HACE
-- No inventa ni borra registros. Solo mueve fechas y deja que la base
-- recalcule las fechas limite con el calendario de dias habiles real, asi
-- que los festivos del nuevo periodo se respetan igual.
-- =====================================================================

-- Cuanto se va a mover. Si da 0, los datos ya estan al dia.
select (round((current_date - date '2026-12-02')::numeric / 7)::int * 7) as dias_de_desplazamiento,
       round((current_date - date '2026-12-02')::numeric / 7)::int as semanas;

-- ---------------------------------------------------------------------
-- 1. Mover las fechas de las PQRS
--    fecha_limite se pone en null a proposito: el disparador
--    trg_pqrs_before_write la vuelve a calcular con sumar_dias_habiles,
--    saltando los fines de semana y los festivos que correspondan.
-- ---------------------------------------------------------------------
update pqrs
   set fecha_radicacion = fecha_radicacion
                        + make_interval(days => (round((current_date - date '2026-12-02')::numeric / 7)::int * 7)),
       fecha_respuesta  = fecha_respuesta
                        + ((round((current_date - date '2026-12-02')::numeric / 7)::int * 7)),
       fecha_limite     = null,
       alerta_enviada   = false
 where (round((current_date - date '2026-12-02')::numeric / 7)::int * 7) > 0;

-- ---------------------------------------------------------------------
-- 2. Mover las tablas que cuelgan de pqrs
-- ---------------------------------------------------------------------
update respuestas
   set fecha = fecha + ((round((current_date - date '2026-12-02')::numeric / 7)::int * 7))
 where (round((current_date - date '2026-12-02')::numeric / 7)::int * 7) > 0;

update eventos
   set fecha = fecha + make_interval(days => (round((current_date - date '2026-12-02')::numeric / 7)::int * 7))
 where (round((current_date - date '2026-12-02')::numeric / 7)::int * 7) > 0;

update bitacora_agente
   set fecha = fecha + make_interval(days => (round((current_date - date '2026-12-02')::numeric / 7)::int * 7))
 where (round((current_date - date '2026-12-02')::numeric / 7)::int * 7) > 0;

-- ---------------------------------------------------------------------
-- 3. Limpiar las alertas ya enviadas, para que el flujo 2 de n8n
--    vuelva a tener algo que notificar
-- ---------------------------------------------------------------------
delete from alertas;

-- =====================================================================
-- COMPROBACIONES
-- Despues de correr esto, el escenario debe verse asi
-- =====================================================================

-- El tablero: alrededor de 4 vencidas y 6 o 7 por vencer
select * from vi_tablero;

-- Las que vencen en 3 dias habiles o menos: deben ser varias, nunca cero
select * from vi_por_vencer;

-- Criterio de aceptacion 4: debe devolver tres PQRS de Salud
select radicado, asunto, fecha_limite, dias_habiles_restantes
  from v_pqrs_estado
 where dependencia = 'Salud'
   and estado <> 'respondida'
   and fecha_limite between current_date and current_date + 6
 order by fecha_limite;

-- Criterio de aceptacion 1: una PQRS radicada un viernes.
-- extract(isodow) = 5 es viernes. Debe aparecer al menos una.
select radicado, fecha_radicacion::date as radicada, tipo,
       dias_plazo, fecha_limite
  from pqrs
 where extract(isodow from fecha_radicacion) = 5
 order by fecha_radicacion
 limit 5;

-- Coherencia: ninguna fecha limite puede caer en sabado, domingo o festivo
select count(*) as fechas_limite_invalidas
  from pqrs p
  join calendario c on c.fecha = p.fecha_limite
 where not c.es_habil;
