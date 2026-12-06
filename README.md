# Sistema de gestion de PQRS - Alcaldia de Villa Esperanza

Proyecto final del Seminario de Actualizacion 2026-2.

## 1. Descripcion del proyecto

Sistema orientado a la recepcion, clasificacion, radicacion,
seguimiento y gestion de peticiones, quejas, reclamos,
sugerencias y otras solicitudes ciudadanas.

El proyecto integra automatizacion de procesos, inteligencia
artificial, una base de datos relacional y herramientas MCP
para consultar y gestionar solicitudes mediante lenguaje natural.

La Alcaldia de Villa Esperanza corresponde a un escenario
academico con datos de prueba.

## 2. Objetivos

- Automatizar la recepcion y clasificacion de PQRS.
- Calcular los plazos de respuesta en dias habiles.
- Notificar a las dependencias responsables.
- Identificar solicitudes proximas a vencer.
- Consultar y gestionar solicitudes mediante herramientas MCP.
- Proteger la integridad de los registros y minimizar la
  exposicion de datos personales.
- Presentar indicadores para apoyar la gestion administrativa.

## 3. Tecnologias utilizadas

| Tecnologia | Funcion |
|---|---|
| Supabase PostgreSQL | Almacenamiento y gestion de datos |
| n8n | Automatizacion de procesos |
| Docker | Ejecucion aislada de n8n |
| Groq Cloud | Clasificacion de solicitudes mediante IA |
| openai/gpt-oss-120b | Modelo utilizado por el agente |
| Node.js | Ejecucion del servidor MCP |
| JavaScript | Implementacion de la logica |
| Zod | Validacion de parametros |
| Model Context Protocol | Integracion de herramientas |
| MCP Inspector | Pruebas manuales del protocolo |
| Claude Desktop | Interaccion mediante lenguaje natural |
| SMTP | Notificaciones por correo electronico |
| Git y GitHub | Control de versiones |

## 4. Arquitectura del sistema

```mermaid
flowchart TD
    A[Ciudadano] --> B[Formulario n8n]
    B --> C[Validacion de datos]
    C --> D[Agente IA Groq Cloud]
    D --> E[Validacion de salida]
    E --> F[(Supabase PostgreSQL)]
    E --> G[Notificaciones SMTP]
    H[Workflow de alertas] --> F
    H --> G
    I[Claude Desktop] --> J[Servidor MCP]
    K[MCP Inspector] --> J
    J --> F
```

## 5. Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| agente/ | Componentes relacionados con el agente de IA |
| automatizacion/ | Workflows n8n y configuracion Docker |
| comun/ | Logica compartida y pruebas |
| datos/ | Esquema, datos de prueba y migraciones SQL |
| mcp/ | Servidor MCP y pruebas |
| seguridad/ | Componentes de seguridad del proyecto |

## 6. Configuracion inicial

### Requisitos

- Node.js y npm.
- Git.
- Docker Desktop o Docker Engine con Compose.
- Proyecto de Supabase.
- Cuenta y clave API de Groq Cloud.
- Credencial SMTP para las notificaciones.
- Claude Desktop para la demostracion mediante lenguaje natural.

El entorno utilizado durante las pruebas del servidor MCP fue
Node.js 26.13.1 y npm 11.20.0.

### Variables de entorno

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

## 7. Base de datos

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

## 8. Automatizacion mediante n8n

Se implementaron dos workflows:

### Workflow 1 - Radicacion de PQRS

- Recepcion mediante formulario.
- Normalizacion y validacion de datos.
- Clasificacion mediante Groq Cloud.
- Validacion de la salida del agente.
- Registro de la solicitud y bitacora.
- Notificacion a la dependencia.
- Acuse de recibo cuando corresponde.

### Workflow 2 - Alertas de vencimiento

- Ejecucion programada de lunes a viernes a las 7:00 a. m.
- Identificacion de PQRS proximas a vencer.
- Agrupacion por dependencia.
- Envio de notificaciones.
- Registro de alertas aceptadas por SMTP.
- Prevencion de duplicados en ejecuciones secuenciales.

Zona horaria configurada: America/Bogota.

Documentacion detallada:

[Configuracion y pruebas de automatizacion](automatizacion/README.md)

## 9. Servidor MCP

El servidor MCP permite consultar y gestionar solicitudes
mediante siete herramientas.

### Herramientas de lectura

| Herramienta | Funcion |
|---|---|
| consultar_pqrs | Consultar una solicitud por radicado |
| listar_por_vencer | Consultar solicitudes proximas a vencer |
| listar_vencidas | Consultar solicitudes vencidas |
| estadisticas_pqrs | Obtener indicadores de gestion |

### Herramientas de escritura

| Herramienta | Funcion |
|---|---|
| asignar_dependencia | Reasignar una solicitud |
| registrar_respuesta | Registrar una respuesta de fondo |
| radicar_pqrs | Crear una nueva solicitud |

## 10. Instalacion del servidor MCP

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

## 11. Pruebas automaticas MCP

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

## 12. MCP Inspector

Desde la carpeta mcp:

```powershell
npm run inspector
```

Configurar el transporte STDIO y conectar el servidor.

Se verificaron las siete herramientas y se realizaron seis
consultas manuales satisfactorias.

No publicar el token de autenticacion del Inspector.

## 13. Integracion con Claude Desktop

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

## 14. Resultados de las pruebas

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

## 15. Criterio de aceptacion numero 4

Se verificaron los siguientes escenarios mediante Claude Desktop:

### Consulta en lenguaje natural

Pregunta sobre las PQRS de Salud proximas a vencer.

Solicitudes proximas a vencer identificadas durante la consulta:

- PQRS-2026-0026.
- PQRS-2026-0022.

Los resultados dependen de la fecha de consulta.

### Modificacion en lenguaje natural

Se reasigno la PQRS-2026-0035 de Obras a Movilidad.

La operacion quedo almacenada en PostgreSQL y genero
el evento de trazabilidad numero 82.

La fecha limite y el estado permanecieron intactos.

Se utilizo este radicado en lugar del propuesto
originalmente, porque PQRS-2026-0005 ya pertenecia a Movilidad.

### Rechazo de operaciones no permitidas

Se intento registrar una segunda respuesta para
PQRS-2026-0001, que ya se encontraba respondida.

La herramienta MCP rechazo la operacion y las consultas
posteriores confirmaron que los registros originales
permanecieron intactos.

Resultado del criterio: tres escenarios verificados.

## 16. Integridad de los datos

Estado verificado despues de las pruebas de Claude Desktop:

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

## 17. Seguridad y privacidad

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

## 18. Incidencias solucionadas

| Incidencia | Causa | Solucion |
|---|---|---|
| MCP-001 | Error PostgreSQL 28P01 | Correccion de DATABASE_URL sin restablecer la contrasena |
| MCP-002 | Claude no reconocia el servidor | Configuracion en la ubicacion efectiva de Claude-Data |

Ambas soluciones fueron verificadas mediante pruebas reales.

## 19. Limitaciones del prototipo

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

## 20. Estado del proyecto

Componentes implementados y verificados:

- Base de datos PostgreSQL.
- Automatizacion mediante n8n.
- Agente de clasificacion con Groq Cloud.
- Servidor MCP con siete herramientas.
- Pruebas automaticas y manuales.
- Integracion con Claude Desktop.
- Criterio de aceptacion numero 4.

Etapas pendientes:

- Presentacion del tablero de indicadores.
- Consolidacion de las evidencias y documentacion final.
- Pruebas finales y preparacion de la sustentacion.

---

## 21. Dashboard web institucional integrado mediante MCP

Como ampliacion del sistema de gestion de PQRS, se implemento
un dashboard web institucional que permite visualizar los
indicadores administrativos almacenados en Supabase.

El dashboard obtiene informacion real de PostgreSQL mediante
Model Context Protocol (MCP), sin utilizar datos simulados
durante su funcionamiento normal.

### 21.1. Arquitectura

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

### 21.2. Componentes incorporados

- dashboard/: interfaz web, backend, cliente MCP y pruebas.
- mcp/conexion.js: configuracion de conexiones.
- mcp/servidor-dashboard.js: servidor MCP especializado.
- mcp/herramienta-dashboard.js: herramienta de indicadores.
- mcp/probar-dashboard.js: pruebas del perfil de solo lectura.
- datos/08-dashboard-lector.sql: migracion de seguridad.

### 21.3. Indicadores disponibles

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

### 21.4. Funcionalidades de la interfaz

- Tarjetas de indicadores administrativos.
- Graficos interactivos mediante Chart.js.
- Filtros por dependencia y radicado.
- Ordenamiento de solicitudes vencidas.
- Actualizacion manual y automatica.
- Exportacion CSV.
- Opcion de impresion de reportes.
- Tema claro y oscuro.
- Diagnostico de la conexion MCP.

### 21.5. Seguridad del dashboard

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

### 21.6. Instalacion y ejecucion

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

### 21.7. Pruebas verificadas

Resultados registrados el 6 de diciembre de 2026:

| Grupo de pruebas | Superadas | Fallidas |
| --- | ---: | ---: |
| MCP especializado, incluyendo PostgreSQL | 30 | 0 |
| Backend, cliente MCP, interfaz y seguridad | 43 | 0 |
| Integracion real de extremo a extremo | 7 | 0 |
| Total | 80 | 0 |

Adicionalmente, se verifico de manera independiente el cliente
MCP y se realizaron comprobaciones manuales en el navegador.

### 21.8. Resultados observados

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

### 21.9. Incidencias y soluciones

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

### 21.10. Limitaciones

El dashboard es un prototipo academico de ejecucion local.

No constituye un portal publico de produccion ni incluye
un sistema completo de autenticacion institucional.

Las pruebas de seguridad realizadas no sustituyen una
auditoria integral de ciberseguridad.

La informacion presentada se obtiene mediante consultas
reales, con almacenamiento temporal en cache y mecanismos
de actualizacion. No representa una transmision continua
de eventos mediante WebSockets.

