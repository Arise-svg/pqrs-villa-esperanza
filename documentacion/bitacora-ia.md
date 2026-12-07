# Bitácora de uso de inteligencia artificial

Proyecto: Caso 3, Oficina de PQRS de la Alcaldía de Villa Esperanza. Autor: Alejandro Ariza Millan.

El enunciado permite usar IA con dos condiciones: dejarla registrada en esta bitácora y poder explicar cualquier línea
del código. Aquí se registra qué herramienta se usó, para qué, qué produjo y qué revisó o corrigió el autor.

> **Nota para el autor.** Las filas marcadas con **(confirmar)** se reconstruyeron a partir de la guía acumulativa V26.
> Antes de entregar, ajústalas a lo que realmente hiciste en cada herramienta.

## 1. Herramientas utilizadas

| Herramienta | Tipo de uso |
|---|---|
| ChatGPT | Asistente de desarrollo: guía acumulativa, diagnóstico de errores, comandos PowerShell, revisión de documentación |
| Claude (Claude Desktop con MCP filesystem y claude.ai) | Asistente de desarrollo: análisis de arquitectura, diagramas, pruebas del agente, integración en n8n y documentación final |
| Groq Cloud `openai/gpt-oss-120b` | Componente del sistema (modelo del agente) hasta el 6 de diciembre |
| Ollama `llama3.1:8b` | Componente evaluado y descartado |
| Google Gemini 3.5 Flash Lite | Componente final del sistema (modelo del agente) |

Los tres últimos son **parte del sistema**, no herramientas de desarrollo.

## 2. Registro por actividad

| # | Fecha | Herramienta | Actividad | Resultado | Revisión y corrección humana |
|---|---|---|---|---|---|
| 1 | 02/12 | Materiales de la guía | SQL, workflows n8n, servidor MCP, módulo de días hábiles y pruebas | Base de los 20 archivos del proyecto | Instalación paso a paso; cada archivo se verificó con sus pruebas (19 de días hábiles, conteos SQL) |
| 2 | 03/12–06/12 | ChatGPT **(confirmar)** | Guía acumulativa v1 a v26: comandos PowerShell, verificación de cada paso y registro de errores | 64 páginas de historial de correcciones | Se ejecutó cada comando; cuando el resultado real difería del esperado (por ejemplo 5 vencidas en lugar de 4, o "reclamo" en lugar de "queja") se registró lo observado sin forzar datos |
| 3 | 03/12 | ChatGPT **(confirmar)** | Diagnóstico de `self-signed certificate in certificate chain` en n8n | Montaje de la CA de Supabase en `/opt/custom-certificates` | Se rechazó desactivar SSL o habilitar "Ignore SSL Issues" |
| 4 | 03/12 | ChatGPT **(confirmar)** | Error SMTP 535-5.7.8 y variable de remitente en Docker | Nueva contraseña de aplicación; recreación del contenedor con `--force-recreate` | Verificado con `printenv` dentro del contenedor y con prueba de conexión |
| 5 | 04/12–05/12 | ChatGPT **(confirmar)** | Diagnóstico de zona horaria (desfase de 5 horas) | Migración `06-correcciones-zona-horaria.sql` | Consultas de solo lectura antes de cambiar el esquema; no se restaron horas fijas |
| 6 | 05/12 | ChatGPT y Claude **(confirmar)** | Corrección del servidor MCP: TLS obligatorio, transacciones, bloqueo `FOR UPDATE`, unicidad de respuestas | `consultas.js`, `servidor.js`, `probar-escritura.js`, migración 07 | 20 + 11 pruebas; conteos antes y después de ROLLBACK |
| 7 | 05/12 | ChatGPT **(confirmar)** | Incidencia MCP-002: Claude Desktop no reconocía el servidor | Configuración en `%LOCALAPPDATA%\Claude-Data\...` | Respaldo previo del archivo; se conservaron los demás servidores |
| 8 | 06/12 | Claude / ChatGPT **(confirmar)** | Dashboard institucional con cliente MCP y servidor MCP de solo lectura; rol `dashboard_lector` | `dashboard/`, `mcp/servidor-dashboard.js`, migración 08 | 43 + 30 + 7 pruebas; la primera versión de la migración falló (42809), se revirtió y se corrigió |
| 9 | 06/12 | Claude (Claude Desktop, MCP filesystem de solo lectura sobre una copia) | Análisis de arquitectura y 10 diagramas (AS-IS, cuello de botella, Verbo TO-BE, TO-BE, radicación, alertas, arquitectura, seguridad, indicadores, comparación), informe PDF y presentación HTML | `documentacion/diagramas/`, informe técnico | El autor corrigió afirmaciones erróneas (por ejemplo, que Chart.js no estaba en el repositorio), pidió simplificar el informe y revisó la versión final ("VF") |
| 10 | 06/12–07/12 | ChatGPT y Claude **(confirmar)** | Experimentación de modelos: Groq (errores 429), Ollama (JSON inválido, lentitud) y Gemini Flash Lite | Selección de Gemini 3.5 Flash Lite; system message y herramientas optimizados | Comparación con pruebas reales en el workflow experimental |
| 11 | 07/12 | Claude | Comprobación de accesos (MCP filesystem, MCP administrativo, n8n, entorno Linux) y respaldo de los seis workflows | `automatizacion/respaldos/` (excluida de Git) | El autor reconfiguró Claude Desktop y ejecutó el respaldo con Docker |
| 12 | 07/12 | Claude | Pruebas del agente con Gemini (#23 a #28 y #31): clasificación, anónima, escalamiento, dos variantes de inyección, fallo de herramienta y fallo del modelo | `agente/pruebas-agente-gemini.md` | El autor exigió aclarar el conteo (ocho comprobaciones en seis ejecuciones), distinguir pruebas normales de las de fallo y documentar el texto exacto de la inyección |
| 13 | 07/12 | Claude | Integración del agente en el workflow 1; desactivación de Retry On Fail | Borrador probado con #29 (0043) y #30 (0044) | Publicación solo tras autorización explícita del autor |
| 14 | 07/12 | Claude | Detección y corrección del modelo escrito a mano en `Guardar bitacora` | Versión publicada «Bitacora con nombre de modelo Gemini» | Las filas ya escritas no se modificaron sin autorización |
| 15 | 07/12 | Claude | Script de verificación de solo lectura, actualización de diagramas a Gemini, README, documentación del agente, guiones | `mcp/verificar-entrega.mjs`, `documentacion/`, `agente/prompt-sistema.md`, `README.md` | El autor ejecutó las verificaciones en Windows y revisó los documentos antes del commit |

## 3. Errores de la IA detectados y corregidos

| Error | Herramienta | Cómo se detectó | Corrección |
|---|---|---|---|
| Se afirmó que Chart.js no estaba en el repositorio | Claude | Revisión del autor: el filtro de exclusión ocultaba `dashboard/public/vendor` | Se verificó el archivo y se corrigió el informe |
| Llamadas directas a la API interna de n8n que terminaron cerrando la sesión | Claude | La sesión de n8n expiró | Se abandonó ese método y se trabajó solo con la interfaz y con exportación por Docker |
| Se reportaron "ocho pruebas" mostrando seis casos | Claude | Revisión del autor | Documento reestructurado: ocho comprobaciones, seis ejecuciones más #31 |
| El nodo de bitácora registraba un modelo que ya no se usaba | Diseño heredado | Revisión del código del workflow antes de exportar | Corrección y nueva publicación |
| Clasificación "reclamo" donde la guía esperaba "queja" (Groq, 0036) | Modelo del sistema | Prueba 1 de la guía | Se documentó sin forzar el resultado; con Gemini, 0043 dio "queja" |

## 4. Compromiso de comprensión

El autor revisó y debe poder explicar sin apoyo:

- `mcp/servidor.js` y `mcp/consultas.js`: registro de herramientas, validación Zod, transacciones y minimización de datos.
- Los cuatro nodos de código de n8n: `Validar datos` y `Validar salida del agente` (workflow 1), y `Agrupar por dependencia` y `Reunir radicados avisados` (workflow 2). También las consultas SQL de `Radicar PQRS`, `Guardar bitacora` y `Marcar alerta enviada`.
- El disparador `fn_pqrs_before_write` y las funciones `sumar_dias_habiles` / `dias_habiles_entre`.
- Las tres herramientas del agente y el system message (`agente/prompt-sistema.md`).
