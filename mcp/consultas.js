// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Las consultas del servidor MCP, separadas del servidor.
//
// Por que estan en un archivo aparte: asi se pueden probar contra la base
// sin levantar Claude Desktop ni el Inspector. El archivo probar-consultas.js
// las corre todas contra una base de prueba.
//
// Aqui no hay conexion a la base ni validacion de parametros. La conexion
// vive en servidor.js y la validacion se hace con zod, tambien en servidor.js.
// =====================================================================

export const DEPENDENCIAS = ['Hacienda', 'Obras', 'Salud', 'Educacion', 'Gobierno', 'Movilidad'];

export const TIPOS = [
  'peticion', 'queja', 'reclamo', 'sugerencia',
  'denuncia', 'solicitud de informacion', 'consulta'
];

export const ESTADOS = ['radicada', 'en tramite', 'respondida'];

// ---------------------------------------------------------------------
// 1. consultar_pqrs
//    Lee de v_pqrs_estado, que es la vista con los dias habiles restantes.
//    Los campos identificativos no se consultan, incluso en PQRS no anonimas.
// ---------------------------------------------------------------------
export const SQL_CONSULTAR = `
select radicado, to_char((fecha_radicacion AT TIME ZONE 'UTC') AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD') as fecha_radicacion, tipo, dependencia, dependencia_nombre,
       asunto, canal, prioridad, estado, dias_plazo, to_char(fecha_limite, 'YYYY-MM-DD') as fecha_limite,
       to_char(fecha_respuesta, 'YYYY-MM-DD') as fecha_respuesta, responsable, escalada, anonima,
       dias_habiles_restantes, vencida, respondida_a_tiempo,
       fecha_limite = (now() AT TIME ZONE 'America/Bogota')::date as vence_hoy
  from public.v_pqrs_estado
 where radicado = $1`;

// ---------------------------------------------------------------------
// 2. listar_por_vencer
//    Usa v_pqrs_publica: esta herramienta no necesita saber quien radico,
//    asi que no se le expone ni el nombre ni el correo del ciudadano.
// ---------------------------------------------------------------------
export const SQL_POR_VENCER = `
select radicado, tipo, dependencia, asunto, prioridad,
       to_char(fecha_limite, 'YYYY-MM-DD') as fecha_limite, dias_habiles_restantes,
       fecha_limite = (now() AT TIME ZONE 'America/Bogota')::date as vence_hoy
  from public.v_pqrs_publica
 where estado <> 'respondida'
   and not vencida
   and dias_habiles_restantes between 0 and $1
   and ($2::text is null or dependencia = $2)
 order by dias_habiles_restantes, dependencia`;

// ---------------------------------------------------------------------
// 3. listar_vencidas
//    Tambien sobre la vista publica.
// ---------------------------------------------------------------------
export const SQL_VENCIDAS = `
select radicado, tipo, dependencia, asunto, to_char(fecha_limite, 'YYYY-MM-DD') as fecha_limite,
       abs(dias_habiles_restantes) as dias_habiles_de_mora
  from public.v_pqrs_publica
 where vencida
   and ($1::text is null or dependencia = $1)
 order by dias_habiles_de_mora desc`;

// ---------------------------------------------------------------------
// 4. estadisticas_pqrs
//    La funcion de la base ya devuelve el JSON armado.
// ---------------------------------------------------------------------
export const SQL_ESTADISTICAS = `select public.estadisticas_pqrs($1::date, $2::date) as datos`;

// ---------------------------------------------------------------------
// 5. asignar_dependencia  (modifica datos)
//    No toca una PQRS ya respondida: reasignarla no tendria sentido y
//    borraria el rastro de quien la atendio.
// ---------------------------------------------------------------------
export const SQL_ASIGNAR = `
update public.pqrs
   set dependencia     = $2,
       clasificado_por = 'funcionario',
       actualizado_en  = now() AT TIME ZONE 'UTC'
 where radicado = $1
   and estado <> 'respondida'
returning radicado, tipo, dependencia, estado, to_char(fecha_limite, 'YYYY-MM-DD') as fecha_limite`;

export const SQL_EVENTO_ASIGNACION = `
insert into public.eventos (radicado, evento, actor, detalle, fecha)
values ($1, 'reasignada', $2, $3, now() AT TIME ZONE 'UTC')`;

// ---------------------------------------------------------------------
// 6. registrar_respuesta  (modifica datos)
//    Insertar aqui es lo unico que cierra una PQRS: el disparador
//    trg_respuesta_cierra_pqrs actualiza el estado y la fecha.
//    Exige el nombre del funcionario porque la regla del caso dice que
//    la respuesta de fondo siempre la escribe una persona.
// ---------------------------------------------------------------------
export const SQL_REGISTRAR_RESPUESTA = `
insert into public.respuestas (radicado, fecha, funcionario, texto, creado_en)
values ($1, (now() AT TIME ZONE 'America/Bogota')::date, $2, $3, now() AT TIME ZONE 'UTC')
returning id, radicado, fecha, funcionario`;

// ---------------------------------------------------------------------
// 7. radicar_pqrs  (modifica datos)
//    Radicacion manual (sin agente ni SMTP). El radicado y la fecha limite los pone
//    el disparador de la base, no este codigo.
// ---------------------------------------------------------------------
export const SQL_RADICAR = `
with nueva as (
  insert into public.pqrs (tipo, dependencia, asunto, texto, canal, anonima,
                    ciudadano, documento, correo_ciudadano, telefono,
                    prioridad, estado, clasificado_por, confianza, escalada)
  values ($1, $2, $3, $4, $5, $6, $7, null, $8, null,
          'normal', 'radicada', 'funcionario', null, $6)
  returning radicado, fecha_radicacion, tipo, dependencia,
            dias_plazo, to_char(fecha_limite, 'YYYY-MM-DD') as fecha_limite, anonima
)
select n.*, d.nombre as dependencia_nombre
  from nueva n
  join public.dependencias d on d.codigo = n.dependencia`;

// ---------------------------------------------------------------------
// Consultas auxiliares
// ---------------------------------------------------------------------
export const SQL_EXISTE = `select estado, anonima, dependencia from public.pqrs where radicado = $1 for update`;

// =====================================================================
// Funciones que dan formato a las filas.
// El modelo lee texto, no tablas, asi que cada herramienta devuelve una
// respuesta escrita en espanol en lugar de un volcado de JSON.
// =====================================================================

// Devuelve siempre AAAA-MM-DD.
// El driver de PostgreSQL entrega las columnas de tipo date como objetos
// Date puestos a medianoche local, asi que no se puede usar toISOString:
// convertiria a UTC y en algunas zonas horarias cambiaria el dia. Se leen
// las partes locales de la fecha.
export function soloFecha(valor) {
  if (!valor) return null;
  if (typeof valor === 'string') return valor.slice(0, 10);
  const d = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(d.getTime())) return String(valor).slice(0, 10);
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

function plazoEnPalabras(dias, venceHoy = false, vencida = false) {
  if (dias == null) return 'plazo no disponible';
  const n = Number(dias);
  if (vencida || n < 0) return `VENCIDA (${Math.abs(n)} dias habiles de mora)`;
  if (venceHoy) return 'VENCE HOY';
  if (n === 0) return 'sin dias habiles restantes';
  if (n === 1) return 'queda 1 dia habil';
  return `quedan ${n} dias habiles`;
}

export function formatearPqrs(f) {
  const lineas = [
    `Radicado: ${f.radicado}`,
    `Tipo: ${f.tipo}`,
    `Dependencia: ${f.dependencia_nombre} (${f.dependencia})`,
    `Asunto: ${f.asunto}`,
    `Canal de entrada: ${f.canal}`,
    `Prioridad: ${f.prioridad}`,
    `Estado: ${f.estado}`,
    `Radicada el: ${soloFecha(f.fecha_radicacion)}`,
    `Fecha limite: ${soloFecha(f.fecha_limite)} (${f.dias_plazo} dias habiles de plazo legal)`
  ];

  if (f.estado === 'respondida') {
    lineas.push(`Respondida el: ${soloFecha(f.fecha_respuesta)} por ${f.responsable}`);
    lineas.push(`Se respondio ${f.respondida_a_tiempo ? 'dentro del plazo' : 'FUERA DEL PLAZO'}`);
  } else {
    lineas.push(`Plazo: ${plazoEnPalabras(f.dias_habiles_restantes, f.vence_hoy, f.vencida)}`);
  }

  if (f.anonima) {
    lineas.push('Radicacion anonima: los cuatro campos identificativos se guardan en null (Ley 1581 de 2012). El texto libre podria contener datos personales.');
  } else {
    lineas.push('Datos de contacto omitidos por minimizacion de datos.');
  }

  if (f.escalada) {
    lineas.push('Marcada para revision de un funcionario');
  }

  return lineas.join('\n');
}

export function formatearLista(filas, encabezado, vacio) {
  if (filas.length === 0) return vacio;

  const cuerpo = filas.map(f => {
    const plazo = f.dias_habiles_de_mora !== undefined
      ? `vencida hace ${f.dias_habiles_de_mora} dias habiles`
      : plazoEnPalabras(f.dias_habiles_restantes, f.vence_hoy, f.vencida);
    const prioridad = f.prioridad ? `[${String(f.prioridad).toUpperCase()}] ` : '';
    return `${prioridad}${f.radicado} | ${f.dependencia} | ${f.tipo}\n`
         + `  ${f.asunto}\n`
         + `  Fecha limite: ${soloFecha(f.fecha_limite)} (${plazo})`;
  }).join('\n\n');

  return `${encabezado} (${filas.length})\n\n${cuerpo}`;
}

export function formatearEstadisticas(datos, desde, hasta) {
  const porTipo = Object.entries(datos.por_tipo || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `  ${k}: ${v}`).join('\n') || '  sin datos';

  const porDependencia = Object.entries(datos.por_dependencia || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `  ${k}: ${v}`).join('\n') || '  sin datos';

  return [
    `Estadisticas de PQRS del ${desde} al ${hasta}`,
    '',
    `Total radicadas: ${datos.total}`,
    `Abiertas: ${datos.abiertas}`,
    `Vencidas sin responder: ${datos.vencidas}`,
    `Respondidas dentro del plazo: ${datos.porcentaje_a_tiempo ?? 'sin datos'} por ciento`,
    `Tiempo promedio de respuesta: ${datos.promedio_dias_habiles ?? 'sin datos'} dias habiles`,
    '',
    'Por tipo:',
    porTipo,
    '',
    'Por dependencia:',
    porDependencia
  ].join('\n');
}
