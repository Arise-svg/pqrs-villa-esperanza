# Servidor MCP de gestión de PQRS

Servidor MCP en Node.js (SDK oficial, transporte STDIO) que permite consultar y gestionar las PQRS de la base de datos en
lenguaje natural desde un cliente MCP como Claude Desktop. Es la pieza 4 del proyecto. El dashboard institucional usa un segundo
servidor, especializado y de solo lectura, descrito en [dashboard/README.md](../dashboard/README.md).

## 1. Herramientas

| Herramienta | Tipo | Función |
|---|---|---|
| `consultar_pqrs` | Lectura | Consulta una solicitud por radicado |
| `listar_por_vencer` | Lectura | Lista las solicitudes próximas a vencer, con filtro de dependencia y días |
| `listar_vencidas` | Lectura | Lista las solicitudes vencidas |
| `estadisticas_pqrs` | Lectura | Devuelve indicadores de gestión |
| `asignar_dependencia` | Escritura | Reasigna una solicitud a otra dependencia |
| `registrar_respuesta` | Escritura | Registra la respuesta de fondo y cierra la solicitud |
| `radicar_pqrs` | Escritura | Crea una nueva solicitud |

Las herramientas validan sus parámetros con Zod, omiten los campos identificativos del ciudadano y ejecutan las escrituras en
transacciones con bloqueo de fila. Una restricción `UNIQUE` impide registrar una segunda respuesta. La exposición de datos y operaciones se
detalla en la [matriz de exposición](../seguridad/matriz-exposicion.md).

## 2. Instalación

Requisitos: Node.js 22 o superior y un archivo `.env` en la raíz del repositorio con `DATABASE_URL` (véase `.env.ejemplo` y la
sección 4 del [README principal](../README.md)).

```powershell
Set-Location mcp
npm ci
```

`package-lock.json` fija las versiones verificadas: `@modelcontextprotocol/sdk` 1.32.2, `dotenv` 17.4.2, `pg` 8.23.1 y `zod` 4.6.7.
La conexión PostgreSQL usa TLS con verificación obligatoria del certificado de `automatizacion/pki/prod-ca-2021.crt`.

## 3. Pruebas

```powershell
npm run probar               # 20 comprobaciones de lectura, validación de parámetros e integridad
node probar-escritura.js     # 11 comprobaciones de escritura, restricciones y comportamiento transaccional
node verificar-entrega.mjs   # comprobación de solo lectura de los criterios de aceptación
```

Las pruebas de escritura realizan operaciones temporales y finalizan con `ROLLBACK`. Las secuencias de PostgreSQL pueden avanzar
aunque los registros se reviertan, por lo que conviene ejecutarlas en una base académica o de pruebas.

### MCP Inspector

```powershell
npm run inspector
```

Se configura el transporte STDIO y se conecta el servidor. Se verificaron las siete herramientas y se realizaron seis consultas
manuales satisfactorias. El token de autenticación del Inspector no debe publicarse.

### Resultados (5 de diciembre de 2026)

| Categoría | Superadas | Fallas inesperadas |
|---|---:|---:|
| Lectura y validación automática | 20 | 0 |
| Escritura controlada | 11 | 0 |
| MCP Inspector | 6 | 0 |
| Claude Desktop | 4 | 0 |
| Total | 41 | 0 |

Capturas históricas de dos consultas desde Claude Desktop, del 5 de diciembre de 2026: [consulta de una PQRS con `consultar_pqrs`](evidencias/05-consulta-mcp.webp) y [consulta de PQRS de Salud con `listar_por_vencer`](evidencias/06-consulta-salud-mcp.webp). Su contexto y alcance están en la [galería de evidencias](../documentacion/evidencias/README.md).

Las comprobaciones incluyen escenarios de rechazo esperado. Las pruebas transaccionales confirmaron que los registros ficticios no
permanecieron almacenados tras el `ROLLBACK`. No constituyen una evaluación exhaustiva de seguridad, carga o concurrencia.

## 4. Conexión con Claude Desktop

La plantilla [claude_desktop_config.json](claude_desktop_config.json) contiene una ruta de ejemplo que debe sustituirse por la ruta
absoluta de `servidor.js` en el equipo. En Windows puede ser necesario indicar también la ruta absoluta de `node.exe`. El archivo
efectivo puede estar en `%APPDATA%\Claude\claude_desktop_config.json` o en
`%LOCALAPPDATA%\Claude-Data\<identificador-de-paquete>\claude_desktop_config.json`, según la instalación. Se recomienda respaldar la
configuración existente, conservar los servidores ya registrados y reiniciar por completo la aplicación. El servidor lee sus
credenciales del `.env`; la configuración de la aplicación no debe contener secretos. La configuración completa del cliente, incluido el
servidor Filesystem opcional de desarrollo, está en [configuracion-claude-desktop.md](configuracion-claude-desktop.md).

## 5. Criterio de aceptación 4 (Claude Desktop)

| Escenario | Resultado |
|---|---|
| Consulta en lenguaje natural de las PQRS de Salud próximas a vencer | PQRS-2026-0026 y PQRS-2026-0022 (el resultado depende de la fecha de consulta). Evidencia (ejecución del 7 de diciembre; captura de la ejecución del 5 de diciembre en [evidencias/06-consulta-salud-mcp.webp](evidencias/06-consulta-salud-mcp.webp)): [consulta-salud-vencen-esta-semana.md](evidencias/consulta-salud-vencen-esta-semana.md) |
| Modificación en lenguaje natural | Reasignación de PQRS-2026-0035 de Obras a Movilidad, almacenada en PostgreSQL con el evento de trazabilidad n.º 82; fecha límite y estado sin cambios. Se utilizó este radicado porque PQRS-2026-0005 ya pertenecía a Movilidad |
| Rechazo de una operación no permitida | Se rechazó una segunda respuesta para PQRS-2026-0001, ya respondida; las consultas posteriores confirmaron que los registros originales no cambiaron |

## 6. Incidencias resueltas

| Incidencia | Causa | Solución |
|---|---|---|
| MCP-001 | Error PostgreSQL 28P01 | Corrección de `DATABASE_URL` sin restablecer la contraseña |
| MCP-002 | Claude Desktop no reconocía el servidor | Configuración en la ubicación efectiva de `Claude-Data` |

## 7. Limitaciones

- El nombre del funcionario que se registra como actor se declara, no se verifica: no hay autenticación institucional.
- Las herramientas de escritura requieren controles de autorización adicionales en un despliegue real.
- La conexión administrativa debe sustituirse por roles de privilegio mínimo antes de usar datos reales.
- El texto libre de las solicitudes podría contener información personal.
- No se realizó una auditoría integral de concurrencia, rendimiento ni seguridad.
