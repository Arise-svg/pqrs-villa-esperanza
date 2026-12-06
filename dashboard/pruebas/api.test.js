// Pruebas de la API REST con un cliente MCP simulado (sin procesos ni base).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levantar, pedir, clienteSimulado } from './utilidades.js';
import { datosSinteticos } from './fixtures/datos-sinteticos.js';

test('/api/health distingue backend, sesion MCP, herramienta y ultima lectura sin invocar MCP', async () => {
  const app = await levantar();
  try {
    const r = await pedir(app.puerto, '/api/health');
    assert.equal(r.estado, 200);
    const d = r.json.datos;
    assert.equal(d.backend.disponible, true);
    assert.equal(d.mcp.sesion, 'conectado');
    assert.equal(d.mcp.herramienta_operativa, null);
    assert.equal(d.postgresql.ultima_consulta_exitosa, null);
    assert.equal(d.datos.disponibles, false);
    assert.equal(app.cliente.llamadas, 0);
    await pedir(app.puerto, '/api/dashboard');
    const r2 = await pedir(app.puerto, '/api/health');
    assert.equal(r2.json.datos.mcp.herramienta_operativa, true);
    assert.ok(r2.json.datos.postgresql.ultima_consulta_exitosa);
    assert.equal(r2.json.datos.datos.actualizados, true);
  } finally { await app.cerrar(); }
});

test('/api/dashboard entrega el sobre con estado, datos, fecha real y vigencia', async () => {
  const app = await levantar();
  try {
    const r = await pedir(app.puerto, '/api/dashboard');
    assert.equal(r.estado, 200);
    assert.match(r.cabeceras['content-type'], /application\/json/);
    assert.equal(r.cabeceras['cache-control'], 'no-store');
    assert.equal(r.json.ok, true);
    assert.deepEqual(r.json.datos, datosSinteticos());
    assert.equal(r.json.meta.origen, 'mcp');
    assert.equal(r.json.meta.actualizado, true);
    assert.equal(r.json.meta.herramienta, 'obtener_dashboard_pqrs');
    assert.ok(Date.parse(r.json.meta.obtenido_en));
    assert.equal(r.json.meta.generado_en, datosSinteticos().generado_en);
    assert.equal(r.json.error, null);
  } finally { await app.cerrar(); }
});

test('Endpoints individuales reutilizan la cache: una sola invocacion MCP', async () => {
  const app = await levantar();
  try {
    await pedir(app.puerto, '/api/dashboard');
    const esperado = { resumen: 'resumen', cumplimiento: 'cumplimiento', tipos: 'por_tipo', dependencias: 'por_dependencia', vencidas: 'vencidas' };
    for (const [ruta, clave] of Object.entries(esperado)) {
      const r = await pedir(app.puerto, `/api/indicadores/${ruta}`);
      assert.equal(r.estado, 200, ruta);
      assert.deepEqual(r.json.datos, datosSinteticos()[clave]);
      assert.equal(r.json.meta.origen, 'cache');
    }
    assert.equal(app.cliente.llamadas, 1);
  } finally { await app.cerrar(); }
});

test('Solicitudes simultaneas comparten una sola consulta MCP', async () => {
  const app = await levantar();
  try {
    const rs = await Promise.all(Array.from({ length: 8 }, () => pedir(app.puerto, '/api/dashboard')));
    assert.ok(rs.every(r => r.estado === 200));
    assert.equal(app.cliente.llamadas, 1);
  } finally { await app.cerrar(); }
});

test('actualizar=1 fuerza una nueva lectura; otros parametros se rechazan', async () => {
  const app = await levantar();
  try {
    await pedir(app.puerto, '/api/dashboard');
    await pedir(app.puerto, '/api/dashboard?actualizar=1');
    assert.equal(app.cliente.llamadas, 2);
    for (const q of ['?actualizar=2', '?herramienta=radicar_pqrs', '?sql=select%201', '?actualizar=1&x=1']) {
      const r = await pedir(app.puerto, '/api/dashboard' + q);
      assert.equal(r.estado, 400, q);
      assert.equal(r.json.error.codigo, 'parametro_no_permitido');
    }
    assert.equal(app.cliente.llamadas, 2);
  } finally { await app.cerrar(); }
});

test('Si falla una actualizacion se conservan los ultimos datos marcados como desactualizados', async () => {
  const app = await levantar();
  try {
    await pedir(app.puerto, '/api/dashboard');
    app.cliente.modo = 'falla';
    const r = await pedir(app.puerto, '/api/dashboard?actualizar=1');
    assert.equal(r.estado, 200);
    assert.equal(r.json.ok, true);
    assert.deepEqual(r.json.datos, datosSinteticos());
    assert.equal(r.json.meta.actualizado, false);
    assert.equal(r.json.meta.origen, 'cache');
    assert.equal(r.json.error.codigo, 'herramienta_error');
    assert.doesNotMatch(r.cuerpo, /42501|ruta\/secreta|detalle interno/);
  } finally { await app.cerrar(); }
});

test('Sin datos previos y con fallo: 503 con mensaje controlado y sin valores simulados', async () => {
  const cliente = clienteSimulado();
  cliente.modo = 'falla';
  const app = await levantar({ cliente });
  try {
    const r = await pedir(app.puerto, '/api/dashboard');
    assert.equal(r.estado, 503);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.datos, null);
    assert.equal(r.json.error.codigo, 'herramienta_error');
    assert.doesNotMatch(r.cuerpo, /42501|ruta\/secreta|stack|at .*\.js/);
  } finally { await app.cerrar(); }
});

test('Una respuesta que no cumple el esquema no llega al navegador', async () => {
  const cliente = clienteSimulado();
  cliente.modo = 'invalido';
  const app = await levantar({ cliente });
  try {
    const r = await pedir(app.puerto, '/api/dashboard');
    assert.equal(r.estado, 503);
    assert.equal(r.json.error.codigo, 'respuesta_no_valida');
    assert.equal(r.json.datos, null);
  } finally { await app.cerrar(); }
});

test('Solo se entregan los campos autorizados', async () => {
  const cliente = clienteSimulado();
  cliente.modo = 'extra';
  const app = await levantar({ cliente });
  try {
    const r = await pedir(app.puerto, '/api/dashboard');
    assert.equal(r.estado, 200);
    assert.doesNotMatch(r.cuerpo, /asunto|texto personal|"sql"/);
  } finally { await app.cerrar(); }
});

test('/api/mcp/estado y /api/mcp/verificar: informacion real y limite de frecuencia', async () => {
  const app = await levantar();
  try {
    const e = await pedir(app.puerto, '/api/mcp/estado');
    assert.equal(e.estado, 200);
    assert.equal(e.json.datos.transporte, 'STDIO');
    assert.equal(e.json.datos.numero_herramientas_habilitadas, 1);
    const v = await pedir(app.puerto, '/api/mcp/verificar');
    assert.equal(v.estado, 200);
    assert.equal(v.json.datos.ping_ms, 2);
    assert.equal(v.json.datos.herramienta, 'obtener_dashboard_pqrs');
    assert.equal(v.json.datos.coherencia_ok, true);
    assert.ok(Date.parse(v.json.datos.ultima_consulta_exitosa));
    assert.equal(app.cliente.llamadas, 1);
    const v2 = await pedir(app.puerto, '/api/mcp/verificar');
    assert.equal(v2.estado, 429);
  } finally { await app.cerrar(); }
});

test('HEAD responde sin cuerpo; rutas desconocidas responden 404 sin invocar MCP', async () => {
  const app = await levantar();
  try {
    const h = await pedir(app.puerto, '/api/health', { metodo: 'HEAD' });
    assert.equal(h.estado, 200);
    assert.equal(h.cuerpo, '');
    for (const ruta of ['/api/mcp/call', '/api/mcp/herramientas/radicar_pqrs', '/api/sql', '/api/indicadores/otro', '/api']) {
      const r = await pedir(app.puerto, ruta);
      assert.equal(r.estado, 404, ruta);
    }
    assert.equal(app.cliente.llamadas, 0);
  } finally { await app.cerrar(); }
});
