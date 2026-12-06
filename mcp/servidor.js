// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Servidor MCP propio, Node.js con el SDK oficial.
//
// Siete herramientas sobre los datos del caso:
//   de consulta   -> consultar_pqrs, listar_por_vencer, listar_vencidas,
//                    estadisticas_pqrs
//   que modifican -> asignar_dependencia, registrar_respuesta, radicar_pqrs
// El enunciado exige minimo 4, con al menos 2 de consulta y 1 que modifique.
//
// Reglas de seguridad del caso, puestas en el codigo y no en el prompt:
//   1. El agente solo envia el acuse. La respuesta de fondo la escribe un
//      funcionario, por eso registrar_respuesta exige su nombre.
//   2. Los datos del ciudadano se tratan segun la Ley 1581 de 2012. Las
//      herramientas que no necesitan saber quien radico leen de
//      v_pqrs_publica, que no trae datos personales.
//   3. No devolver campos de identidad. El texto libre puede contener datos personales.
//      Un nombre de funcionario declarado no equivale a autenticacion.
//
// Arranque:  node /ruta/absoluta/mcp/servidor.js
// Pruebas:   npx @modelcontextprotocol/inspector node /ruta/absoluta/mcp/servidor.js
// =====================================================================

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import {
  DEPENDENCIAS, TIPOS,
  SQL_CONSULTAR, SQL_POR_VENCER, SQL_VENCIDAS, SQL_ESTADISTICAS,
  SQL_ASIGNAR, SQL_EVENTO_ASIGNACION, SQL_REGISTRAR_RESPUESTA,
  SQL_RADICAR, SQL_EXISTE,
  formatearPqrs, formatearLista, formatearEstadisticas, soloFecha
} from './consultas.js';

// ---------------------------------------------------------------------
// Rutas absolutas.
// Claude Desktop arranca el servidor desde un directorio que no es este,
// asi que una ruta relativa al .env no lo encuentra. Se construye desde
// la ruta del propio archivo.
// ---------------------------------------------------------------------
const AQUI = dirname(fileURLToPath(import.meta.url));
// Se lee exclusivamente el .env del proyecto; no se imprime su contenido.
const env = dotenv.parse(readFileSync(join(AQUI, '..', '.env'), 'utf8'));
if (!env.DATABASE_URL) throw new Error('Falta DATABASE_URL en .env');
if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
  throw new Error('Validacion TLS desactivada en Node.js');
}
const url = new URL(env.DATABASE_URL);
if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
  throw new Error('Protocolo PostgreSQL no valido');
}
// Campos separados: sslmode de la URL no puede sobreescribir ssl.
const pool = new pg.Pool({
  host: url.hostname,
  port: Number(url.port || 5432),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.slice(1)),
  ssl: {
    rejectUnauthorized: true,
    ca: readFileSync(join(AQUI, '..', 'automatizacion', 'pki', 'prod-ca-2021.crt'), 'utf8')
  },
  max: 4,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  statement_timeout: 15000
});
pool.on('error', e => console.error('Error de pool:', e.code || e.name));

function errorBD(e) {
  const codigo = e.code || 'ERROR_BD';
  console.error('Error PostgreSQL:', codigo);
  return error(codigo === '23505'
    ? 'Conflicto de unicidad: comprueba si la operacion ya fue registrada.'
    : `No se pudo completar la operacion PostgreSQL (${codigo}).`);
}

async function transaccionPool(fn) {
  const cliente = await pool.connect();
  let falloRollback;
  try {
    await cliente.query('BEGIN');
    await cliente.query("SET LOCAL TIME ZONE 'UTC'");
    await cliente.query('SET LOCAL search_path TO public, pg_catalog');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (e) {
    try { await cliente.query('ROLLBACK'); } catch (r) { falloRollback = r; }
    throw e;
  } finally {
    cliente.release(falloRollback);
  }
}

function texto(t) {
  return { content: [{ type: 'text', text: t }] };
}

function error(t) {
  return { content: [{ type: 'text', text: t }], isError: true };
}

// ---------------------------------------------------------------------
// Validaciones con zod, compartidas por varias herramientas
// ---------------------------------------------------------------------
const radicadoValido = z.string()
  .regex(/^PQRS-\d{4}-\d{4}$/, 'El radicado debe tener el formato PQRS-2026-0001')
  .describe('Numero de radicado de la PQRS, con el formato PQRS-2026-0001');

const dependenciaValida = z.enum(DEPENDENCIAS)
  .describe('Dependencia responsable. Una de: ' + DEPENDENCIAS.join(', '));

const fechaValida = z.iso.date();

// La factoria permite probar el protocolo con una conexion de solo lectura.
function crearServidor({ db = pool, transaccion = transaccionPool } = {}) {
async function consultar(sql, parametros = []) {
  try {
    const r = await db.query(sql, parametros);
    return { ok: true, filas: r.rows };
  } catch (e) {
    const r = errorBD(e);
    return { ok: false, mensaje: r.content[0].text };
  }
}
const server = new McpServer({
  name: 'pqrs-villa-esperanza',
  version: '1.0.0'
});

// =====================================================================
// HERRAMIENTAS DE CONSULTA
// =====================================================================

// ---------------------------------------------------------------------
// 1. consultar_pqrs
// ---------------------------------------------------------------------
server.registerTool(
  'consultar_pqrs',
  {
    annotations: { readOnlyHint: true },
    title: 'Consultar una PQRS',
    description:
      'Devuelve el estado completo de una PQRS: tipo, dependencia responsable, asunto, ' +
      'prioridad, fecha limite de respuesta y cuantos dias habiles faltan para que venza. ' +
      'Usala cuando el usuario pregunte por el estado de una solicitud y tenga el numero de ' +
      'radicado. Si no tiene el radicado, usa listar_por_vencer o listar_vencidas. ' +
      'No devuelve nombre, documento, correo ni telefono. El asunto puede contener texto personal.',
    inputSchema: { radicado: radicadoValido }
  },
  async ({ radicado }) => {
    const r = await consultar(SQL_CONSULTAR, [radicado]);
    if (!r.ok) return error(r.mensaje);
    if (r.filas.length === 0) {
      return texto(`No existe ninguna PQRS con el radicado ${radicado}. Verifica el numero: el formato es PQRS-2026-0001.`);
    }
    return texto(formatearPqrs(r.filas[0]));
  }
);

// ---------------------------------------------------------------------
// 2. listar_por_vencer
// ---------------------------------------------------------------------
server.registerTool(
  'listar_por_vencer',
  {
    annotations: { readOnlyHint: true },
    title: 'PQRS proximas a vencer',
    description:
      'Lista las PQRS abiertas cuyo plazo legal de respuesta vence dentro de los proximos ' +
      'dias habiles, ordenadas de la mas urgente a la menos urgente. Usala cuando el usuario ' +
      'pregunte que esta por vencer, que es urgente, o que debe responderse esta semana. ' +
      'Se puede filtrar por dependencia. No devuelve campos de identidad, pero el asunto puede contener datos personales.',
    inputSchema: {
      dias: z.number().int().min(0).max(60).default(3)
        .describe('Cuantos dias habiles hacia adelante mirar. 3 es el umbral de alerta del caso, 5 equivale a esta semana'),
      dependencia: dependenciaValida.optional()
        .describe('Opcional. Filtra por una dependencia. Si se omite, muestra todas')
    }
  },
  async ({ dias, dependencia }) => {
    const r = await consultar(SQL_POR_VENCER, [dias, dependencia ?? null]);
    if (!r.ok) return error(r.mensaje);
    const donde = dependencia ? ` en ${dependencia}` : '';
    return texto(formatearLista(
      r.filas,
      `PQRS que vencen dentro de ${dias} dias habiles${donde}`,
      `No hay PQRS por vencer en los proximos ${dias} dias habiles${donde}.`
    ));
  }
);

// ---------------------------------------------------------------------
// 3. listar_vencidas
// ---------------------------------------------------------------------
server.registerTool(
  'listar_vencidas',
  {
    annotations: { readOnlyHint: true },
    title: 'PQRS vencidas',
    description:
      'Lista las PQRS que ya pasaron su fecha limite legal y siguen sin respuesta, de la de ' +
      'mayor mora a la de menor. Usala cuando el usuario pregunte que esta vencido, que esta ' +
      'en mora o que incumple el plazo. No devuelve campos de identidad; el asunto puede contener datos personales.',
    inputSchema: {
      dependencia: dependenciaValida.optional()
        .describe('Opcional. Filtra por una dependencia. Si se omite, muestra todas')
    }
  },
  async ({ dependencia }) => {
    const r = await consultar(SQL_VENCIDAS, [dependencia ?? null]);
    if (!r.ok) return error(r.mensaje);
    const donde = dependencia ? ` en ${dependencia}` : '';
    return texto(formatearLista(
      r.filas,
      `PQRS vencidas sin responder${donde}`,
      `No hay PQRS vencidas${donde}.`
    ));
  }
);

// ---------------------------------------------------------------------
// 4. estadisticas_pqrs
// ---------------------------------------------------------------------
server.registerTool(
  'estadisticas_pqrs',
  {
    annotations: { readOnlyHint: true },
    title: 'Estadisticas de PQRS',
    description:
      'Calcula los indicadores de un periodo: total radicadas, abiertas, vencidas, porcentaje ' +
      'respondidas dentro del plazo legal, tiempo promedio de respuesta en dias habiles, y el ' +
      'conteo por tipo y por dependencia. Usala cuando el usuario pida un informe, un resumen, ' +
      'indicadores o cifras de gestion de un mes o de un rango de fechas.',
    inputSchema: {
      desde: fechaValida.describe('Fecha inicial del periodo, en formato AAAA-MM-DD'),
      hasta: fechaValida.describe('Fecha final del periodo, en formato AAAA-MM-DD')
    }
  },
  async ({ desde, hasta }) => {
    if (desde > hasta) {
      return error(`El periodo esta al reves: la fecha inicial ${desde} es posterior a la final ${hasta}.`);
    }
    const r = await consultar(SQL_ESTADISTICAS, [desde, hasta]);
    if (!r.ok) return error(r.mensaje);

    const datos = r.filas[0]?.datos;
    if (!datos || datos.total === 0) {
      return texto(`No se radico ninguna PQRS entre el ${desde} y el ${hasta}.`);
    }
    return texto(formatearEstadisticas(datos, desde, hasta));
  }
);

// =====================================================================
// HERRAMIENTAS QUE MODIFICAN DATOS
// =====================================================================

// ---------------------------------------------------------------------
// 5. asignar_dependencia
// ---------------------------------------------------------------------
server.registerTool(
  'asignar_dependencia',
  {
    annotations: { readOnlyHint: false },
    title: 'Cambiar la dependencia responsable',
    description:
      'Cambia o confirma la dependencia responsable de una PQRS y deja constancia en la ' +
      'bitacora de eventos. Usala cuando el agente de clasificacion se equivoco de dependencia ' +
      'o cuando un funcionario decide reasignar el caso. No se puede reasignar una PQRS que ya ' +
      'fue respondida.',
    inputSchema: {
      radicado: radicadoValido,
      dependencia: dependenciaValida,
      funcionario: z.string().trim().min(5, 'Escribe el nombre completo del funcionario')
        .describe('Nombre del funcionario que hace el cambio. Queda registrado en la bitacora')
    }
  },
  async ({ radicado, dependencia, funcionario }) => {
    try {
      return await transaccion(async cliente => {
        const previo = await cliente.query(SQL_EXISTE, [radicado]);
        if (!previo.rowCount) return error(`No existe ninguna PQRS con el radicado ${radicado}.`);
        if (previo.rows[0].estado === 'respondida') {
          return error(`La PQRS ${radicado} ya fue respondida, asi que no se puede reasignar.`);
        }
        if (previo.rows[0].dependencia === dependencia) {
          return texto(`La PQRS ${radicado} ya estaba asignada a ${dependencia}. Sin cambios.`);
        }
        const r = await cliente.query(SQL_ASIGNAR, [radicado, dependencia]);
        if (r.rowCount !== 1) throw new Error('Reasignacion no realizada');
        await cliente.query(SQL_EVENTO_ASIGNACION, [radicado, funcionario,
          `Reasignada de ${previo.rows[0].dependencia} a ${dependencia}`]);
        const f = r.rows[0];
        return texto(`La PQRS ${f.radicado} quedo asignada a ${f.dependencia}.\n` +
          `Tipo: ${f.tipo}\nEstado: ${f.estado}\n` +
          `La fecha limite no cambia: ${soloFecha(f.fecha_limite)}.`);
      });
    } catch (e) { return errorBD(e); }
  }
);

// ---------------------------------------------------------------------
// 6. registrar_respuesta
// ---------------------------------------------------------------------
server.registerTool(
  'registrar_respuesta',
  {
    annotations: { readOnlyHint: false },
    title: 'Registrar la respuesta de fondo',
    description:
      'Guarda la respuesta de fondo que un funcionario escribio para una PQRS y cierra el ' +
      'caso. Usala solo cuando el funcionario ya redacto la respuesta y te la dicta o te la ' +
      'pega: nunca redactes tu la respuesta de fondo ni inventes su contenido. Exige el nombre ' +
      'del funcionario responsable, que queda registrado. Una PQRS ya respondida no se puede ' +
      'volver a responder.',
    inputSchema: {
      radicado: radicadoValido,
      funcionario: z.string().trim().min(5, 'Escribe el nombre completo del funcionario')
        .describe('Nombre del funcionario que firma la respuesta. Es obligatorio'),
      texto: z.string().trim().min(20, 'La respuesta debe tener al menos 20 caracteres')
        .max(10000)
        .describe('Texto de la respuesta de fondo, redactado por el funcionario')
    }
  },
  async ({ radicado, funcionario, texto: cuerpo }) => {
    try {
      return await transaccion(async cliente => {
        // FOR UPDATE bloquea el radicado hasta terminar la transaccion.
        const previo = await cliente.query(SQL_EXISTE, [radicado]);
        if (!previo.rowCount) return error(`No existe ninguna PQRS con el radicado ${radicado}.`);
        if (previo.rows[0].estado === 'respondida') {
          return error(`La PQRS ${radicado} ya fue respondida y cerrada. No se puede responder dos veces.`);
        }
        const existente = await cliente.query('SELECT 1 FROM public.respuestas WHERE radicado = $1', [radicado]);
        if (existente.rowCount) return error('La PQRS ya tiene respuesta registrada. Revisar consistencia.');
        const r = await cliente.query(SQL_REGISTRAR_RESPUESTA, [radicado, funcionario, cuerpo]);
        if (r.rowCount !== 1) throw new Error('Respuesta no registrada');
        // El trigger cierra el caso y registra el evento; no lo duplicamos.
        const estado = await cliente.query(SQL_CONSULTAR, [radicado]);
        const f = estado.rows[0];
        if (!f || f.estado !== 'respondida' || !f.fecha_respuesta || f.responsable !== funcionario) {
          throw new Error('El disparador no confirmo el cierre');
        }
        const aTiempo = f.respondida_a_tiempo ? 'dentro del plazo legal' : 'FUERA del plazo legal';
        return texto(`Respuesta registrada para la PQRS ${radicado}.\nFuncionario: ${funcionario}\n` +
          `La PQRS quedo en estado respondida y se cerro ${aTiempo}.`);
      });
    } catch (e) { return errorBD(e); }
  }
);

// ---------------------------------------------------------------------
// 7. radicar_pqrs
// ---------------------------------------------------------------------
server.registerTool(
  'radicar_pqrs',
  {
    annotations: { readOnlyHint: false },
    title: 'Radicar una PQRS',
    description:
      'Registra una PQRS nueva de forma manual (sin agente ni envio SMTP) y devuelve su numero de ' +
      'radicado junto con la fecha limite de respuesta, calculada en dias habiles segun la Ley ' +
      '1755 de 2015. Usala cuando un funcionario de ventanilla necesite radicar una solicitud ' +
      'que no entro por el formulario web. Si es una denuncia anonima, marca anonima en true y ' +
      'no envies nombre ni correo: la entidad no puede guardar datos de quien la presenta.',
    inputSchema: {
      tipo: z.enum(TIPOS).describe('Tipo de PQRS. Define el plazo legal: 10 dias habiles para solicitud de informacion, 30 para consulta, 15 para el resto'),
      dependencia: dependenciaValida,
      asunto: z.string().trim().min(5).max(200)
        .describe('Resumen de la solicitud en una linea'),
      texto: z.string().trim().min(20).max(5000)
        .describe('Texto completo de la solicitud, tal como la presento el ciudadano'),
      canal: z.enum(['ventanilla', 'correo', 'telegram', 'redes', 'formulario']).default('ventanilla')
        .describe('Por donde llego la solicitud'),
      anonima: z.boolean().default(false)
        .describe('true para radicacion anonima. Se omiten los cuatro campos identificativos; no incluir identificadores en texto libre'),
      ciudadano: z.string().trim().min(5).max(120).optional()
        .describe('Nombre del ciudadano. Se omite si la radicacion es anonima'),
      correo_ciudadano: z.string().trim().email('El correo no tiene un formato valido').optional()
        .describe('Correo de contacto. Esta herramienta no envia acuse. Se omite si es anonima')
    }
  },
  async ({ tipo, dependencia, asunto, texto: cuerpo, canal, anonima, ciudadano, correo_ciudadano }) => {
    // Regla del caso: una denuncia anonima no guarda nada que identifique a
    // quien la presenta. Se descarta aqui, antes de llegar a la base, y la
    // restriccion chk_anonimato lo vuelve a impedir alla.
    const nombre = anonima ? null : (ciudadano ?? null);
    const correo = anonima ? null : (correo_ciudadano ?? null);

    if (!anonima && !nombre) {
      return error('Falta el nombre del ciudadano. Si la solicitud es una denuncia anonima, marca anonima en true.');
    }

    try {
    return await transaccion(async cliente => {
    const r = await cliente.query(SQL_RADICAR, [
      tipo, dependencia, asunto, cuerpo, canal, anonima, nombre, correo
    ]);
    if (r.rowCount !== 1) throw new Error('Radicacion no confirmada');
    const f = r.rows[0];
    await cliente.query("INSERT INTO public.eventos (radicado, evento, actor, detalle, fecha) VALUES ($1, 'radicada', 'funcionario (MCP)', 'Radicacion manual via MCP', now() AT TIME ZONE 'UTC')", [f.radicado]);
    const aviso = f.anonima
      ? '\nRadicacion anonima: cuatro campos identificativos omitidos; escalada a revision. El texto libre podria contener datos personales.'
      : '';

    return texto(
      `PQRS radicada.\n\n` +
      `Radicado: ${f.radicado}\n` +
      `Tipo: ${f.tipo}\n` +
      `Dependencia: ${f.dependencia_nombre}\n` +
      `Fecha limite de respuesta: ${soloFecha(f.fecha_limite)} ` +
      `(${f.dias_plazo} dias habiles, sin contar fines de semana ni festivos)` +
      aviso + '\nRadicacion manual: sin clasificacion IA, bitacora de agente ni notificacion SMTP.'
    );
    });
    } catch (e) { return errorBD(e); }
  }
);

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
return server;
}
const server = crearServidor();
async function main() {
  // Verificar conexion antes de anunciar disponibilidad.
  const cliente = await pool.connect();
  try {
    if (!cliente.connection.stream.encrypted || !cliente.connection.stream.authorized) throw new Error('TLS no verificado');
    await cliente.query('SELECT 1');
  } finally { cliente.release(); }
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // En stdio el canal de salida es del protocolo, asi que los mensajes
  // propios van por el canal de error.
  console.error('Servidor MCP de PQRS Villa Esperanza conectado.');
}

process.on('SIGINT', async () => {
  await pool.end();
  process.exit(0);
});

// El servidor solo arranca cuando este archivo se ejecuta directamente.
// Asi se puede importar desde un archivo de pruebas sin que intente
// conectarse a stdio, que es lo que hace probar-servidor.js.
const ejecutadoDirectamente =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (ejecutadoDirectamente) {
  main().catch(e => {
    console.error('El servidor no pudo arrancar:', e.code || e.name);
    process.exit(1);
  });
}

export { server, pool, crearServidor };
