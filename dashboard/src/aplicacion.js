// =====================================================================
// Dashboard PQRS Villa Esperanza - creacion del servidor HTTP.
//
// Se usa el modulo nativo node:http (no Express): son pocas rutas fijas
// y asi cada cabecera, el analisis de rutas y el rechazo de metodos
// quedan explicitos, sin middleware intermedio.
// =====================================================================

import http from 'node:http';
import { crearManejador } from './rutas.js';

export function crearAplicacion({ cliente, cache, rutaPublic, registro = console }) {
  const servidor = http.createServer(
    { maxHeaderSize: 8192, requestTimeout: 30000, headersTimeout: 10000 },
    crearManejador({ cliente, cache, rutaPublic, registro })
  );
  servidor.keepAliveTimeout = 5000;
  servidor.maxHeadersCount = 50;
  return servidor;
}
