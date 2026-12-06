// =====================================================================
// Dashboard PQRS Villa Esperanza - seguridad HTTP.
//
//   - Host y Origin limitados a 127.0.0.1 / localhost en el puerto real
//     de escucha (mitiga DNS rebinding y peticiones de otros sitios).
//   - Solo GET y HEAD.
//   - Cabeceras de seguridad y CSP estricta sin 'unsafe-inline'.
//   - Archivos estaticos solo dentro de public/, con extensiones
//     permitidas, sin rutas ocultas, sin enlaces simbolicos y sin
//     recorridos de directorios.
//   - Limite de solicitudes por ventana de un minuto.
// =====================================================================

import { lstat, realpath } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';

export const METODOS_PERMITIDOS = Object.freeze(['GET', 'HEAD']);

export function hostsPermitidos(puerto) {
  return new Set([`127.0.0.1:${puerto}`, `localhost:${puerto}`]);
}

export function origenesPermitidos(puerto) {
  return new Set([`http://127.0.0.1:${puerto}`, `http://localhost:${puerto}`]);
}

// Devuelve null si la solicitud es aceptable, o { estado, codigo }.
export function revisarSolicitud(req, puerto) {
  if (!METODOS_PERMITIDOS.includes(req.method)) return { estado: 405, codigo: 'metodo_no_permitido' };
  const host = String(req.headers.host || '').toLowerCase();
  if (!hostsPermitidos(puerto).has(host)) return { estado: 421, codigo: 'host_no_permitido' };
  const origen = req.headers.origin;
  if (origen !== undefined && !origenesPermitidos(puerto).has(String(origen).toLowerCase())) {
    return { estado: 403, codigo: 'origen_no_permitido' };
  }
  const sitio = req.headers['sec-fetch-site'];
  if (sitio !== undefined && !['same-origin', 'none'].includes(String(sitio))) {
    return { estado: 403, codigo: 'origen_no_permitido' };
  }
  if (typeof req.url !== 'string' || !req.url.startsWith('/') || req.url.startsWith('//') || req.url.length > 2048) {
    return { estado: 400, codigo: 'ruta_no_valida' };
  }
  return null;
}

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'"
].join('; ');

export function aplicarCabeceras(res, { api = false } = {}) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Cache-Control', api ? 'no-store' : 'no-cache');
}

export const TIPOS_MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
});

// Resuelve una ruta URL a un archivo dentro de public/. Devuelve null si
// no esta permitida o no existe.
export async function resolverEstatico(rutaPublic, rutaUrl) {
  let ruta;
  try { ruta = decodeURIComponent(rutaUrl); } catch { return null; }
  if (ruta === '/') ruta = '/index.html';
  if (ruta.includes('\0') || ruta.includes('\\') || ruta.includes('//')) return null;
  const segmentos = ruta.split('/').slice(1);
  if (segmentos.some(s => s === '' || s === '.' || s === '..' || s.startsWith('.'))) return null;
  if (!/^[A-Za-z0-9._\-/]+$/.test(ruta)) return null;
  const ext = extname(ruta).toLowerCase();
  if (!TIPOS_MIME[ext]) return null;
  const base = resolve(rutaPublic);
  const destino = resolve(base, '.' + ruta);
  if (!destino.startsWith(base + sep)) return null;
  try {
    const info = await lstat(destino);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 5 * 1024 * 1024) return null;
    const real = await realpath(destino);
    const baseReal = await realpath(base);
    if (!real.startsWith(baseReal + sep)) return null;
    return { ruta: real, tipo: TIPOS_MIME[ext], tamano: info.size };
  } catch {
    return null;
  }
}

// Limite de solicitudes por ventana fija de un minuto.
export class LimitadorSolicitudes {
  constructor({ maximo, ventanaMs = 60000, reloj = Date.now }) {
    this.maximo = maximo;
    this.ventanaMs = ventanaMs;
    this.reloj = reloj;
    this.ventanas = new Map();
  }

  permitir(clave) {
    const ahora = this.reloj();
    let v = this.ventanas.get(clave);
    if (!v || ahora - v.inicio >= this.ventanaMs) {
      v = { inicio: ahora, cuenta: 0 };
      this.ventanas.set(clave, v);
      if (this.ventanas.size > 1000) this.ventanas.clear();
    }
    v.cuenta++;
    return v.cuenta <= this.maximo;
  }
}
