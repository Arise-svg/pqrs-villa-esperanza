// Prueba de integracion de extremo a extremo (seccion 19.3):
// HTTP -> backend -> cliente MCP -> STDIO -> mcp/servidor-dashboard.js
//      -> TLS -> PostgreSQL (rol dashboard_lector).
//
// Requiere la migracion 08 aplicada y DASHBOARD_DATABASE_URL en el .env
// de la raiz. Solo lectura. Se ejecuta con:  npm run test:integracion
// (pruebas/integracion.env activa PQRS_INTEGRACION=1).
//
// La correspondencia campo a campo con las cinco vistas se comprueba en
// mcp/probar-dashboard.js --con-base, porque el backend web no debe
// conectarse a PostgreSQL ni siquiera para pruebas.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cargarConfiguracion } from '../src/configuracion.js';
import { ClienteMCP } from '../src/cliente-mcp.js';
import { CacheDashboard } from '../src/cache.js';
import { validarDashboard } from '../src/validaciones.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { pedir } from './utilidades.js';

const activa = process.env.PQRS_INTEGRACION === '1';
let cliente, servidor, puerto;

before(async () => {
  if (!activa) return;
  const config = cargarConfiguracion({});
  cliente = new ClienteMCP({ ...config.mcp, registro: { log() {}, error: m => console.error(m) } });
  const cache = new CacheDashboard({ cliente, validar: validarDashboard, ...config.cache, intervaloMinimoForzadoMs: 0 });
  servidor = crearAplicacion({ cliente, cache, rutaPublic: config.rutaPublic, registro: { log() {}, error() {} } });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  puerto = servidor.address().port;
});

after(async () => {
  if (!activa) return;
  servidor.closeAllConnections?.();
  await new Promise(r => servidor.close(r));
  await cliente.cerrar();
});

const opciones = { skip: activa ? false : 'Definir PQRS_INTEGRACION=1 (npm run test:integracion)' };

test('1. Datos reales obtenidos mediante MCP', opciones, async () => {
  const r = await pedir(puerto, '/api/dashboard?actualizar=1');
  assert.equal(r.estado, 200, r.cuerpo);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.meta.origen, 'mcp');
  assert.equal(r.json.meta.actualizado, true);
  assert.equal(r.json.error, null);
  validarDashboard(r.json.datos);
});

test('7. Coherencia entre totales', opciones, async () => {
  const { json } = await pedir(puerto, '/api/dashboard');
  const d = json.datos;
  assert.equal(d.coherencia.ok, true, d.coherencia.advertencias.join('; '));
  assert.equal(d.resumen.respondidas + d.resumen.abiertas, d.resumen.total_pqrs);
  assert.equal(d.cumplimiento.a_tiempo + d.cumplimiento.fuera_de_plazo, d.cumplimiento.respondidas);
  assert.equal(d.por_tipo.reduce((s, f) => s + f.total, 0), d.resumen.total_pqrs);
  assert.equal(d.por_dependencia.reduce((s, f) => s + f.total, 0), d.resumen.total_pqrs);
  assert.equal(d.vencidas.length, d.resumen.vencidas);
});

test('8-9. NULL y denominadores cero respetados', opciones, async () => {
  const { json } = await pedir(puerto, '/api/dashboard');
  const d = json.datos;
  if (d.cumplimiento.respondidas === 0) assert.equal(d.cumplimiento.porcentaje_a_tiempo, null);
  for (const f of d.por_dependencia) {
    if (f.respondidas === 0) assert.equal(f.porcentaje_a_tiempo, null, f.dependencia);
    if (f.porcentaje_a_tiempo === null) assert.equal(f.respondidas, 0, f.dependencia);
  }
});

test('Vencidas: radicados completos, orden por mora y radicado, sin datos personales', opciones, async () => {
  const { json, cuerpo } = await pedir(puerto, '/api/dashboard');
  const v = json.datos.vencidas;
  for (const f of v) assert.match(f.radicado, /^PQRS-\d{4}-\d{4}$/);
  for (let i = 1; i < v.length; i++) {
    const a = v[i - 1], b = v[i];
    assert.ok(a.dias_habiles_de_mora > b.dias_habiles_de_mora ||
      (a.dias_habiles_de_mora === b.dias_habiles_de_mora && a.radicado < b.radicado), `${a.radicado} / ${b.radicado}`);
  }
  assert.doesNotMatch(cuerpo, /asunto|ciudadano|documento|correo|telefono/);
});

test('Endpoints individuales coinciden con la respuesta consolidada', opciones, async () => {
  const { json } = await pedir(puerto, '/api/dashboard');
  const mapa = { resumen: 'resumen', cumplimiento: 'cumplimiento', tipos: 'por_tipo', dependencias: 'por_dependencia', vencidas: 'vencidas' };
  for (const [ruta, clave] of Object.entries(mapa)) {
    const r = await pedir(puerto, `/api/indicadores/${ruta}`);
    assert.deepEqual(r.json.datos, json.datos[clave], ruta);
  }
});

test('Estado MCP real: servidor de solo lectura con una herramienta', opciones, async () => {
  const { json } = await pedir(puerto, '/api/mcp/estado');
  const e = json.datos;
  assert.equal(e.estado, 'conectado');
  assert.equal(e.servidor.nombre, 'pqrs-villa-esperanza-dashboard');
  assert.equal(e.transporte, 'STDIO');
  assert.deepEqual(e.herramientas_habilitadas, ['obtener_dashboard_pqrs']);
  assert.ok(e.protocolo);
  assert.ok(e.ultima_consulta_exitosa);
});

test('Verificar conexion MCP: comprobacion real', opciones, async () => {
  const r = await pedir(puerto, '/api/mcp/verificar');
  assert.equal(r.estado, 200, r.cuerpo);
  assert.ok(r.json.datos.ping_ms >= 0);
  assert.equal(r.json.datos.herramienta, 'obtener_dashboard_pqrs');
  const h = await pedir(puerto, '/api/health');
  assert.equal(h.json.datos.mcp.conectada, true);
  assert.equal(h.json.datos.mcp.herramienta_operativa, true);
});
