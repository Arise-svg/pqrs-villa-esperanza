# Verificación final del 7 de diciembre de 2026

Comprobaciones ejecutadas por el estudiante en Windows (PowerShell 7) a las 04:26 (America/Bogota).
Todas son de solo lectura. La salida completa se conserva localmente en
`automatizacion/respaldos/final-20261207-0426/`, carpeta excluida de Git.

| Comando | Resultado |
|---|---|
| `node mcp/verificar-entrega.mjs` (transacción READ ONLY y ROLLBACK) | Ver tablas siguientes |
| `npm run probar` (mcp) | **20 pruebas pasadas, 0 fallas**; TLS cifrado y certificado verificado; ROLLBACK sin escrituras |
| `npm test` (dashboard) | **43/43** |
| `npm run verificar:mcp` (dashboard) | Servidor `pqrs-villa-esperanza-dashboard` 1.0.0, STDIO, protocolo 2025-11-25, una herramienta (`obtener_dashboard_pqrs`), coherencia correcta: **INTEGRACION MCP VERIFICADA** |
| `node comun/probar-dias-habiles.js` (entorno Linux, mismo código) | **19 OK, 0 fallas** |

## Conteos generales

| PQRS | Anónimas | Respuestas | Eventos | Alertas | Bitácora | Radicados duplicados |
|---:|---:|---:|---:|---:|---:|---:|
| 40 | 5 | 13 | 78 | 6 | 40 | 0 |

Frente al cierre de la V26 (38 PQRS y 38 bitácoras) se agregan exactamente las dos radicaciones de la prueba integral
(0043 y 0044). Respuestas, eventos y alertas no cambiaron.

## Criterio 3: fuga de datos en radicaciones anónimas

`fuga_de_datos = 0`: ninguna de las cinco PQRS anónimas guarda nombre, documento, correo o teléfono.

## Pruebas integrales (sin datos personales)

| Radicado | Tipo | Dependencia | Anónima | 4 campos personales nulos | Prioridad | Estado | Clasificado por | Confianza | Escalada | Plazo | Radicada (Colombia) | Fecha límite |
|---|---|---|---|---|---|---|---|---:|---|---:|---|---|
| PQRS-2026-0043 | queja | Obras | no | no (identificada) | alta | radicada | agente | 0.95 | no | 15 | 2026-12-07 04:17 | 2026-12-30 |
| PQRS-2026-0044 | denuncia | Gobierno | sí | **sí** | normal | radicada | agente | 0.85 | **sí** | 15 | 2026-12-07 04:18 | 2026-12-30 |

Bitácora del agente: una fila por radicado. La salida cruda coincide (queja/Obras y denuncia/Gobierno) y el motivo se
registró. **Observación:** el campo `modelo` de estas dos filas dice `openai/gpt-oss-120b`, porque el nodo
`Guardar bitacora` tenía ese texto escrito a mano. Se corrigió a `models/gemini-3.5-flash-lite` en la versión
publicada «Bitacora con nombre de modelo Gemini». Las dos filas quedan como estaban, a la espera de autorización para
corregirlas.

## Criterio 1: días hábiles desde un viernes

Función de la base `sumar_dias_habiles` / `dias_habiles_entre`:

| Caso | Obtenido | Esperado | OK |
|---|---|---|---|
| Viernes 2026-11-06 + 15 | 2026-11-30 | 2026-11-30 | sí (salta el festivo del 16/11) |
| Viernes 2026-12-04 + 10 | 2026-12-21 | 2026-12-21 | sí (salta el festivo del 08/12) |
| Viernes 2026-12-04 + 15 | 2026-12-29 | 2026-12-29 | sí (salta 08/12 y 25/12) |
| Viernes 2026-12-18 + 15 | 2027-01-13 | 2027-01-13 | sí (cruza el año y salta 25/12, 01/01 y 11/01/2027, Reyes trasladado) |
| Hábiles entre 2026-11-30 y 2026-12-07 | 5 | 5 | sí |

PQRS reales radicadas en viernes: fecha límite guardada frente a la recalculada.

| Radicado | Tipo | Radicada | Plazo | Fecha límite | Recalculada | Coincide |
|---|---|---|---:|---|---|---|
| PQRS-2026-0036 | reclamo | 2026-12-04 (viernes) | 15 | 2026-12-29 | 2026-12-29 | sí |
| PQRS-2026-0032 | sugerencia | 2026-11-27 (viernes) | 15 | 2026-12-21 | 2026-12-21 | sí |
| PQRS-2026-0021 | sugerencia | 2026-11-13 (viernes) | 15 | 2026-12-07 | 2026-12-07 | sí |
| PQRS-2026-0026 | queja | 2026-11-13 (viernes) | 15 | 2026-12-07 | 2026-12-07 | sí |
| PQRS-2026-0005 | consulta | 2026-11-06 (viernes) | 30 | 2026-12-22 | 2026-12-22 | sí |

El módulo JavaScript `comun/dias-habiles.js` da los mismos resultados (19 pruebas). También confirma de forma
independiente la fecha de 0043: lunes 07/12 + 15 hábiles = **2026-12-30**.

## Destinatarios de correo

Las seis dependencias tienen como destino un alias (`+dependencia`) de una cuenta `gmail.com` del estudiante. Las
notificaciones no salen a terceros. Por privacidad, el informe muestra solo el dominio.

## Alertas

Única fecha con alertas registradas: 2026-12-04 (6 alertas). Al momento de la verificación (04:26) todavía no se había
cumplido la ejecución programada de las 7:00 del 7 de diciembre. Queda pendiente observarla en Executions de n8n.
