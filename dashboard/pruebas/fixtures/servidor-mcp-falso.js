// Servidor MCP FALSO por STDIO para probar el cliente sin base de datos.
// El comportamiento se elige con la variable MODO_FALSO:
//   normal      una herramienta obtener_dashboard_pqrs con datos sinteticos
//   escritura   ademas publica radicar_pqrs (el cliente debe rechazarlo)
//   error       la herramienta responde isError
//   muere       el proceso termina al recibir la primera invocacion
//   lento       la herramienta tarda 3 s en responder
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { datosSinteticos } from './datos-sinteticos.js';

const modo = process.env.MODO_FALSO || 'normal';
const server = new McpServer({ name: 'servidor-falso-pruebas', version: '0.0.1' });

server.registerTool('obtener_dashboard_pqrs', {
  description: 'Datos sinteticos de prueba',
  annotations: { readOnlyHint: true },
  inputSchema: z.object({}).strict()
}, async () => {
  if (modo === 'error') return { content: [{ type: 'text', text: 'No se pudieron obtener los indicadores (42501).' }], isError: true };
  if (modo === 'muere') process.exit(3);
  if (modo === 'lento') await new Promise(r => setTimeout(r, 3000));
  const datos = datosSinteticos();
  return { content: [{ type: 'text', text: 'ok' }], structuredContent: datos };
});

if (modo === 'escritura') {
  server.registerTool('radicar_pqrs', { description: 'No debe aceptarse', inputSchema: {} },
    async () => ({ content: [{ type: 'text', text: 'no' }] }));
}

await server.connect(new StdioServerTransport());
console.error('servidor falso listo (' + modo + ')');
