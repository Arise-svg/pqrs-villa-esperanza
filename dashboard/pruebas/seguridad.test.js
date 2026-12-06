// Pruebas de seguridad (seccion 19.2). Ninguna ejecuta escrituras: el
// bloqueo de escritura se comprueba con el catalogo, la lista cerrada y
// la ausencia de rutas que permitan elegir herramientas o SQL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, symlinkSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { levantar, pedir } from './utilidades.js';
import { RAIZ_DASHBOARD, RUTA_PUBLIC, cargarConfiguracion, HERRAMIENTAS_AUTORIZADAS } from '../src/configuracion.js';
import { resolverEstatico, LimitadorSolicitudes, CSP } from '../src/seguridad.js';
import { ClienteMCP } from '../src/cliente-mcp.js';
import { escaparCeldaCSV, construirCSV } from '../public/js/exportar.js';

function archivos(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}

test('1-2. Lista cerrada: solo obtener_dashboard_pqrs; las escrituras se rechazan en el cliente', async () => {
  assert.deepEqual([...HERRAMIENTAS_AUTORIZADAS], ['obtener_dashboard_pqrs']);
  const c = new ClienteMCP({ args: ['x.js'], herramientasPermitidas: HERRAMIENTAS_AUTORIZADAS, registro: { log() {}, error() {} } });
  for (const h of ['asignar_dependencia', 'registrar_respuesta', 'radicar_pqrs']) {
    await assert.rejects(c.invocar(h), e => e.codigo === 'herramienta_no_autorizada');
  }
  assert.equal(c.pidProceso, null);
  await c.cerrar();
});

test('3. No hay rutas para SQL ni para herramientas arbitrarias', async () => {
  const app = await levantar();
  try {
    for (const ruta of ['/api/mcp/call', '/api/sql', '/api/query', '/api/mcp/call?name=radicar_pqrs', '/api/dashboard?sql=select']) {
      const r = await pedir(app.puerto, ruta);
      assert.ok([400, 404].includes(r.estado), `${ruta} -> ${r.estado}`);
    }
    assert.equal(app.cliente.llamadas, 0);
  } finally { await app.cerrar(); }
});

test('4. El frontend no contiene DATABASE_URL, cadenas de conexion ni SQL', () => {
  for (const f of archivos(RUTA_PUBLIC).filter(p => !p.includes(`${'vendor'}`))) {
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /DATABASE_URL|postgres(ql)?:\/\/|supabase\.co|PGPASSWORD|service_role/i, f);
    assert.doesNotMatch(t, /\bselect\s+[\w*,\s]+\s+from\b|\binsert\s+into\b|\bupdate\s+\w+\s+set\b/i, f);
  }
});

test('El backend web no se conecta a PostgreSQL ni lee el .env', () => {
  const pkg = JSON.parse(readFileSync(join(RAIZ_DASHBOARD, 'package.json'), 'utf8'));
  assert.equal('pg' in (pkg.dependencies || {}), false);
  assert.equal('dotenv' in (pkg.dependencies || {}), false);
  for (const f of [...archivos(join(RAIZ_DASHBOARD, 'src')), join(RAIZ_DASHBOARD, 'servidor.js')]) {
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /from\s+['"]pg['"]|from\s+['"]dotenv['"]|\.env['"]/, f);
    assert.doesNotMatch(t, /process\.env\.(DATABASE_URL|DASHBOARD_DATABASE_URL)/, f);
  }
});

test('5. Las respuestas HTTP no contienen credenciales ni rutas internas', async () => {
  const app = await levantar();
  try {
    for (const ruta of ['/api/health', '/api/dashboard', '/api/mcp/estado', '/api/mcp/verificar', '/api/no-existe']) {
      const r = await pedir(app.puerto, ruta);
      assert.doesNotMatch(r.cuerpo, /DATABASE_URL|postgres(ql)?:\/\/|password|contrasena|servidor-dashboard\.js|node_modules/i, ruta);
      assert.ok(!r.cuerpo.includes(RAIZ_DASHBOARD), ruta);
    }
  } finally { await app.cerrar(); }
});

test('6-7. No se accede a .env ni se recorren directorios', async () => {
  const app = await levantar();
  try {
    const intentos = [
      '/.env', '/../.env', '/../../.env', '/%2e%2e/%2e%2e/.env', '/..%2f..%2f.env', '/css/../../servidor.js',
      '/js/..%5c..%5cservidor.js', '/%2e%2e%2fpackage.json', '/index.html%00.js', '/.git/config',
      '/../mcp/servidor.js', '/js/%252e%252e/app.js', '/src/seguridad.js', '/package.json', '/vendor/../../servidor.js'
    ];
    for (const ruta of intentos) {
      const r = await pedir(app.puerto, ruta);
      assert.ok([400, 404].includes(r.estado), `${ruta} -> ${r.estado}`);
      assert.doesNotMatch(r.cuerpo, /DATABASE_URL|import |"dependencies"/, ruta);
    }
    const doble = await pedir(app.puerto, '//etc/passwd');
    assert.equal(doble.estado, 400);
  } finally { await app.cerrar(); }
});

test('Enlaces simbolicos dentro de public/ no se sirven', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pqrs-public-'));
  try {
    mkdirSync(join(dir, 'js'));
    writeFileSync(join(dir, 'secreto.txt'), 'x');
    writeFileSync(join(dir, 'js', 'ok.js'), 'ok');
    symlinkSync(join(dir, 'secreto.txt'), join(dir, 'js', 'enlace.js'));
    assert.ok(await resolverEstatico(dir, '/js/ok.js'));
    assert.equal(await resolverEstatico(dir, '/js/enlace.js'), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('8. Metodos distintos de GET y HEAD se rechazan con 405', async () => {
  const app = await levantar();
  try {
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE']) {
      const r = await pedir(app.puerto, '/api/dashboard', { metodo });
      assert.equal(r.estado, 405, metodo);
      assert.equal(r.cabeceras.allow, 'GET, HEAD');
    }
    assert.equal(app.cliente.llamadas, 0);
  } finally { await app.cerrar(); }
});

test('9. Escucha solo en 127.0.0.1 y valida Host y Origin', async () => {
  const antes = process.env.HOST;
  process.env.HOST = '0.0.0.0';
  try { assert.equal(cargarConfiguracion(process.env).host, '127.0.0.1'); }
  finally { if (antes === undefined) delete process.env.HOST; else process.env.HOST = antes; }
  assert.throws(() => cargarConfiguracion({ PUERTO_DASHBOARD: '80' }));
  assert.throws(() => cargarConfiguracion({ PUERTO_DASHBOARD: '8080;rm' }));

  const app = await levantar();
  try {
    assert.equal(app.servidor.address().address, '127.0.0.1');
    const malo = await pedir(app.puerto, '/api/health', { cabeceras: { host: 'atacante.example:80' } });
    assert.equal(malo.estado, 421);
    const otroPuerto = await pedir(app.puerto, '/api/health', { cabeceras: { host: '127.0.0.1:9' } });
    assert.equal(otroPuerto.estado, 421);
    const local = await pedir(app.puerto, '/api/health', { cabeceras: { host: `localhost:${app.puerto}` } });
    assert.equal(local.estado, 200);
    const origen = await pedir(app.puerto, '/api/health', { cabeceras: { origin: 'https://atacante.example' } });
    assert.equal(origen.estado, 403);
    const sitio = await pedir(app.puerto, '/api/health', { cabeceras: { 'sec-fetch-site': 'cross-site' } });
    assert.equal(sitio.estado, 403);
    assert.equal(malo.cabeceras['access-control-allow-origin'], undefined);
  } finally { await app.cerrar(); }
});

test('Cabeceras de seguridad y CSP sin unsafe-inline', async () => {
  const app = await levantar();
  try {
    for (const ruta of ['/', '/api/health']) {
      const r = await pedir(app.puerto, ruta);
      assert.equal(r.cabeceras['content-security-policy'], CSP);
      assert.equal(r.cabeceras['x-content-type-options'], 'nosniff');
      assert.equal(r.cabeceras['referrer-policy'], 'no-referrer');
      assert.equal(r.cabeceras['x-frame-options'], 'DENY');
      assert.equal(r.cabeceras['access-control-allow-origin'], undefined);
    }
    assert.doesNotMatch(CSP, /unsafe-inline|unsafe-eval|\*/);
    assert.match(CSP, /frame-ancestors 'none'/);
  } finally { await app.cerrar(); }
});

test('El HTML no usa scripts, estilos ni manejadores en linea (compatible con la CSP)', () => {
  const html = readFileSync(join(RUTA_PUBLIC, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/i, 'sin recursos externos');
  for (const f of archivos(join(RUTA_PUBLIC, 'js'))) {
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/, f);
    assert.doesNotMatch(t, /setAttribute\(\s*['"]style['"]/, f);
  }
});

test('Limite de solicitudes', async () => {
  let ahora = 0;
  const l = new LimitadorSolicitudes({ maximo: 3, ventanaMs: 1000, reloj: () => ahora });
  assert.deepEqual([l.permitir('a'), l.permitir('a'), l.permitir('a'), l.permitir('a')], [true, true, true, false]);
  ahora = 1000;
  assert.equal(l.permitir('a'), true);
});

test('Exportacion CSV protegida contra inyeccion de formulas', () => {
  assert.equal(escaparCeldaCSV('=HYPERLINK("http://x")'), `"'=HYPERLINK(""http://x"")"`);
  assert.equal(escaparCeldaCSV('+1'), "'+1");
  assert.equal(escaparCeldaCSV('-1+2'), "'-1+2");
  assert.equal(escaparCeldaCSV('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(escaparCeldaCSV('\tx'), "'\tx");
  assert.equal(escaparCeldaCSV('a;b'), '"a;b"');
  assert.equal(escaparCeldaCSV(53.8), '53,8');
  assert.equal(escaparCeldaCSV(null), '');
  assert.equal(escaparCeldaCSV('PQRS-2026-0003'), 'PQRS-2026-0003');
  const csv = construirCSV([{ a: '=1', b: 2 }], [{ titulo: 'A', valor: f => f.a }, { titulo: 'B', valor: f => f.b }]);
  assert.ok(csv.startsWith('﻿A;B\r\n'));
  assert.ok(csv.includes("'=1;2"));
});

test('12. Sin informacion personal: el esquema del backend descarta campos no autorizados', async () => {
  const { validarDashboard } = await import('../src/validaciones.js');
  const { datosSinteticos } = await import('./fixtures/datos-sinteticos.js');
  const d = datosSinteticos();
  Object.assign(d.vencidas[0], { asunto: 'x', ciudadano: 'y', documento: '1', correo_ciudadano: 'a@b.c', telefono: '3', texto: 'z' });
  const v = validarDashboard(d);
  assert.deepEqual(Object.keys(v.vencidas[0]).sort(), ['dependencia', 'dias_habiles_de_mora', 'fecha_limite', 'radicado', 'tipo']);
});
