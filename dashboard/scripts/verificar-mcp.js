// =====================================================================
// Dashboard PQRS Villa Esperanza - verificacion de la integracion MCP.
//
// Lanza el servidor MCP de solo lectura con la misma configuracion que el
// backend, negocia el protocolo, lista las herramientas, invoca
// obtener_dashboard_pqrs una vez, valida el resultado y cierra el
// proceso. Muestra solo totales agregados.
//
// Uso (PowerShell 7):  cd D:\pqrs-villa-esperanza\dashboard; npm run verificar:mcp
// =====================================================================

import { cargarConfiguracion, HERRAMIENTA_DASHBOARD } from '../src/configuracion.js';
import { ClienteMCP } from '../src/cliente-mcp.js';
import { validarDashboard } from '../src/validaciones.js';

const config = cargarConfiguracion();
const cliente = new ClienteMCP({ ...config.mcp, maxReintentos: 1 });
let codigo = 0;
try {
  await cliente.conectar();
  const e = cliente.estadoPublico();
  console.log(`Servidor MCP:        ${e.servidor?.nombre} ${e.servidor?.version}`);
  console.log(`Transporte:          ${e.transporte}`);
  console.log(`Protocolo negociado: ${e.protocolo ?? 'no disponible'}`);
  console.log(`SDK cliente:         ${e.sdk ?? 'no disponible'}`);
  console.log(`Herramientas:        ${e.herramientas_habilitadas.join(', ')} (${e.numero_herramientas_habilitadas})`);
  const ping = await cliente.ping();
  console.log(`Ping MCP:            ${ping} ms`);
  const { datos, duracionMs } = await cliente.invocar(HERRAMIENTA_DASHBOARD);
  const d = validarDashboard(datos);
  console.log(`${HERRAMIENTA_DASHBOARD}: ${duracionMs} ms, lectura PostgreSQL ${d.generado_en}`);
  console.log(`Totales:             ${JSON.stringify(d.resumen)}`);
  console.log(`Tipos: ${d.por_tipo.length} | Dependencias: ${d.por_dependencia.length} | Vencidas: ${d.vencidas.length}`);
  console.log(`Coherencia:          ${d.coherencia.ok ? 'correcta' : d.coherencia.advertencias.join('; ')}`);
  console.log('Resultado:           INTEGRACION MCP VERIFICADA');
} catch (e) {
  codigo = 1;
  console.error(`Resultado:           FALLO (${e.codigo || e.name}) ${e.message}`);
} finally {
  await cliente.cerrar();
  process.exitCode = codigo;
}
