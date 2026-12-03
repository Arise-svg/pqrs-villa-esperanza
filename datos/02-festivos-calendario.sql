-- =====================================================================
-- Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
-- Archivo 02 de 4: festivos de Colombia y calendario de dias habiles
--
-- Los festivos salen de la Ley 51 de 1983 (ley Emiliani): los dias
-- trasladables se corren al lunes siguiente. Jueves y viernes santo son
-- fijos; Ascension, Corpus Christi y Sagrado Corazon se mueven al lunes,
-- por eso siempre caen en lunes.
-- El calendario se arma con generate_series, no a mano.
-- =====================================================================

delete from calendario;
delete from festivos;

insert into festivos (fecha, nombre) values
 ('2026-01-01', 'Ano nuevo'),
 ('2026-01-12', 'Reyes Magos'),
 ('2026-03-23', 'San Jose'),
 ('2026-04-02', 'Jueves Santo'),
 ('2026-04-03', 'Viernes Santo'),
 ('2026-05-01', 'Dia del trabajo'),
 ('2026-05-18', 'Ascension del Senor'),
 ('2026-06-08', 'Corpus Christi'),
 ('2026-06-15', 'Sagrado Corazon'),
 ('2026-06-29', 'San Pedro y San Pablo'),
 ('2026-07-20', 'Independencia de Colombia'),
 ('2026-08-07', 'Batalla de Boyaca'),
 ('2026-08-17', 'Asuncion de la Virgen'),
 ('2026-10-12', 'Dia de la Raza'),
 ('2026-11-02', 'Todos los Santos'),
 ('2026-11-16', 'Independencia de Cartagena'),
 ('2026-12-08', 'Inmaculada Concepcion'),
 ('2026-12-25', 'Navidad'),
 ('2027-01-01', 'Ano nuevo'),
 ('2027-01-11', 'Reyes Magos'),
 ('2027-03-22', 'San Jose'),
 ('2027-03-25', 'Jueves Santo'),
 ('2027-03-26', 'Viernes Santo'),
 ('2027-05-01', 'Dia del trabajo'),
 ('2027-05-10', 'Ascension del Senor'),
 ('2027-05-31', 'Corpus Christi'),
 ('2027-06-07', 'Sagrado Corazon'),
 ('2027-07-05', 'San Pedro y San Pablo'),
 ('2027-07-20', 'Independencia de Colombia'),
 ('2027-08-07', 'Batalla de Boyaca'),
 ('2027-08-16', 'Asuncion de la Virgen'),
 ('2027-10-18', 'Dia de la Raza'),
 ('2027-11-01', 'Todos los Santos'),
 ('2027-11-15', 'Independencia de Cartagena'),
 ('2027-12-08', 'Inmaculada Concepcion'),
 ('2027-12-25', 'Navidad');

-- Calendario de dias habiles: sabado, domingo y festivo no son habiles.
insert into calendario (fecha, es_habil, indice_habil)
select d::date, false, 0
from generate_series(date '2026-01-01', date '2027-12-31', interval '1 day') as d;

update calendario c
   set es_habil = not (
         extract(isodow from c.fecha) in (6, 7)
         or exists (select 1 from festivos f where f.fecha = c.fecha)
       );

-- indice_habil: conteo acumulado de dias habiles hasta esa fecha.
update calendario c
   set indice_habil = s.acumulado
  from (
        select fecha,
               sum(case when es_habil then 1 else 0 end) over (order by fecha) as acumulado
          from calendario
       ) s
 where s.fecha = c.fecha;

-- ---------------------------------------------------------------------
-- Comprobaciones. Si alguna no da el valor del alias, algo quedo mal.
-- ---------------------------------------------------------------------

-- 1. Viernes 6 de noviembre + 15 habiles, saltando el festivo del 16
select sumar_dias_habiles(date '2026-11-06', 15) as debe_dar_2026_11_30;

-- 2. Viernes 4 de diciembre + 10 habiles, saltando el 8 (Inmaculada)
select sumar_dias_habiles(date '2026-12-04', 10) as debe_dar_2026_12_21;

-- 3. 18 de diciembre + 15 habiles, cruzando navidad y ano nuevo
select sumar_dias_habiles(date '2026-12-18', 15) as debe_dar_2027_01_13;

-- 4. Dias habiles entre dos fechas
select dias_habiles_entre(date '2026-11-30', date '2026-12-07') as debe_dar_5;

-- 5. Dias habiles por ano: 2026 debe dar 243
select extract(year from fecha) as anio,
       count(*) filter (where es_habil) as dias_habiles
  from calendario
 group by 1
 order by 1;
