// Utilidades de prueba: cliente MCP simulado y peticiones HTTP crudas
// (para controlar Host, Origin y rutas sin normalizar).
import http from 'node:http';
import { ErrorMCP } from '../src/cliente-mcp.js';
import { CacheDashboard } from '../src/cache.js';
import { validarDashboard } from '../src/validaciones.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { RUTA_PUBLIC } from '../src/configuracion.js';
import { datosSinteticos } from './fixtures/datos-sinteticos.js';

export function clienteSimulado() {
  const c = {
    estado: 'conectado',
    ultimaInvocacion: null,
    llamadas: 0,
    modo: 'normal',
    async invocar(nombre) {
      if (nombre !== 'obtener_dashboard_pqrs') throw new ErrorMCP('herramienta_no_autorizada');
      c.llamadas++;
      await new Promise(r => setTimeout(r, 30));
      if (c.modo === 'falla') { c.ultimaInvocacion = { herramienta: nombre, instante: new Date().toISOString(), duracion_ms: 30, ok: false, codigo: 'herramienta_error' }; throw new ErrorMCP('herramienta_error', 'detalle interno 42501 /ruta/secreta'); }
      const datos = datosSinteticos();
      if (c.modo === 'invalido') datos.vencidas[0].radicado = 'X';
      if (c.modo === 'extra') { datos.vencidas[0].asunto = 'texto personal'; datos.sql = 'select'; }
      c.ultimaInvocacion = { herramienta: nombre, instante: new Date().toISOString(), duracion_ms: 30, ok: true, codigo: null };
      return { datos, duracionMs: 30, instante: c.ultimaInvocacion.instante };
    },
    async ping() { return 2; },
    estadoPublico() {
      return {
        estado: c.estado, transporte: 'STDIO', servidor: { nombre: 'simulado', version: '1' }, protocolo: '2025-11-25',
        sdk: '1.32.2', herramientas_autorizadas: ['obtener_dashboard_pqrs'], herramientas_habilitadas: ['obtener_dashboard_pqrs'],
        numero_herramientas_habilitadas: 1, conectado_desde: null, reconexiones: 0, ultima_invocacion: c.ultimaInvocacion, ultimo_error: null
      };
    }
  };
  return c;
}

export async function levantar({ cliente = clienteSimulado(), cache: opcionesCache = {} } = {}) {
  const cache = new CacheDashboard({ cliente, validar: validarDashboard, intervaloMinimoForzadoMs: 0, ...opcionesCache });
  const servidor = crearAplicacion({ cliente, cache, rutaPublic: RUTA_PUBLIC, registro: { log() {}, error() {} } });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const puerto = servidor.address().port;
  return {
    cliente, cache, servidor, puerto,
    cerrar: () => new Promise(r => { servidor.closeAllConnections?.(); servidor.close(r); })
  };
}

// Peticion HTTP sin normalizar la ruta. cabeceras.host por defecto es el valido.
export function pedir(puerto, ruta, { metodo = 'GET', cabeceras = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port: puerto, method: metodo, path: ruta,
      headers: { host: `127.0.0.1:${puerto}`, ...cabeceras }, setHost: false
    }, res => {
      const trozos = [];
      res.on('data', t => trozos.push(t));
      res.on('end', () => {
        const cuerpo = Buffer.concat(trozos).toString('utf8');
        let json = null;
        try { json = JSON.parse(cuerpo); } catch { /* no es JSON */ }
        resolve({ estado: res.statusCode, cabeceras: res.headers, cuerpo, json });
      });
    });
    req.on('error', reject);
    req.end();
  });
}
