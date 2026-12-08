# Dashboard web de PQRS integrado mediante MCP

Panel de indicadores administrativos de la Alcaldía de Villa Esperanza (entidad ficticia, escenario académico). Caso 3 del Seminario de Actualización 2026-2.

El dashboard obtiene los indicadores reales de Supabase **exclusivamente** mediante una herramienta MCP de solo lectura. El navegador no recibe credenciales, el backend web no se conecta a PostgreSQL y ningún modelo de IA interviene en la consulta.

```mermaid
flowchart LR
    A[Navegador<br/>HTML, CSS, JS, Chart.js local] -->|HTTP / JSON<br/>127.0.0.1:8080, mismo origen| B[Backend Node.js<br/>dashboard/servidor.js]
    B -->|Cliente MCP SDK 1.32.2<br/>STDIO / JSON-RPC| C[Servidor MCP de solo lectura<br/>mcp/servidor-dashboard.js]
    C -->|TLS con CA verificada<br/>rol dashboard_lector| D[(Supabase PostgreSQL)]
    D --- E[fn_dashboard_pqrs SECURITY DEFINER<br/>lee vi_tablero, vi_cumplimiento,<br/>vi_por_tipo, vi_por_dependencia, vi_vencidas]
    F[Claude Desktop] -->|STDIO| G[mcp/servidor.js<br/>7 herramientas, sin cambios]
    G -->|TLS, DATABASE_URL| D
    H[n8n] -->|sin cambios| D
```

## 1. Componentes

| Capa | Archivo | Responsabilidad |
|---|---|---|
| Presentación | `public/index.html`, `css/`, `js/` | Interfaz institucional, gráficos, tabla, panel MCP, exportación e impresión |
| Aplicación | `servidor.js`, `src/rutas.js`, `src/aplicacion.js` | Servidor HTTP nativo en 127.0.0.1, API REST GET, archivos estáticos |
| Aplicación | `src/cliente-mcp.js` | Sesión MCP reutilizable por STDIO, catálogo, invocación, reconexión y cierre |
| Aplicación | `src/validaciones.js`, `src/cache.js` | Validación Zod del resultado y caché temporal en memoria |
| Aplicación | `src/seguridad.js`, `src/configuracion.js` | Host, Origin, métodos, cabeceras, rutas estáticas, límites, configuración fija |
| MCP | `../mcp/servidor-dashboard.js` | Perfil de solo lectura: una sola herramienta, comprobación de privilegio mínimo |
| MCP | `../mcp/herramienta-dashboard.js` | `obtener_dashboard_pqrs`: lectura REPEATABLE READ READ ONLY, esquemas, normalización |
| MCP | `../mcp/conexion.js` | Pool PostgreSQL con TLS verificado, utilizado por el servidor MCP especializado |
| Datos | `../datos/08-dashboard-lector.sql` | Rol `dashboard_lector` y función `fn_dashboard_pqrs()` (revisión humana) |

### Decisiones técnicas

- **Punto de entrada MCP independiente en lugar de `--dashboard-readonly`.** `servidor.js` lee `DATABASE_URL` y registra las siete herramientas al importarse. Un archivo aparte garantiza que las herramientas de escritura **no existen** en el proceso del dashboard, que no se carga la credencial administrativa y que Claude Desktop no cambia. El backend fija la ruta del servidor; el navegador no puede influir.
- **Función `SECURITY DEFINER` en lugar de permisos directos.** Las vistas son `security_invoker`: leerlas con un rol propio exigiría `SELECT` sobre `public.pqrs` (con columnas personales) y nuevas políticas RLS, y `dias_habiles_entre()` lee `calendario` como invocador. La función expone solo agregados y cinco columnas de vencidas; el rol solo puede ejecutarla.
- **`node:http` en lugar de Express.** Son rutas fijas y pocas; el módulo nativo deja explícitas las cabeceras, el análisis de rutas y el rechazo de métodos. Express ya viene como dependencia transitiva del SDK, pero no se carga.
- **Chart.js 4.6.2 local** (`public/vendor/`, licencia MIT incluida). Sin CDN ni recursos externos.

## 2. Requisitos

- Windows con PowerShell 7, Node.js v26.13.1 y npm 11.20.0 (mínimo Node.js 22).
- Proyecto existente en `D:\pqrs-villa-esperanza` con `mcp/node_modules` instalado y el `.env` privado.
- Migración `datos/08-dashboard-lector.sql` aplicada y `DASHBOARD_DATABASE_URL` en el `.env` de la raíz.
- Puerto local 8080 libre (n8n usa 5679 y no se toca).

No se instalan dependencias globales ni servicios de pago. Claude Desktop no necesita estar abierto.

## 3. Instalación y ejecución (PowerShell 7)

```powershell
Set-Location D:\pqrs-villa-esperanza\dashboard
npm ci                      # instala @modelcontextprotocol/sdk 1.32.2 y zod 4.6.7 (y chart.js como desarrollo)
npm run verificar:mcp       # comprueba la integracion MCP de extremo a extremo
npm start                   # http://127.0.0.1:8080
```

| Comando | Qué hace |
|---|---|
| `npm start` | Inicia el dashboard en 127.0.0.1:8080 |
| `npm run dev` | Igual, reiniciando al cambiar `src/` o `servidor.js` |
| `npm test` | Pruebas del cliente MCP, API, seguridad e interfaz (sin base de datos) |
| `npm run test:integracion` | Prueba de extremo a extremo contra el servidor MCP real (solo lectura) |
| `npm run verificar:mcp` | Lanza el servidor MCP, negocia, lista herramientas, invoca y valida |
| `npm run vendor` | Vuelve a copiar Chart.js desde `node_modules` a `public/vendor` |

Puerto alternativo (sin tocar el código): `$env:PUERTO_DASHBOARD = "8090"; npm start`.

Desde `mcp/`:

| Comando | Qué hace |
|---|---|
| `node servidor-dashboard.js` | Arranca solo el servidor MCP de solo lectura (para Inspector o depuración) |
| `node probar-dashboard.js` | Pruebas de la herramienta sin base de datos |
| `node probar-dashboard.js --con-base` | Además compara campo a campo con las cinco vistas (solo lectura) |
| `npx @modelcontextprotocol/inspector node servidor-dashboard.js` | MCP Inspector sobre el perfil de solo lectura |
| `node activar-dashboard-lector.mjs` | Activa el rol, verifica TLS y permisos, y guarda la credencial en el .env privado |

## 4. API REST local

Todas las rutas son `GET` (también `HEAD`). No existe ninguna ruta que permita elegir herramientas MCP, enviar argumentos o ejecutar SQL.

| Endpoint | Función |
|---|---|
| `/api/health` | Backend disponible, sesión MCP, herramienta operativa, última lectura exitosa de PostgreSQL y vigencia de los datos. No invoca MCP. |
| `/api/dashboard` | Indicadores consolidados (mecanismo principal del frontend). `?actualizar=1` fuerza una lectura nueva. |
| `/api/indicadores/resumen` | Resumen general |
| `/api/indicadores/cumplimiento` | Cumplimiento de plazos |
| `/api/indicadores/tipos` | Distribución por tipo |
| `/api/indicadores/dependencias` | Distribución por dependencia |
| `/api/indicadores/vencidas` | Solicitudes vencidas |
| `/api/mcp/estado` | Datos del panel de integración |
| `/api/mcp/verificar` | Comprobación real: `ping` MCP e invocación de la herramienta (una vez cada 5 s) |

Formato de respuesta:

```json
{
  "ok": true,
  "datos": { "...": "..." },
  "meta": {
    "origen": "mcp",
    "herramienta": "obtener_dashboard_pqrs",
    "obtenido_en": "2026-12-06T04:17:39.698Z",
    "generado_en": "2026-12-06T04:17:39.671Z",
    "antiguedad_segundos": 0,
    "actualizado": true,
    "duracion_mcp_ms": 26
  },
  "error": null
}
```

`generado_en` es el instante de la lectura en PostgreSQL; `obtenido_en`, cuando el backend recibió la respuesta MCP. Si una actualización falla y hay datos previos, se devuelven marcados con `actualizado: false` y el error controlado. Sin datos previos, la respuesta es 503 con `datos: null`: nunca hay valores simulados.

La caché vive solo en memoria (15 s de vigencia, 5 s mínimo entre lecturas forzadas). No es fuente de verdad ni escribe en disco.

## 5. Seguridad

- **Cuatro barreras contra la escritura:** rutas fijas en la API; lista cerrada en el cliente (solo `obtener_dashboard_pqrs`; si el servidor publica otra herramienta, la sesión se rechaza); perfil MCP que no registra escrituras; rol `dashboard_lector` sin privilegios sobre tablas. Una lista de herramientas y una transacción `READ ONLY` **no equivalen por sí solas** a privilegio mínimo: por eso existe el rol.
- **El servidor MCP del dashboard no arranca** si la credencial es superusuario, tiene `BYPASSRLS`, tiene privilegios sobre `pqrs`, `respuestas` o `eventos`, o no tiene `default_transaction_read_only`. Con `DATABASE_URL` se niega a arrancar.
- **TLS:** `rejectUnauthorized: true`, CA del proyecto, verificación del nombre del servidor, rechazo de `NODE_TLS_REJECT_UNAUTHORIZED=0`, comprobación de `authorized` antes de conectar el transporte.
- **Proceso hijo:** `process.execPath`, ruta absoluta, `shell: false`, entorno mínimo del SDK (no hereda `DATABASE_URL`), `stderr` separado del canal JSON-RPC.
- **HTTP:** escucha solo en 127.0.0.1; `Host` y `Origin` limitados a 127.0.0.1/localhost en el puerto real (mitiga DNS rebinding); sin CORS; solo GET/HEAD; CSP estricta sin `unsafe-inline`; `nosniff`, `no-referrer`, `frame-ancestors 'none'`; límite de 120 solicitudes por minuto en la API; errores sin trazas ni rutas.
- **Estáticos:** solo dentro de `public/`, extensiones permitidas, sin archivos ocultos, enlaces simbólicos ni recorridos de directorios.
- **Navegador:** todo texto con `textContent`; `localStorage` guarda solo el tema; CSV protegido contra inyección de fórmulas.
- **Datos personales:** las vencidas solo traen radicado, dependencia, tipo, fecha límite y días hábiles de mora. Los campos no autorizados se descartan en el servidor MCP y otra vez en el backend.

No desplegar fuera de 127.0.0.1. Para red local o Internet harían falta autenticación, autorización, HTTPS y control de acceso.

## 6. Interfaz

- Nueve tarjetas KPI con nombre, valor real, icono, descripción y unidad. `NULL` se muestra como «—», nunca como 0.
- Dona de cumplimiento sobre las respondidas, con cantidades y porcentajes de cada categoría.
- Barras por tipo (escala lineal desde cero, etiquetas visibles y porcentaje del total).
- Barras apiladas por dependencia con categorías excluyentes: respondidas, abiertas no vencidas, abiertas vencidas.
- Cumplimiento por dependencia en escala fija 0–100 %; «Sin respondidas» se distingue de 0 %.
- Tabla de vencidas con radicado completo, orden por columnas, buscador, filtro, paginación y nivel visual de atención (criterio de presentación: 0–1, 2–4, 5 o más días hábiles de mora).
- Panel de integración MCP con datos reales y botón **Verificar conexión MCP**.
- Actualización manual y automática (60 s por defecto, configurable, pausada con la pestaña oculta).
- Tema oscuro por defecto y claro opcional; diseño adaptable; teclado; movimiento reducido.
- Exportación CSV (separador `;`, coma decimal, UTF-8 con BOM) e impresión o PDF con diseño de papel.
- Paleta de datos validada para daltonismo en ambos temas (verde aguamarina, azul y rojo).

## 7. Pruebas

| Suite | Comando | Base de datos |
|---|---|---|
| Herramienta y perfil MCP | `cd ..\mcp; node probar-dashboard.js --con-base` | Sí, solo lectura |
| Cliente MCP, API, seguridad, interfaz | `npm test` | No |
| Integración de extremo a extremo | `npm run test:integracion` | Sí, solo lectura |
| Regresión del servidor original | `cd ..\mcp; node probar-servidor.js; node probar-escritura.js` | Sí (la de escritura usa ROLLBACK) |
| Funcionales en navegador (opcional) | `python pruebas/funcionales/navegador.py` | Sí, a través del dashboard |

La prueba funcional en navegador es opcional y requiere Python con Playwright; no forma parte de `npm test`.

Resultados verificados el 6 de diciembre de 2026: 30 pruebas del servidor MCP especializado (incluida la base de datos), 43 de backend,
cliente MCP, interfaz y seguridad, y 7 de integración real de extremo a extremo; 80 en total, sin fallos. El 7 de diciembre la suite
de 43 pruebas se repitió con resultado de 43 aprobadas, 0 fallidas, 0 canceladas y 0 omitidas. Tras incorporar la prueba del indicador de
cumplimiento por dependencia, el 8 de diciembre la suite (`npm test`, PowerShell 7 en Windows) ejecutó 44 pruebas: 44 aprobadas, 0 fallidas,
0 canceladas y 0 omitidas, en 7713,9 ms. Además se realizaron comprobaciones manuales en el navegador.

**Indicador «Cumplimiento de plazos por dependencia».** La vista `vi_por_dependencia` entrega el porcentaje de respondidas a tiempo y el total de
respondidas, pero no el número de respondidas a tiempo. La interfaz lo obtiene con `Math.round(porcentaje × respondidas / 100)` (función
`solicitudesATiempo` de `public/js/graficos.js`) y lo muestra junto al porcentaje, por ejemplo «0,0 % (0 de 2 a tiempo)». El porcentaje se redondea
a un decimal; la reconstrucción es exacta mientras haya menos de 1000 solicitudes respondidas por dependencia y se verifica contra el porcentaje
recibido. Con conjuntos de datos mayores el redondeo podría no distinguir dos cantidades, por lo que la función no muestra la proporción en ese caso
(sin respondidas se mantiene el aviso «Sin respondidas»). Una solución definitiva consistiría en que la vista entregue también el recuento, lo que
implicaría modificar la base de datos y el servidor MCP, y no se consideró necesario para el volumen del proyecto.

## 8. Solución de problemas

| Síntoma | Causa probable | Acción |
|---|---|---|
| `Falta DASHBOARD_DATABASE_URL en .env` | Credencial no configurada | Consultar el procedimiento de activacion de credenciales |
| `Credencial sin privilegio minimo: ...` | Se usó la credencial administrativa o el rol tiene permisos de más | Revisar los privilegios efectivos y la migracion 08 |
| Error `28P01` en el registro `[mcp]` | Usuario o contraseña incorrectos | En el Session Pooler el usuario es `dashboard_lector.<ref_proyecto>` |
| Error `42883` o `42501` | Migración 08 no aplicada o sin `EXECUTE` | Verificar el estado de la migracion 08 y los permisos de ejecucion |
| `MCP: desconectado` | El servidor MCP no pudo arrancar (base inaccesible) | Revisar el registro `[mcp]` en la consola del backend |
| `El puerto 8080 ya esta en uso` | Otro proceso usa el puerto | `Get-NetTCPConnection -LocalPort 8080` o `PUERTO_DASHBOARD` |
| Error `42809` al aplicar la migración 08 | Versión inicial de la migración, corregida durante la comprobación de secuencias | Usar la migración vigente `datos/08-dashboard-lector.sql` |
| Error `42501` al ejecutar `SET ROLE` en el editor SQL | El editor no permite cambiar de rol | Validar mediante una conexión PostgreSQL independiente con el rol `dashboard_lector` |
| HTTP 403 al abrir el dashboard desde un enlace externo | No se determinó la condición exacta del rechazo | Abrir directamente `http://127.0.0.1:8080`, que funcionó; no se desactivaron las protecciones |

## 9. Limitaciones

- Prototipo académico de uso local, sin autenticación de usuarios.
- Los indicadores no tienen filtro temporal: reflejan el estado vigente de las vistas.
- Cada cliente STDIO lanza su propio proceso servidor; el dashboard y Claude Desktop no comparten proceso.
- La versión de protocolo negociada se obtiene observando la respuesta `initialize`, porque el SDK 1.32.2 no la expone públicamente.

## 10. Activacion inicial de la credencial

Este procedimiento se realiza solamente en instalaciones nuevas.

1. Aplicar la migracion revisada datos/08-dashboard-lector.sql.
2. Confirmar que dashboard_lector tiene el inicio de sesion deshabilitado.
3. Configurar previamente DATABASE_URL en el .env privado.
4. Si DASHBOARD_DATABASE_URL aparece como variable vacia en el .env privado, retirar exclusivamente esa linea vacia antes de ejecutar el script.
5. Desde la carpeta mcp, ejecutar node activar-dashboard-lector.mjs.
6. Verificar que la activacion y las comprobaciones TLS sean satisfactorias.

No repetir la activacion sobre una instalacion funcional.
No almacenar credenciales reales en Git.

El servidor MCP administrativo conserva su conexion original.
El modulo conexion.js se utiliza en el perfil especializado.

En Windows PowerShell 5.1, si npm.ps1 esta bloqueado, utilizar npm.cmd en lugar de npm, sin modificar las politicas de ejecucion.

La migracion y la activacion real fueron verificadas en Supabase el 6 de diciembre de 2026.

