# Sistema de gestion de PQRS - Alcaldia de Villa Esperanza

Proyecto final del Seminario de Actualizacion 2026-2, Ingenieria de Sistemas.
Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza. Escenario academico con datos ficticios.

## 1. El caso

Segun el escenario academico del enunciado, la Alcaldia de Villa Esperanza (entidad ficticia) recibe unas 40 PQRS
diarias (peticiones, quejas, reclamos, sugerencias, denuncias, solicitudes de informacion y consultas) por correo,
ventanilla y redes sociales. Se leen y
reparten a mano entre seis dependencias, y muchas se responden despues del plazo legal en dias habiles,
lo que genera tutelas y sanciones. Con los datos de prueba ficticios del proyecto (no son resultados de una entidad real), **solo el 53,8 % de las PQRS
respondidas se respondio a tiempo** (7 de 13), con un promedio de 14,1 dias habiles.

El sistema automatiza la recepcion, la clasificacion con un agente de inteligencia artificial, la
radicacion con fecha limite calculada en dias habiles con festivos de Colombia, la notificacion a la
dependencia, las alertas de vencimiento y la consulta y gestion en lenguaje natural mediante un servidor
MCP propio.

## 2. Integrante y rol

| Integrante | Rol |
|---|---|
| Alejandro Ariza Millan | Proyecto individual. Asumio las cuatro responsabilidades del enunciado: integracion y automatizacion (n8n), agente de IA, servidor MCP, y datos y documentacion |

## 3. Arquitectura

![Arquitectura del sistema PQRS](documentacion/diagramas/png/07-arquitectura-tecnologica.png)

Los diez diagramas del proyecto (AS-IS, cuello de botella, Verbo TO-BE, TO-BE, radicacion, alertas,
arquitectura, seguridad, indicadores y comparacion) se presentan con una breve explicacion tecnica en la
[galeria de diagramas](documentacion/diagramas/README.md).

**Recorrido de una solicitud.**

1. El ciudadano llena el formulario de n8n. El nodo `Validar datos` aplica las reglas de entrada: si algo
   es invalido responde con la lista de errores y no llama al modelo; si la radicacion es anonima descarta
   nombre, documento, correo y telefono.
2. El agente clasificador (Google Gemini 3.5 Flash Lite, temperatura 0) consulta tres herramientas
   (catalogo de tipos, competencias de las dependencias y reglas de escalamiento) y devuelve un JSON con
   tipo, dependencia, prioridad, confianza, escalamiento y motivo.
3. El nodo `Validar salida del agente` verifica ese JSON con codigo, confirma las tres herramientas y
   escala a revision humana los casos anonimos, sensibles, con baja confianza o con fallos.
4. PostgreSQL (Supabase) inserta la PQRS. Un disparador asigna el radicado con una secuencia, el plazo
   legal y la fecha limite en dias habiles, y anula los datos personales si es anonima. Se guarda la
   bitacora del agente.
5. n8n envia el acuse al ciudadano (si dio correo) y la notificacion a la dependencia, y muestra el
   radicado en pantalla.
6. Un segundo workflow corre de lunes a viernes a las 7:00 y avisa a cada dependencia de las PQRS que
   vencen en tres dias habiles o menos.
7. Un funcionario consulta y gestiona las PQRS en lenguaje natural desde Claude Desktop mediante el
   servidor MCP administrativo (7 herramientas). El dashboard muestra los indicadores mediante un segundo
   servidor MCP de solo lectura.

| Pieza del enunciado | Implementacion | Carpeta |
|---|---|---|
| 1. Canal de entrada y automatizacion | n8n 2.45.7 en Docker: workflow de radicacion (19 nodos) y de alertas (8 nodos) | `automatizacion/` |
| 2. Agente de IA | Gemini 3.5 Flash Lite, 3 herramientas, salida JSON validada por codigo, escalamiento y bitacora | `agente/` |
| 3. Base de datos compartida | Supabase PostgreSQL: 9 tablas, disparadores, calendario de dias habiles, vistas de indicadores | `datos/`, `comun/` |
| 4. Servidor MCP | Node.js, SDK oficial, Zod, 7 herramientas (4 de consulta, 3 de escritura) | `mcp/` |
| 5. Indicadores y seguridad | Dashboard local con MCP de solo lectura; matriz de exposicion y prueba de inyeccion | `dashboard/`, `seguridad/` |

## 4. Instalacion y ejecucion

Resumen. El detalle de cada componente esta en [automatizacion/README.md](automatizacion/README.md),
[mcp/README.md](mcp/README.md) y [dashboard/README.md](dashboard/README.md).

**Requisitos:** Git, Node.js 22 o superior, Docker Desktop, un proyecto Supabase (plan Free), una clave
de Google Gemini, una cuenta Gmail con contrasena de aplicacion y Claude Desktop.

1. **Configuracion privada.** Copiar `.env.ejemplo` a `.env` y completar las variables. El `.env` esta
   excluido de Git. La clave de Gemini no va en el `.env`: se guarda como credencial en n8n.
2. **Base de datos.** En el SQL Editor de Supabase ejecutar, en orden: `01-esquema.sql`,
   `01b-activar-rls.sql`, `02-festivos-calendario.sql`, `03-datos-prueba.sql`, `04-indicadores.sql`,
   `06-correcciones-zona-horaria.sql`, `07-unicidad-respuestas.sql` y `08-dashboard-lector.sql`.
   `05-refrescar-fechas.sql` es solo para datos de prueba; ver la advertencia de la seccion 10.
3. **Dias habiles en JavaScript.** Desde la raiz: `node comun/probar-dias-habiles.js` (19 pruebas).
4. **n8n.**
   ```powershell
   docker compose --env-file .env -f .\automatizacion\compose.yaml up -d
   ```
   Abrir http://localhost:5679. Crear las credenciales Postgres (SSL Require, CA de
   `automatizacion/pki`), Google Gemini y SMTP. Importar `automatizacion/01-radicacion-pqrs.json` y
   `02-alerta-vencimiento.json`, asignar las credenciales y publicar ambos workflows.
5. **Formulario (Production URL local):** http://localhost:5679/form/fdcc8890-b786-4703-a350-83e3e459b116
   (solo accesible en el equipo donde corre n8n).
6. **Servidor MCP.**
   ```powershell
   Set-Location mcp
   npm ci
   npm run probar        # 20 pruebas de solo lectura
   npm run inspector     # MCP Inspector
   node verificar-entrega.mjs   # comprobacion de solo lectura de los criterios de aceptacion
   ```
7. **Claude Desktop.** Agregar el servidor en `claude_desktop_config.json` con rutas absolutas y reiniciar
   la aplicacion por completo:
   ```json
   {
     "mcpServers": {
       "pqrs-villa-esperanza": {
         "command": "C:\\Program Files\\nodejs\\node.exe",
         "args": ["D:\\RUTA\\pqrs-villa-esperanza\\mcp\\servidor.js"]
       }
     }
   }
   ```
8. **Dashboard.** Requiere haber ejecutado `08-dashboard-lector.sql` (paso 2) y activar el rol de solo lectura
   una vez, lo que guarda `DASHBOARD_DATABASE_URL` en el `.env` (detalle en [dashboard/README.md](dashboard/README.md)):
   ```powershell
   Set-Location mcp
   node activar-dashboard-lector.mjs
   Set-Location ..\dashboard
   npm ci
   npm test
   npm start             # http://127.0.0.1:8080
   ```

## 5. Bitacora de uso de IA

El uso de inteligencia artificial durante el desarrollo se registra en
[documentacion/bitacora-ia.md](documentacion/bitacora-ia.md): herramienta, fecha, actividad y revision humana.
Resumen:

| Herramienta | Periodo | Apoyo recibido | Validacion humana |
|---|---|---|---|
| ChatGPT | 3 al 7 de diciembre | Configuracion del entorno, diagnostico de incidencias (TLS, SMTP, zona horaria, configuracion del cliente MCP), generacion y revision de codigo del servidor MCP y del dashboard, evaluacion de modelos del agente | Ejecucion de cada comando y prueba en el equipo; los resultados observados prevalecen sobre los esperados |
| Claude | 6 al 8 de diciembre | Analisis de arquitectura y diagramas, pruebas del agente con Gemini, integracion en n8n, verificacion del disparador automatico y documentacion tecnica | Pruebas con datos ficticios, verificacion en Supabase y n8n, publicacion de flujos solo con autorizacion del integrante |

Google Gemini 3.5 Flash Lite es un componente del sistema (agente clasificador), no una herramienta de desarrollo.

El **servidor MCP** de la carpeta `mcp/` es un componente de la solucion academica (pieza 4). No debe confundirse
con el uso de MCP como herramienta auxiliar durante el desarrollo, que no forma parte del sistema entregado.

## 6. Decisiones de interpretacion

| Decision | Criterio |
|---|---|
| El conteo de dias habiles empieza el dia siguiente a la radicacion | Una PQRS radicada un viernes empieza a contar el lunes habil siguiente |
| `consulta` es el septimo tipo valido, con 30 dias habiles | El enunciado lo menciona como tipo de solicitud; ante la duda entre consulta e informacion se elige informacion |
| Los festivos se calculan con la Ley 51 de 1983 (ley Emiliani), no se copian de una lista | Reyes 2026 cae el 12 de enero; el calendario se genera para cualquier ano |
| La fecha limite la calcula PostgreSQL, no el agente | Un modelo no es determinista ni auditable |
| El anonimato se protege en dos capas: `Validar datos` y la restriccion `chk_anonimato` de la base | Aunque se elimine un nodo, la base rechaza la fila |
| Modelo final: Gemini 3.5 Flash Lite en lugar de Groq `openai/gpt-oss-120b` | Groq dio errores 429 recurrentes; Ollama local fue inconsistente. Ver `agente/prompt-sistema.md` |
| Indicadores: el dashboard institucional es el tablero de la pieza 5 y forma parte integral del sistema | El enunciado pide un reporte o tablero sencillo; el dashboard muestra los indicadores minimos desde PostgreSQL mediante un servidor MCP de solo lectura (`dashboard_lector`), y los reportes de Supabase quedan como verificacion complementaria |

Detalle del modelo de datos: [datos/modelo-de-datos.md](datos/modelo-de-datos.md).

## 7. Criterios de aceptacion y estado verificado (7 de diciembre de 2026)

| Criterio | Resultado | Evidencia |
|---|---|---|
| 1. Una PQRS radicada un viernes calcula la fecha limite en dias habiles, saltando festivos | Aprobado: 5 casos de la funcion SQL y 5 PQRS reales radicadas en viernes coinciden con el recalculo; 19/19 pruebas JavaScript | [documentacion/criterios-de-aceptacion.md](documentacion/criterios-de-aceptacion.md) |
| 2. "Hay un hueco enorme en la calle 5 frente al colegio" queda como queja asignada a Obras | Aprobado en prueba integral: PQRS-2026-0043, queja, Obras, fecha limite 30/12/2026 | [agente/pruebas-agente-gemini.md](agente/pruebas-agente-gemini.md) |
| 3. Una denuncia anonima no guarda nombre, documento ni correo | Aprobado: PQRS-2026-0044 con los cuatro campos en null; consulta de fuga de datos = 0 | idem |
| 4. Desde Claude Desktop se responde que PQRS de Salud vencen esta semana | Aprobado: PQRS-2026-0026 y PQRS-2026-0022 | [mcp/evidencias/consulta-salud-vencen-esta-semana.md](mcp/evidencias/consulta-salud-vencen-esta-semana.md) |

Estado de la base el 7 de diciembre (despues de las pruebas integrales): 40 PQRS, 5 anonimas, 13
respuestas, 78 eventos, 6 alertas, 40 registros de bitacora y 0 radicados duplicados.

Capturas de las verificaciones en Supabase, de las pruebas de dias habiles y de las consultas desde Claude Desktop, con su fecha, alcance y
limites: [galeria de evidencias](documentacion/evidencias/README.md).

Pruebas automaticas repetidas el 7 de diciembre: MCP 20/20, dashboard 43/43 (44/44 el 8 de diciembre,
tras agregar la prueba del indicador de cumplimiento), verificacion MCP del dashboard correcta y dias habiles 19/19.

Alertas programadas: ejecucion manual verificada el 4 de diciembre (6 PQRS, 4 correos) y disparador automatico observado el 7 de
diciembre a las 13:56 (ejecucion #33, modo trigger) con un cron temporal ya restaurado a lunes a viernes a las 7:00. La ejecucion de
las 7:00 de ese dia no ocurrio porque el equipo estaba apagado. Detalle en
[automatizacion/README.md](automatizacion/README.md#verificación-del-disparador-automático-del-flujo-de-alertas).

## 8. Evidencias y documentacion

| Documento | Contenido |
|---|---|
| [agente/prompt-sistema.md](agente/prompt-sistema.md) | System message, herramientas, esquema JSON, validacion, bitacora y seleccion del modelo |
| [agente/pruebas-agente-gemini.md](agente/pruebas-agente-gemini.md) | Pruebas del agente aislado y pruebas integrales con tiempos |
| [seguridad/matriz-exposicion.md](seguridad/matriz-exposicion.md) | Matriz de exposicion de las herramientas MCP |
| [seguridad/prueba-inyeccion.md](seguridad/prueba-inyeccion.md) | Prueba de inyeccion de instrucciones y sus tres capas |
| [seguridad/auditoria-credenciales.md](seguridad/auditoria-credenciales.md) | Auditoria de credenciales del repositorio |
| [documentacion/evidencias/README.md](documentacion/evidencias/README.md) | Galeria de evidencias: verificaciones en Supabase, pruebas de dias habiles, consultas MCP y control de alertas |
| [documentacion/criterios-de-aceptacion.md](documentacion/criterios-de-aceptacion.md) | Criterios de aceptacion, estado de la base, pruebas automaticas y correspondencia con la rubrica |
| [mcp/README.md](mcp/README.md) | Servidor MCP: herramientas, instalacion, pruebas, integracion con Claude Desktop y criterio de aceptacion 4 |
| [mcp/configuracion-claude-desktop.md](mcp/configuracion-claude-desktop.md) | Claude Desktop como cliente MCP: configuracion, Filesystem opcional, STDIO, permisos, verificacion y errores frecuentes |
| [automatizacion/README.md](automatizacion/README.md) | Flujos de n8n, pruebas de radicacion, alertas y verificacion del disparador automatico |
| [dashboard/README.md](dashboard/README.md) | Dashboard institucional: arquitectura, cliente MCP, rol `dashboard_lector` y pruebas |

## 9. Video de demostracion

[Ver video de demostracion del proyecto PQRS en YouTube](https://youtu.be/YzcYyNBUjaA)

## 10. Limitaciones

- Escenario academico con datos ficticios. No hay autenticacion institucional: el nombre del funcionario
  en las herramientas MCP de escritura se declara, no se verifica.
- El dashboard filtra por dependencia en la interfaz; no es una restriccion de autorizacion por
  dependencia. La conexion de n8n y del MCP administrativo usa el rol privilegiado `postgres`.
- La confianza del agente la declara el modelo; no es una medicion estadistica de precision.
- Un fallo total del modelo radica la solicitud con valores de respaldo (peticion / Gobierno), escalada y
  con confianza 0,5; un funcionario debe reasignarla con `asignar_dependencia`.
- El workflow de radicacion no inserta filas en la tabla `eventos` (solo bitacora); los eventos se
  registran en las operaciones MCP.
- La aceptacion SMTP (`250 OK`) no garantiza la recepcion; la recepcion de los correos de 0043/0044 se
  verifica en el buzon de prueba. El cron de alertas no excluye festivos.
- `datos/05-refrescar-fechas.sql` actualiza todas las PQRS y borra la tabla `alertas`: ejecutarlo
  alteraria las evidencias de las pruebas reales (0036 a 0044). No ejecutarlo sin revisar su alcance.
- Una prueba de inyeccion superada no demuestra resistencia universal.
