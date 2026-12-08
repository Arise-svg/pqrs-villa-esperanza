# Criterios de aceptación y verificación del sistema

Caso 3: Oficina de PQRS de la Alcaldía de Villa Esperanza (entidad ficticia). Verificación del 7 de diciembre de 2026, hora
de Colombia (America/Bogota). Los datos son ficticios; las cifras iniciales del escenario (unas 40 PQRS diarias y 53,8 % de
respuestas a tiempo) provienen del enunciado académico y de los datos de prueba, no de una entidad real.

## 1. Los cuatro criterios de aceptación

| Criterio | Resultado | Evidencia |
|---|---|---|
| 1. Una PQRS radicada un viernes muestra la fecha límite correcta en días hábiles, saltando festivos | Aprobado | Sección 3 |
| 2. «Hay un hueco enorme en la calle 5 frente al colegio» queda como queja asignada a Obras | Aprobado: PQRS-2026-0043, queja, Obras, prioridad alta, confianza 0.95, fecha límite 2026-12-30 | [agente/pruebas-agente-gemini.md](../agente/pruebas-agente-gemini.md) (prueba integral I1, ejecución #29) |
| 3. Una denuncia anónima no guarda nombre, documento ni correo | Aprobado: PQRS-2026-0044 con los cuatro campos identificativos nulos; consulta de fuga de datos = 0 | Sección 2 y [agente/pruebas-agente-gemini.md](../agente/pruebas-agente-gemini.md) (I2, ejecución #30) |
| 4. Desde Claude Desktop se responde «¿qué PQRS de Salud vencen esta semana?» | Aprobado: PQRS-2026-0026 (vence el 07/12) y PQRS-2026-0022 (vence el 09/12) | [mcp/evidencias/consulta-salud-vencen-esta-semana.md](../mcp/evidencias/consulta-salud-vencen-esta-semana.md) |

## 2. Estado de la base y pruebas automáticas

Comprobaciones de solo lectura (`mcp/verificar-entrega.mjs`, transacción READ ONLY con ROLLBACK) y pruebas automáticas:

| Comprobación | Resultado |
|---|---|
| Pruebas del servidor MCP (`npm run probar`, carpeta `mcp`) | 20 pasadas, 0 fallas; TLS cifrado y certificado verificado; sin escrituras |
| Pruebas del dashboard (`npm test`, carpeta `dashboard`) | 43/43 el 7 de diciembre; 44/44 el 8 de diciembre (incluye la prueba del indicador de cumplimiento por dependencia) |
| Verificación del MCP del dashboard (`npm run verificar:mcp`) | Servidor de una herramienta (`obtener_dashboard_pqrs`), integración verificada |
| Módulo de días hábiles (`node comun/probar-dias-habiles.js`) | 19/19 |

| PQRS | Anónimas | Respuestas | Eventos | Alertas | Bitácora | Radicados duplicados |
|---:|---:|---:|---:|---:|---:|---:|
| 40 | 5 | 13 | 78 | 6 | 40 | 0 |

Fuga de datos en radicaciones anónimas: **0** (ninguna de las cinco PQRS anónimas guarda nombre, documento, correo o teléfono).
Las cifras corresponden al 7 de diciembre, después de las pruebas integrales (PQRS 0043 y 0044).

| Radicado | Tipo | Dependencia | Anónima | Prioridad | Clasificado por | Confianza | Escalada | Plazo | Fecha límite |
|---|---|---|---|---|---|---:|---|---:|---|
| PQRS-2026-0043 | queja | Obras | no | alta | agente | 0.95 | no | 15 | 2026-12-30 |
| PQRS-2026-0044 | denuncia | Gobierno | sí (cuatro campos nulos) | normal | agente | 0.85 | sí | 15 | 2026-12-30 |

## 3. Criterio 1: días hábiles desde un viernes

Funciones de la base `sumar_dias_habiles` y `dias_habiles_entre`:

| Caso | Obtenido | Esperado | Nota |
|---|---|---|---|
| Viernes 2026-11-06 + 15 | 2026-11-30 | 2026-11-30 | Salta el festivo del 16/11 |
| Viernes 2026-12-04 + 10 | 2026-12-21 | 2026-12-21 | Salta el festivo del 08/12 |
| Viernes 2026-12-04 + 15 | 2026-12-29 | 2026-12-29 | Salta el 08/12 y el 25/12 |
| Viernes 2026-12-18 + 15 | 2027-01-13 | 2027-01-13 | Cruza el año; salta el 25/12, el 01/01 y el 11/01/2027 |
| Hábiles entre 2026-11-30 y 2026-12-07 | 5 | 5 | |

PQRS reales radicadas en viernes (fecha límite guardada frente a la recalculada):

| Radicado | Tipo | Radicada | Plazo | Fecha límite | Coincide |
|---|---|---|---:|---|---|
| PQRS-2026-0036 | reclamo | 2026-12-04 | 15 | 2026-12-29 | sí |
| PQRS-2026-0032 | sugerencia | 2026-11-27 | 15 | 2026-12-21 | sí |
| PQRS-2026-0021 | sugerencia | 2026-11-13 | 15 | 2026-12-07 | sí |
| PQRS-2026-0026 | queja | 2026-11-13 | 15 | 2026-12-07 | sí |
| PQRS-2026-0005 | consulta | 2026-11-06 | 30 | 2026-12-22 | sí |

El módulo JavaScript `comun/dias-habiles.js` da los mismos resultados y confirma de forma independiente la fecha de 0043
(lunes 07/12 + 15 hábiles = 2026-12-30).

## 4. Alertas de vencimiento

El flujo de alertas (cron `0 7 * * 1-5`, zona America/Bogota) se verificó de dos maneras: ejecución manual el 4 de diciembre
(6 PQRS por vencer, 4 correos, uno por dependencia) y observación del disparador automático el 7 de diciembre. Detalle en
[automatizacion/README.md](../automatizacion/README.md#verificación-del-disparador-automático-del-flujo-de-alertas).

## 5. Correspondencia con la rúbrica de la entrega final

| Componente (puntos) | Dónde está |
|---|---|
| Servidor MCP (20) | [mcp/](../mcp/): 7 herramientas (4 de consulta y 3 de escritura), Zod, 20 pruebas de lectura y 11 de escritura, MCP Inspector y Claude Desktop; configuración en `mcp/claude_desktop_config.json` |
| Automatización (15) | [automatizacion/](../automatizacion/): workflow de radicación (19 nodos) y de alertas (8 nodos), formulario de producción, validación, radicado, acuse y notificación, rechazo con mensaje claro |
| Agente de IA (15) | [agente/](../agente/): Gemini 3.5 Flash Lite, tres herramientas, salida JSON validada por código, escalamiento y bitácora |
| Datos e indicadores (10) | [datos/](../datos/): esquema documentado, 40 registros ficticios, vistas de indicadores y [dashboard/](../dashboard/) |
| Seguridad (10) | [seguridad/](../seguridad/): matriz de exposición, prueba de inyección con 13 capturas, auditoría de credenciales; claves en variables de entorno |
| Integración de punta a punta (10) | Formulario → n8n → agente → Supabase → MCP → Claude Desktop, con dashboard e indicadores sobre la misma base |
| Documentación y video (5) | [README.md](../README.md), [bitácora de IA](bitacora-ia.md) y enlace del video |
