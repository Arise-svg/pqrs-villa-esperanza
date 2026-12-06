// =====================================================================
// Caso 3: PQRS Villa Esperanza
// Pruebas de la herramienta obtener_dashboard_pqrs y del perfil MCP de
// solo lectura. NO ejecuta escrituras.
//
//   node probar-dashboard.js             -> A (unidad) + B (protocolo), sin base
//   node probar-dashboard.js --con-base  -> ademas C, contra PostgreSQL:
//        usa DASHBOARD_DATABASE_URL (rol dashboard_lector) para la
//        herramienta y DATABASE_URL, dentro de REPEATABLE READ READ ONLY,
//        solo para leer las vistas y comparar.
// =====================================================================

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  NOMBRE_HERRAMIENTA, normalizarDashboard, porcentajeUnDecimal, crearLectorDashboard
} from './herramienta-dashboard.js';
import {
  crearServidorDashboard, evaluarPrivilegios, verificarPrivilegioMinimo, SQL_PRIVILEGIOS
} from './servidor-dashboard.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const CON_BASE = process.argv.includes('--con-base');
const ESCRITURA = ['asignar_dependencia', 'registrar_respuesta', 'radicar_pqrs'];
let pasadas = 0, fallas = 0;

async function prueba(nombre, fn) {
  try { await fn(); pasadas++; console.log('OK   ' + nombre); }
  catch (e) { fallas++; console.log('FALLA ' + nombre + ' (' + (e.code || e.message || e.name) + ')'); }
}

// Datos SINTETICOS de prueba con la forma de fn_dashboard_pqrs(). No son
// datos reales ni se usan fuera de estas pruebas.
function crudoSintetico() {
  return {
    version_esquema: '1.0',
    generado_en: '2026-12-06T03:16:00.123456+00:00',
    tablero: { total_pqrs: 20, abiertas: 12, vencidas: 3, por_vencer_3_dias: 2,
      porcentaje_a_tiempo: 62.5, promedio_dias_habiles: 11.4, anonimas: 2, escaladas: 4 },
    cumplimiento: { respondidas: 8, a_tiempo: 5, fuera_de_plazo: 3, porcentaje_a_tiempo: 62.5 },
    por_tipo: [
      { tipo: 'peticion', total: 12, respondidas: 5, vencidas: 2, promedio_dias_habiles: 10.2 },
      { tipo: 'queja', total: 8, respondidas: 3, vencidas: 1, promedio_dias_habiles: null }
    ],
    por_dependencia: [
      { dependencia: 'Obras', total: 11, abiertas: 7, vencidas: 2, por_vencer: 1, porcentaje_a_tiempo: 0, promedio_dias_habiles: 15 },
      { dependencia: 'Salud', total: 9, abiertas: 5, vencidas: 1, por_vencer: 1, porcentaje_a_tiempo: 100, promedio_dias_habiles: 8.5 }
    ],
    vencidas: [
      { radicado: 'PQRS-2026-0102', dependencia: 'Obras', tipo: 'queja', fecha_limite: '2026-11-30', dias_habiles_de_mora: 0 },
      { radicado: 'PQRS-2026-0101', dependencia: 'Obras', tipo: 'peticion', fecha_limite: '2026-11-20', dias_habiles_de_mora: 4 },
      { radicado: 'PQRS-2026-0099', dependencia: 'Salud', tipo: 'peticion', fecha_limite: '2026-11-30', dias_habiles_de_mora: 0 }
    ]
  };
}

async function conectar(leer) {
  const servidor = crearServidorDashboard({ leer });
  const cliente = new Client({ name: 'pruebas-dashboard', version: '1.0.0' });
  const [c, s] = InMemoryTransport.createLinkedPair();
  await Promise.all([cliente.connect(c), servidor.connect(s)]);
  return { cliente, servidor };
}

// ---------------------------------------------------------------------
// A. Unidad
// ---------------------------------------------------------------------
console.log('--- A. Unidad (sin base)');

await prueba('Normalizacion: campos derivados y coherencia', () => {
  const d = normalizarDashboard(crudoSintetico());
  assert.equal(d.resumen.respondidas, 8);
  assert.equal(d.cumplimiento.porcentaje_fuera_de_plazo, 37.5);
  assert.equal(d.por_tipo[0].porcentaje_del_total, 60);
  assert.equal(d.por_dependencia[0].respondidas, 4);
  assert.equal(d.por_dependencia[0].abiertas_no_vencidas, 5);
  assert.equal(d.zona_horaria, 'America/Bogota');
  assert.equal(d.generado_en, '2026-12-06T03:16:00.123Z');
  assert.equal(d.coherencia.ok, true);
});

await prueba('NULL se conserva y no se convierte en cero', () => {
  const c = crudoSintetico();
  c.tablero.porcentaje_a_tiempo = null; c.tablero.promedio_dias_habiles = null;
  c.cumplimiento = { respondidas: 0, a_tiempo: 0, fuera_de_plazo: 0, porcentaje_a_tiempo: null };
  c.tablero.abiertas = 20;
  c.por_dependencia = [
    { dependencia: 'Obras', total: 11, abiertas: 11, vencidas: 2, por_vencer: 1, porcentaje_a_tiempo: null, promedio_dias_habiles: null },
    { dependencia: 'Salud', total: 9, abiertas: 9, vencidas: 1, por_vencer: 1, porcentaje_a_tiempo: null, promedio_dias_habiles: null }
  ];
  const d = normalizarDashboard(c);
  assert.equal(d.resumen.porcentaje_a_tiempo, null);
  assert.equal(d.resumen.promedio_dias_habiles, null);
  assert.equal(d.cumplimiento.porcentaje_fuera_de_plazo, null);
  assert.equal(d.por_dependencia[0].porcentaje_a_tiempo, null);
  assert.equal(d.por_tipo[1].promedio_dias_habiles, null);
});

await prueba('Denominador cero: sin porcentajes y listas vacias', () => {
  const d = normalizarDashboard({
    version_esquema: '1.0', generado_en: '2026-12-06T03:16:00Z',
    tablero: { total_pqrs: 0, abiertas: 0, vencidas: 0, por_vencer_3_dias: 0, porcentaje_a_tiempo: null, promedio_dias_habiles: null, anonimas: 0, escaladas: 0 },
    cumplimiento: { respondidas: 0, a_tiempo: 0, fuera_de_plazo: 0, porcentaje_a_tiempo: null },
    por_tipo: [], por_dependencia: [], vencidas: []
  });
  assert.equal(d.cumplimiento.porcentaje_a_tiempo, null);
  assert.equal(d.cumplimiento.porcentaje_fuera_de_plazo, null);
  assert.deepEqual(d.vencidas, []);
  assert.equal(d.coherencia.ok, true);
  assert.equal(porcentajeUnDecimal(3, 0), null);
});

await prueba('Redondeo de porcentajes a un decimal', () => {
  assert.equal(porcentajeUnDecimal(7, 13), 53.8);
  assert.equal(porcentajeUnDecimal(6, 13), 46.2);
  assert.equal(porcentajeUnDecimal(1, 16), 6.3);
  assert.equal(porcentajeUnDecimal(9, 37), 24.3);
  assert.equal(porcentajeUnDecimal(0, 5), 0);
});

await prueba('Vencidas: mora descendente y desempate por radicado', () => {
  const c = crudoSintetico();
  c.vencidas.push({ radicado: 'PQRS-2026-0001', dependencia: 'Salud', tipo: 'queja', fecha_limite: '2026-11-10', dias_habiles_de_mora: null });
  c.tablero.vencidas = 4; c.por_dependencia[1].vencidas = 2; c.por_dependencia[1].abiertas = 5;
  const d = normalizarDashboard(c);
  assert.deepEqual(d.vencidas.map(v => v.radicado),
    ['PQRS-2026-0101', 'PQRS-2026-0099', 'PQRS-2026-0102', 'PQRS-2026-0001']);
  assert.ok(d.coherencia.advertencias.some(a => a.includes('calendario')));
});

await prueba('Campos no autorizados se descartan', () => {
  const c = crudoSintetico();
  c.vencidas[0].asunto = 'Texto libre con datos personales';
  c.vencidas[0].ciudadano = 'Persona ficticia';
  c.vencidas[0].correo_ciudadano = 'ficticio@example.invalid';
  c.extra = { sql: 'select 1' };
  const d = normalizarDashboard(c);
  const texto = JSON.stringify(d);
  assert.ok(!texto.includes('asunto') && !texto.includes('ciudadano') && !texto.includes('extra'));
  assert.deepEqual(Object.keys(d.vencidas[0]).sort(),
    ['dependencia', 'dias_habiles_de_mora', 'fecha_limite', 'radicado', 'tipo']);
});

await prueba('Estructuras invalidas se rechazan', () => {
  const c1 = crudoSintetico(); c1.vencidas[0].radicado = 'PQRS-26-1';
  assert.throws(() => normalizarDashboard(c1));
  const c2 = crudoSintetico(); c2.tablero.total_pqrs = -1;
  assert.throws(() => normalizarDashboard(c2));
  const c3 = crudoSintetico(); delete c3.tablero;
  assert.throws(() => normalizarDashboard(c3));
  assert.throws(() => normalizarDashboard(null));
  const c4 = crudoSintetico(); c4.version_esquema = '2.0';
  assert.throws(() => normalizarDashboard(c4));
});

await prueba('Incoherencias se informan sin alterar los datos', () => {
  const c = crudoSintetico(); c.tablero.total_pqrs = 25;
  const d = normalizarDashboard(c);
  assert.equal(d.coherencia.ok, false);
  assert.equal(d.resumen.total_pqrs, 25);
  assert.ok(d.coherencia.advertencias.length >= 2);
});

await prueba('Lector: transaccion REPEATABLE READ READ ONLY y una sola consulta de datos', async () => {
  const sentencias = [];
  const clienteFalso = {
    query: async sql => { sentencias.push(sql); return { rows: [{ datos: crudoSintetico() }] }; },
    release: () => {}
  };
  const leer = crearLectorDashboard({ connect: async () => clienteFalso });
  const r = await leer();
  assert.equal(r.version_esquema, '1.0');
  assert.equal(sentencias[0], 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(sentencias.filter(s => /fn_dashboard_pqrs/.test(s)).length, 1);
  assert.equal(sentencias.at(-1), 'COMMIT');
  assert.ok(!sentencias.some(s => /\b(insert|update|delete|truncate|create|drop|alter|grant)\b/i.test(s)));
});

await prueba('Lector: ROLLBACK ante error', async () => {
  const sentencias = [];
  const clienteFalso = {
    query: async sql => { sentencias.push(sql); if (/fn_dashboard/.test(sql)) { const e = new Error('x'); e.code = '42501'; throw e; } return { rows: [] }; },
    release: () => {}
  };
  const leer = crearLectorDashboard({ connect: async () => clienteFalso });
  await assert.rejects(leer(), e => e.code === '42501');
  assert.equal(sentencias.at(-1), 'ROLLBACK');
});

await prueba('Privilegios: se rechaza una credencial administrativa', () => {
  const admin = { superusuario: false, bypassrls: true, tabla_pqrs: true, tabla_respuestas: true,
    tabla_eventos: true, ejecuta_funcion: true, solo_lectura: 'off' };
  assert.ok(evaluarPrivilegios(admin).length >= 4);
  const minimo = { superusuario: false, bypassrls: false, tabla_pqrs: false, tabla_respuestas: false,
    tabla_eventos: false, ejecuta_funcion: true, solo_lectura: 'on' };
  assert.deepEqual(evaluarPrivilegios(minimo), []);
});

// Codigo fuente sin los comentarios de linea (los comentarios explican
// precisamente lo que el codigo no hace).
function codigoSinComentarios(archivo) {
  return readFileSync(join(AQUI, archivo), 'utf8')
    .split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
}

await prueba('El perfil no importa servidor.js ni lee DATABASE_URL', () => {
  for (const archivo of ['servidor-dashboard.js', 'herramienta-dashboard.js', 'conexion.js']) {
    const fuente = codigoSinComentarios(archivo);
    assert.doesNotMatch(fuente, /from\s+['"]\.\/servidor\.js['"]/);
    assert.doesNotMatch(fuente, /from\s+['"]\.\/consultas\.js['"]/);
    for (const h of ESCRITURA) assert.ok(!fuente.includes(`'${h}'`), `${archivo} menciona ${h}`);
  }
  const perfil = codigoSinComentarios('servidor-dashboard.js');
  assert.doesNotMatch(perfil.replace(/DASHBOARD_DATABASE_URL/g, ''), /DATABASE_URL/);
});

// ---------------------------------------------------------------------
// B. Protocolo MCP (InMemoryTransport, lectura simulada)
// ---------------------------------------------------------------------
console.log('--- B. Protocolo (sin base)');
{
  let llamadas = 0;
  let modo = 'normal';
  const leer = async () => {
    llamadas++;
    if (modo === 'error') { const e = new Error('detalle interno'); e.code = '42501'; throw e; }
    if (modo === 'invalido') return { version_esquema: '1.0' };
    return crudoSintetico();
  };
  const { cliente, servidor } = await conectar(leer);
  const { tools } = await cliente.listTools();

  await prueba('Catalogo del perfil: exactamente una herramienta', () => {
    assert.deepEqual(tools.map(t => t.name), [NOMBRE_HERRAMIENTA]);
  });
  await prueba('Herramientas de escritura ausentes del catalogo', () => {
    for (const h of ESCRITURA) assert.ok(!tools.some(t => t.name === h));
    assert.ok(!tools.some(t => t.name === 'consultar_pqrs'));
  });
  await prueba('Anotaciones de solo lectura y outputSchema publicado', () => {
    const t = tools[0];
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.annotations.destructiveHint, false);
    assert.equal(t.outputSchema.type, 'object');
    assert.ok(t.outputSchema.properties.resumen && t.outputSchema.properties.vencidas);
  });
  await prueba('Invocacion: structuredContent validado y texto presente', async () => {
    const r = await cliente.callTool({ name: NOMBRE_HERRAMIENTA, arguments: {} });
    assert.notEqual(r.isError, true);
    assert.deepEqual(r.structuredContent, normalizarDashboard(crudoSintetico()));
    assert.match(r.content[0].text, /Total: 20/);
  });
  await prueba('Argumentos no previstos se rechazan sin consultar', async () => {
    const antes = llamadas;
    let rechazada = false;
    try {
      const r = await cliente.callTool({ name: NOMBRE_HERRAMIENTA, arguments: { sql: 'select 1' } });
      rechazada = r.isError === true;
    } catch { rechazada = true; }
    assert.ok(rechazada);
    assert.equal(llamadas, antes);
  });
  await prueba('Herramienta inexistente se rechaza', async () => {
    let rechazada = false;
    try {
      const r = await cliente.callTool({ name: 'radicar_pqrs', arguments: {} });
      rechazada = r.isError === true;
    } catch { rechazada = true; }
    assert.ok(rechazada);
  });
  await prueba('Error de base: isError con codigo y sin detalle interno', async () => {
    modo = 'error';
    const r = await cliente.callTool({ name: NOMBRE_HERRAMIENTA, arguments: {} });
    modo = 'normal';
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /42501/);
    assert.doesNotMatch(r.content[0].text, /detalle interno/);
    assert.equal(r.structuredContent, undefined);
  });
  await prueba('Estructura de base invalida: isError', async () => {
    modo = 'invalido';
    const r = await cliente.callTool({ name: NOMBRE_HERRAMIENTA, arguments: {} });
    modo = 'normal';
    assert.equal(r.isError, true);
  });
  await cliente.close(); await servidor.close();
}

// ---------------------------------------------------------------------
// C. Contra PostgreSQL (solo lectura)
// ---------------------------------------------------------------------
if (CON_BASE) {
  console.log('--- C. Contra PostgreSQL (solo lectura)');
  const { crearPool, verificarTLS } = await import('./conexion.js');
  const poolDashboard = crearPool('DASHBOARD_DATABASE_URL', { pool: { max: 2 } });
  const poolAdmin = crearPool('DATABASE_URL', { pool: { max: 2 } });
  const CONTEOS = `SELECT (SELECT count(*) FROM public.pqrs) AS pqrs,
    (SELECT count(*) FROM public.respuestas) AS respuestas, (SELECT count(*) FROM public.eventos) AS eventos,
    (SELECT count(*) FROM public.alertas) AS alertas, (SELECT count(*) FROM public.bitacora_agente) AS bitacora`;
  const num = v => (v === null || v === undefined ? null : Number(v));

  async function leerVistas() {
    const db = await poolAdmin.connect();
    try {
      await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const q = async sql => (await db.query(sql)).rows;
      const r = {
        tablero: (await q('SELECT * FROM public.vi_tablero'))[0],
        cumplimiento: (await q('SELECT * FROM public.vi_cumplimiento'))[0],
        por_tipo: await q('SELECT * FROM public.vi_por_tipo'),
        por_dependencia: await q('SELECT * FROM public.vi_por_dependencia'),
        vencidas: await q("SELECT radicado, dependencia, tipo, to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite, dias_habiles_de_mora FROM public.vi_vencidas ORDER BY dias_habiles_de_mora DESC NULLS LAST, radicado"),
        conteos: (await q(CONTEOS))[0]
      };
      await db.query('ROLLBACK');
      return r;
    } finally { db.release(); }
  }

  function comparar(d, v) {
    const t = v.tablero, c = v.cumplimiento;
    for (const k of ['total_pqrs', 'abiertas', 'vencidas', 'por_vencer_3_dias', 'porcentaje_a_tiempo', 'promedio_dias_habiles', 'anonimas', 'escaladas']) {
      assert.equal(d.resumen[k], num(t[k]), `vi_tablero.${k}`);
    }
    assert.equal(d.resumen.respondidas, num(c.respondidas), 'vi_cumplimiento.respondidas');
    for (const k of ['respondidas', 'a_tiempo', 'fuera_de_plazo', 'porcentaje_a_tiempo']) {
      assert.equal(d.cumplimiento[k], num(c[k]), `vi_cumplimiento.${k}`);
    }
    const tipos = new Map(v.por_tipo.map(f => [f.tipo, f]));
    assert.equal(d.por_tipo.length, tipos.size, 'vi_por_tipo filas');
    for (const f of d.por_tipo) {
      const e = tipos.get(f.tipo);
      for (const k of ['total', 'respondidas', 'vencidas', 'promedio_dias_habiles']) assert.equal(f[k], num(e[k]), `vi_por_tipo.${f.tipo}.${k}`);
    }
    const deps = new Map(v.por_dependencia.map(f => [f.dependencia, f]));
    assert.equal(d.por_dependencia.length, deps.size, 'vi_por_dependencia filas');
    for (const f of d.por_dependencia) {
      const e = deps.get(f.dependencia);
      for (const k of ['total', 'abiertas', 'vencidas', 'por_vencer', 'porcentaje_a_tiempo', 'promedio_dias_habiles']) assert.equal(f[k], num(e[k]), `vi_por_dependencia.${f.dependencia}.${k}`);
    }
    assert.deepEqual(d.vencidas, v.vencidas.map(f => ({ ...f, dias_habiles_de_mora: num(f.dias_habiles_de_mora) })), 'vi_vencidas');
  }

  try {
    await prueba('TLS cifrado y certificado verificado (credencial del dashboard)', () => verificarTLS(poolDashboard));
    await prueba('Credencial del dashboard: privilegio minimo', () => verificarPrivilegioMinimo(poolDashboard));
    await prueba('La credencial administrativa no pasaria la comprobacion', async () => {
      const r = await poolAdmin.query(SQL_PRIVILEGIOS);
      assert.ok(evaluarPrivilegios(r.rows[0]).length > 0);
    });
    await prueba('El rol del dashboard no puede leer public.pqrs', async () => {
      await assert.rejects(poolDashboard.query('SELECT 1 FROM public.pqrs LIMIT 1'), e => e.code === '42501');
    });
    await prueba('El rol del dashboard no puede leer las vistas directamente', async () => {
      await assert.rejects(poolDashboard.query('SELECT 1 FROM public.vi_tablero'), e => e.code === '42501');
    });

    const antes = (await poolAdmin.query(CONTEOS)).rows[0];
    const { cliente, servidor } = await conectar(crearLectorDashboard(poolDashboard));
    let datos;
    await prueba('Herramienta real: resultado estructurado valido', async () => {
      const r = await cliente.callTool({ name: NOMBRE_HERRAMIENTA, arguments: {} });
      assert.notEqual(r.isError, true, r.content?.[0]?.text);
      datos = r.structuredContent;
      assert.equal(datos.version_esquema, '1.0');
    });
    await prueba('Correspondencia campo a campo con las cinco vistas', async () => {
      // Lecturas en dos transacciones distintas: si n8n escribe entre ambas,
      // se reintenta hasta tres veces.
      let ultimoError;
      for (let i = 0; i < 3; i++) {
        const vistas = await leerVistas();
        try { comparar(datos, vistas); return; } catch (e) {
          ultimoError = e;
          datos = (await cliente.callTool({ name: NOMBRE_HERRAMIENTA, arguments: {} })).structuredContent;
        }
      }
      throw ultimoError;
    });
    await prueba('Coherencia entre totales', () => {
      assert.equal(datos.coherencia.ok, true, datos.coherencia.advertencias.join('; '));
    });
    await prueba('Sin datos personales en la respuesta', () => {
      const texto = JSON.stringify(datos);
      for (const campo of ['asunto', 'ciudadano', 'documento', 'correo', 'telefono', '"texto"']) assert.ok(!texto.includes(campo), campo);
    });
    await prueba('Conteos de tablas intactos', async () => {
      const despues = (await poolAdmin.query(CONTEOS)).rows[0];
      assert.deepEqual(despues, antes);
    });
    await cliente.close(); await servidor.close();
    console.log('Resumen leido:', JSON.stringify(datos?.resumen));
  } finally {
    await poolDashboard.end(); await poolAdmin.end();
  }
}

console.log(`${pasadas} pruebas pasadas, ${fallas} fallas`);
process.exitCode = fallas ? 1 : 0;
