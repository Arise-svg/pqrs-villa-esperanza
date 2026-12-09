# Bitácora de uso de inteligencia artificial

Proyecto: Caso 3, Oficina de PQRS de la Alcaldía de Villa Esperanza. Integrante: Alejandro Ariza Millan.

Este documento registra el uso de herramientas de inteligencia artificial durante el desarrollo, conforme al enunciado:
herramienta utilizada, fecha, actividad desarrollada con asistencia de IA y revisión, validación o decisión humana
efectivamente realizada. El integrante puede explicar cada línea del código entregado.

## 1. Herramientas de IA utilizadas en el desarrollo

| Herramienta | Periodo | Tipo de apoyo |
|---|---|---|
| ChatGPT | 03/12 a 07/12 | Apoyo en la configuración, diagnóstico de incidencias, generación y revisión de código, elaboración de documentación técnica |
| Claude | 06/12 a 08/12 | Análisis de arquitectura, elaboración de diagramas, ejecución de pruebas, generación y revisión de código, elaboración de documentación técnica |

El servidor MCP de `mcp/` es un componente de la solución, no una herramienta de desarrollo.
Google Gemini 3.5 Flash Lite (modelo final del agente), Groq `openai/gpt-oss-120b` y Ollama `llama3.1:8b`
(modelos evaluados y descartados) son **componentes del sistema**, no herramientas de desarrollo. Se describen en
[agente/prompt-sistema.md](../agente/prompt-sistema.md).

## 2. Registro de actividades

| # | Fecha | Herramienta | Actividad desarrollada con asistencia de IA | Revisión, validación o decisión humana |
|---|---|---|---|---|
| 1 | 03/12 a 06/12 | ChatGPT | Apoyo en la instalación y configuración del entorno; diagnóstico y corrección de incidencias; generación de comandos de verificación | Cada comando se ejecutó y se registró el resultado observado. Cuando difería del esperado (5 vencidas en lugar de 4; «reclamo» en lugar de «queja») se documentó sin forzar los datos |
| 2 | 03/12 | ChatGPT | Diagnóstico del error `self-signed certificate in certificate chain` en n8n | Se montó la CA de Supabase en el contenedor y se descartó desactivar la validación SSL |
| 3 | 03/12 | ChatGPT | Diagnóstico del error SMTP 535-5.7.8 y de la variable de remitente en Docker | Nueva contraseña de aplicación y recreación del contenedor; validado con `printenv` y prueba de conexión |
| 4 | 04/12 a 05/12 | ChatGPT | Diagnóstico del desfase de 5 horas en zona horaria; migración `06-correcciones-zona-horaria.sql` | Consultas de solo lectura antes de modificar el esquema; no se aplicaron restas fijas de horas |
| 5 | 05/12 | ChatGPT | Generación y revisión de código del servidor MCP: TLS obligatorio, transacciones, bloqueo `FOR UPDATE`, unicidad de respuestas (`consultas.js`, `servidor.js`, `probar-escritura.js`, migración 07) | Ejecución de 20 pruebas de lectura y 11 de escritura; conteos antes y después de ROLLBACK |
| 6 | 05/12 | ChatGPT | Diagnóstico de la configuración del servidor MCP en Claude Desktop | Respaldo previo del archivo de configuración; se conservaron los demás servidores |
| 7 | 06/12 | ChatGPT | Implementación del dashboard institucional (`dashboard/`), servidor MCP de solo lectura (`mcp/servidor-dashboard.js`) y rol `dashboard_lector` (migración 08) | Ejecución de 43 + 30 + 7 pruebas. La primera versión de la migración falló (error 42809); se revirtió y se corrigió |
| 8 | 06/12 | Claude | Análisis de arquitectura y apoyo a la elaboración de los diez diagramas a partir del prediseño suministrado (situación actual, cuello de botella, Verbo TO-BE, propuesta, radicación, alertas, arquitectura, seguridad, indicadores, comparación) | Se corrigió una afirmación errónea (Chart.js sí estaba en el repositorio: el filtro de búsqueda ocultaba `dashboard/public/vendor`) y se revisó la versión final |
| 9 | 07/12 | ChatGPT | Evaluación comparativa de modelos para el agente: Groq (errores HTTP 429), Ollama (JSON inválido, latencia) y Gemini Flash Lite; ajuste del system message y de las herramientas | Decisión del integrante: Gemini 3.5 Flash Lite, tras comparar resultados en un workflow experimental |
| 10 | 07/12 | Claude | Ejecución y documentación de las pruebas del agente con Gemini (ejecuciones #23 a #28 y #31): clasificación, solicitud anónima, escalamiento, dos variantes de inyección, fallo de herramienta y fallo del modelo | Se corrigió el conteo (ocho comprobaciones en seis ejecuciones) y se documentó el texto exacto de la inyección |
| 11 | 07/12 | Claude | Apoyo en la integración del agente en el flujo de radicación; desactivación de Retry On Fail | Pruebas con las ejecuciones #29 (PQRS-2026-0043) y #30 (PQRS-2026-0044). Publicación autorizada por el integrante |
| 12 | 07/12 | Claude | Detección y corrección del nombre de modelo escrito de forma fija en el nodo `Guardar bitacora`; corrección puntual de las filas 39 y 40 de `bitacora_agente` (campo `modelo`) | Versión republicada con autorización del integrante. La corrección de datos se revisó y ejecutó en Supabase con bloqueo de tabla, validación de dos filas afectadas y comparación del estado completo antes y después; solo cambió `modelo` y la tabla conserva 40 registros |
| 13 | 07/12 | Claude | Verificación del disparador automático del flujo de alertas con un cron temporal y restauración de `0 7 * * 1-5` (ejecución #33) | Publicación temporal autorizada por el integrante. Se documentó que el equipo estaba apagado a las 7:00 y se ejecutó el diagnóstico en PowerShell (zona horaria, 0 candidatas) |
| 14 | 07/12 | Claude | Elaboración de documentación técnica: README, criterios de aceptación, documentación del agente y del flujo de alertas; contraste con los requisitos del enunciado | Revisión de los documentos y de las cifras por el integrante antes de la entrega |
| 15 | 08/12 | Claude | Ajuste de presentación del indicador de cumplimiento por dependencia en el dashboard (título, descripción y proporción respondidas a tiempo sobre respondidas, calculada con los datos recibidos) y prueba unitaria asociada | Verificación previa en Supabase de los datos de origen (Obras: dos solicitudes respondidas fuera del plazo). Pruebas de interfaz, API y seguridad superadas (33 de 33); suite completa del dashboard ejecutada por el integrante: 44 de 44; sin cambios en backend, base de datos ni servidor MCP |
| 16 | 08/12 | Claude | Archivado en n8n de cuatro workflows auxiliares de prueba | Verificación previa de que los workflows definitivos no dependen de ellos y de que existen respaldos JSON; los dos workflows definitivos permanecen publicados y sin cambios |

## 3. Criterio de revisión

- Los resultados observados prevalecen sobre los esperados; no se ajustaron datos para que una prueba pasara.
- Las modificaciones de datos y las publicaciones de flujos se realizaron con autorización expresa del integrante.
- Los errores de la IA detectados durante el desarrollo se registran en la columna de revisión (filas 7, 8, 10 y 12).

## 4. Comprensión del código

El integrante revisó y puede explicar sin apoyo:

- `mcp/servidor.js` y `mcp/consultas.js`: registro de herramientas, validación Zod, transacciones y minimización de datos.
- Los cuatro nodos de código de n8n: `Validar datos` y `Validar salida del agente` (flujo 1), `Agrupar por dependencia` y `Reunir radicados avisados` (flujo 2), y las consultas SQL de `Radicar PQRS`, `Guardar bitacora` y `Marcar alerta enviada`.
- El disparador `fn_pqrs_before_write` y las funciones `sumar_dias_habiles` y `dias_habiles_entre`.
- Las tres herramientas del agente y el system message ([agente/prompt-sistema.md](../agente/prompt-sistema.md)).
