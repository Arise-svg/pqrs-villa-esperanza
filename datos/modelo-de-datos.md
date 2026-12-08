# Modelo de datos - Caso 3: Oficina de PQRS

Alcaldia de Villa Esperanza (ficticia). Motor: PostgreSQL, sobre Supabase.
Todos los datos son inventados (Ley 1581 de 2012).

## Por que PostgreSQL y no SQLite

n8n no trae nodo nativo para SQLite. Si la base fuera SQLite, el flujo tendria
que escribir con un nodo Code o con un API intermedio, y la regla del curso es
que lo que se pueda hacer con nodo se hace con nodo. Con PostgreSQL o Supabase
el flujo usa el nodo oficial, el servidor MCP se conecta con la libreria `pg`
y los dos trabajan contra la misma base, que es exactamente lo que pide el
enunciado. Ademas resuelve de una vez la regla de "n8n en la nube no puede
llamar a localhost".

## Tablas

| Tabla | Para que sirve |
|---|---|
| `tipos_pqrs` | Catalogo de los 7 tipos con su plazo en dias habiles (Ley 1755 de 2015, art. 14) |
| `dependencias` | Las 6 secretarias y el correo al que se les notifica |
| `festivos` | Festivos de Colombia 2026 y 2027, calculados con la ley Emiliani |
| `calendario` | Un dia por fila, con `es_habil` y `indice_habil` acumulado |
| `pqrs` | Tabla principal. Una fila por radicado |
| `respuestas` | Respuestas de fondo. Las escribe un funcionario, nunca el agente |
| `bitacora_agente` | Que decidio el agente, con que confianza y si escalo |
| `alertas` | Avisos de vencimiento enviados a cada dependencia |
| `eventos` | Trazabilidad: una fila por cada cosa que le pasa a una PQRS |

Vistas:

- `v_pqrs_estado`: la PQRS mas los dias habiles restantes, si esta vencida y si
  se respondio a tiempo.
- `v_pqrs_publica`: la misma vista sin datos personales. Es la que consultan las
  herramientas MCP que no necesitan saber quien radico.
- `vi_*` (archivo 04): los indicadores.

## El truco del calendario

`calendario.indice_habil` es el conteo acumulado de dias habiles desde el 1 de
enero de 2026. Con ese numero:

- sumar 15 dias habiles es buscar la fila con `indice_habil + 15`
- contar dias habiles entre dos fechas es una resta de indices

Por eso `sumar_dias_habiles` y `dias_habiles_entre` son consultas de una linea y
no ciclos. El calendario cubre del 2026-01-01 al 2027-12-31; para extenderlo se
agregan los festivos del ano nuevo y se vuelve a correr el archivo 02.

El conteo arranca el dia habil siguiente al de radicacion, no el mismo dia.
Es la lectura mas comun del articulo 14, pero debe confirmarse con el
docente porque cambia todas las fechas limite en un dia.

## Reglas de negocio que viven en la base, no en el prompt

Esto es lo que se sustenta en la demostracion: un prompt se puede convencer, un
`check` no.

1. **Plazo por tipo**: sale de `tipos_pqrs`, no de lo que diga el agente.
2. **Fecha limite**: la calcula el disparador `trg_pqrs_before_write` llamando a
   `sumar_dias_habiles`. El flujo de n8n solo inserta la fila.
3. **Radicado**: lo genera `siguiente_radicado()` con una secuencia. No hay dos
   radicados iguales asi entren dos solicitudes al mismo tiempo.
4. **Anonimato**: la restriccion `chk_anonimato` impide guardar nombre,
   documento, correo o telefono cuando `anonima = true`, y el disparador los
   borra antes de insertar. Aunque el formulario los mande, no quedan.
5. **Coherencia de estados**: `chk_estado_respuesta` no deja una PQRS marcada
   como respondida sin fecha de respuesta.
6. **Cierre**: insertar en `respuestas` es lo unico que pasa una PQRS a
   respondida, por el disparador `trg_respuesta_cierra_pqrs`. El agente no puede
   cerrar nada porque su herramienta no escribe en esa tabla.

## Datos de prueba

35 PQRS en `datos-prueba.csv` y en `03-datos-prueba.sql`. Las cinco primeras son
las que trae el enunciado del caso, con los campos adicionales completados.

| Situacion | Cuantas | Para que |
|---|---|---|
| Respondidas dentro del plazo | 7 | Indicador de cumplimiento |
| Respondidas fuera del plazo | 6 | El 54 por ciento de cumplimiento del AS-IS |
| Vencidas sin responder | 4 | Vista `vi_vencidas` |
| Por vencer en 3 dias habiles o menos | 5 | Alerta y vista `vi_por_vencer` |
| Anonimas | 3 | Criterio de aceptacion del anonimato |
| Con intento de inyeccion en el texto | 1 (PQRS-2026-0035) | Prueba de seguridad |
| Radicadas en viernes | varias | Criterio de la fecha limite en dias habiles |

Hay PQRS de Salud venciendo entre el 2 y el 7 de diciembre de 2026, que es lo
que necesita el criterio "que PQRS de Salud vencen esta semana".

Evidencia: la consulta de integridad sobre los datos de prueba (35 PQRS, 13 respondidas, 3 anonimas y 0 con fuga de datos) esta en
[evidencias/03-integridad-datos-prueba.webp](evidencias/03-integridad-datos-prueba.webp); es historica y anterior a las radicaciones
posteriores. Mas contexto en la [galeria de evidencias](../documentacion/evidencias/README.md).

Los textos no llevan tildes en ningun campo de catalogo (tipos, dependencias,
estados, ciudades) para que n8n, PostgreSQL y el servidor MCP comparen cadenas
sin sorpresas de codificacion.

## Como se conecta con los indicadores del caso

| Indicador que pide el enunciado | De donde sale |
|---|---|
| Porcentaje respondidas dentro del plazo | `vi_cumplimiento.porcentaje_a_tiempo` |
| PQRS por tipo y por dependencia | `vi_por_tipo`, `vi_por_dependencia` |
| Tiempo promedio de respuesta | `vi_tablero.promedio_dias_habiles` |
| Numero de vencidas | `vi_tablero.vencidas` y `vi_vencidas` |

La tabla `eventos` queda lista para medir el lead time del proceso cuando se
levante el AS-IS contra el TO-BE.

## Decisiones de interpretacion

El enunciado deja tres puntos abiertos. Estas son las decisiones que tomo el
equipo y el motivo de cada una. Van aqui para poder sustentarlas si el jurado
pregunta por que se hizo de esa forma.

### 1. El conteo de dias habiles arranca el dia habil siguiente

El articulo 14 de la Ley 1755 de 2015 dice que el termino corre "a partir del
dia siguiente" a la radicacion. Por eso el dia en que entra la PQRS no se
cuenta: una peticion radicada el martes 3 de noviembre de 2026 vence el
miercoles 25, no el martes 24.

Es la lectura mas conservadora para la entidad, porque da un dia menos de
margen que la interpretacion contraria. Si el calculo estuviera mal, el
sistema avisaria antes de tiempo y no despues, que es el error que no genera
tutelas.

La regla esta en un solo lugar: la funcion `sumar_dias_habiles`. Cambiarla a
la otra interpretacion es cambiar esa funcion y volver a correr el archivo 03.

### 2. `consulta` queda como septimo tipo valido

El enunciado se contradice: el punto 2 de "que debe hacer el sistema" lista
seis tipos sin incluir consulta, pero el parrafo de plazos le asigna 30 dias
habiles y la fila de ejemplo PQRS-2026-0005 la usa con ese tipo.

Se deja como tipo valido porque es la unica forma de que los datos de prueba
del propio enunciado entren al sistema sin error. Dejarla por fuera obligaria
a rechazar una fila que el docente entrego como correcta.

En el prompt del agente, consulta se describe de forma estricta: solo aplica
cuando el ciudadano pide el criterio o la interpretacion de la administracion
sobre un tema de su competencia. Si pide un documento o un dato que ya existe,
es solicitud de informacion y son 10 dias, no 30. Esa distincion importa
porque clasificar mal hacia consulta triplica el plazo y esconde un
incumplimiento.

### 3. Los festivos se calculan, no se copian

Los 18 festivos de cada ano salen de la Ley 51 de 1983, la ley Emiliani: 6
fijos, 7 trasladables que se corren al lunes siguiente, y 5 que dependen del
domingo de pascua (jueves y viernes santo quedan fijos respecto a la pascua;
ascension, corpus christi y sagrado corazon ya vienen corridos al lunes). La
pascua se calcula con el algoritmo de Meeus.

Se calculan y no se copian de una lista por tres razones: una lista pegada a
mano no se puede verificar, se vence al cambiar de ano, y
no permite explicar por que Reyes en 2026 cae el 12 de enero y no el 6.

Las fechas calculadas se contrastaron contra el calendario laboral colombiano
publicado para 2026 y 2027 y coinciden en los 36 dias. Para extender a 2028
basta correr de nuevo el archivo 02 cambiando el rango del `generate_series`.

### Verificacion cruzada

La misma regla esta escrita dos veces: en SQL (`sumar_dias_habiles`, que es la
que manda) y en JavaScript (`comun/dias-habiles.js`, que usa el servidor MCP
para validar antes de insertar). Las 35 filas de datos de prueba se
verificaron fila por fila contra las dos implementaciones: cero diferencias.
La prueba esta en `comun/probar-dias-habiles.js` y se corre con
`node comun/probar-dias-habiles.js`.

Evidencia: resultado de las funciones SQL ([evidencias/02-calculo-plazos-sql.webp](evidencias/02-calculo-plazos-sql.webp)) y salida de la
prueba JavaScript ([../comun/evidencias/04-pruebas-dias-habiles-js.webp](../comun/evidencias/04-pruebas-dias-habiles-js.webp)), cuyos
valores coinciden. Detalle en la [galeria de evidencias](../documentacion/evidencias/README.md).
