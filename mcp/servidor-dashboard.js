// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Servidor MCP de SOLO LECTURA para el dashboard web.
//
// Perfil especializado: publica una unica herramienta,
// obtener_dashboard_pqrs. No importa servidor.js, de modo que en este
// proceso no existen las herramientas de escritura (asignar_dependencia,
// registrar_respuesta, radicar_pqrs) ni se lee DATABASE_URL.
//
// Credencial: DASHBOARD_DATABASE_URL del .env de la raiz, del rol
// dashboard_lector (datos/08-dashboard-lector.sql). Al arrancar se
// comprueba que la credencial tenga privilegio minimo; si puede leer o
// escribir tablas, o si es superusuario o BYPASSRLS, el servidor no
// arranca.
//
// Transporte: STDIO. Lo inicia el backend del dashboard como proceso
// hijo. Claude Desktop sigue usando servidor.js con sus siete
// herramientas.
//
// Arranque manual:   node /ruta/absoluta/mcp/servidor-dashboard.js
// Inspector:         npx @modelcontextprotocol/inspector node /ruta/absoluta/mcp/servidor-dashboard.js
// =====================================================================

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { crearPool, verificarTLS } from './conexion.js';
import {
  NOMBRE_HERRAMIENTA, registrarHerramientaDashboard, crearLectorDashboard
} from './herramienta-dashboard.js';

export const NOMBRE_SERVIDOR = 'pqrs-villa-esperanza-dashboard';
export const VERSION_SERVIDOR = '1.0.0';
export const VARIABLE_CREDENCIAL = 'DASHBOARD_DATABASE_URL';
export const HERRAMIENTAS_PERFIL = Object.freeze([NOMBRE_HERRAMIENTA]);

// Comprobacion de privilegio minimo de la credencial conectada.
// Solo lee el catalogo; no intenta escribir nada.
export const SQL_PRIVILEGIOS = `
select r.rolsuper                                                                as superusuario,
       r.rolbypassrls                                                            as bypassrls,
       has_table_privilege('public.pqrs', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')       as tabla_pqrs,
       has_table_privilege('public.respuestas', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') as tabla_respuestas,
       has_table_privilege('public.eventos', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')    as tabla_eventos,
       has_function_privilege('public.fn_dashboard_pqrs()', 'EXECUTE')          as ejecuta_funcion,
       current_setting('default_transaction_read_only')                          as solo_lectura
  from pg_roles r
 where r.rolname = current_user`;

export function evaluarPrivilegios(f) {
  const problemas = [];
  if (!f) return ['No se encontro el rol conectado'];
  if (f.superusuario) problemas.push('la credencial es superusuario');
  if (f.bypassrls) problemas.push('la credencial tiene BYPASSRLS');
  if (f.tabla_pqrs) problemas.push('la credencial tiene privilegios sobre public.pqrs');
  if (f.tabla_respuestas) problemas.push('la credencial tiene privilegios sobre public.respuestas');
  if (f.tabla_eventos) problemas.push('la credencial tiene privilegios sobre public.eventos');
  if (!f.ejecuta_funcion) problemas.push('la credencial no puede ejecutar fn_dashboard_pqrs()');
  if (f.solo_lectura !== 'on') problemas.push('default_transaction_read_only no esta activo');
  return problemas;
}

export async function verificarPrivilegioMinimo(pool) {
  const r = await pool.query(SQL_PRIVILEGIOS);
  const problemas = evaluarPrivilegios(r.rows[0]);
  if (problemas.length) {
    const e = new Error('Credencial sin privilegio minimo: ' + problemas.join('; '));
    e.code = 'PRIVILEGIO_EXCESIVO';
    throw e;
  }
}

export function crearServidorDashboard({ leer }) {
  const server = new McpServer(
    { name: NOMBRE_SERVIDOR, version: VERSION_SERVIDOR },
    {
      instructions:
        'Perfil de solo lectura del dashboard web de PQRS. Una sola herramienta: ' +
        `${NOMBRE_HERRAMIENTA}, sin parametros, con resultado estructurado.`
    }
  );
  registrarHerramientaDashboard(server, { leer });
  return server;
}

async function main() {
  const pool = crearPool(VARIABLE_CREDENCIAL, {
    pool: { max: 2, application_name: 'pqrs-dashboard-mcp', statement_timeout: 10000 }
  });
  let server;
  let cerrando = false;
  const cerrar = async codigo => {
    if (cerrando) return;
    cerrando = true;
    await server?.close().catch(() => {});
    await pool.end().catch(() => {});
    process.exit(codigo);
  };
  // Verificar TLS y privilegios antes de anunciar disponibilidad.
  await verificarTLS(pool);
  await verificarPrivilegioMinimo(pool);
  server = crearServidorDashboard({ leer: crearLectorDashboard(pool) });
  const transport = new StdioServerTransport();
  // Si el proceso padre cierra la entrada, el servidor termina.
  transport.onclose = () => cerrar(0);
  await server.connect(transport);
  process.stdin.on('end', () => cerrar(0));
  process.on('SIGINT', () => cerrar(0));
  process.on('SIGTERM', () => cerrar(0));
  // En stdio el canal de salida es del protocolo: diagnostico por stderr.
  console.error('Servidor MCP de solo lectura del dashboard conectado.');
}

const ejecutadoDirectamente =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (ejecutadoDirectamente) {
  main().catch(e => {
    // Solo el codigo o el nombre del error: nunca cadenas de conexion.
    const detalle = e.code === 'PRIVILEGIO_EXCESIVO' ? e.message : (e.code || e.name);
    console.error('El servidor del dashboard no pudo arrancar:', detalle);
    process.exit(1);
  });
}
