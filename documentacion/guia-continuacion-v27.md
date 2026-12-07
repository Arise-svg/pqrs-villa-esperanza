# Guía PQRS: continuación acumulativa V27 (7 de diciembre de 2026)

Continúa la `Guia_PQRS_Groq_actualizada_v26.pdf` desde su punto de continuación (paso 44). No reemplaza el historial
de la V26: lo complementa. Estados usados: **VERIFICADO**, **IMPLEMENTADO, PENDIENTE DE PRUEBA/REVISIÓN**,
**PENDIENTE** y **BLOQUEADO**.

## 1. Cambios posteriores a la V26

| # | Cambio | Estado | Evidencia |
|---|---|---|---|
| 1 | Cambio de modelo: Groq `openai/gpt-oss-120b` → Google Gemini 3.5 Flash Lite (`models/gemini-3.5-flash-lite`), con la credencial existente en n8n | VERIFICADO | `agente/prompt-sistema.md` §9 |
| 2 | Experimentación con Ollama `llama3.1:8b` (descartado: lento, JSON inválido, llamadas a herramientas escritas como texto) | VERIFICADO (historial) | Workflow experimental `Dwurs6IZNMD5PDrg` |
| 3 | Agente con tres herramientas (`consultar_tipos_pqrs`, `consultar_dependencias`, `evaluar_escalamiento`), system message optimizado, Structured Output Parser desconectado y validación determinista ampliada (confirma herramientas) | VERIFICADO | `agente/prompt-sistema.md` |
| 4 | Retry On Fail desactivado en el agente | VERIFICADO | Configuración publicada |
| 5 | Recuperación de los dos servidores MCP en Claude Desktop (`filesystem-pqrs` con acceso al proyecto original y `pqrs-villa-esperanza`); se retiró el acceso a la copia de análisis | VERIFICADO | Comprobación de accesos del 07/12 |
| 6 | Consulta MCP "¿Qué PQRS de Salud vencen esta semana?" → 0026 y 0022 | VERIFICADO | `mcp/evidencias/consulta-salud-vencen-esta-semana.md` |
| 7 | Respaldo de los seis workflows (`n8n export:workflow --all --separate`) en `automatizacion/respaldos/n8n-20261207-0349` (excluido de Git; revisado: sin secretos ni pinData) | VERIFICADO | `.gitignore` |
| 8 | Pruebas del agente aislado: #23 a #28 y #31 (cinco normales, dos de fallo controlado) | VERIFICADO | `agente/pruebas-agente-gemini.md` §1 |
| 9 | Integración en el workflow 1 como borrador y prueba integral: #29 (PQRS-2026-0043, queja/Obras) y #30 (PQRS-2026-0044, denuncia anónima escalada) | VERIFICADO | `agente/pruebas-agente-gemini.md` §2 |
| 10 | Publicación del workflow 1 (versión «Gemini 3.5 Flash Lite con tres herramientas»), autorizada por el estudiante; prueba de producción con envío inválido (#32: rechazo sin radicar) | VERIFICADO | n8n: Published |
| 11 | Corrección del nodo `Guardar bitacora`: el modelo estaba escrito a mano como `openai/gpt-oss-120b`; se cambió a `models/gemini-3.5-flash-lite` y se volvió a publicar («Bitacora con nombre de modelo Gemini») | VERIFICADO (configuración); las filas de 0043 y 0044 conservan la etiqueta anterior | `documentacion/verificacion-final.md` |
| 12 | Exportación del workflow 1 definitivo a `automatizacion/01-radicacion-pqrs.json` (19 nodos, sin credenciales, `active=false`, sin pinData). El workflow 2 no cambió: su JSON del repositorio es idéntico al exportado | VERIFICADO | Comparación de nodos, conexiones y settings |
| 13 | Script de verificación de solo lectura `mcp/verificar-entrega.mjs` | VERIFICADO | Ejecutado en Windows el 07/12 04:26 |
| 14 | Regresión: MCP 20/20, dashboard 43/43, `verificar:mcp` correcto, días hábiles 19/19 | VERIFICADO | `documentacion/verificacion-final.md` |
| 15 | Diagramas actualizados a Gemini (02, 03, 04, 05, 07 y 10) e incorporados con su fuente editable en `documentacion/diagramas/` | VERIFICADO | `documentacion/` |
| 16 | SQL: no hubo migraciones nuevas. MCP: solo se añadió el script de verificación. Dashboard: sin cambios | — | — |

## 2. Errores y soluciones del 7 de diciembre

| Error | Causa | Solución |
|---|---|---|
| Git mostraba 11 archivos modificados sin cambios | Diferencia CRLF (Windows) frente a LF (entorno Linux) | Usar `git -c core.autocrlf=true` en el entorno Linux; no se generaron cambios de formato |
| La sesión de n8n se cerró | Llamadas directas a la API interna `/rest/` desde el navegador integrado | Volver a iniciar sesión; trabajar solo con la interfaz y exportar con Docker |
| El formulario de prueba no recibía el pegado ni `localStorage` | La página del formulario de n8n es un documento aislado (sandbox) | Enviar el formulario con una petición POST al mismo endpoint desde el editor |
| Modelo incorrecto en la bitácora | Literal heredado en la consulta SQL del nodo | Corrección y nueva publicación |

## 3. Comandos ejecutados por el estudiante (PowerShell 7)

```powershell
# Respaldo de los seis workflows
docker exec n8n-pqrs sh -c "rm -rf /tmp/respaldo && mkdir -p /tmp/respaldo && n8n export:workflow --all --separate --pretty --output=/tmp/respaldo/"
docker cp n8n-pqrs:/tmp/respaldo/. $dest

# Exportación definitiva y verificaciones de solo lectura
docker exec -u node n8n-pqrs sh -c "... n8n export:workflow --id=kQELjgUOIG7Qb2hQ ... --id=wudVBhhWYojNLcYw ... --id=Dwurs6IZNMD5PDrg ..."
node verificar-entrega.mjs; npm.cmd run probar; npm.cmd test; npm.cmd run verificar:mcp
```

## 4. Matriz de cumplimiento (guía original y enunciado)

| Requisito | Estado | Dónde |
|---|---|---|
| Cinco piezas integradas sobre una base de datos compartida | VERIFICADO | README §3; diagrama 07 |
| Canal de entrada con validación y mensaje claro ante datos inválidos | VERIFICADO (paso 25 y #32 en producción) | n8n workflow 1 |
| Al menos 30 registros ficticios | VERIFICADO (35 de carga + pruebas = 40) | `datos/03-datos-prueba.sql`; verificación final |
| Días hábiles con festivos de Colombia | VERIFICADO | `datos/02-festivos-calendario.sql`, `comun/dias-habiles.js` |
| Agente de IA con al menos tres herramientas | VERIFICADO | `agente/prompt-sistema.md` |
| Salida estructurada JSON | VERIFICADO (validada por código) | Validador |
| Escalamiento humano | VERIFICADO | #25, #30; notificación con "Revisión requerida" |
| Bitácora de decisiones | VERIFICADO (las filas de 0043/0044 tienen la etiqueta de modelo anterior) | `bitacora_agente` |
| Notificaciones (acuse y dependencia) | Enviadas por SMTP (250 OK); **recepción PENDIENTE de confirmar por el estudiante** | Ejecuciones #29 y #30 |
| Alertas de vencimiento programadas | VERIFICADO manualmente (04/12); **ejecución automática del cron PENDIENTE de observar** (7:00 del 07/12) | Workflow 2 |
| Servidor MCP con SDK oficial, ≥ 4 herramientas, ≥ 2 de consulta, ≥ 1 de escritura | VERIFICADO (7: 4 + 3) | `mcp/servidor.js` |
| Validación de parámetros con Zod | VERIFICADO | `mcp/servidor.js`; 20 pruebas |
| MCP Inspector | VERIFICADO (05/12) | V26 pág. 54 |
| Claude Desktop | VERIFICADO (05/12 y 07/12) | Criterio 4 |
| Al menos 3 indicadores en un reporte o tablero | VERIFICADO (Supabase Reports y dashboard) | `dashboard/` |
| Matriz de exposición de herramientas MCP | VERIFICADO (actualizada a Gemini) | `seguridad/matriz-exposicion.md` |
| Prueba de inyección de instrucciones | VERIFICADO (Groq 06/12; Gemini 07/12 a nivel del agente) | `seguridad/prueba-inyeccion.md` |
| Protección de credenciales (.env fuera de Git, sin claves en el repositorio) | VERIFICADO dentro del alcance revisado | `seguridad/auditoria-credenciales.md` |
| Estructura de carpetas del enunciado | VERIFICADO (`automatizacion`, `agente`, `mcp`, `datos`, `seguridad`, `comun`) | Repositorio |
| Diagrama de arquitectura en el repositorio y en el README | VERIFICADO | `documentacion/arquitectura-pqrs.png` |
| README en el orden pedido (caso, integrante y rol, arquitectura, instalación, bitácora de IA) | IMPLEMENTADO, PENDIENTE DE REVISIÓN en GitHub | `README.md` |
| Bitácora de uso de IA | IMPLEMENTADO; filas "(confirmar)" pendientes de revisión del autor | `documentacion/bitacora-ia.md` |
| Video de 3 minutos con enlace en el README | PENDIENTE (guion listo) | `documentacion/guion-video-y-sustentacion.md` |
| Sustentación (10 + 5 minutos) | PENDIENTE (guion y preguntas listos) | ídem |
| Cuatro criterios de aceptación | VERIFICADO | README §7 |

## 5. Pasos 44 a 51

| Paso | Estado | Detalle |
|---|---|---|
| 44. Diagrama de arquitectura | VERIFICADO | PNG y SVG en `documentacion/`, fuente drawio, referenciado desde el README |
| 45. README | IMPLEMENTADO, PENDIENTE DE REVISIÓN | Revisar en GitHub que la imagen cargue después del push |
| 46. Bitácora de IA | IMPLEMENTADO, PENDIENTE DE REVISIÓN | Confirmar las filas marcadas |
| 47. Video | PENDIENTE | Grabar con el guion y añadir el enlace en README §9 |
| 48. Repositorio | IMPLEMENTADO, PENDIENTE DE PUSH | Commit local preparado; el estudiante hace el push |
| 49. Ensayo | PENDIENTE | Guion listo. No ejecutar `05-refrescar-fechas.sql` sin revisar su alcance |
| 50. Criterios de aceptación | VERIFICADO | Los cuatro, con resultados reales |
| 51. Sustentación | PENDIENTE | Guion y preguntas listos |

**Avance comprobado: 45 de 51 pasos VERIFICADOS (88,24 %).** Son los 43 de la V26 más los pasos 44 y 50. Los pasos
45, 46 y 48 están implementados y pendientes de revisión o push. Los pasos 47, 49 y 51 dependen de actividades del
estudiante.

## 6. Pendientes que requieren intervención del estudiante

1. Push a GitHub (bloque de comandos en la respuesta de entrega).
2. Confirmar en Gmail la recepción del acuse y la notificación de 0043 y la notificación de 0044.
3. Revisar en n8n → Executions del workflow 2 si el cron de las 7:00 del 07/12 se ejecutó.
4. Autorizar, o descartar, la corrección del campo `modelo` en las dos filas de bitácora de 0043 y 0044.
5. Grabar el video y pegar el enlace.
6. Confirmar las filas "(confirmar)" de la bitácora de IA.
