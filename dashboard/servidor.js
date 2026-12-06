// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Dashboard web institucional - backend Node.js.
//
// Navegador --HTTP/JSON--> este backend --cliente MCP, STDIO/JSON-RPC-->
// mcp/servidor-dashboard.js --TLS--> Supabase PostgreSQL
//
// El backend no se conecta a PostgreSQL, no lee el .env y no conoce
// ninguna credencial: todo acceso a datos pasa por la herramienta MCP de
// solo lectura obtener_dashboard_pqrs.
//
// Arranque (PowerShell 7):  cd D:\pqrs-villa-esperanza\dashboard; npm start
// Direccion:                http://127.0.0.1:8080
// =====================================================================

import { cargarConfiguracion } from './src/configuracion.js';
import { ClienteMCP } from './src/cliente-mcp.js';
import { CacheDashboard } from './src/cache.js';
import { validarDashboard } from './src/validaciones.js';
import { crearAplicacion } from './src/aplicacion.js';

const config = cargarConfiguracion();

const cliente = new ClienteMCP(config.mcp);
cliente.on('estado', e => console.log(`[cliente-mcp] Estado: ${e}`));

const cache = new CacheDashboard({ cliente, validar: validarDashboard, ...config.cache });
const servidor = crearAplicacion({ cliente, cache, rutaPublic: config.rutaPublic });

servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.error(`El puerto ${config.puerto} ya esta en uso. Libera el puerto o define PUERTO_DASHBOARD.`);
  } else {
    console.error('No se pudo iniciar el servidor HTTP:', e.code || e.name);
  }
  cliente.cerrar().finally(() => process.exit(1));
});

servidor.listen(config.puerto, config.host, () => {
  console.log(`Dashboard PQRS disponible en http://${config.host}:${config.puerto}`);
  console.log('Solo escucha en la interfaz local. Ctrl+C para detener.');
  // Conexion inicial en segundo plano; si falla, se reintenta con espera.
  cliente.conectar().catch(e => console.error(`[cliente-mcp] Conexion inicial fallida: ${e.codigo || e.name}`));
});

let cerrando = false;
async function detener(senal) {
  if (cerrando) return;
  cerrando = true;
  console.log(`Deteniendo el dashboard (${senal})...`);
  servidor.close();
  servidor.closeAllConnections?.();
  await cliente.cerrar();
  process.exit(0);
}
process.on('SIGINT', () => detener('SIGINT'));
process.on('SIGTERM', () => detener('SIGTERM'));
