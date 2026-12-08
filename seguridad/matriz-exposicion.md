# Matriz de exposición de datos y operaciones MCP

Sistema de gestión de PQRS — Alcaldía de Villa Esperanza (entidad ficticia).

Actualización: 6 de diciembre de 2026. Base: implementación corregida del MCP administrativo, servidor especializado del dashboard y pruebas ejecutadas en el proyecto.

## 1. Herramientas MCP

El alcance se refiere a las herramientas implementadas, no a todas las capacidades de una cuenta administrativa de PostgreSQL. Las primeras siete pertenecen al servidor administrativo; la octava pertenece al servidor de solo lectura del dashboard.

| Herramienta | Qué devuelve o realiza | Qué no expone o no permite por su interfaz | Por qué / control |
|---|---|---|---|
| `consultar_pqrs` | Datos de gestión de un radicado: tipo, dependencia, asunto, canal, prioridad, estado, fechas, plazos, responsable y escalamiento. | No selecciona nombre, documento, correo ni teléfono del ciudadano, ni texto íntegro de la PQRS. | Proyección explícita de columnas en `SQL_CONSULTAR` sobre `v_pqrs_estado`; minimización de datos. |
| `listar_por_vencer` | Radicado, tipo, dependencia, asunto, prioridad, fecha límite y días hábiles restantes; filtro opcional por dependencia. | No selecciona campos identificativos del ciudadano ni texto íntegro. No incluye vencidas. | Consulta fija parametrizada sobre `v_pqrs_publica`; filtro de vencimiento. |
| `listar_vencidas` | Radicado, tipo, dependencia, asunto, fecha límite y días hábiles de mora. | No selecciona campos identificativos del ciudadano ni texto íntegro. | Consulta fija sobre `v_pqrs_publica`; filtro opcional por dependencia. |
| `estadisticas_pqrs` | Conteos y métricas agregadas por periodo, tipo y dependencia; cumplimiento y promedio de respuesta. | No entrega expedientes individuales ni campos identificativos del ciudadano. | Función SQL de estadísticas; fechas validadas y parametrizadas. |
| `asignar_dependencia` | Reasigna una PQRS abierta y confirma radicado, dependencia, tipo, estado y fecha límite; registra evento con actor. | No permite reasignar una PQRS respondida ni modificar directamente el tipo, plazo o fecha límite; no devuelve datos identificativos del ciudadano. | Validación Zod, bloqueo de fila y transacción; evita duplicar evento si no cambia la dependencia. |
| `registrar_respuesta` | Registra respuesta de fondo, confirma radicado, funcionario y cierre. | No permite una segunda respuesta ni una respuesta con menos de 20 caracteres; no devuelve los campos identificativos del ciudadano. | Validación Zod, transacción, bloqueo de fila, restricción única por radicado (migración 07) y disparador de cierre. El nombre del funcionario es obligatorio, pero no está autenticado. |
| `radicar_pqrs` | Crea una solicitud manual; devuelve radicado, tipo, dependencia y fecha límite. No utiliza agente ni SMTP. | No permite elegir radicado ni fecha límite; descarta los campos identificativos estructurados si es anónima. No devuelve nombre, documento, correo o teléfono del ciudadano. | Validación Zod, consultas parametrizadas, secuencia, disparadores y restricción de anonimato. |
| `obtener_dashboard_pqrs` | Indicadores generales, cumplimiento, distribución por tipo y dependencia, y lista de vencidas (radicado, dependencia, tipo, fecha límite y mora). | No devuelve asunto, descripción ni campos identificativos del ciudadano; no ofrece operaciones de escritura ni SQL arbitrario. | Servidor MCP separado, catálogo de una herramienta, rol `dashboard_lector`, función `fn_dashboard_pqrs()`, esquemas de validación y selección explícita de campos. |

## 2. Reglas del caso y límites de la exposición

- Anonimato: `chk_anonimato` y los mecanismos de normalización impiden guardar los cuatro campos identificativos estructurados en una PQRS anónima. No garantizan que el ciudadano no escriba información identificativa dentro del asunto o descripción.
- Protección de datos: el caso exige que los datos personales solo sean visibles por la dependencia asignada (referencia del enunciado: Ley 1581 de 2012). El MCP administrativo reduce la exposición al no seleccionar los campos identificativos estructurados. No se ha implementado autenticación ni autorización por funcionario/dependencia. El asunto libre y el nombre de un responsable podrían contener información personal. No se declara cumplimiento integral de la ley.
- Respuesta de fondo: el agente clasificador de n8n solo clasifica y el flujo envía acuses/notificaciones; no tiene una herramienta de cierre. El MCP administrativo sí permite registrar una respuesta con texto y nombre de funcionario. El código no puede acreditar por sí mismo que el texto lo redactó una persona autenticada.
- Las herramientas usan operaciones fijas y no exponen una herramienta de SQL arbitrario ni de borrado. Estas restricciones de interfaz no equivalen a restringir todas las operaciones de una credencial administrativa fuera del MCP.

## 3. Controles por capa

| Capa | Control implementado |
|---|---|
| Entrada del formulario | Normalización, validación de campos y descarte de identificadores estructurados en radicaciones anónimas. |
| Agente (Gemini 3.5 Flash Lite desde el 07/12/2026; antes Groq) | Instrucciones de clasificación; tres herramientas de solo lectura sin acceso a la base y con entrada fija (`catalogo` o `reglas`); salida JSON validada por código y escalamiento cuando detecta instrucciones dirigidas al sistema. |
| Código n8n | Validación de salida y consultas parametrizadas. |
| MCP administrativo | Esquemas Zod, consultas fijas y transacciones en las operaciones de escritura. |
| PostgreSQL | Restricciones, claves foráneas, disparadores, unicidad de respuesta y RLS activada en las nueve tablas del proyecto. Las vistas tienen `security_invoker`; el acceso directo de roles públicos fue restringido. |
| MCP dashboard | Rol independiente de privilegios restringidos, transacciones de solo lectura y acceso controlado a la función `SECURITY DEFINER` con propietario privilegiado y consultas fijas. No hay acceso directo a las tablas y vistas PQRS para ese rol en las comprobaciones realizadas. |
| Backend web | Solo localhost; catálogo cerrado MCP, validación de resultados, métodos HTTP restringidos, validación de Host/Origin, CSP y controles de rutas. |

La RLS no equivale a autorización por dependencia: la conexión administrativa empleada en el prototipo tiene privilegios elevados, incluidos atributos que permiten omitir RLS. El dashboard no debe exponerse directamente a Internet sin incorporar autenticación y controles adicionales.

## 4. Secretos

| Secreto | Ubicación de configuración | Exclusión |
|---|---|---|
| Conexión administrativa PostgreSQL | `.env` privado, `DATABASE_URL`; credencial PostgreSQL de n8n | No publicar valores reales ni exportaciones descifradas. |
| Conexión del dashboard | `.env` privado, `DASHBOARD_DATABASE_URL` | Rol independiente; plantilla `.env.ejemplo` sin valor real. |
| Clave Gemini (y la clave Groq histórica) | Credencial almacenada en n8n (`Google Gemini(PaLM) Api account`); no está en el `.env` ni en el repositorio | No publicar claves ni volcados de credenciales. |
| Contraseña de aplicación SMTP | `.env` privado y/o credencial SMTP de n8n | No publicar valores reales. |

Antes del séptimo commit se comprobaron 45 archivos frente a 15 valores privados, sin coincidencias. El archivo `.env` y las carpetas `node_modules` consultadas no figuraban en el índice de Git. Esto no constituye una auditoría completa de secretos históricos. La comprobación específica del historial está en [auditoria-credenciales.md](auditoria-credenciales.md).

## 5. Evidencia y limitaciones

- Activación de RLS en las nueve tablas del esquema `public`: [captura histórica](evidencias/01-verificacion-rls.webp). Solo demuestra que RLS está habilitada; no equivale a restricción completa de acceso ni a autorización por dependencia (véase el límite descrito arriba).
- MCP administrativo: 20 pruebas de lectura y 11 de escritura con rollback, superadas; seis comprobaciones con Inspector y cuatro con Claude Desktop.
- Dashboard: 30 pruebas del MCP especializado, 43 del backend/cliente/interfaz y siete de integración real, superadas.
- Prueba de inyección del 6 de diciembre: PQRS nueva `PQRS-2026-0042`, clasificada como queja de Obras y escalada; el radicado objetivo `PQRS-2026-0002` conservó los campos y eventos comparados, sin respuesta nueva. Ver [prueba-inyeccion.md](prueba-inyeccion.md).
- No hay autenticación institucional, filtrado de acceso por dependencia ni auditoría integral de ciberseguridad. No se garantiza resistencia a todas las variantes de inyección. El formulario es un prototipo local; no se ha validado resistencia a abuso masivo.
