# Galería de evidencias

Capturas de pantalla de las verificaciones y consultas realizadas durante el desarrollo del sistema de gestión de PQRS de la Alcaldía de
Villa Esperanza (entidad ficticia del escenario académico). Los datos mostrados son ficticios. Cada imagen es una copia recortada de la
captura original, almacenada en la carpeta `evidencias/` del componente técnico al que pertenece (`seguridad/`, `datos/`, `comun/`, `mcp/` y `automatizacion/`): se retiraron la barra de direcciones y de pestañas del navegador y la barra de tareas del sistema operativo; el
contenido de la consulta y de su resultado no se modificó.

## Cómo leer esta galería

- Las capturas son **evidencia histórica**: documentan el resultado en el momento en que se realizó cada comprobación. Las cifras de la
  base de datos cambiaron después (nuevas radicaciones, respuestas y alertas), por lo que no deben leerse como el estado actual.
- La **fecha de ejecución** se indica solo cuando consta en la propia captura (reloj del equipo en las dos consultas desde Claude
  Desktop). En las demás no se muestra fecha y se indica «no consta».
- El **estado actual** y los resultados vigentes están en los documentos enlazados en la sección [Resultados actuales y evidencias
  publicadas en otras carpetas](#resultados-actuales-y-evidencias-publicadas-en-otras-carpetas).

| N.º | Evidencia | Tipo | Fecha de ejecución |
|---|---|---|---|
| 1 | [Activación de RLS](#1-activación-de-rls) | Histórica | No consta |
| 2 | [Cálculo de plazos en SQL](#2-cálculo-de-plazos-en-sql) | Histórica | No consta |
| 3 | [Integridad de los datos de prueba](#3-integridad-de-los-datos-de-prueba) | Histórica | No consta |
| 4 | [Pruebas de días hábiles en JavaScript](#4-pruebas-de-días-hábiles-en-javascript) | Histórica (la prueba se repitió después) | No consta |
| 5 | [Consulta de una PQRS desde Claude Desktop](#5-consulta-de-una-pqrs-desde-claude-desktop) | Histórica | 5 de diciembre de 2026, 1:35 p. m. |
| 6 | [Consulta de PQRS de Salud por vencer](#6-consulta-de-pqrs-de-salud-por-vencer) | Histórica | 5 de diciembre de 2026, 1:38 p. m. |
| 7 | [Control de alertas de vencimiento](#7-control-de-alertas-de-vencimiento) | Histórica | No consta |

## 1. Activación de RLS

**Objetivo.** Comprobar que la seguridad a nivel de fila (RLS) está activada en las tablas del esquema `public`, además de verificar el
número de días hábiles por año del calendario.

![Verificación de RLS y de días hábiles por año](../../seguridad/evidencias/01-verificacion-rls.webp)

**Resultado obtenido.** La consulta a `pg_tables` devuelve nueve tablas (`alertas`, `bitacora_agente`, `calendario`, `dependencias`,
`eventos`, `festivos`, `pqrs`, `respuestas` y `tipos_pqrs`), todas con `rls_activado = true`. La segunda consulta (a la derecha) devuelve 243 días
hábiles para 2026 y 246 para 2027, valores que coinciden con el calendario cargado de festivos.

**Fecha de ejecución.** No consta en la captura.

**Alcance.** Muestra únicamente que RLS está **habilitada**. **No demuestra** una restricción completa de acceso ni una autorización por
dependencia: la conexión administrativa del prototipo tiene privilegios que omiten RLS. El alcance real de las medidas de acceso se
describe en [seguridad/matriz-exposicion.md](../../seguridad/matriz-exposicion.md); el script de activación está en
[datos/01b-activar-rls.sql](../../datos/01b-activar-rls.sql).

## 2. Cálculo de plazos en SQL

**Objetivo.** Verificar que las funciones `sumar_dias_habiles` y `dias_habiles_entre` saltan fines de semana y festivos colombianos.

![Resultado de las funciones de días hábiles en SQL](../../datos/evidencias/02-calculo-plazos-sql.webp)

**Resultado obtenido.**

| Prueba | Entrada | Resultado |
|---|---|---|
| `prueba_1` | 2026-11-06 (viernes) + 15 días hábiles | 2026-11-30 |
| `prueba_2` | 2026-12-04 (viernes) + 10 días hábiles | 2026-12-21 |
| `prueba_3` | 2026-12-18 + 15 días hábiles (cruza el cambio de año) | 2027-01-13 |
| `prueba_4` | Días hábiles entre 2026-11-30 y 2026-12-07 | 5 |

**Fecha de ejecución.** No consta en la captura.

**Alcance.** Cuatro casos puntuales de las funciones de la base de datos. La tabla de resultados esperados y la verificación con las PQRS
radicadas en viernes están en [documentacion/criterios-de-aceptacion.md](../criterios-de-aceptacion.md#3-criterio-1-días-hábiles-desde-un-viernes);
la evidencia 4 contrasta estos mismos valores con la implementación en JavaScript.

## 3. Integridad de los datos de prueba

**Objetivo.** Comprobar el volumen de PQRS de prueba y que las PQRS anónimas no conservan datos identificativos.

![Consulta de integridad de los datos de prueba](../../datos/evidencias/03-integridad-datos-prueba.webp)

**Resultado obtenido.** 35 PQRS, 13 respondidas, 3 anónimas y 0 con fuga de datos (ninguna PQRS anónima tiene nombre, documento, correo
ni teléfono).

**Fecha de ejecución.** No consta en la captura.

**Alcance.** Estado de la base **en el momento de la captura**, anterior a radicaciones posteriores, entre ellas las de las pruebas integrales con el agente. El estado
vigente (40 PQRS, 5 anónimas, 13 respuestas y fuga de datos igual a 0) se encuentra en
[documentacion/criterios-de-aceptacion.md](../criterios-de-aceptacion.md#2-estado-de-la-base-y-pruebas-automáticas).

## 4. Pruebas de días hábiles en JavaScript

**Objetivo.** Verificar el módulo `comun/dias-habiles.js`, que replica en JavaScript el cálculo de días hábiles y de fechas límite.

![Salida de comun/probar-dias-habiles.js](../../comun/evidencias/04-pruebas-dias-habiles-js.webp)

**Resultado obtenido.** Los 19 casos terminan en `OK` y el resumen indica «Todo en orden: 0 fallas». Los casos cubren el número de festivos de
2026 y 2027 (18 en cada año), los festivos trasladados (Reyes, San Pedro), la exclusión de sábados y del 8 de diciembre, las sumas desde
viernes y a través del cambio de año, los días hábiles entre dos fechas, el valor negativo de una fecha vencida y los plazos por tipo de
PQRS (petición 15, solicitud de información 10 y consulta 30 días hábiles).

**Fecha de ejecución.** No consta en la captura. La prueba se repitió el 7 de diciembre de 2026 con el mismo resultado (19 de 19), según
[documentacion/criterios-de-aceptacion.md](../criterios-de-aceptacion.md#2-estado-de-la-base-y-pruebas-automáticas).

**Alcance.** Prueba unitaria sin acceso a la base de datos. Los resultados de fechas coinciden con los de la evidencia 2.

## 5. Consulta de una PQRS desde Claude Desktop

**Objetivo.** Comprobar la herramienta `consultar_pqrs` del servidor MCP administrativo en lenguaje natural y en modo de solo lectura.

![Consulta de PQRS-2026-0002 desde Claude Desktop](../../mcp/evidencias/05-consulta-mcp.webp)

**Resultado obtenido.** El cliente invoca `consultar_pqrs` del servidor `pqrs-villa-esperanza` y devuelve, para `PQRS-2026-0002`: queja,
Secretaría de Obras, asunto «Hueco en la calle 5 frente al colegio», prioridad alta, estado en trámite, fecha límite 2026-11-25
(15 días hábiles de plazo) y 7 días hábiles de mora (vencida). La respuesta indica que los datos de contacto del peticionario no se
devuelven por minimización de datos.

**Fecha de ejecución.** 5 de diciembre de 2026, 1:35 p. m. (reloj del equipo en la captura original).

**Alcance.** Una consulta de lectura sobre un radicado de los datos de prueba. Los días de mora y el estado corresponden a esa fecha. El
servidor y sus pruebas se describen en [mcp/README.md](../../mcp/README.md); la configuración del cliente, en
[mcp/configuracion-claude-desktop.md](../../mcp/configuracion-claude-desktop.md).

## 6. Consulta de PQRS de Salud por vencer

**Objetivo.** Comprobar la consulta «¿Qué PQRS de Salud vencen esta semana?» (criterio de aceptación 4) mediante `listar_por_vencer`.

![Consulta de PQRS de Salud por vencer desde Claude Desktop](../../mcp/evidencias/06-consulta-salud-mcp.webp)

**Resultado obtenido.** El cliente invoca `listar_por_vencer` y responde con dos PQRS de Salud: `PQRS-2026-0026` (queja, fecha límite
2026-12-07, 1 día hábil) y `PQRS-2026-0022` (petición, fecha límite 2026-12-09, 2 días hábiles). Ambas tienen prioridad normal.

**Fecha de ejecución.** 5 de diciembre de 2026, 1:38 p. m. (reloj del equipo en la captura original).

**Alcance.** Resultado **histórico** de esa fecha: la ventana «esta semana» y los días restantes cambian con el día de la consulta. Existe
una segunda ejecución, del 7 de diciembre de 2026 a las 03:36, con la respuesta literal del servidor, documentada en
[mcp/evidencias/consulta-salud-vencen-esta-semana.md](../../mcp/evidencias/consulta-salud-vencen-esta-semana.md); esa ejecución no se repite aquí.

## 7. Control de alertas de vencimiento

**Objetivo.** Comprobar el estado de las alertas de vencimiento: cuántas PQRS están pendientes de alerta, cuántas alertas se registraron y si
existen duplicados por radicado y tipo de alerta.

![Consulta de control de alertas de vencimiento](../../automatizacion/evidencias/07-control-alertas.webp)

**Resultado obtenido.** `alertas_pendientes = 0`, `alertas_registradas = 6` y `alertas_duplicadas = 0`. La consulta de pendientes filtra las
PQRS no respondidas, no vencidas, con 0 a 3 días hábiles restantes y sin alerta enviada.

**Fecha de ejecución.** No consta en la captura. El total de 6 alertas coincide con la ejecución manual del flujo del 4 de diciembre (6 PQRS por
vencer, 4 correos) y con el estado del 7 de diciembre.

**Alcance.** Control de consistencia en la base de datos; no muestra el envío de los correos. La verificación del flujo (ejecución manual y
disparador automático) se documenta en
[automatizacion/README.md](../../automatizacion/README.md#verificación-del-disparador-automático-del-flujo-de-alertas).

## Resultados actuales y evidencias publicadas en otras carpetas

Para evitar duplicaciones, las evidencias siguientes permanecen en su ubicación original:

| Tema | Ubicación |
|---|---|
| Estado actual de la base, pruebas automáticas y los cuatro criterios de aceptación | [documentacion/criterios-de-aceptacion.md](../criterios-de-aceptacion.md) |
| Consulta de Salud del 7 de diciembre (respuesta literal del servidor) | [mcp/evidencias/consulta-salud-vencen-esta-semana.md](../../mcp/evidencias/consulta-salud-vencen-esta-semana.md) |
| Corrección del modelo registrado en la bitácora del agente | [mcp/evidencias/evidencia-modelo-bitacora-0043-0044.md](../../mcp/evidencias/evidencia-modelo-bitacora-0043-0044.md) |
| Prueba de inyección de instrucciones (13 capturas) | [seguridad/prueba-inyeccion.md](../../seguridad/prueba-inyeccion.md) y [`seguridad/evidencias-inyeccion/`](../../seguridad/evidencias-inyeccion/) |
| Pruebas integrales del agente (PQRS 0043 y 0044) | [agente/pruebas-agente-gemini.md](../../agente/pruebas-agente-gemini.md) |
| Medidas de acceso y límites de la RLS | [seguridad/matriz-exposicion.md](../../seguridad/matriz-exposicion.md) |
| Diagramas del proceso y de la arquitectura | [documentacion/diagramas/](../diagramas/README.md) |

## Criterios de publicación

- Se publican únicamente capturas que respaldan una verificación funcional del sistema.
- Las imágenes se recortaron para excluir la barra del navegador (que muestra direcciones y pestañas) y la barra de tareas; se
  comprobó visualmente que ninguna contiene correos personales, teléfonos, credenciales, claves ni identificadores privados.
- No se incluyen capturas de gestión de credenciales, de configuración personal de herramientas ni de versiones anteriores del sistema.
