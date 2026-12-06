// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Herramienta MCP obtener_dashboard_pqrs (solo lectura).
//
// Devuelve en una sola invocacion los indicadores del dashboard web,
// leidos de las cinco vistas existentes (vi_tablero, vi_cumplimiento,
// vi_por_tipo, vi_por_dependencia y vi_vencidas) a traves de la funcion
// public.fn_dashboard_pqrs(), dentro de una transaccion
// REPEATABLE READ READ ONLY.
//
// Solo la registra servidor-dashboard.js. El servidor principal
// (servidor.js) conserva sus siete herramientas originales.
//
// Este modulo no tiene efectos al importarse: no lee el .env ni abre
// conexiones. Asi se prueba sin base de datos.
//
// Reglas de los datos:
//   - NULL se conserva. Un porcentaje con denominador cero es null.
//   - Ninguna cifra se escribe en el codigo.
//   - Vencidas: solo radicado, dependencia, tipo, fecha_limite y
//     dias_habiles_de_mora. Ningun dato personal ni el asunto.
//   - Los campos que no estan en el esquema se descartan.
// =====================================================================

import { z } from 'zod';

export const NOMBRE_HERRAMIENTA = 'obtener_dashboard_pqrs';
export const VERSION_ESQUEMA = '1.0';
export const ZONA_HORARIA = 'America/Bogota';
export const SQL_DASHBOARD = 'select public.fn_dashboard_pqrs() as datos';

const RADICADO = /^PQRS-\d{4}-\d{4}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------
// Esquema de lo que devuelve la base (entrada de la normalizacion).
// jsonb llega como numeros; por prudencia se aceptan tambien cadenas
// numericas y se convierten.
// ---------------------------------------------------------------------
const numeroCrudo = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)])
  .transform(v => Number(v))
  .refine(Number.isFinite, 'Numero no finito');
const conteoCrudo = numeroCrudo.refine(v => Number.isInteger(v) && v >= 0, 'Conteo no valido');
const decimalCrudo = numeroCrudo.nullable();
const textoCorto = z.string().trim().min(1).max(80);

const esquemaCrudo = z.object({
  version_esquema: z.literal(VERSION_ESQUEMA),
  generado_en: z.string().min(10).max(40),
  tablero: z.object({
    total_pqrs: conteoCrudo,
    abiertas: conteoCrudo,
    vencidas: conteoCrudo,
    por_vencer_3_dias: conteoCrudo,
    porcentaje_a_tiempo: decimalCrudo,
    promedio_dias_habiles: decimalCrudo,
    anonimas: conteoCrudo,
    escaladas: conteoCrudo
  }),
  cumplimiento: z.object({
    respondidas: conteoCrudo,
    a_tiempo: conteoCrudo,
    fuera_de_plazo: conteoCrudo,
    porcentaje_a_tiempo: decimalCrudo
  }),
  por_tipo: z.array(z.object({
    tipo: textoCorto,
    total: conteoCrudo,
    respondidas: conteoCrudo,
    vencidas: conteoCrudo,
    promedio_dias_habiles: decimalCrudo
  })).max(100),
  por_dependencia: z.array(z.object({
    dependencia: textoCorto,
    total: conteoCrudo,
    abiertas: conteoCrudo,
    vencidas: conteoCrudo,
    por_vencer: conteoCrudo,
    porcentaje_a_tiempo: decimalCrudo,
    promedio_dias_habiles: decimalCrudo
  })).max(100),
  vencidas: z.array(z.object({
    radicado: z.string().regex(RADICADO),
    dependencia: textoCorto,
    tipo: textoCorto,
    fecha_limite: z.string().regex(FECHA),
    // Puede ser null si el calendario no cubre la fecha.
    dias_habiles_de_mora: conteoCrudo.nullable()
  })).max(5000)
});

// ---------------------------------------------------------------------
// Esquema de salida de la herramienta (outputSchema). Es el contrato que
// valida el SDK en el servidor y en el cliente, y el backend web vuelve a
// validar con un esquema equivalente.
// ---------------------------------------------------------------------
const conteo = z.number().int().nonnegative();
const porcentaje = z.number().min(0).max(100).nullable();
const promedio = z.number().nonnegative().nullable();

export const esquemaSalida = {
  version_esquema: z.literal(VERSION_ESQUEMA),
  generado_en: z.string().describe('Instante de la lectura en PostgreSQL, ISO 8601 en UTC'),
  zona_horaria: z.literal(ZONA_HORARIA),
  resumen: z.object({
    total_pqrs: conteo,
    respondidas: conteo,
    abiertas: conteo,
    vencidas: conteo,
    por_vencer_3_dias: conteo,
    porcentaje_a_tiempo: porcentaje,
    promedio_dias_habiles: promedio,
    anonimas: conteo,
    escaladas: conteo
  }),
  cumplimiento: z.object({
    respondidas: conteo,
    a_tiempo: conteo,
    fuera_de_plazo: conteo,
    porcentaje_a_tiempo: porcentaje,
    porcentaje_fuera_de_plazo: porcentaje
  }),
  por_tipo: z.array(z.object({
    tipo: z.string(),
    total: conteo,
    respondidas: conteo,
    vencidas: conteo,
    promedio_dias_habiles: promedio,
    porcentaje_del_total: porcentaje
  })),
  por_dependencia: z.array(z.object({
    dependencia: z.string(),
    total: conteo,
    respondidas: conteo.nullable(),
    abiertas: conteo,
    abiertas_no_vencidas: conteo.nullable(),
    vencidas: conteo,
    por_vencer: conteo,
    porcentaje_a_tiempo: porcentaje,
    promedio_dias_habiles: promedio
  })),
  vencidas: z.array(z.object({
    radicado: z.string(),
    dependencia: z.string(),
    tipo: z.string(),
    fecha_limite: z.string(),
    dias_habiles_de_mora: conteo.nullable()
  })),
  coherencia: z.object({
    ok: z.boolean(),
    advertencias: z.array(z.string())
  })
};

export const esquemaSalidaObjeto = z.object(esquemaSalida);

// Porcentaje con un decimal, redondeo hacia arriba en .5 como round() de
// PostgreSQL para valores positivos. Se calcula sobre enteros (x1000)
// para no arrastrar errores de coma flotante.
export function porcentajeUnDecimal(parte, total) {
  if (!Number.isInteger(parte) || !Number.isInteger(total) || total <= 0) return null;
  return Math.round((parte * 1000) / total) / 10;
}

function compararVencidas(a, b) {
  const ma = a.dias_habiles_de_mora, mb = b.dias_habiles_de_mora;
  if (ma !== mb) {
    if (ma === null) return 1;
    if (mb === null) return -1;
    return mb - ma;
  }
  return a.radicado < b.radicado ? -1 : a.radicado > b.radicado ? 1 : 0;
}

function instanteISO(texto) {
  const d = new Date(texto);
  if (Number.isNaN(d.getTime())) throw new Error('generado_en no es una fecha valida');
  return d.toISOString();
}

// Convierte la respuesta cruda de fn_dashboard_pqrs() en la salida de la
// herramienta. Lanza un error si la estructura no es la esperada.
export function normalizarDashboard(crudo) {
  const d = esquemaCrudo.parse(crudo);
  const t = d.tablero, c = d.cumplimiento;
  const advertencias = [];

  const resumen = {
    total_pqrs: t.total_pqrs,
    respondidas: c.respondidas,
    abiertas: t.abiertas,
    vencidas: t.vencidas,
    por_vencer_3_dias: t.por_vencer_3_dias,
    porcentaje_a_tiempo: t.porcentaje_a_tiempo,
    promedio_dias_habiles: t.promedio_dias_habiles,
    anonimas: t.anonimas,
    escaladas: t.escaladas
  };

  const cumplimiento = {
    respondidas: c.respondidas,
    a_tiempo: c.a_tiempo,
    fuera_de_plazo: c.fuera_de_plazo,
    porcentaje_a_tiempo: c.porcentaje_a_tiempo,
    porcentaje_fuera_de_plazo: porcentajeUnDecimal(c.fuera_de_plazo, c.respondidas)
  };
  // vi_cumplimiento devuelve NULL con cero respondidas; se respeta.
  if (c.respondidas === 0) cumplimiento.porcentaje_fuera_de_plazo = null;

  const por_tipo = d.por_tipo.map(f => ({
    tipo: f.tipo,
    total: f.total,
    respondidas: f.respondidas,
    vencidas: f.vencidas,
    promedio_dias_habiles: f.promedio_dias_habiles,
    porcentaje_del_total: porcentajeUnDecimal(f.total, t.total_pqrs)
  }));

  const por_dependencia = d.por_dependencia.map(f => {
    const respondidas = f.total - f.abiertas;
    const noVencidas = f.abiertas - f.vencidas;
    if (respondidas < 0) advertencias.push(`Dependencia ${f.dependencia}: abiertas mayor que total`);
    if (noVencidas < 0) advertencias.push(`Dependencia ${f.dependencia}: vencidas mayor que abiertas`);
    return {
      dependencia: f.dependencia,
      total: f.total,
      respondidas: respondidas >= 0 ? respondidas : null,
      abiertas: f.abiertas,
      abiertas_no_vencidas: noVencidas >= 0 ? noVencidas : null,
      vencidas: f.vencidas,
      por_vencer: f.por_vencer,
      porcentaje_a_tiempo: f.porcentaje_a_tiempo,
      promedio_dias_habiles: f.promedio_dias_habiles
    };
  });

  const vencidas = d.vencidas.map(f => ({
    radicado: f.radicado,
    dependencia: f.dependencia,
    tipo: f.tipo,
    fecha_limite: f.fecha_limite,
    dias_habiles_de_mora: f.dias_habiles_de_mora
  })).sort(compararVencidas);

  // Comprobaciones de coherencia. No alteran los datos: se informan.
  const suma = (lista, campo) => lista.reduce((s, f) => s + f[campo], 0);
  if (suma(por_tipo, 'total') !== resumen.total_pqrs) {
    advertencias.push('La suma por tipo no coincide con el total de PQRS');
  }
  if (suma(por_dependencia, 'total') !== resumen.total_pqrs) {
    advertencias.push('La suma por dependencia no coincide con el total de PQRS');
  }
  if (c.a_tiempo + c.fuera_de_plazo !== c.respondidas) {
    advertencias.push('A tiempo mas fuera de plazo no coincide con respondidas');
  }
  if (resumen.respondidas + resumen.abiertas !== resumen.total_pqrs) {
    advertencias.push('Respondidas mas abiertas no coincide con el total de PQRS');
  }
  if (vencidas.length !== resumen.vencidas) {
    advertencias.push('La lista de vencidas no coincide con el conteo de vencidas');
  }
  if (suma(por_dependencia, 'vencidas') !== resumen.vencidas) {
    advertencias.push('La suma de vencidas por dependencia no coincide con el total');
  }
  if (vencidas.some(f => f.dias_habiles_de_mora === null)) {
    advertencias.push('Hay vencidas sin dias habiles de mora: revisar el calendario');
  }

  const salida = {
    version_esquema: VERSION_ESQUEMA,
    generado_en: instanteISO(d.generado_en),
    zona_horaria: ZONA_HORARIA,
    resumen,
    cumplimiento,
    por_tipo,
    por_dependencia,
    vencidas,
    coherencia: { ok: advertencias.length === 0, advertencias }
  };
  return esquemaSalidaObjeto.parse(salida);
}

function textoResumen(d) {
  const r = d.resumen;
  const pct = v => (v === null ? 'sin datos' : `${v} %`);
  return [
    `Indicadores del dashboard PQRS (lectura ${d.generado_en})`,
    `Total: ${r.total_pqrs} | Respondidas: ${r.respondidas} | Abiertas: ${r.abiertas}`,
    `Vencidas: ${r.vencidas} | Por vencer en 3 dias habiles: ${r.por_vencer_3_dias}`,
    `Cumplimiento: ${pct(r.porcentaje_a_tiempo)} | Promedio: ${r.promedio_dias_habiles ?? 'sin datos'} dias habiles`,
    `Anonimas: ${r.anonimas} | Escaladas: ${r.escaladas}`,
    `Tipos: ${d.por_tipo.length} | Dependencias: ${d.por_dependencia.length} | Vencidas listadas: ${d.vencidas.length}`,
    d.coherencia.ok ? 'Coherencia: correcta' : `Coherencia: ${d.coherencia.advertencias.length} advertencias`,
    'Datos completos en structuredContent.'
  ].join('\n');
}

function codigoSeguro(e) {
  const codigo = e && typeof e.code === 'string' ? e.code : '';
  return /^[0-9A-Z]{5}$/.test(codigo) ? codigo : 'ERROR_BD';
}

function error(texto) {
  return { content: [{ type: 'text', text: texto }], isError: true };
}

// Crea la funcion de lectura: una transaccion REPEATABLE READ READ ONLY
// con una sola sentencia.
export function crearLectorDashboard(pool, { tiempoMaximoMs = 10000 } = {}) {
  const ms = Number.isInteger(tiempoMaximoMs) && tiempoMaximoMs >= 1000 && tiempoMaximoMs <= 60000
    ? tiempoMaximoMs : 10000;
  return async function leer() {
    const cliente = await pool.connect();
    let falloRollback;
    try {
      await cliente.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await cliente.query(`SET LOCAL statement_timeout = ${ms}`);
      await cliente.query('SET LOCAL search_path TO pg_catalog, public');
      const r = await cliente.query(SQL_DASHBOARD);
      await cliente.query('COMMIT');
      return r.rows[0]?.datos ?? null;
    } catch (e) {
      try { await cliente.query('ROLLBACK'); } catch (r) { falloRollback = r; }
      throw e;
    } finally {
      cliente.release(falloRollback);
    }
  };
}

// Registra la herramienta en un McpServer. leer() devuelve el jsonb
// crudo de fn_dashboard_pqrs().
export function registrarHerramientaDashboard(server, { leer }) {
  if (typeof leer !== 'function') throw new Error('Falta la funcion de lectura');
  return server.registerTool(
    NOMBRE_HERRAMIENTA,
    {
      title: 'Indicadores del dashboard PQRS',
      description:
        'Devuelve en una sola lectura consistente los indicadores agregados del dashboard web: ' +
        'resumen general, cumplimiento de plazos, distribucion por tipo y por dependencia, y la ' +
        'lista de PQRS vencidas (radicado, dependencia, tipo, fecha limite y dias habiles de mora). ' +
        'Solo lectura. No recibe parametros. No devuelve datos personales ni asuntos.',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      inputSchema: z.object({}).strict(),
      outputSchema: esquemaSalida
    },
    async () => {
      let crudo;
      try {
        crudo = await leer();
      } catch (e) {
        const codigo = codigoSeguro(e);
        console.error('Error PostgreSQL:', codigo);
        return error(`No se pudieron obtener los indicadores (${codigo}).`);
      }
      let datos;
      try {
        datos = normalizarDashboard(crudo);
      } catch {
        console.error('Respuesta de fn_dashboard_pqrs no valida');
        return error('La base devolvio una estructura de indicadores no valida.');
      }
      return {
        content: [{ type: 'text', text: textoResumen(datos) }],
        structuredContent: datos
      };
    }
  );
}
