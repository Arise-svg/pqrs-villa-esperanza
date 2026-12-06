// =====================================================================
// Dashboard PQRS Villa Esperanza - configuracion del backend web.
//
// Todo lo que controla la seguridad esta fijo en el codigo: la direccion
// de escucha (127.0.0.1), el servidor MCP que se lanza y las herramientas
// autorizadas. Ningun valor llega desde el navegador.
//
// Variables de entorno opcionales (no secretas):
//   PUERTO_DASHBOARD          puerto local, 1024-65535. Por defecto 8080.
// =====================================================================

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const AQUI = dirname(fileURLToPath(import.meta.url));

export const RAIZ_DASHBOARD = resolve(AQUI, '..');
export const RAIZ_PROYECTO = resolve(RAIZ_DASHBOARD, '..');
export const RUTA_PUBLIC = resolve(RAIZ_DASHBOARD, 'public');

// Servidor MCP de solo lectura. Ruta resuelta desde este archivo, no
// desde el directorio actual de PowerShell.
export const RUTA_SERVIDOR_MCP = resolve(RAIZ_PROYECTO, 'mcp', 'servidor-dashboard.js');
export const DIRECTORIO_MCP = resolve(RAIZ_PROYECTO, 'mcp');

export const HERRAMIENTA_DASHBOARD = 'obtener_dashboard_pqrs';
// Lista cerrada: el backend solo invoca estas herramientas y rechaza
// conectarse a un servidor que publique cualquier otra.
export const HERRAMIENTAS_AUTORIZADAS = Object.freeze([HERRAMIENTA_DASHBOARD]);

export const HOST = '127.0.0.1';

export function leerPuerto(valor) {
  if (valor === undefined || valor === '') return 8080;
  if (!/^\d{4,5}$/.test(String(valor))) throw new Error('PUERTO_DASHBOARD no valido');
  const n = Number(valor);
  if (n < 1024 || n > 65535) throw new Error('PUERTO_DASHBOARD fuera de rango (1024-65535)');
  return n;
}

export function cargarConfiguracion(env = process.env) {
  return Object.freeze({
    host: HOST,
    puerto: leerPuerto(env.PUERTO_DASHBOARD),
    rutaPublic: RUTA_PUBLIC,
    mcp: Object.freeze({
      comando: process.execPath,
      args: Object.freeze([RUTA_SERVIDOR_MCP]),
      cwd: DIRECTORIO_MCP,
      herramientasPermitidas: HERRAMIENTAS_AUTORIZADAS,
      herramientasRequeridas: HERRAMIENTAS_AUTORIZADAS,
      tiempoMaximoMs: 20000,
      maxReintentos: 5,
      esperaBaseMs: 1000,
      esperaMaximaMs: 30000
    }),
    cache: Object.freeze({
      vigenciaMs: 15000,
      intervaloMinimoForzadoMs: 5000,
      umbralDesactualizadoMs: 120000
    })
  });
}
