// Pruebas del cliente MCP (seccion 19.1) contra un servidor MCP falso por
// STDIO real. No usa base de datos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SUPPORTED_PROTOCOL_VERSIONS } from '@modelcontextprotocol/sdk/types.js';
import { ClienteMCP, ErrorMCP } from '../src/cliente-mcp.js';
import { validarDashboard } from '../src/validaciones.js';
import { HERRAMIENTAS_AUTORIZADAS, HERRAMIENTA_DASHBOARD } from '../src/configuracion.js';

const FALSO = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'servidor-mcp-falso.js');
const silencio = { log() {}, error() {} };

function crear(modo, extra = {}) {
  return new ClienteMCP({
    comando: process.execPath,
    args: [FALSO],
    env: { ...getDefaultEnvironment(), MODO_FALSO: modo },
    herramientasPermitidas: HERRAMIENTAS_AUTORIZADAS,
    tiempoMaximoMs: 5000,
    esperaBaseMs: 100,
    esperaMaximaMs: 400,
    registro: silencio,
    ...extra
  });
}

const vivo = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const esperar = ms => new Promise(r => setTimeout(r, ms));

test('1-4. Inicializa, conecta por STDIO, negocia el protocolo y obtiene el catalogo', async () => {
  const c = crear('normal');
  try {
    assert.equal(c.estado, 'desconectado');
    await c.conectar();
    assert.equal(c.estado, 'conectado');
    assert.equal(typeof c.pidProceso, 'number');
    const e = c.estadoPublico();
    assert.equal(e.transporte, 'STDIO');
    assert.ok(SUPPORTED_PROTOCOL_VERSIONS.includes(e.protocolo), `protocolo ${e.protocolo}`);
    assert.equal(e.servidor.nombre, 'servidor-falso-pruebas');
    assert.deepEqual(e.herramientas_habilitadas, [HERRAMIENTA_DASHBOARD]);
    assert.equal(e.numero_herramientas_habilitadas, 1);
    assert.match(e.sdk, /^1\.32\./);
  } finally { await c.cerrar(); }
});

test('5-6. Invoca la herramienta autorizada y valida el resultado estructurado', async () => {
  const c = crear('normal');
  try {
    const r = await c.invocar(HERRAMIENTA_DASHBOARD);
    const d = validarDashboard(r.datos);
    assert.equal(d.resumen.total_pqrs, 20);
    assert.equal(c.ultimaInvocacion.ok, true);
    assert.equal(c.ultimaInvocacion.herramienta, HERRAMIENTA_DASHBOARD);
    assert.ok(c.ultimaInvocacion.duracion_ms >= 0);
  } finally { await c.cerrar(); }
});

test('Una sola invocacion en curso: solicitudes simultaneas comparten la promesa', async () => {
  const c = crear('normal');
  try {
    await c.conectar();
    const p1 = c.invocar(HERRAMIENTA_DASHBOARD);
    const p2 = c.invocar(HERRAMIENTA_DASHBOARD);
    assert.equal(p1, p2);
    await p1;
  } finally { await c.cerrar(); }
});

test('Rechaza herramientas no autorizadas sin iniciar ningun proceso', async () => {
  const c = crear('normal');
  for (const h of ['radicar_pqrs', 'asignar_dependencia', 'registrar_respuesta', 'consultar_pqrs', '../x']) {
    await assert.rejects(c.invocar(h), e => e instanceof ErrorMCP && e.codigo === 'herramienta_no_autorizada');
  }
  assert.equal(c.estado, 'desconectado');
  assert.equal(c.pidProceso, null);
  await c.cerrar();
});

test('7. Detecta respuestas MCP marcadas como error', async () => {
  const c = crear('error');
  try {
    await assert.rejects(c.invocar(HERRAMIENTA_DASHBOARD), e => e.codigo === 'herramienta_error' && !/42501/.test(e.message));
    assert.equal(c.ultimaInvocacion.ok, false);
  } finally { await c.cerrar(); }
});

test('Rechaza un servidor que publica herramientas de escritura y cierra su proceso', async () => {
  const c = crear('escritura');
  await assert.rejects(c.conectar(), e => e.codigo === 'catalogo_no_autorizado');
  assert.notEqual(c.estado, 'conectado');
  assert.equal(c.pidProceso, null);
  await c.cerrar();
});

test('8-9. Maneja la desconexion inesperada y se reconecta de forma controlada', async () => {
  const c = crear('muere');
  try {
    await c.conectar();
    const pid = c.pidProceso;
    await assert.rejects(c.invocar(HERRAMIENTA_DASHBOARD));
    for (let i = 0; i < 50 && c.estado !== 'conectado'; i++) await esperar(100);
    assert.equal(c.estado, 'conectado');
    assert.equal(c.estadoPublico().reconexiones, 1);
    assert.notEqual(c.pidProceso, pid);
    assert.equal(vivo(pid), false);
  } finally { await c.cerrar(); }
});

test('Tiempo agotado: error controlado y reinicio del proceso', async () => {
  const c = crear('lento', { tiempoMaximoMs: 600 });
  try {
    await c.conectar();
    const pid = c.pidProceso;
    await assert.rejects(c.invocar(HERRAMIENTA_DASHBOARD), e => e.codigo === 'tiempo_agotado');
    for (let i = 0; i < 50 && vivo(pid); i++) await esperar(100);
    assert.equal(vivo(pid), false);
  } finally { await c.cerrar(); }
});

test('Tras un fallo no lanza un proceso nuevo en cada solicitud (espera exponencial)', async () => {
  const c = new ClienteMCP({
    comando: process.execPath,
    args: [join(dirname(FALSO), 'no-existe.js')],
    herramientasPermitidas: HERRAMIENTAS_AUTORIZADAS,
    tiempoMaximoMs: 2000, esperaBaseMs: 5000, maxReintentos: 2, registro: silencio
  });
  await assert.rejects(c.conectar());
  await assert.rejects(c.invocar(HERRAMIENTA_DASHBOARD), e => e.codigo === 'mcp_no_disponible' && e.detalleInterno === 'Reintento en espera');
  await c.cerrar();
});

test('10. Cierra el cliente y el proceso sin dejar procesos huerfanos', async () => {
  const c = crear('normal');
  await c.conectar();
  const pid = c.pidProceso;
  assert.equal(vivo(pid), true);
  await c.cerrar();
  for (let i = 0; i < 30 && vivo(pid); i++) await esperar(100);
  assert.equal(vivo(pid), false);
  assert.equal(c.estado, 'cerrado');
  await assert.rejects(c.invocar(HERRAMIENTA_DASHBOARD), e => e.codigo === 'cliente_cerrado');
});

test('El proceso hijo no hereda variables con credenciales', async () => {
  const antes = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://usuario_prueba:clave_ficticia@localhost:5432/base_prueba';
  try {
    const c = new ClienteMCP({ args: [FALSO], herramientasPermitidas: HERRAMIENTAS_AUTORIZADAS, registro: silencio });
    assert.equal('DATABASE_URL' in c.env, false);
    assert.equal('DASHBOARD_DATABASE_URL' in c.env, false);
  } finally {
    if (antes === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = antes;
  }
});
