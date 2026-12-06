// =====================================================================
// Dashboard PQRS Villa Esperanza - cliente MCP por STDIO.
//
// Mantiene UNA sesion reutilizable con el servidor MCP de solo lectura
// (mcp/servidor-dashboard.js), lanzado como proceso hijo:
//   - process.execPath y ruta absoluta; shell: false; entorno minimo.
//   - stderr del hijo separado del canal JSON-RPC (stdout).
//   - Negociacion del protocolo, listTools() y verificacion del catalogo:
//     si el servidor publica una herramienta no autorizada, la sesion se
//     rechaza.
//   - callTool() solo para herramientas de la lista cerrada, con tiempo
//     maximo y una sola invocacion en curso por herramienta.
//   - Reconexion controlada con espera exponencial y tope.
//   - Cierre ordenado del cliente y del proceso.
// No depende de Claude Desktop ni de ningun modelo de IA.
// =====================================================================

import { EventEmitter } from 'node:events';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { McpError, ErrorCode, SUPPORTED_PROTOCOL_VERSIONS } from '@modelcontextprotocol/sdk/types.js';

export const NOMBRE_CLIENTE = 'pqrs-villa-esperanza-dashboard-web';
export const VERSION_CLIENTE = '1.0.0';

// Mensajes que pueden llegar al navegador. Nunca trazas, rutas ni codigos
// internos de PostgreSQL.
export const MENSAJES = Object.freeze({
  herramienta_no_autorizada: 'La herramienta solicitada no esta autorizada para el dashboard.',
  mcp_no_disponible: 'El servidor MCP no esta disponible en este momento.',
  catalogo_no_autorizado: 'El servidor MCP publica herramientas no autorizadas; la sesion fue rechazada.',
  herramienta_ausente: 'El servidor MCP no publica la herramienta de indicadores.',
  herramienta_error: 'La herramienta MCP no pudo obtener los indicadores.',
  respuesta_no_valida: 'La respuesta MCP no cumple el esquema esperado.',
  tiempo_agotado: 'El servidor MCP no respondio a tiempo.',
  cliente_cerrado: 'El cliente MCP esta cerrado.'
});

export class ErrorMCP extends Error {
  constructor(codigo, detalleInterno) {
    super(MENSAJES[codigo] || MENSAJES.mcp_no_disponible);
    this.name = 'ErrorMCP';
    this.codigo = MENSAJES[codigo] ? codigo : 'mcp_no_disponible';
    // Solo para la consola del backend; no se envia al navegador.
    this.detalleInterno = detalleInterno;
  }
}

function normalizarError(e) {
  if (e instanceof ErrorMCP) return e;
  if (e instanceof McpError && e.code === ErrorCode.RequestTimeout) return new ErrorMCP('tiempo_agotado', e.message);
  if (e instanceof McpError && /structured content|output schema/i.test(e.message)) {
    return new ErrorMCP('respuesta_no_valida', e.message);
  }
  return new ErrorMCP('mcp_no_disponible', e && (e.code || e.message || e.name));
}

let versionSdkCache;
export function versionSdk() {
  if (versionSdkCache !== undefined) return versionSdkCache;
  versionSdkCache = null;
  try {
    const require = createRequire(import.meta.url);
    let dir = dirname(require.resolve('@modelcontextprotocol/sdk/client/index.js'));
    for (let i = 0; i < 6; i++) {
      const p = join(dir, 'package.json');
      if (existsSync(p)) {
        const j = JSON.parse(readFileSync(p, 'utf8'));
        if (j.name === '@modelcontextprotocol/sdk') { versionSdkCache = String(j.version); break; }
      }
      dir = dirname(dir);
    }
  } catch { /* sin version */ }
  return versionSdkCache;
}

const textoSeguro = (v, max = 80) => (typeof v === 'string' ? v.replace(/[^\w.\- ]/g, '').slice(0, max) : null);

export class ClienteMCP extends EventEmitter {
  constructor({
    comando = process.execPath,
    args,
    cwd,
    env = getDefaultEnvironment(),
    herramientasPermitidas,
    herramientasRequeridas = herramientasPermitidas,
    tiempoMaximoMs = 20000,
    maxReintentos = 5,
    esperaBaseMs = 1000,
    esperaMaximaMs = 30000,
    registro = console
  } = {}) {
    super();
    if (!Array.isArray(args) || args.length === 0) throw new Error('Falta la ruta del servidor MCP');
    if (!herramientasPermitidas?.length) throw new Error('Falta la lista de herramientas autorizadas');
    this.comando = comando;
    this.args = [...args];
    this.cwd = cwd;
    this.env = { ...env };
    this.permitidas = new Set(herramientasPermitidas);
    this.requeridas = [...herramientasRequeridas];
    this.tiempoMaximoMs = tiempoMaximoMs;
    this.maxReintentos = maxReintentos;
    this.esperaBaseMs = esperaBaseMs;
    this.esperaMaximaMs = esperaMaximaMs;
    this.registro = registro;

    this._estado = 'desconectado';
    this._cliente = null;
    this._conectando = null;
    this._cerrado = false;
    this._temporizador = null;
    this._intentosFallidos = 0;
    this._ultimoIntento = 0;
    this._huboConexion = false;
    this._enCurso = new Map();
    this._transporte = null;

    this.info = {
      servidor: null,
      protocolo: null,
      herramientasServidor: [],
      conectadoDesde: null,
      reconexiones: 0,
      ultimoError: null
    };
    this.ultimaInvocacion = null;
  }

  get estado() { return this._estado; }
  get conectado() { return this._estado === 'conectado'; }
  // PID del proceso servidor (solo para pruebas y diagnostico local).
  get pidProceso() { return this._cliente ? (this._transporte?.pid ?? null) : null; }

  _cambiarEstado(estado) {
    if (this._estado !== estado) {
      this._estado = estado;
      this.emit('estado', estado);
    }
  }

  // Observa la respuesta de initialize para conocer la version de
  // protocolo negociada (el SDK 1.32.2 no la expone publicamente).
  _capturarProtocolo(transporte) {
    let manejador;
    const yo = this;
    const envoltura = (mensaje, extra) => {
      const v = mensaje?.result?.protocolVersion;
      if (!yo.info.protocolo && typeof v === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(v)) {
        yo.info.protocolo = v;
      }
      return manejador?.(mensaje, extra);
    };
    Object.defineProperty(transporte, 'onmessage', {
      configurable: true,
      get() { return manejador ? envoltura : undefined; },
      set(fn) { manejador = fn; }
    });
  }

  async conectar() {
    if (this._cerrado) throw new ErrorMCP('cliente_cerrado');
    if (this._estado === 'conectado') return;
    if (!this._conectando) {
      this._conectando = this._conectar().finally(() => { this._conectando = null; });
    }
    return this._conectando;
  }

  async _conectar() {
    this._cambiarEstado(this._huboConexion ? 'reconectando' : 'conectando');
    this._ultimoIntento = Date.now();
    this.info.protocolo = null;

    const transporte = new StdioClientTransport({
      command: this.comando,
      args: this.args,
      cwd: this.cwd,
      env: this.env,
      stderr: 'pipe'
    });
    this._capturarProtocolo(transporte);
    // Diagnostico del proceso hijo: solo a la consola del backend.
    transporte.stderr?.on('data', trozo => {
      for (const linea of String(trozo).split(/\r?\n/)) {
        if (linea.trim()) this.registro.error('[mcp] ' + linea.slice(0, 300));
      }
    });

    const cliente = new Client({ name: NOMBRE_CLIENTE, version: VERSION_CLIENTE }, { capabilities: {} });
    cliente.onclose = () => this._alCerrarse(cliente);
    cliente.onerror = e => { this.info.ultimoError = textoSeguro(e?.code || e?.name) || 'error'; };

    try {
      await cliente.connect(transporte, { timeout: this.tiempoMaximoMs });
      const { tools } = await cliente.listTools(undefined, { timeout: this.tiempoMaximoMs });
      const nombres = tools.map(t => t.name);
      const noAutorizadas = nombres.filter(n => !this.permitidas.has(n));
      if (noAutorizadas.length) {
        throw new ErrorMCP('catalogo_no_autorizado', 'Herramientas no autorizadas: ' + noAutorizadas.join(', '));
      }
      for (const r of this.requeridas) {
        if (!nombres.includes(r)) throw new ErrorMCP('herramienta_ausente', r);
      }
      const v = cliente.getServerVersion();
      this._cliente = cliente;
      this._transporte = transporte;
      this.info.servidor = v ? { nombre: textoSeguro(v.name), version: textoSeguro(v.version, 20) } : null;
      this.info.herramientasServidor = nombres;
      this.info.conectadoDesde = new Date().toISOString();
      this.info.ultimoError = null;
      if (this._huboConexion) this.info.reconexiones++;
      this._huboConexion = true;
      this._intentosFallidos = 0;
      this._cambiarEstado('conectado');
      this.emit('conectado');
    } catch (e) {
      const err = normalizarError(e);
      this._intentosFallidos++;
      this.info.ultimoError = err.codigo;
      this.registro.error(`[cliente-mcp] Conexion fallida (${err.codigo}): ${err.detalleInterno ?? ''}`);
      cliente.onclose = undefined;
      await cliente.close().catch(() => {});
      this._cambiarEstado(this._intentosFallidos >= this.maxReintentos ? 'error' : 'desconectado');
      throw err;
    }
  }

  _alCerrarse(cliente) {
    if (cliente !== this._cliente) return;
    this._cliente = null;
    this.info.herramientasServidor = [];
    if (this._cerrado) { this._cambiarEstado('cerrado'); return; }
    this.registro.error('[cliente-mcp] La sesion MCP se cerro inesperadamente.');
    this._cambiarEstado('desconectado');
    this.emit('desconectado');
    this._programarReconexion();
  }

  _espera() {
    return Math.min(this.esperaMaximaMs, this.esperaBaseMs * 2 ** Math.max(0, this._intentosFallidos - 1));
  }

  _programarReconexion() {
    if (this._cerrado || this._temporizador) return;
    if (this._intentosFallidos >= this.maxReintentos) { this._cambiarEstado('error'); return; }
    const espera = this._intentosFallidos === 0 ? this.esperaBaseMs : this._espera();
    this._temporizador = setTimeout(async () => {
      this._temporizador = null;
      try { await this.conectar(); } catch { this._programarReconexion(); }
    }, espera);
    this._temporizador.unref?.();
  }

  // Conecta si hace falta, sin lanzar un proceso nuevo en cada solicitud:
  // tras un fallo se respeta la espera exponencial.
  async asegurarConexion() {
    if (this._cerrado) throw new ErrorMCP('cliente_cerrado');
    if (this._estado === 'conectado') return;
    if (this._conectando) return this._conectando;
    if (this._intentosFallidos > 0 && Date.now() - this._ultimoIntento < this._espera()) {
      throw new ErrorMCP('mcp_no_disponible', 'Reintento en espera');
    }
    return this.conectar();
  }

  // No es async a proposito: las solicitudes simultaneas reciben la misma
  // promesa en curso.
  invocar(nombre) {
    if (!this.permitidas.has(nombre)) {
      return Promise.reject(new ErrorMCP('herramienta_no_autorizada', String(nombre).slice(0, 60)));
    }
    if (this._enCurso.has(nombre)) return this._enCurso.get(nombre);
    const p = this._invocar(nombre).finally(() => this._enCurso.delete(nombre));
    this._enCurso.set(nombre, p);
    return p;
  }

  async _invocar(nombre) {
    await this.asegurarConexion();
    if (!this.info.herramientasServidor.includes(nombre)) throw new ErrorMCP('herramienta_ausente', nombre);
    const instante = new Date().toISOString();
    const inicio = performance.now();
    const registrar = (ok, codigo = null) => {
      this.ultimaInvocacion = {
        herramienta: nombre,
        instante,
        duracion_ms: Math.round(performance.now() - inicio),
        ok,
        codigo
      };
    };
    let r;
    try {
      r = await this._cliente.callTool({ name: nombre, arguments: {} }, undefined, { timeout: this.tiempoMaximoMs });
    } catch (e) {
      const err = normalizarError(e);
      registrar(false, err.codigo);
      this.registro.error(`[cliente-mcp] callTool fallo (${err.codigo}): ${err.detalleInterno ?? ''}`);
      // Un proceso que no responde se reinicia de forma controlada.
      if (err.codigo === 'tiempo_agotado') this._cliente?.close().catch(() => {});
      throw err;
    }
    if (r.isError) {
      registrar(false, 'herramienta_error');
      const texto = r.content?.find?.(c => c.type === 'text')?.text ?? '';
      this.registro.error('[cliente-mcp] La herramienta respondio con error: ' + texto.slice(0, 200));
      throw new ErrorMCP('herramienta_error', texto);
    }
    if (!r.structuredContent || typeof r.structuredContent !== 'object') {
      registrar(false, 'respuesta_no_valida');
      throw new ErrorMCP('respuesta_no_valida', 'Sin structuredContent');
    }
    registrar(true);
    return { datos: r.structuredContent, duracionMs: this.ultimaInvocacion.duracion_ms, instante };
  }

  // Comprobacion liviana del canal MCP (no consulta PostgreSQL).
  async ping() {
    await this.asegurarConexion();
    const inicio = performance.now();
    try {
      await this._cliente.ping({ timeout: this.tiempoMaximoMs });
    } catch (e) {
      throw normalizarError(e);
    }
    return Math.round(performance.now() - inicio);
  }

  // Informacion para el panel de integracion. Sin rutas, argumentos ni
  // variables de entorno.
  estadoPublico() {
    const autorizadas = [...this.permitidas].filter(n => this.info.herramientasServidor.includes(n));
    return {
      estado: this._estado,
      transporte: 'STDIO',
      servidor: this.info.servidor,
      protocolo: this.info.protocolo,
      sdk: versionSdk(),
      herramientas_autorizadas: [...this.permitidas],
      herramientas_habilitadas: autorizadas,
      numero_herramientas_habilitadas: autorizadas.length,
      conectado_desde: this.info.conectadoDesde,
      reconexiones: this.info.reconexiones,
      ultima_invocacion: this.ultimaInvocacion,
      ultimo_error: this.info.ultimoError
    };
  }

  async cerrar() {
    this._cerrado = true;
    if (this._temporizador) { clearTimeout(this._temporizador); this._temporizador = null; }
    if (this._conectando) await this._conectando.catch(() => {});
    const c = this._cliente;
    this._cliente = null;
    await c?.close().catch(() => {});
    this._cambiarEstado('cerrado');
  }
}
