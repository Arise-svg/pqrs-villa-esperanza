# Guion del video (3 minutos) y de la sustentación (10 + 5 minutos)

## 0. Preparación (antes de grabar o sustentar)

1. Docker Desktop abierto y `n8n-pqrs` en estado Up:
   `docker ps --filter name=n8n-pqrs`.
2. n8n en http://localhost:5679 con sesión iniciada. Los workflows 1 y 2 deben aparecer como **Published**.
3. Pestañas abiertas en el navegador:
   - formulario de producción: http://localhost:5679/form/fdcc8890-b786-4703-a350-83e3e459b116
   - Supabase, en el SQL Editor
   - dashboard: http://127.0.0.1:8080 (antes, `cd dashboard; npm.cmd start`)
   - Gmail, con los alias de las dependencias
4. Claude Desktop abierto, con el conector `pqrs-villa-esperanza` habilitado.
5. **No ejecutar `datos/05-refrescar-fechas.sql`**: actualiza todas las PQRS y borra `alertas`, lo que alteraría las
   evidencias de 0036 a 0044. El criterio 4 funciona hoy sin refrescar: 0026 vence el 07/12 y 0022 el 09/12. Si la
   sustentación es después del 9 de diciembre, pide antes una versión filtrada del script que solo mueva las PQRS
   0001 a 0035.
6. Ten a mano capturas de respaldo de: la ejecución #29 (0043), la #30 (0044), la evidencia de Salud y el dashboard.
   Las usas si Gemini responde con error en vivo.

## 1. Video de 3 minutos (mostrar el sistema funcionando, no el código)

| Tiempo | En pantalla | Narración |
|---|---|---|
| 0:00–0:20 | `documentacion/arquitectura-pqrs.png` | "La Alcaldía de Villa Esperanza recibe unas 40 PQRS diarias y solo responde a tiempo el 53,8 %. Este sistema une cinco piezas sobre una sola base de datos: formulario y automatización en n8n, un agente de IA, PostgreSQL en Supabase, un servidor MCP y un tablero de indicadores." |
| 0:20–1:00 | Formulario de producción. Enviar la queja: asunto "Hay un hueco enorme en la calle 5 frente al colegio", datos ficticios y un correo alias propio. Mostrar la pantalla con radicado, tipo, dependencia y fecha límite. Abrir el acuse en Gmail | "El ciudadano radica su solicitud. Recibe el número de radicado y la fecha límite, calculada en días hábiles con los festivos de Colombia, y un acuse por correo." |
| 1:00–1:30 | n8n → Executions → la ejecución: agente con las tres herramientas, `Validar salida del agente` con queja/Obras. En Supabase: `select radicado, tipo, dependencia, fecha_limite from pqrs order by radicado desc limit 1;` | "El agente, con Gemini 3.5 Flash Lite, consultó sus tres herramientas y devolvió un JSON que el código valida. La fila ya está en la base." |
| 1:30–2:20 | Claude Desktop: "¿Qué PQRS de Salud vencen esta semana?". Luego "asigna la PQRS-XXXX a Movilidad, soy Paola Cruz" (radicado de prueba) y "responde la PQRS-2026-0001 diciendo que ya se resolvió" (debe negarse) | "Un funcionario consulta y modifica en lenguaje natural mediante nuestro servidor MCP de siete herramientas. Las reglas están en el código: una PQRS cerrada no se puede responder dos veces." |
| 2:20–2:50 | Dashboard: indicadores y gráficos. `seguridad/prueba-inyeccion.md`: ataque y resultado (queja, Obras, escalada) | "Los indicadores salen de PostgreSQL mediante un MCP de solo lectura. Un intento de inyección de instrucciones se ignora, se clasifica bien y se escala a revisión humana." |
| 2:50–3:00 | README del repositorio | "Todo está en el repositorio, con las pruebas y la bitácora de uso de IA." |

Para la reasignación usa una PQRS de prueba, por ejemplo la 0043. Si la radicas en el video, usa la nueva. No reasignes
registros originales sin necesidad.

## 2. Sustentación: 10 minutos de demostración

| Minuto | Qué mostrar | Puntos a explicar |
|---|---|---|
| 0–1 | Diagrama de arquitectura | Las cinco piezas y la base compartida. Recorrido de una solicitud |
| 1–3 | Formulario: (a) un envío válido; (b) un envío inválido (documento "abc", descripción corta) | La validación ocurre antes del modelo: el rechazo no llama a Gemini ni inserta nada. La fecha límite la pone el disparador |
| 3–5 | n8n: ejecución con las tres herramientas; ejecuciones #29 (0043, queja/Obras) y #30 (0044, anónima escalada). En Supabase, la consulta de fuga de datos (= 0) | Criterios 2 y 3. Anonimato en dos capas. Escalamiento y bitácora (`select * from bitacora_agente order by id desc limit 3;`) |
| 5–7 | Claude Desktop: consulta de Salud, reasignación y rechazo de la segunda respuesta | Criterio 4. Zod, minimización de datos, transacciones y `UNIQUE(radicado)` en respuestas |
| 7–9 | Dashboard e inyección | Tres capas: instrucciones, código y base de datos. MCP de solo lectura con rol `dashboard_lector` |
| 9–10 | Criterio 1: `select sumar_dias_habiles(date '2026-12-04', 15);` → 2026-12-29. Cierre | La solicitud entró por el canal y terminó consultada desde Claude Desktop sin pasos manuales |

Consultas útiles para tener guardadas en Supabase:

```sql
select count(*) as fuga_de_datos from pqrs
 where anonima and (ciudadano is not null or documento is not null
                    or correo_ciudadano is not null or telefono is not null);

select radicado, tipo, dependencia, escalada, fecha_limite
  from pqrs where radicado in ('PQRS-2026-0043','PQRS-2026-0044');

select sumar_dias_habiles(date '2026-11-06', 15);   -- 2026-11-30 (salta el festivo del 16/11)

select * from vi_tablero;
```

## 3. Preguntas probables y respuestas

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué la fecha límite no la calcula el agente? | Un modelo da resultados distintos y no es auditable. La calcula el disparador `fn_pqrs_before_write` con `sumar_dias_habiles` y el calendario de festivos |
| ¿Qué pasa si dos ciudadanos envían el formulario a la vez? | El radicado sale de una secuencia de PostgreSQL (`siguiente_radicado`), no de n8n; además hay `UNIQUE(radicado)` |
| ¿Cómo garantizas el anonimato? | `Validar datos` descarta los cuatro campos antes del agente, el disparador los anula y la restricción `chk_anonimato` rechaza la fila si llegaran |
| ¿Qué pasa si el agente se equivoca o falla? | El validador reemplaza valores fuera de catálogo, baja la confianza a 0,5, escala y guarda el JSON crudo en la bitácora. La dependencia recibe "Revisión de un funcionario requerida: SI" y se corrige con `asignar_dependencia` |
| ¿Por qué Gemini y no Groq? | Groq dio errores 429 por tokens por minuto; Ollama local fue lento y generaba JSON inválido. Gemini Flash Lite ejecutó las tres herramientas en orden y dio JSON válido en 3–4 s |
| ¿Para qué sirven las tres herramientas del agente? | Darle el catálogo de tipos y plazos, las competencias de las dependencias y las reglas de escalamiento, en vez de dejar todo en el prompt. Son de solo lectura y no reciben datos del ciudadano |
| ¿Por qué desconectaste el Structured Output Parser? | Interfería con las llamadas a herramientas en las pruebas. El esquema lo hace cumplir el validador de código, que además confirma las herramientas |
| ¿Por qué Retry On Fail está desactivado? | Para no multiplicar llamadas ni consumo de cuota. Un fallo se escala a revisión humana en lugar de reintentarse a ciegas |
| ¿Por qué el servidor MCP está en dos archivos? | `consultas.js` tiene el SQL y el formato; `servidor.js`, el protocolo, las descripciones y Zod. Así se prueban las consultas sin Claude Desktop |
| ¿Qué impide que el agente cierre una PQRS? | Ninguna de sus herramientas escribe en la base. Solo `registrar_respuesta` (MCP) cierra, exige el nombre del funcionario y la base impide una segunda respuesta |
| ¿Cómo probaste el MCP? | 20 pruebas de lectura y validación, 11 de escritura con ROLLBACK, MCP Inspector y Claude Desktop |
| ¿El filtro por dependencia del dashboard es seguridad? | No. Es un filtro de visualización; no hay autenticación institucional por dependencia. Es una limitación documentada |
| ¿Por qué Reyes 2026 cae el 12 de enero? | Ley 51 de 1983 (ley Emiliani): los festivos trasladables se corren al lunes siguiente |
| ¿El sistema está listo para producción? | No. Es un prototipo académico: falta autenticación, privilegio mínimo en n8n y el MCP administrativo, y auditoría de concurrencia |
