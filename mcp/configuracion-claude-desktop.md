# Configuración de Claude Desktop como cliente MCP

Este documento describe cómo conectar Claude Desktop con servidores MCP locales en el contexto del proyecto. Distingue tres
componentes que se confunden con facilidad:

| Componente | Función | Ubicación | Necesario para el sistema PQRS |
|---|---|---|---|
| **MCP Filesystem** | Herramienta complementaria de desarrollo: permite al asistente leer y escribir archivos de una carpeta autorizada | Paquete externo `@modelcontextprotocol/server-filesystem`, versión 2.4.2 | **No.** Es opcional |
| **MCP administrativo** | Componente funcional del sistema: siete herramientas para consultar y gestionar PQRS | [`servidor.js`](servidor.js) | Sí (pieza 4) |
| **MCP de solo lectura del dashboard** | Componente del dashboard institucional: una herramienta de indicadores con un rol de base de datos de solo lectura | [`servidor-dashboard.js`](servidor-dashboard.js) | Sí, solo para el dashboard |

Instalar y ejecutar el sistema PQRS no requiere Filesystem ni Claude Desktop. Claude Desktop solo se necesita para consultar el servidor
administrativo en lenguaje natural (criterio de aceptación 4) y, de forma opcional, para el apoyo de desarrollo descrito en la sección 3.

## 1. Claude Desktop como cliente MCP

El Model Context Protocol (MCP) define cómo una aplicación (el cliente) invoca herramientas expuestas por un proceso (el servidor).
Claude Desktop actúa como cliente: lee la lista de servidores de su archivo `claude_desktop_config.json`, lanza cada uno como un
proceso local, descubre sus herramientas y las ofrece al modelo en la conversación. Cada llamada a una herramienta es una solicitud
JSON-RPC al servidor correspondiente; el cliente no accede directamente a los archivos ni a la base de datos.

## 2. Requisitos previos

- Claude Desktop instalado y con sesión iniciada.
- Node.js y npm. El servidor administrativo requiere Node.js 22 o superior; el paquete Filesystem 2.4.2 declara `engines.node >=24`, de
  modo que su uso exige Node.js 24 o superior (`node --version`).
- Para el servidor administrativo: dependencias instaladas (`npm ci` en `mcp/`) y un `.env` con `DATABASE_URL`, según las secciones 2
  y 4 del [README principal](../README.md) y la sección 2 de [mcp/README.md](README.md).
- Permiso para editar el archivo de configuración de la aplicación (véase la sección 4).

## 3. MCP Filesystem (opcional, solo desarrollo)

[`@modelcontextprotocol/server-filesystem`](https://www.npmjs.com/package/@modelcontextprotocol/server-filesystem) es un servidor MCP de
terceros. Su versión 2.4.2 expone dieciséis herramientas:

| Tipo | Herramientas |
|---|---|
| Lectura (`readOnlyHint: true`) | `read_file` (alias en desuso de `read_text_file`), `read_text_file`, `read_media_file`, `read_multiple_files`, `list_directory`, `list_directory_with_sizes`, `directory_tree`, `search_files`, `get_file_info`, `list_allowed_directories` |
| Escritura (`readOnlyHint: false`) | `write_file`, `append_file`, `edit_file`, `create_directory`, `move_file`, `copy_file` |

No incluye ninguna herramienta de eliminación. Cada argumento posicional es un **directorio autorizado**: el servidor solo opera dentro de
esos directorios y de sus subdirectorios, y rechaza las rutas que resuelven fuera (incluidas las que salen mediante `..` o enlaces
simbólicos).

### 3.1 Instalación local con versión fijada (configuración aplicada en el proyecto)

La configuración aplicada en el proyecto instala el paquete en una carpeta propia, **fuera del repositorio**, con la versión exacta, y lo
ejecuta directamente con Node.js. Esto evita descargar código en cada arranque y hace reproducible el comportamiento.

```powershell
# 1. Carpeta de herramientas, fuera del repositorio (ruta de ejemplo)
New-Item -ItemType Directory -Force "C:\RUTA\mcp-tools\filesystem" | Out-Null
Set-Location "C:\RUTA\mcp-tools\filesystem"

# 2. Instalación con versión exacta (genera package.json y package-lock.json)
npm install --save-exact @modelcontextprotocol/server-filesystem@2.4.2

# 3. Comprobación de la versión instalada
npm list @modelcontextprotocol/server-filesystem
# esperado: @modelcontextprotocol/server-filesystem@2.4.2
```

El archivo `package.json` resultante contiene únicamente la dependencia con versión exacta (`"@modelcontextprotocol/server-filesystem": "2.4.2"`).
El punto de entrada es el ejecutable declarado por el paquete (`bin`):

```
C:\RUTA\mcp-tools\filesystem\node_modules\@modelcontextprotocol\server-filesystem\dist\index.js
```

Prueba manual del arranque (termina con Ctrl+C; el servidor registra en la salida de error los directorios autorizados efectivos):

```powershell
node "C:\RUTA\mcp-tools\filesystem\node_modules\@modelcontextprotocol\server-filesystem\dist\index.js" "C:\RUTA\pqrs-villa-esperanza"
```

Para actualizar, cambiar la versión de forma deliberada con `npm install --save-exact @modelcontextprotocol/server-filesystem@<versión>`,
repetir la comprobación y revisar las notas de la versión.

### 3.2 Alternativa con `npx` (no aplicada)

Equivale a ejecutar el paquete bajo demanda; la primera ejecución lo descarga y, sin versión fijada, puede resolver una versión
distinta de la probada:

```json
"filesystem-pqrs": {
  "command": "npx",
  "args": ["-y", "@modelcontextprotocol/server-filesystem@2.4.2", "C:\\RUTA\\pqrs-villa-esperanza"]
}
```

Si se usa esta alternativa, la versión debe fijarse en el argumento (como se muestra). En Windows puede requerirse la ruta absoluta de
`npx.cmd`.

### 3.3 Argumentos admitidos por la versión instalada

Solo se describen los argumentos que implementa el código de la versión 2.4.2 (`dist/index.js`, función `parseArgs`):

| Argumento | Efecto | Uso en el proyecto |
|---|---|---|
| `<directorio>...` (posicional) | Directorios autorizados | Una carpeta: la raíz del repositorio |
| `--read-only` | El servidor no registra ninguna herramienta de escritura | No aplicado |
| `--read-only-dir <directorio>` | Ese directorio rechaza escrituras; las herramientas de escritura siguen listadas | No aplicado |
| `--confine-roots` | Las raíces (Roots) que un cliente anuncie solo pueden **reducir** los directorios de la línea de comandos, nunca reemplazarlos ni ampliarlos. Solo afecta a clientes del protocolo anterior a 2026-07-28 que soporten Roots; sin directorios en la línea de comandos no tiene efecto | Opción defensiva documentada en la sección 4; la protección principal es la lista de directorios |
| `--transport stdio \| streamable-http` | Transporte; por defecto `stdio` | Predeterminado (`stdio`) |
| `--` | Termina las opciones; lo siguiente se interpreta como directorio | No aplicado |

Con la configuración aplicada se comprobó, mediante la herramienta `list_allowed_directories` y la lista de herramientas disponibles, que el
servidor tiene una única carpeta autorizada, que no declara directorios de solo lectura y que las seis herramientas de escritura están
disponibles (es decir, no se usó `--read-only`).

## 4. Archivo `claude_desktop_config.json`

Ubicación en Windows (la efectiva depende de la instalación; véase también [mcp/README.md](README.md#4-conexión-con-claude-desktop)):

- `%APPDATA%\Claude\claude_desktop_config.json`
- `%LOCALAPPDATA%\Claude-Data\<identificador-de-paquete>\claude_desktop_config.json`

### Archivo personal y plantilla del repositorio

| Archivo | Contenido | Se publica |
|---|---|---|
| **Archivo personal** de Claude Desktop (rutas anteriores) | Configuración efectiva de la aplicación en el equipo: rutas reales, todos los servidores registrados | **No.** Contiene rutas personales y no pertenece al repositorio |
| **Plantilla** [`claude_desktop_config.json`](claude_desktop_config.json) | Ejemplo con rutas genéricas y solo el servidor administrativo | Sí; debe adaptarse antes de usarse |

Configuración de referencia con ambos servidores, usando la instalación local de la sección 3.1. Las rutas son genéricas y deben
sustituirse por las del equipo:

```json
{
  "mcpServers": {
    "filesystem-pqrs": {
      "command": "C:\\Program Files\\nodejs\\node.exe",
      "args": [
        "C:\\RUTA\\mcp-tools\\filesystem\\node_modules\\@modelcontextprotocol\\server-filesystem\\dist\\index.js",
        "C:\\RUTA\\pqrs-villa-esperanza"
      ]
    },
    "pqrs-villa-esperanza": {
      "command": "C:\\Program Files\\nodejs\\node.exe",
      "args": ["C:\\RUTA\\pqrs-villa-esperanza\\mcp\\servidor.js"]
    }
  }
}
```

Para añadir el confinamiento de Roots (sección 3.3), se agrega `"--confine-roots"` a `args` **antes** del directorio:
`[".../dist/index.js", "--confine-roots", "C:\\RUTA\\pqrs-villa-esperanza"]`.

Procedimiento:

1. Hacer una copia de respaldo del archivo existente.
2. Añadir los servidores necesarios **conservando** los ya registrados dentro de `mcpServers`.
3. Validar que el resultado sea JSON válido: en Windows, las barras invertidas de las rutas se escriben duplicadas (`\\`).
4. Cerrar por completo Claude Desktop (incluido el icono de la bandeja del sistema) y volver a abrirlo; los cambios no se aplican
   en caliente.

Los servidores que necesitan credenciales (el administrativo) las leen de `.env` en la raíz del repositorio. El archivo de
configuración de la aplicación no debe contener contraseñas ni cadenas de conexión.

## 5. Conexión a una carpeta local específica

La carpeta se define en el argumento posicional (o en los argumentos, si son varios) de la entrada de Filesystem. Para limitar el alcance:

- Autorizar la carpeta mínima necesaria, no la unidad completa ni el directorio personal.
- En la configuración aplicada se autorizó la raíz del repositorio, que contiene `.env` y `automatizacion/respaldos/` (ignorados por Git
  pero legibles por el servidor). Una alternativa de menor exposición es autorizar una **copia de trabajo** o una subcarpeta sin esos
  archivos, o proteger los directorios sensibles con `--read-only-dir`, teniendo presente que esta opción impide escribir pero no leer.
- Usar rutas absolutas y sin enlaces simbólicos. Cada ruta debe ser texto UTF-8 válido; si no, el servidor se niega a arrancar.

## 6. Restricción de acceso al directorio autorizado

El servidor Filesystem valida cada ruta solicitada contra la lista de directorios autorizados, tras resolver enlaces simbólicos, y
rechaza las que quedan fuera con `Access denied - path outside allowed directories`. La lista efectiva puede consultarse con
`list_allowed_directories`. Esta restricción:

- es independiente de los permisos del sistema operativo: el servidor se ejecuta con los permisos del usuario que abrió Claude Desktop,
  de modo que la lista de directorios es la barrera principal y el sistema operativo no impone otra más estricta;
- no limita lo que puede hacer el modelo dentro de la carpeta autorizada, salvo que se use `--read-only`, `--read-only-dir` o permisos del
  sistema operativo (sección 8);
- en Windows no cierra por completo la ventana entre la validación de una ruta y su uso: un proceso local con permiso de escritura en el
  directorio autorizado podría sustituir un directorio padre por una unión (junction) en ese intervalo. El propio paquete documenta esta
  limitación; por eso no debe autorizarse un directorio en el que escriban procesos o usuarios no confiables.

## 7. Comunicación mediante STDIO

Los tres servidores usan el transporte STDIO: Claude Desktop (o, para el servidor del dashboard, el backend web) lanza el proceso y
se comunica con él mediante su entrada y salida estándar, con mensajes JSON-RPC.

- **STDIO no requiere un puerto de escucha MCP.** Ningún servidor abre un puerto para recibir solicitudes MCP.
- **Conectividad de red:** que el transporte sea local no implica que el servidor no use la red. Los servidores que consultan Supabase
  (el administrativo y el del dashboard) abren conexiones salientes hacia PostgreSQL con TLS y fallan si el equipo no tiene acceso a esa red.
  Filesystem, una vez instalado, solo trabaja con el disco local y no necesita red; la necesita únicamente `npm install`.
- La salida estándar pertenece al protocolo: los servidores escriben sus mensajes de diagnóstico en la salida de error, y cualquier
  `console.log` adicional corrompería la comunicación.
- Cada cliente lanza su propio proceso: el dashboard y Claude Desktop no comparten servidor.
- El proceso vive mientras dure la sesión del cliente; al cerrar la aplicación se termina.

## 8. Permisos de herramientas y restricciones efectivas

Conviene separar dos niveles que se confunden con frecuencia:

| Nivel | Quién lo aplica | Qué hace | Alcance |
|---|---|---|---|
| **Permisos por herramienta en Claude Desktop** | El cliente | Permitir, pedir confirmación o bloquear cada herramienta antes de enviar la llamada al servidor | Es una barrera de la aplicación: depende de su configuración y de la versión; no protege si otro cliente lanza el mismo servidor |
| **Restricciones efectivas del servidor** | El proceso Filesystem | Lista de directorios autorizados; `--read-only` (no registra herramientas de escritura); `--read-only-dir` (rechaza escrituras en un directorio) | Se aplican con cualquier cliente, porque las impone el propio servidor |
| **Restricciones del sistema operativo** | Windows (permisos NTFS, atributo de solo lectura) | Impiden que el usuario que ejecuta el proceso modifique el archivo o directorio | Es la barrera más fuerte; el paquete recomienda combinarla con las anteriores |

Resumen por servidor:

| Servidor | Lectura | Escritura | Cómo se controla |
|---|---|---|---|
| Filesystem | Diez herramientas de lectura | Seis herramientas de escritura, sin eliminación | Directorios autorizados (**dónde**); permisos por herramienta del cliente y `--read-only` (**qué**) |
| MCP administrativo | `consultar_pqrs`, `listar_por_vencer`, `listar_vencidas`, `estadisticas_pqrs` | `asignar_dependencia`, `registrar_respuesta`, `radicar_pqrs` | Validación con Zod, transacciones, bloqueo de fila y restricciones SQL; las escrituras quedan en `eventos`. Detalle en [matriz-exposicion.md](../seguridad/matriz-exposicion.md) |
| MCP del dashboard | `obtener_dashboard_pqrs` | Ninguna | Rol `dashboard_lector` sin privilegios sobre las tablas, transacciones de solo lectura y función `SECURITY DEFINER` con consultas fijas. Detalle en [dashboard/README.md](../dashboard/README.md) |

Para un uso de Filesystem estrictamente de lectura, la medida fiable es `--read-only` en `args`; bloquear las herramientas de escritura
solo en la interfaz no impide que otro cliente las use. En el servidor administrativo, las herramientas de escritura conviene dejarlas con
confirmación en Claude Desktop; la ubicación exacta de esa opción depende de la versión de la aplicación.

## 9. Servidor MCP administrativo del sistema PQRS

Es la entrada `pqrs-villa-esperanza` de la sección 4. Se ejecuta con `node` y la ruta absoluta de `servidor.js`; en Windows, si Claude
Desktop no encuentra `node`, se indica la ruta absoluta de `node.exe`. Instalación de dependencias, pruebas y variables de entorno:
[mcp/README.md](README.md).

El servidor del dashboard **no se registra** en Claude Desktop: lo inicia el backend del dashboard como proceso hijo y requiere
`DASHBOARD_DATABASE_URL` (véase [dashboard/README.md](../dashboard/README.md)).

## 10. Verificación de la conexión

1. Reiniciar Claude Desktop y abrir una conversación nueva.
2. Comprobar en la lista de herramientas o conectores de la conversación que aparecen los servidores registrados y sus herramientas:
   siete para `pqrs-villa-esperanza`; dieciséis para Filesystem 2.4.2 (diez si se inició con `--read-only`, véase la sección 3.3).
3. Probar una herramienta de solo lectura:
   - Filesystem: pedir la lista de directorios autorizados (`list_allowed_directories`); debe devolver únicamente la carpeta configurada.
   - Administrativo: «¿Qué PQRS de Salud vencen esta semana?» (usa `listar_por_vencer`). Ejemplo documentado en
     [evidencias/consulta-salud-vencen-esta-semana.md](evidencias/consulta-salud-vencen-esta-semana.md).
4. Verificación independiente del cliente: `npm run inspector` en `mcp/` permite listar y probar las siete herramientas sin Claude Desktop.
5. Si un servidor no aparece, revisar los registros de la aplicación (en Windows, normalmente bajo `%APPDATA%\Claude\logs\`, con un
   archivo por servidor MCP).

## 11. Medidas de seguridad

- **Mínimo alcance en Filesystem:** una sola carpeta, preferiblemente una copia sin secretos; nunca la raíz del disco ni el perfil del usuario.
- **Versión fijada:** instalación local con `--save-exact` y comprobación con `npm list`; Filesystem es código de terceros ejecutado con
  los permisos del usuario.
- **Secretos fuera de la configuración:** las credenciales viven en `.env`, ignorado por Git; el archivo personal de configuración no las
  contiene y no debe publicarse (contiene rutas personales).
- **Confirmación de escrituras:** mantener la aprobación manual para las herramientas que modifican archivos o datos.
- **Separación de privilegios:** el dashboard usa un servidor y un rol de solo lectura distintos del administrativo.
- **Límites conocidos del servidor administrativo:** usa una credencial con privilegios amplios y el nombre del funcionario que registra
  como actor se declara, no se autentica (véanse las limitaciones en [mcp/README.md](README.md#7-limitaciones)).
- **Contenido no confiable:** el texto que un modelo lee de archivos o de la base de datos puede contener instrucciones; las acciones de
  escritura deben revisarse antes de aprobarse.

## 12. Errores frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| El servidor no aparece tras editar la configuración | Archivo de configuración ubicado en una ruta que la instalación no usa (incidencia MCP-002), o aplicación no reiniciada por completo | Localizar el archivo efectivo (sección 4) y reiniciar cerrando también la bandeja del sistema |
| Error de JSON o la aplicación ignora la configuración | Coma sobrante, comillas o barras invertidas sin duplicar en las rutas | Validar el JSON y escribir `\\` en las rutas de Windows |
| `spawn node ENOENT` o `spawn npx ENOENT` | La aplicación no encuentra el ejecutable en su `PATH` | Usar la ruta absoluta de `node.exe` (o de `npx.cmd`) |
| `Server disconnected` justo al arrancar | El proceso terminó: dependencias sin instalar, `.env` ausente o error de arranque | Ejecutar el servidor desde una terminal (`node servidor.js` en `mcp/`, o el comando de la sección 3.1) y revisar el mensaje en la salida de error |
| Filesystem falla al instalarse o arrancar | El paquete 2.4.2 declara Node.js 24 o superior; con una versión anterior npm advierte y el arranque puede fallar | Actualizar Node.js y comprobar con `node --version` |
| Filesystem no arranca y nombra un argumento | Directorio inexistente, ruta con caracteres no válidos en UTF-8 o `--read-only-dir` sin directorio | Corregir el argumento indicado en el mensaje |
| Error PostgreSQL `28P01` | `DATABASE_URL` con usuario o contraseña incorrectos o sin codificar (incidencia MCP-001) | Corregir `DATABASE_URL` en `.env` sin restablecer la contraseña |
| Error de conexión o tiempo agotado al consultar la base | Sin acceso de red saliente desde el equipo (STDIO no sustituye la conectividad hacia Supabase) | Verificar la red y el `DATABASE_URL` |
| Error de certificado TLS al conectar con la base | Falta la CA o la conexión no valida el certificado | Comprobar `automatizacion/pki/prod-ca-2021.crt`; no desactivar la verificación TLS |
| Filesystem rechaza una ruta (`Access denied`) | La ruta queda fuera de los directorios autorizados | Añadir el directorio necesario a los argumentos o usar una ruta dentro del autorizado |
| Las herramientas de escritura piden confirmación en cada llamada | Comportamiento de permisos por herramienta | Es el comportamiento esperado; no debe desactivarse para las herramientas de escritura |
