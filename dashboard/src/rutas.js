// =====================================================================
// Dashboard PQRS Villa Esperanza - rutas HTTP.
//
// API REST local (solo GET) que funciona como puente entre el navegador y
// el cliente MCP. Rutas fijas: no existe ningun endpoint que permita
// elegir la herramienta MCP, enviar argumentos o ejecutar SQL.
//
//   GET /api/health                      estado del backend, MCP y datos
//   GET /api/dashboard[?actualizar=1]    indicadores consolidados
//   GET /api/indicadores/resumen
//   GET /api/indicadores/cumplimiento
//   GET /api/indicadores/tipos
//   GET /api/indicadores/dependencias
//   GET /api/indicadores/vencidas
//   GET /api/mcp/estado                  datos del panel de integracion
//   GET /api/mcp/verificar               comprobacion real (ping + herramienta)
// =====================================================================

import { readFile } from 'node:fs/promises';
import { ErrorMCP, MENSAJES } from './cliente-mcp.js';
import { SECCIONES } from './validaciones.js';
import { revisarSolicitud, aplicarCabeceras, resolverEstatico, LimitadorSolicitudes } from './seguridad.js';

const MENSAJES_HTTP = Object.freeze({
  metodo_no_permitido: 'Metodo no permitido.',
  host_no_permitido: 'Host no permitido.',
  origen_no_permitido: 'Origen no permitido.',
  ruta_no_valida: 'Ruta no valida.',
  no_encontrado: 'Recurso no encontrado.',
  parametro_no_permitido: 'Parametro no permitido.',
  demasiadas_solicitudes: 'Demasiadas solicitudes. Intenta de nuevo en un momento.',
  error_interno: 'Error interno del dashboard.'
});

function enviarJSON(req, res, estado, cuerpo) {
  aplicarCabeceras(res, { api: true });
  const texto = JSON.stringify(cuerpo);
  res.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(texto)
  });
  res.end(req.method === 'HEAD' ? undefined : texto);
}

function sobre(ok, datos, meta = {}, error = null) {
  return { ok, datos, meta, error };
}

function enviarError(req, res, estado, codigo, extra = {}) {
  const mensaje = MENSAJES_HTTP[codigo] || MENSAJES[codigo] || MENSAJES_HTTP.error_interno;
  if (estado === 405) res.setHeader('Allow', 'GET, HEAD');
  enviarJSON(req, res, estado, sobre(false, null, { consultado_en: new Date().toISOString(), ...extra }, { codigo, mensaje }));
}

function errorPublico(e) {
  const codigo = e instanceof ErrorMCP ? e.codigo : 'mcp_no_disponible';
  return { codigo, mensaje: MENSAJES[codigo] };
}

// Solo se aceptan los parametros listados, con valores exactos.
function revisarParametros(url, permitidos) {
  for (const [clave, valor] of url.searchParams) {
    if (!(clave in permitidos) || !permitidos[clave].includes(valor)) return false;
  }
  return true;
}

export function crearManejador({ cliente, cache, rutaPublic, registro = console, iniciadoEn = new Date().toISOString() }) {
  const limiteApi = new LimitadorSolicitudes({ maximo: 120 });
  const limiteEstaticos = new LimitadorSolicitudes({ maximo: 600 });
  const limiteVerificar = new LimitadorSolicitudes({ maximo: 1, ventanaMs: 5000 });

  async function api(req, res, url) {
    const ruta = url.pathname;
    const clave = req.socket.remoteAddress || 'local';
    if (!limiteApi.permitir(clave)) return enviarError(req, res, 429, 'demasiadas_solicitudes');

    if (ruta === '/api/health') {
      if (!revisarParametros(url, {})) return enviarError(req, res, 400, 'parametro_no_permitido');
      const ult = cliente.ultimaInvocacion;
      return enviarJSON(req, res, 200, sobre(true, {
        backend: { disponible: true, iniciado_en: iniciadoEn },
        mcp: {
          sesion: cliente.estado,
          conectada: cliente.estado === 'conectado',
          herramienta_operativa: ult ? ult.ok : null,
          ultima_invocacion_en: ult ? ult.instante : null
        },
        postgresql: {
          // Solo una invocacion MCP exitosa confirma la lectura en PostgreSQL.
          ultima_consulta_exitosa: cache.ultimaExitosa
        },
        datos: {
          disponibles: Boolean(cache.valor),
          actualizados: cache.estaActualizado()
        }
      }, { consultado_en: new Date().toISOString() }));
    }

    if (ruta === '/api/dashboard') {
      if (!revisarParametros(url, { actualizar: ['1'] })) return enviarError(req, res, 400, 'parametro_no_permitido');
      try {
        const r = await cache.obtener({ forzar: url.searchParams.get('actualizar') === '1' });
        return enviarJSON(req, res, 200, sobre(true, r.datos, r.meta, r.error));
      } catch (e) {
        return enviarJSON(req, res, 503, sobre(false, null, { consultado_en: new Date().toISOString(), actualizado: false }, errorPublico(e)));
      }
    }

    const indicador = ruta.match(/^\/api\/indicadores\/([a-z]+)$/);
    if (indicador && Object.hasOwn(SECCIONES, indicador[1])) {
      if (!revisarParametros(url, {})) return enviarError(req, res, 400, 'parametro_no_permitido');
      try {
        const r = await cache.obtener();
        const seccion = SECCIONES[indicador[1]];
        return enviarJSON(req, res, 200, sobre(true, r.datos[seccion], { ...r.meta, seccion }, r.error));
      } catch (e) {
        return enviarJSON(req, res, 503, sobre(false, null, { consultado_en: new Date().toISOString(), actualizado: false }, errorPublico(e)));
      }
    }

    if (ruta === '/api/mcp/estado') {
      if (!revisarParametros(url, {})) return enviarError(req, res, 400, 'parametro_no_permitido');
      return enviarJSON(req, res, 200, sobre(true, {
        ...cliente.estadoPublico(),
        ultima_consulta_exitosa: cache.ultimaExitosa,
        datos_actualizados: cache.estaActualizado()
      }, { consultado_en: new Date().toISOString() }));
    }

    if (ruta === '/api/mcp/verificar') {
      if (!revisarParametros(url, {})) return enviarError(req, res, 400, 'parametro_no_permitido');
      if (!limiteVerificar.permitir(clave)) return enviarError(req, res, 429, 'demasiadas_solicitudes');
      const verificadoEn = new Date().toISOString();
      const resultado = { verificado_en: verificadoEn, transporte: 'STDIO', ping_ms: null, herramienta: null, duracion_ms: null, coherencia_ok: null };
      try {
        resultado.ping_ms = await cliente.ping();
        const r = await cache.obtener({ forzar: true, sinLimite: true });
        if (r.error) throw new ErrorMCP(r.error.codigo);
        resultado.herramienta = r.meta.herramienta;
        resultado.duracion_ms = r.meta.duracion_mcp_ms;
        resultado.generado_en = r.datos.generado_en;
        resultado.coherencia_ok = r.datos.coherencia.ok;
        return enviarJSON(req, res, 200, sobre(true, { ...resultado, ...cliente.estadoPublico(), ultima_consulta_exitosa: cache.ultimaExitosa, datos_actualizados: cache.estaActualizado() }, { consultado_en: verificadoEn }));
      } catch (e) {
        return enviarJSON(req, res, 503, sobre(false, { ...resultado, ...cliente.estadoPublico(), ultima_consulta_exitosa: cache.ultimaExitosa, datos_actualizados: cache.estaActualizado() }, { consultado_en: verificadoEn }, errorPublico(e)));
      }
    }

    return enviarError(req, res, 404, 'no_encontrado');
  }

  async function estatico(req, res, url) {
    const clave = req.socket.remoteAddress || 'local';
    if (!limiteEstaticos.permitir(clave)) return enviarError(req, res, 429, 'demasiadas_solicitudes');
    if (url.search) return enviarError(req, res, 400, 'parametro_no_permitido');
    const archivo = await resolverEstatico(rutaPublic, url.pathname);
    if (!archivo) return enviarError(req, res, 404, 'no_encontrado');
    const contenido = await readFile(archivo.ruta);
    aplicarCabeceras(res);
    res.writeHead(200, { 'Content-Type': archivo.tipo, 'Content-Length': contenido.length });
    res.end(req.method === 'HEAD' ? undefined : contenido);
  }

  return async function manejador(req, res) {
    const inicio = Date.now();
    res.on('finish', () => {
      // Sin parametros de consulta ni cabeceras en el registro.
      const ruta = String(req.url || '').split('?')[0].slice(0, 120);
      registro.log(`${new Date().toISOString()} ${req.method} ${ruta} ${res.statusCode} ${Date.now() - inicio}ms`);
    });
    try {
      const puerto = req.socket.localPort;
      const problema = revisarSolicitud(req, puerto);
      if (problema) return enviarError(req, res, problema.estado, problema.codigo);
      const url = new URL(req.url, `http://127.0.0.1:${puerto}`);
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return await api(req, res, url);
      return await estatico(req, res, url);
    } catch (e) {
      registro.error('[http] Error no controlado:', e?.code || e?.name);
      if (!res.headersSent) enviarError(req, res, 500, 'error_interno');
      else res.destroy();
    }
  };
}
