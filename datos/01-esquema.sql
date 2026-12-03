-- =====================================================================
-- Proyecto final - Seminario de Actualizacion 2026-2
-- Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
-- Archivo 01 de 4: esquema de la base de datos (PostgreSQL / Supabase)
--
-- Orden de ejecucion: 01-esquema -> 02-festivos-calendario -> 03-datos-prueba -> 04-indicadores
--
-- Decision de diseno: los textos no llevan tildes ni enies en ningun
-- campo de catalogo (tipos, dependencias, estados) para evitar problemas
-- de codificacion entre n8n, PostgreSQL y el servidor MCP.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Limpieza (permite volver a correr el archivo desde cero)
-- ---------------------------------------------------------------------
drop view if exists v_pqrs_publica cascade;
drop view if exists v_pqrs_estado cascade;
drop table if exists eventos cascade;
drop table if exists alertas cascade;
drop table if exists bitacora_agente cascade;
drop table if exists respuestas cascade;
drop table if exists pqrs cascade;
drop table if exists calendario cascade;
drop table if exists festivos cascade;
drop table if exists dependencias cascade;
drop table if exists tipos_pqrs cascade;
drop sequence if exists seq_radicado cascade;
drop function if exists siguiente_radicado() cascade;
drop function if exists sumar_dias_habiles(date, integer) cascade;
drop function if exists dias_habiles_entre(date, date) cascade;
drop function if exists fn_pqrs_before_write() cascade;
drop function if exists fn_respuesta_cierra_pqrs() cascade;

-- ---------------------------------------------------------------------
-- 1. Catalogo de tipos y plazos (Ley 1755 de 2015, articulo 14)
--    El plazo es una regla de negocio: vive en la base, no en el prompt.
-- ---------------------------------------------------------------------
create table tipos_pqrs (
    tipo        text primary key,
    dias_plazo  integer not null check (dias_plazo > 0),
    fundamento  text    not null
);

insert into tipos_pqrs (tipo, dias_plazo, fundamento) values
 ('peticion',                 15, 'Peticion general - 15 dias habiles'),
 ('queja',                    15, 'Queja - 15 dias habiles'),
 ('reclamo',                  15, 'Reclamo - 15 dias habiles'),
 ('sugerencia',               15, 'Sugerencia - 15 dias habiles'),
 ('denuncia',                 15, 'Denuncia - 15 dias habiles'),
 ('solicitud de informacion', 10, 'Peticion de documentos o informacion - 10 dias habiles'),
 ('consulta',                 30, 'Consulta a la administracion - 30 dias habiles');

-- ---------------------------------------------------------------------
-- 2. Dependencias responsables
-- ---------------------------------------------------------------------
create table dependencias (
    codigo              text primary key,
    nombre              text    not null,
    correo_notificacion text    not null,
    activa              boolean not null default true
);

insert into dependencias (codigo, nombre, correo_notificacion) values
 ('Hacienda',  'Secretaria de Hacienda',   'hacienda@villaesperanza.gov.co'),
 ('Obras',     'Secretaria de Obras',      'obras@villaesperanza.gov.co'),
 ('Salud',     'Secretaria de Salud',      'salud@villaesperanza.gov.co'),
 ('Educacion', 'Secretaria de Educacion',  'educacion@villaesperanza.gov.co'),
 ('Gobierno',  'Secretaria de Gobierno',   'gobierno@villaesperanza.gov.co'),
 ('Movilidad', 'Secretaria de Movilidad',  'movilidad@villaesperanza.gov.co');

-- ---------------------------------------------------------------------
-- 3. Festivos y calendario de dias habiles
--    calendario.indice_habil es el conteo acumulado de dias habiles.
--    Con ese indice, sumar o contar dias habiles es una resta, no un ciclo.
-- ---------------------------------------------------------------------
create table festivos (
    fecha  date primary key,
    nombre text not null
);

create table calendario (
    fecha        date primary key,
    es_habil     boolean not null,
    indice_habil integer not null
);

create index idx_calendario_indice on calendario (indice_habil) where es_habil;

-- ---------------------------------------------------------------------
-- 4. Tabla principal de PQRS
-- ---------------------------------------------------------------------
create sequence seq_radicado start 1;

create table pqrs (
    id                serial primary key,
    radicado          text    not null unique,
    fecha_radicacion  timestamp not null default now(),
    tipo              text    not null references tipos_pqrs (tipo),
    dependencia       text    not null references dependencias (codigo),
    asunto            text    not null check (length(trim(asunto)) >= 5),
    texto             text,
    canal             text    not null check (canal in ('formulario','correo','ventanilla','redes','telegram')),

    -- datos del ciudadano: quedan en null cuando la PQRS es anonima
    anonima           boolean not null default false,
    ciudadano         text,
    documento         text,
    correo_ciudadano  text,
    telefono          text,

    prioridad         text    not null default 'normal' check (prioridad in ('alta','normal','baja')),
    estado            text    not null default 'radicada' check (estado in ('radicada','en tramite','respondida')),

    dias_plazo        integer not null,
    fecha_limite      date    not null,
    fecha_respuesta   date,
    responsable       text,

    clasificado_por   text    not null default 'agente' check (clasificado_por in ('agente','funcionario')),
    confianza         numeric(3,2) check (confianza between 0 and 1),
    escalada          boolean not null default false,
    alerta_enviada    boolean not null default false,

    creado_en         timestamp not null default now(),
    actualizado_en    timestamp not null default now(),

    -- Regla del caso puesta como restriccion: una denuncia anonima
    -- no puede guardar ningun dato que identifique al ciudadano.
    constraint chk_anonimato check (
        not anonima
        or (ciudadano is null and documento is null
            and correo_ciudadano is null and telefono is null)
    ),
    -- Coherencia de estados: si esta respondida tiene fecha de respuesta y viceversa.
    constraint chk_estado_respuesta check (
        (estado = 'respondida' and fecha_respuesta is not null)
        or (estado <> 'respondida' and fecha_respuesta is null)
    )
);

create index idx_pqrs_dependencia on pqrs (dependencia);
create index idx_pqrs_estado      on pqrs (estado);
create index idx_pqrs_limite      on pqrs (fecha_limite);
create index idx_pqrs_tipo        on pqrs (tipo);

-- ---------------------------------------------------------------------
-- 5. Respuestas de fondo (las escribe un funcionario, nunca el agente)
-- ---------------------------------------------------------------------
create table respuestas (
    id          serial primary key,
    radicado    text not null references pqrs (radicado) on delete cascade,
    fecha       date not null default current_date,
    funcionario text not null,
    texto       text not null check (length(trim(texto)) >= 20),
    creado_en   timestamp not null default now()
);

create index idx_respuestas_radicado on respuestas (radicado);

-- ---------------------------------------------------------------------
-- 6. Bitacora de decisiones del agente
-- ---------------------------------------------------------------------
create table bitacora_agente (
    id              serial primary key,
    radicado        text references pqrs (radicado) on delete set null,
    fecha           timestamp not null default now(),
    modelo          text not null,
    entrada_resumen text not null,
    salida_json     jsonb not null,
    confianza       numeric(3,2),
    escalada        boolean not null default false,
    motivo          text
);

-- ---------------------------------------------------------------------
-- 7. Alertas de vencimiento enviadas a las dependencias
-- ---------------------------------------------------------------------
create table alertas (
    id              serial primary key,
    radicado        text not null references pqrs (radicado) on delete cascade,
    tipo_alerta     text not null check (tipo_alerta in ('por vencer','vencida')),
    dias_restantes  integer not null,
    destino         text not null,
    fecha_envio     timestamp not null default now()
);

-- ---------------------------------------------------------------------
-- 8. Eventos: una fila por cada cosa que le pasa a una PQRS.
--    Es la trazabilidad del sistema y la fuente del lead time.
-- ---------------------------------------------------------------------
create table eventos (
    id       serial primary key,
    radicado text not null references pqrs (radicado) on delete cascade,
    evento   text not null,
    actor    text not null,
    detalle  text,
    fecha    timestamp not null default now()
);

create index idx_eventos_radicado on eventos (radicado);

-- ---------------------------------------------------------------------
-- 9. Funciones de dias habiles
-- ---------------------------------------------------------------------

-- Devuelve el consecutivo del ano en formato PQRS-2026-0001
create or replace function siguiente_radicado()
returns text
language sql
as $$
    select 'PQRS-' || to_char(current_date, 'YYYY') || '-' ||
           lpad(nextval('seq_radicado')::text, 4, '0');
$$;

-- Suma p_dias dias habiles a p_fecha. El conteo arranca el dia habil
-- siguiente, no el mismo dia de radicacion.
create or replace function sumar_dias_habiles(p_fecha date, p_dias integer)
returns date
language sql
stable
as $$
    select c2.fecha
    from calendario c1
    join calendario c2
      on c2.indice_habil = c1.indice_habil + p_dias
     and c2.es_habil
    where c1.fecha = p_fecha;
$$;

-- Dias habiles que hay entre dos fechas, sin contar la de inicio.
-- Es negativo cuando p_hasta ya paso.
create or replace function dias_habiles_entre(p_desde date, p_hasta date)
returns integer
language sql
stable
as $$
    select (select indice_habil from calendario where fecha = p_hasta)
         - (select indice_habil from calendario where fecha = p_desde);
$$;

-- ---------------------------------------------------------------------
-- 10. Disparadores: las reglas de negocio se aplican en la base,
--     asi el flujo de n8n solo tiene que insertar la fila.
-- ---------------------------------------------------------------------
create or replace function fn_pqrs_before_write()
returns trigger
language plpgsql
as $$
declare
    v_plazo integer;
begin
    if new.radicado is null then
        new.radicado := siguiente_radicado();
    end if;

    select dias_plazo into v_plazo from tipos_pqrs where tipo = new.tipo;
    if v_plazo is null then
        raise exception 'Tipo de PQRS no valido: %', new.tipo;
    end if;

    new.dias_plazo := coalesce(new.dias_plazo, v_plazo);

    if new.fecha_limite is null then
        new.fecha_limite := sumar_dias_habiles(new.fecha_radicacion::date, new.dias_plazo);
        if new.fecha_limite is null then
            raise exception 'La fecha % esta fuera del calendario cargado', new.fecha_radicacion::date;
        end if;
    end if;

    -- Anonimato: se borra cualquier dato identificable antes de guardar.
    if new.anonima then
        new.ciudadano        := null;
        new.documento        := null;
        new.correo_ciudadano := null;
        new.telefono         := null;
    end if;

    new.actualizado_en := now();
    return new;
end;
$$;

create trigger trg_pqrs_before_write
before insert or update on pqrs
for each row execute function fn_pqrs_before_write();

-- Al registrar una respuesta se cierra la PQRS y queda el evento.
create or replace function fn_respuesta_cierra_pqrs()
returns trigger
language plpgsql
as $$
begin
    update pqrs
       set estado          = 'respondida',
           fecha_respuesta = new.fecha,
           responsable     = new.funcionario
     where radicado = new.radicado;

    insert into eventos (radicado, evento, actor, detalle)
    values (new.radicado, 'respondida', new.funcionario, 'Respuesta de fondo registrada');

    return new;
end;
$$;

create trigger trg_respuesta_cierra_pqrs
after insert on respuestas
for each row execute function fn_respuesta_cierra_pqrs();

-- ---------------------------------------------------------------------
-- 11. Vistas
-- ---------------------------------------------------------------------

-- Vista operativa: agrega los dias habiles restantes y el estado del plazo.
create or replace view v_pqrs_estado as
select
    p.radicado,
    p.fecha_radicacion,
    p.tipo,
    p.dependencia,
    d.nombre as dependencia_nombre,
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
    dias_habiles_entre(current_date, p.fecha_limite) as dias_habiles_restantes,
    (p.fecha_respuesta is null and p.fecha_limite < current_date) as vencida,
    case when p.fecha_respuesta is not null
         then dias_habiles_entre(p.fecha_radicacion::date, p.fecha_respuesta)
    end as dias_habiles_respuesta,
    case when p.fecha_respuesta is not null
         then p.fecha_respuesta <= p.fecha_limite
    end as respondida_a_tiempo
from pqrs p
join dependencias d on d.codigo = p.dependencia;

-- Vista sin datos personales: es la que consulta el servidor MCP
-- cuando la herramienta no necesita saber quien radico.
create or replace view v_pqrs_publica as
select
    radicado, fecha_radicacion, tipo, dependencia, asunto, canal,
    prioridad, estado, dias_plazo, fecha_limite, fecha_respuesta,
    dias_habiles_restantes, vencida, respondida_a_tiempo
from v_pqrs_estado;

-- ---------------------------------------------------------------------
-- Nota para Supabase: si se activa Row Level Security hay que crear las
-- politicas correspondientes. Para el ejercicio se deja RLS desactivada
-- y el acceso se controla con la llave de servicio, que va en el .env
-- del servidor MCP y del flujo de n8n, nunca en el repositorio.
-- ---------------------------------------------------------------------
