# Sistema de gestion de PQRS - Alcaldia de Villa Esperanza

Proyecto final del Seminario de Actualizacion 2026-2, Ingenieria de Sistemas.
Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza. Escenario academico con datos ficticios.

## 1. El caso

La Alcaldia de Villa Esperanza recibe unas 40 PQRS diarias (peticiones, quejas, reclamos, sugerencias,
denuncias, solicitudes de informacion y consultas) por correo, ventanilla y redes sociales. Se leen y
reparten a mano entre seis dependencias, y muchas se responden despues del plazo legal en dias habiles,
lo que genera tutelas y sanciones. Con los datos de prueba del proyecto, **solo el 53,8 % de las PQRS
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

![Arquitectura del sistema PQRS](documentacion/arquitectura-pqrs.png)

Fuente editable: [documentacion/diagramas/drawio/07-arquitectura-tecnologica.drawio](documentacion/diagramas/drawio/07-arquitectura-tecnologica.drawio).
Los diez diagramas del proyecto (AS-IS, cuello de botella, Verbo TO-BE, TO-BE, radicacion, alertas,
arquitectura, seguridad, indicadores y comparacion) estan en [documentacion/diagramas/](documentacion/diagramas/LEEME.md),
con el [informe tecnico](documentacion/informe-tecnico-pqrs.pdf) y la [presentacion navegable](documentacion/presentacion-diagramas.html).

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

Resumen. El detalle de cada paso esta en el anexo tecnico y en
[automatizacion/README.md](automatizacion/README.md) y [dashboard/README.md](dashboard/README.md).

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
8. **Dashboard.**
   ```powershell
   Set-Location dashboard
   npm ci
   npm test
   npm start             # http://127.0.0.1:8080
   ```

## 5. Bitacora de uso de IA

El enunciado permite usar IA si queda registrada y si el autor puede explicar cada linea del codigo. La
bitacora completa, con herramienta, tarea, resultado y revision humana, esta en
[documentacion/bitacora-ia.md](documentacion/bitacora-ia.md). Resumen:

| Herramienta | Uso | Revision humana |
|---|---|---|
| Materiales de la guia del docente | Base de los SQL, workflows y servidor MCP | Instalacion paso a paso, pruebas y correcciones documentadas en la guia acumulativa |
| ChatGPT | Guia acumulativa (v1 a v26), diagnostico de errores (TLS, SMTP, zona horaria, configuracion de Claude Desktop), dashboard | Cada comando se ejecuto y verifico en el equipo; los resultados reales reemplazaron a los esperados |
| Claude (Claude Desktop y claude.ai) | Analisis de arquitectura y diagramas, pruebas del agente con Gemini, integracion en n8n, documentacion final | Pruebas con datos ficticios, verificacion en Supabase y n8n, autorizacion explicita antes de publicar |
| Google Gemini 3.5 Flash Lite | Componente del sistema (agente clasificador), no herramienta de desarrollo | Salida validada por codigo en cada solicitud |

## 6. Decisiones de interpretacion

| Decision | Criterio |
|---|---|
| El conteo de dias habiles empieza el dia siguiente a la radicacion | Una PQRS radicada un viernes empieza a contar el lunes habil siguiente |
| `consulta` es el septimo tipo valido, con 30 dias habiles | El enunciado lo menciona como tipo de solicitud; ante la duda entre consulta e informacion se elige informacion |
| Los festivos se calculan con la Ley 51 de 1983 (ley Emiliani), no se copian de una lista | Reyes 2026 cae el 12 de enero; el calendario se genera para cualquier ano |
| La fecha limite la calcula PostgreSQL, no el agente | Un modelo no es determinista ni auditable |
| El anonimato se protege en dos capas: `Validar datos` y la restriccion `chk_anonimato` de la base | Aunque se elimine un nodo, la base rechaza la fila |
| Modelo final: Gemini 3.5 Flash Lite en lugar de Groq `openai/gpt-oss-120b` | Groq dio errores 429 recurrentes; Ollama local fue inconsistente. Ver `agente/prompt-sistema.md` |
| Indicadores: tablero propio (dashboard) ademas del reporte de Supabase | El enunciado pide un reporte o tablero sencillo; el dashboard es una ampliacion |

Detalle del modelo de datos: [datos/modelo-de-datos.md](datos/modelo-de-datos.md).

## 7. Criterios de aceptacion y estado verificado (7 de diciembre de 2026)

| Criterio | Resultado | Evidencia |
|---|---|---|
| 1. Una PQRS radicada un viernes calcula la fecha limite en dias habiles, saltando festivos | Aprobado: 5 casos de la funcion SQL y 5 PQRS reales radicadas en viernes coinciden con el recalculo; 19/19 pruebas JavaScript | [documentacion/verificacion-final.md](documentacion/verificacion-final.md) |
| 2. "Hay un hueco enorme en la calle 5 frente al colegio" queda como queja asignada a Obras | Aprobado en prueba integral: PQRS-2026-0043, queja, Obras, fecha limite 30/12/2026 | [agente/pruebas-agente-gemini.md](agente/pruebas-agente-gemini.md) |
| 3. Una denuncia anonima no guarda nombre, documento ni correo | Aprobado: PQRS-2026-0044 con los cuatro campos en null; consulta de fuga de datos = 0 | idem |
| 4. Desde Claude Desktop se responde que PQRS de Salud vencen esta semana | Aprobado: PQRS-2026-0026 y PQRS-2026-0022 | [mcp/evidencias/consulta-salud-vencen-esta-semana.md](mcp/evidencias/consulta-salud-vencen-esta-semana.md) |

Estado de la base el 7 de diciembre (despues de las pruebas integrales): 40 PQRS, 5 anonimas, 13
respuestas, 78 eventos, 6 alertas, 40 registros de bitacora y 0 radicados duplicados.

Pruebas automaticas repetidas el 7 de diciembre: MCP 20/20, dashboard 43/43, verificacion MCP del
dashboard correcta y dias habiles 19/19.

## 8. Evidencias y documentacion

| Documento | Contenido |
|---|---|
| [agente/prompt-sistema.md](agente/prompt-sistema.md) | System message, herramientas, esquema JSON, validacion, bitacora y seleccion del modelo |
| [agente/pruebas-agente-gemini.md](agente/pruebas-agente-gemini.md) | Pruebas del agente aislado y pruebas integrales con tiempos |
| [seguridad/matriz-exposicion.md](seguridad/matriz-exposicion.md) | Matriz de exposicion de las herramientas MCP |
| [seguridad/prueba-inyeccion.md](seguridad/prueba-inyeccion.md) | Prueba de inyeccion de instrucciones y sus tres capas |
| [seguridad/auditoria-credenciales.md](seguridad/auditoria-credenciales.md) | Auditoria de credenciales del repositorio |
| [documentacion/verificacion-final.md](documentacion/verificacion-final.md) | Verificacion de solo lectura del 7 de diciembre |
| [documentacion/guia-continuacion-v27.md](documentacion/guia-continuacion-v27.md) | Continuacion de la guia acumulativa V26 (pasos 44 a 51) |
| [documentacion/guion-video-y-sustentacion.md](documentacion/guion-video-y-sustentacion.md) | Guion del video y de la sustentacion, preguntas probables |

## 9. Video de demostracion

Enlace: **pendiente de agregar** (video de 3 minutos, YouTube no listado o Drive con enlace publico).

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
- La aceptacion SMTP (`250 OK`) no garantiza la recepcion; la recepcion de los correos de 0043/0044 la
  confirma el usuario en su buzon. El cron de alertas no excluye festivos.
- `datos/05-refrescar-fechas.sql` actualiza todas las PQRS y borra la tabla `alertas`: ejecutarlo
  alteraria las evidencias de las pruebas reales (0036 a 0044). No ejecutarlo sin revisar su alcance.
- Una prueba de inyeccion superada no demuestra resistencia universal.

---

# Anexo tecnico

### A6. Configuracion inicial

#### Requisitos

- Node.js y npm.
- Git.
- Docker Desktop o Docker Engine con Compose.
- Proyecto de Supabase.
- Clave API de Google Gemini, registrada como credencial dentro de n8n (no en el .env).
- Credencial SMTP para las notificaciones.
- Claude Desktop para la demostracion mediante lenguaje natural.

El entorno utilizado durante las pruebas del servidor MCP fue
Node.js 26.13.1 y npm 11.20.0.

#### Variables de entorno

Copiar el archivo .env.ejemplo a .env y completar las
variables requeridas con credenciales propias.

En PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.ejemplo .env }
```

Este comando se debe utilizar solamente en una instalacion nueva
donde todavia no exista un archivo .env.

DATABASE_URL debe contener una cadena de conexion PostgreSQL
valida, con la contrasena correctamente codificada para URL.

El archivo .env es privado y no debe publicarse en GitHub.

### A7. Base de datos

El proyecto utiliza tablas, restricciones, funciones,
disparadores y vistas PostgreSQL.

Los archivos SQL se encuentran en la carpeta datos/.

Se implementaron correcciones de zona horaria y restricciones
de acceso, ademas de una migracion que protege contra respuestas
duplicadas.

| Migracion | Proposito |
|---|---|
| 06-correcciones-zona-horaria.sql | Correcciones temporales y de seguridad |
| 07-unicidad-respuestas.sql | Restriccion UNIQUE sobre respuestas.radicado |

No ejecutar nuevamente los scripts de carga de datos sobre
una base existente sin evaluar sus efectos y realizar un respaldo.

### A8. Automatizacion mediante n8n

Se implementaron dos workflows:

#### Workflow 1 - Radicacion de PQRS

- Recepcion mediante formulario.
- Normalizacion y validacion de datos.
- Clasificacion mediante Google Gemini 3.5 Flash Lite con tres herramientas.
- Validacion de la salida del agente.
- Registro de la solicitud y bitacora.
- Notificacion a la dependencia.
- Acuse de recibo cuando corresponde.

#### Workflow 2 - Alertas de vencimiento

- Ejecucion programada de lunes a viernes a las 7:00 a. m.
- Identificacion de PQRS proximas a vencer.
- Agrupacion por dependencia.
- Envio de notificaciones.
- Registro de alertas aceptadas por SMTP.
- Prevencion de duplicados en ejecuciones secuenciales.

Zona horaria configurada: America/Bogota.

Documentacion detallada:

[Configuracion y pruebas de automatizacion](automatizacion/README.md)

### A9. Servidor MCP

El servidor MCP permite consultar y gestionar solicitudes
mediante siete herramientas.

#### Herramientas de lectura

| Herramienta | Funcion |
|---|---|
| consultar_pqrs | Consultar una solicitud por radicado |
| listar_por_vencer | Consultar solicitudes proximas a vencer |
| listar_vencidas | Consultar solicitudes vencidas |
| estadisticas_pqrs | Obtener indicadores de gestion |

#### Herramientas de escritura

| Herramienta | Funcion |
|---|---|
| asignar_dependencia | Reasignar una solicitud |
| registrar_respuesta | Registrar una respuesta de fondo |
| radicar_pqrs | Crear una nueva solicitud |

### A10. Instalacion del servidor MCP

Desde la raiz del repositorio:

```powershell
Set-Location mcp
npm ci
```

El archivo package-lock.json permite reproducir las versiones
de las dependencias instaladas.

Versiones verificadas:

| Dependencia | Version |
|---|---|
| @modelcontextprotocol/sdk | 1.32.2 |
| dotenv | 17.4.2 |
| pg | 8.23.1 |
| zod | 4.6.7 |

El servidor utiliza DATABASE_URL desde el archivo .env de
la raiz del proyecto y el certificado CA ubicado en:

automatizacion/pki/prod-ca-2021.crt

La conexion PostgreSQL utiliza TLS con verificacion
obligatoria del certificado.

### A11. Pruebas automaticas MCP

Desde la carpeta mcp:

```powershell
npm run probar
```

La suite contiene 20 comprobaciones de lectura,
validacion de parametros e integridad.

Para las pruebas controladas de escritura:

```powershell
node probar-escritura.js
```

La segunda suite contiene 11 comprobaciones de escritura,
restricciones y comportamiento transaccional.

ADVERTENCIA: las pruebas de escritura realizan operaciones
temporales y posteriormente ejecutan ROLLBACK.

Los valores consumidos de las secuencias PostgreSQL pueden
avanzar aunque los registros sean revertidos.

Se recomienda ejecutar estas pruebas en una base academica
o de pruebas, no en una base de produccion real.

### A12. MCP Inspector

Desde la carpeta mcp:

```powershell
npm run inspector
```

Configurar el transporte STDIO y conectar el servidor.

Se verificaron las siete herramientas y se realizaron seis
consultas manuales satisfactorias.

No publicar el token de autenticacion del Inspector.

### A13. Integracion con Claude Desktop

Utilizar como referencia la plantilla:

[mcp/claude_desktop_config.json](mcp/claude_desktop_config.json)

Sustituir la ruta de ejemplo por la ruta absoluta de
servidor.js correspondiente al equipo.

En Windows puede ser necesario especificar tambien la
ruta absoluta del ejecutable node.exe.

Ubicaciones de configuracion identificadas en Windows:

- %APPDATA%\Claude\claude_desktop_config.json
- %LOCALAPPDATA%\Claude-Data\<identificador-de-paquete>\claude_desktop_config.json

La ubicacion efectiva depende de la instalacion.

Realizar un respaldo de la configuracion existente,
conservar los servidores previamente registrados y
reiniciar completamente Claude Desktop.

No publicar la configuracion personal de la aplicacion.

### A14. Resultados de las pruebas

Resultados obtenidos el 5 de diciembre de 2026.

| Categoria | Superadas | Fallas inesperadas |
|---|---:|---:|
| Lectura y validacion automatica | 20 | 0 |
| Escritura controlada | 11 | 0 |
| MCP Inspector | 6 | 0 |
| Claude Desktop | 4 | 0 |
| Total | 41 | 0 |

Las comprobaciones incluyen escenarios de rechazo esperado.

Las pruebas transaccionales confirmaron que los registros
ficticios no permanecieron almacenados despues de ROLLBACK.

Las pruebas no constituyen una evaluacion exhaustiva de
seguridad, carga o concurrencia.

### A15. Criterio de aceptacion numero 4

Se verificaron los siguientes escenarios mediante Claude Desktop:

#### Consulta en lenguaje natural

Pregunta sobre las PQRS de Salud proximas a vencer.

Solicitudes proximas a vencer identificadas durante la consulta:

- PQRS-2026-0026.
- PQRS-2026-0022.

Los resultados dependen de la fecha de consulta.

#### Modificacion en lenguaje natural

Se reasigno la PQRS-2026-0035 de Obras a Movilidad.

La operacion quedo almacenada en PostgreSQL y genero
el evento de trazabilidad numero 82.

La fecha limite y el estado permanecieron intactos.

Se utilizo este radicado en lugar del propuesto
originalmente, porque PQRS-2026-0005 ya pertenecia a Movilidad.

#### Rechazo de operaciones no permitidas

Se intento registrar una segunda respuesta para
PQRS-2026-0001, que ya se encontraba respondida.

La herramienta MCP rechazo la operacion y las consultas
posteriores confirmaron que los registros originales
permanecieron intactos.

Resultado del criterio: tres escenarios verificados.

### A16. Integridad de los datos

Estado verificado el 5 de diciembre, despues de las pruebas de Claude Desktop (historico; el estado del 7 de diciembre esta en la seccion 7):

| Indicador | Total |
|---|---:|
| PQRS | 37 |
| Respuestas | 13 |
| Eventos | 78 |
| Alertas | 6 |
| Bitacoras del agente | 37 |
| Radicados con respuestas duplicadas | 0 |

La reasignacion persistente del escenario academico
incremento el total de eventos de 77 a 78.

### A17. Seguridad y privacidad

Medidas implementadas:

- Exclusiones de Git para archivos privados.
- Validacion de parametros mediante Zod.
- Conexion PostgreSQL cifrada con certificado verificado.
- Transacciones y bloqueo de filas para operaciones criticas.
- Restriccion UNIQUE contra respuestas duplicadas.
- Omision de campos identificativos en las consultas MCP.
- Proteccion de los cuatro campos personales de las
  solicitudes anonimas.
- RLS habilitado en las tablas del proyecto.
- Restricciones de acceso a vistas y funciones auditadas.
- Control de errores y validacion de reglas de negocio.

La auditoria npm reporto cero vulnerabilidades conocidas
en las dependencias instaladas al momento de la comprobacion.

La auditoria de ocho archivos nuevos no encontro
coincidencias con los diez valores privados evaluados.

Estos resultados no garantizan la ausencia absoluta
de vulnerabilidades o secretos fuera del alcance revisado.

### A18. Incidencias solucionadas

| Incidencia | Causa | Solucion |
|---|---|---|
| MCP-001 | Error PostgreSQL 28P01 | Correccion de DATABASE_URL sin restablecer la contrasena |
| MCP-002 | Claude no reconocia el servidor | Configuracion en la ubicacion efectiva de Claude-Data |

Ambas soluciones fueron verificadas mediante pruebas reales.

### A19. Limitaciones del prototipo

- Proyecto desarrollado para un escenario academico.
- El nombre del funcionario registrado como actor no
  constituye una autenticacion real de identidad.
- Las herramientas de escritura requieren controles
  adicionales de autorizacion para un despliegue real.
- La conexion administrativa debe sustituirse por roles
  de privilegio minimo antes de utilizar datos reales.
- El texto libre podria contener informacion personal.
- La aceptacion de un correo por SMTP no garantiza
  su entrega definitiva al destinatario.
- No se ha realizado una auditoria integral de
  concurrencia, rendimiento ni seguridad.

### A21. Dashboard web institucional integrado mediante MCP

Como ampliacion del sistema de gestion de PQRS, se implemento
un dashboard web institucional que permite visualizar los
indicadores administrativos almacenados en Supabase.

El dashboard obtiene informacion real de PostgreSQL mediante
Model Context Protocol (MCP), sin utilizar datos simulados
durante su funcionamiento normal.

#### A21.1. Arquitectura

```text
Navegador web (HTML, CSS, JavaScript, Chart.js)
                 |
              HTTP / JSON
                 |
Backend Node.js - API REST y cliente MCP
                 |
            STDIO / JSON-RPC
                 |
Servidor MCP especializado de solo lectura
                 |
            PostgreSQL / TLS
                 |
Supabase - rol dashboard_lector
                 |
Funcion fn_dashboard_pqrs()
                 |
Vistas de indicadores
```

El dashboard no requiere Claude Desktop para funcionar.
El cliente MCP esta integrado directamente en el backend web.

El servidor MCP administrativo original conserva sus siete
herramientas y su configuracion independiente.

#### A21.2. Componentes incorporados

- dashboard/: interfaz web, backend, cliente MCP y pruebas.
- mcp/conexion.js: configuracion de conexiones.
- mcp/servidor-dashboard.js: servidor MCP especializado.
- mcp/herramienta-dashboard.js: herramienta de indicadores.
- mcp/probar-dashboard.js: pruebas del perfil de solo lectura.
- datos/08-dashboard-lector.sql: migracion de seguridad.

#### A21.3. Indicadores disponibles

- Total de solicitudes registradas.
- Solicitudes respondidas y abiertas.
- Solicitudes vencidas y proximas a vencer.
- Porcentaje de cumplimiento de plazos.
- Tiempo promedio de respuesta en dias habiles.
- Solicitudes anonimas y escaladas.
- Distribucion de solicitudes por tipo.
- Distribucion y cumplimiento por dependencia.
- Detalle de solicitudes vencidas.
- Estado de la integracion MCP.

#### A21.4. Funcionalidades de la interfaz

- Tarjetas de indicadores administrativos.
- Graficos interactivos mediante Chart.js.
- Filtros por dependencia y radicado.
- Ordenamiento de solicitudes vencidas.
- Actualizacion manual y automatica.
- Exportacion CSV.
- Opcion de impresion de reportes.
- Tema claro y oscuro.
- Diagnostico de la conexion MCP.

#### A21.5. Seguridad del dashboard

El servidor MCP especializado expone exclusivamente
la herramienta obtener_dashboard_pqrs.

La conexion utiliza una credencial PostgreSQL independiente,
correspondiente al rol dashboard_lector.

Las pruebas realizadas comprobaron:

- Conexion TLS cifrada y certificado verificado.
- Ausencia de herramientas MCP de escritura.
- Denegacion de lectura directa de las tablas y vistas PQRS.
- Transacciones de solo lectura.
- Acceso controlado mediante fn_dashboard_pqrs().
- Validacion de las estructuras devueltas por MCP.
- Exclusión de campos personales no autorizados.
- Validacion de Host y Origin.
- Restriccion de los metodos HTTP.
- Proteccion contra recorrido de directorios.
- Politica de seguridad de contenido (CSP).
- Limitacion de solicitudes.
- Proteccion contra inyeccion de formulas en CSV.

El servidor web escucha exclusivamente en 127.0.0.1.

La credencial DASHBOARD_DATABASE_URL debe almacenarse
unicamente en el archivo .env privado.

#### A21.6. Instalacion y ejecucion

La migracion datos/08-dashboard-lector.sql debe aplicarse
en una instalacion nueva, despues de las migraciones anteriores.

La activacion del acceso del rol dashboard_lector y la
configuracion de su contrasena se realizan por separado.
No se deben almacenar contrasenas en las migraciones SQL.

En una base donde la migracion ya fue aplicada correctamente,
no debe ejecutarse nuevamente sin revisar su estado.

Desde PowerShell 7:

```powershell
Set-Location "D:\pqrs-villa-esperanza\mcp"
npm ci

Set-Location "D:\pqrs-villa-esperanza\dashboard"
npm ci
npm start
```

Abrir directamente en el navegador:

```text
http://127.0.0.1:8080
```

Para detener el servidor web, utilizar Ctrl+C en la terminal.

Consultar dashboard/README.md para conocer los requisitos
y detalles adicionales de la implementacion.

#### A21.7. Pruebas verificadas

Resultados registrados el 6 de diciembre de 2026:

| Grupo de pruebas | Superadas | Fallidas |
| --- | ---: | ---: |
| MCP especializado, incluyendo PostgreSQL | 30 | 0 |
| Backend, cliente MCP, interfaz y seguridad | 43 | 0 |
| Integracion real de extremo a extremo | 7 | 0 |
| Total | 80 | 0 |

Adicionalmente, se verifico de manera independiente el cliente
MCP y se realizaron comprobaciones manuales en el navegador.

#### A21.8. Resultados observados

Datos obtenidos el 6 de diciembre de 2026:

| Indicador | Resultado |
| --- | ---: |
| Total de PQRS | 37 |
| Respondidas | 13 |
| Abiertas | 24 |
| Vencidas | 8 |
| Proximas a vencer | 5 |
| Respondidas dentro del plazo | 7 |
| Respondidas fuera del plazo | 6 |
| Cumplimiento | 53,8 % |
| Promedio de respuesta | 14,1 dias habiles |
| Anonimas | 4 |
| Escaladas | 9 |

Estos valores corresponden a una observacion del sistema,
no a constantes programadas en el dashboard.

#### A21.9. Incidencias y soluciones

- La primera version de la migracion 08 produjo el error
  PostgreSQL 42809 durante la comprobacion de secuencias.
  Se corrigio la migracion y se verifico su aplicacion.

- La prueba SET ROLE desde el editor SQL produjo el error
  42501. La validacion se completo mediante una conexion
  PostgreSQL independiente con el rol dashboard_lector.

- El acceso inicial desde un enlace externo produjo HTTP 403.
  El acceso directo mediante 127.0.0.1:8080 fue satisfactorio.
  No se determino la condicion exacta del rechazo y no se
  desactivaron las protecciones de seguridad.

#### A21.10. Limitaciones

El dashboard es un prototipo academico de ejecucion local.

No constituye un portal publico de produccion ni incluye
un sistema completo de autenticacion institucional.

Las pruebas de seguridad realizadas no sustituyen una
auditoria integral de ciberseguridad.

La informacion presentada se obtiene mediante consultas
reales, con almacenamiento temporal en cache y mecanismos
de actualizacion. No representa una transmision continua
de eventos mediante WebSockets.
