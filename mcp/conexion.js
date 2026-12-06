// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Conexion PostgreSQL compartida por los servidores MCP.
//
// Antes vivia dentro de servidor.js. Se extrajo para que el servidor de
// solo lectura del dashboard (servidor-dashboard.js) use exactamente la
// misma configuracion TLS sin importar servidor.js, que carga
// DATABASE_URL y registra las herramientas de escritura.
//
// Este modulo no tiene efectos al importarse: no lee el .env ni abre
// conexiones hasta que se llama a crearPool().
//
// Reglas que se conservan del servidor original:
//   - Se lee exclusivamente el .env del proyecto; nunca se imprime.
//   - rejectUnauthorized: true con el certificado CA del proyecto.
//   - Se rechaza NODE_TLS_REJECT_UNAUTHORIZED=0.
//   - Host, usuario y contrasena se pasan como campos separados, asi el
//     sslmode de la URL no puede sobreescribir la configuracion ssl.
// =====================================================================

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

const AQUI = dirname(fileURLToPath(import.meta.url));

// Rutas absolutas construidas desde este archivo: Claude Desktop y el
// dashboard arrancan el proceso desde directorios distintos.
export const RUTA_ENV = join(AQUI, '..', '.env');
export const RUTA_CA = join(AQUI, '..', 'automatizacion', 'pki', 'prod-ca-2021.crt');

// Opciones del pool original de servidor.js. No cambiar sin repetir las
// 31 pruebas de regresion.
export const OPCIONES_POOL_ORIGINAL = Object.freeze({
  max: 4,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  statement_timeout: 15000
});

const NOMBRE_VARIABLE = /^[A-Z][A-Z0-9_]{1,63}$/;

// Lee una sola variable del .env del proyecto. Devuelve el valor sin
// registrarlo en ningun lado.
export function leerVariable(nombre, { rutaEnv = RUTA_ENV } = {}) {
  if (!NOMBRE_VARIABLE.test(nombre)) throw new Error('Nombre de variable no valido');
  const env = dotenv.parse(readFileSync(rutaEnv, 'utf8'));
  if (!env[nombre]) throw new Error(`Falta ${nombre} en .env`);
  return env[nombre];
}

// Convierte la cadena de conexion en campos separados.
export function camposConexion(cadena) {
  const url = new URL(cadena);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('Protocolo PostgreSQL no valido');
  }
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1))
  };
}

// Crea el pool a partir del nombre de una variable del .env.
// opciones.pool permite ajustar max, tiempos y application_name, pero
// nunca la configuracion ssl.
export function crearPool(nombreVariable, { rutaEnv = RUTA_ENV, rutaCA = RUTA_CA, pool: ajustes = {} } = {}) {
  const cadena = leerVariable(nombreVariable, { rutaEnv });
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Error('Validacion TLS desactivada en Node.js');
  }
  const campos = camposConexion(cadena);
  const { ssl: _ignorado, ...permitidos } = ajustes;
  const pool = new pg.Pool({
    ...campos,
    ssl: {
      rejectUnauthorized: true,
      ca: readFileSync(rutaCA, 'utf8')
    },
    ...OPCIONES_POOL_ORIGINAL,
    ...permitidos
  });
  pool.on('error', e => console.error('Error de pool:', e.code || e.name));
  return pool;
}

// Abre una conexion, comprueba que el canal este cifrado y que el
// certificado se haya validado, y ejecuta SELECT 1.
export async function verificarTLS(pool) {
  const cliente = await pool.connect();
  try {
    const stream = cliente.connection.stream;
    if (!stream.encrypted || !stream.authorized) throw new Error('TLS no verificado');
    await cliente.query('SELECT 1');
  } finally {
    cliente.release();
  }
}
