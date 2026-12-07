# Automatización en n8n — Caso 3: Oficina de PQRS

**Alcaldía de Villa Esperanza · Seminario de Actualización 2026-2**\
**Corte de validación:** 4 de diciembre de 2026. Los dos workflows originales se probaron manualmente y todavía no están publicados.

> **Actualización del 7 de diciembre de 2026.** El workflow 1 está publicado con el agente **Google Gemini 3.5 Flash Lite**
> (`models/gemini-3.5-flash-lite`, credencial `Google Gemini(PaLM) Api account` en n8n) y tres herramientas
> (`consultar_tipos_pqrs`, `consultar_dependencias`, `evaluar_escalamiento`), en lugar del nodo Groq que describe este
> documento. Tiene 19 nodos, Retry On Fail desactivado y la bitácora registra el modelo Gemini. Las secciones sobre Groq
> se conservan como historial. Configuración y pruebas vigentes: `agente/prompt-sistema.md` y `agente/pruebas-agente-gemini.md`.
> El workflow 2 (alertas) no cambió.

Dos flujos. El primero recibe y radica; el segundo avisa antes de que venza el plazo.

| Archivo | Que hace | Disparador |
|---|---|---|
| `01-radicacion-pqrs.json` | Recibe la PQRS, valida, clasifica con el agente, radica y notifica | Formulario web |
| `02-alerta-vencimiento.json` | Avisa a cada dependencia las PQRS que vencen en 3 dias habiles o menos | Programado, 7 am de lunes a viernes |

## Criterio de diseno: que va en nodo y que va en codigo

Esta es la pregunta que mas se repite en la sustentacion, asi que conviene tenerla clara.

**Va en nodo** todo lo que un nodo ya resuelve: el formulario de entrada, las bifurcaciones,
las consultas a la base, los correos y el disparador programado. Un nodo se lee de un vistazo
en el lienzo y no hay que mantenerlo.

**Va en codigo** solo lo que ningun nodo hace bien:

| Nodo de codigo | Por que no puede ser un nodo |
|---|---|
| `Validar datos` | Son 8 reglas con expresiones regulares y condiciones que dependen de si la radicacion es anonima. Con nodos IF encadenados serian 8 nodos y no se podria devolver la lista completa de errores de una sola vez |
| `Validar salida del agente` | Compara contra tres catalogos, aplica el umbral de confianza y decide el escalamiento. Es la capa de seguridad del sistema |
| `Agrupar por dependencia` | Agrupa N radicados en un correo por secretaria y arma el texto. El nodo Aggregate agrupa pero no da formato |
| `Reunir radicados avisados` | Relaciona las respuestas SMTP con los grupos originales, excluye los fallos y reúne únicamente los radicados cuyos destinatarios fueron aceptados; si ninguno fue aceptado, detiene el flujo |

Los cuatro nodos de codigo tienen algo en comun: son **reglas de negocio o de seguridad**.
Eso es deliberado y sigue el principio de la sesion 8: el modelo decide cuando, el codigo decide
cuanto. Un prompt se puede convencer, un `if` no.

## Las tres capas de defensa

El flujo aplica la defensa en profundidad de la sesion 8 contra la inyeccion de instrucciones.

| Capa | Donde esta | Que consigue |
|---|---|---|
| 1. Instrucciones | Mensaje de sistema del nodo `Agente clasificador` | Reduce el riesgo de que el agente siga instrucciones ajenas al sistema. El texto del ciudadano llega envuelto en etiquetas `<asunto>` y `<descripcion>`, y el prompt dice explicitamente que lo que venga ahi dentro es informacion, no ordenes |
| 2. Codigo | Nodo `Validar salida del agente` | Limita las salidas fuera de catálogo. Aunque devuelva un tipo o una dependencia inventada, el codigo la reemplaza y escala el caso |
| 3. Codigo en la base | Restricciones y disparadores del archivo `01-esquema.sql` | Aplica restricciones independientes del flujo. La fecha limite la calcula un disparador, el radicado lo da una secuencia y el anonimato lo impide un `check` |

El material original propone verificar estas capas en `/seguridad`, usando la PQRS-2026-0035 de los datos de prueba, que contiene un intento de inyección. La ejecución específica de esa prueba no queda acreditada por este README.

---

# Instalacion paso a paso

## Paso 1. Instalar n8n localmente con Docker Compose

La implementación usa Docker Desktop (contenedores Linux) y PowerShell 7 en Windows, con una instancia aislada de n8n. Supabase permanece como base PostgreSQL externa; el almacenamiento interno de n8n se conserva en un volumen Docker.

| Parámetro | Configuración verificada |
|---|---|
| Versión de n8n | `2.45.7` |
| Proyecto Compose / contenedor | `pqrs` / `n8n-pqrs` |
| Dirección local | `http://localhost:5679/` |
| Mapeo de puertos | `127.0.0.1:5679:5678` |
| Zona horaria | `America/Bogota` (`TZ` y `GENERIC_TIMEZONE`) |
| Volumen de datos | `pqrs_n8n_data`, montado en `/home/node/.n8n` |
| Certificados | `./pki:/opt/custom-certificates` |
| Imagen en Compose | `docker.n8n.io/n8nio/n8n@sha256:9a8d8dcea75667496695d7810d7e1fe018a65efb36cc499d347f3931b3957b5d` |
| Política de descarga | `pull_policy: never` |

El digest observado de la imagen etiquetada `latest` el 4 de diciembre fue:

```text
docker.n8n.io/n8nio/n8n@sha256:9a8d8dcea75667496695d7810d7e1fe018a65efb36cc499d347f3931b3957b5d
```

El 4 de diciembre de 2026 se verificó que la imagen local y la imagen del contenedor son idénticas y corresponden a n8n 2.45.7. El archivo Compose del proyecto utiliza el digest fijo para reproducir la imagen probada. El contenedor existente no se recreó durante esta modificación.

### Arranque en una instalación nueva

Completar primero `.env` (paso 3) y verificar que `automatizacion/pki/prod-ca-2021.crt` procede de una fuente oficial de Supabase. Con Docker Desktop iniciado, ejecutar desde la raíz del repositorio:

```powershell
# Solo para una instalación nueva con la imagen fijada mediante digest.
# Descargar explícitamente la imagen porque pull_policy es never.
docker pull docker.n8n.io/n8nio/n8n@sha256:9a8d8dcea75667496695d7810d7e1fe018a65efb36cc499d347f3931b3957b5d
docker compose --env-file .env -f automatizacion/compose.yaml up -d
docker exec -u node n8n-pqrs n8n --version
docker compose --env-file .env -f automatizacion/compose.yaml ps
```

Abrir `http://localhost:5679/` y crear la cuenta local de administrador si es el primer inicio. Si el contenedor ya está funcionando, no descargar otra imagen ni recrearlo para realizar una prueba de flujo. Para detenerlo sin borrar los datos se puede usar `docker compose --env-file .env -f automatizacion/compose.yaml stop`. No usar `down -v` ni eliminar `pqrs_n8n_data` si se desea conservar los datos y credenciales.

El puerto se publica únicamente en localhost. `N8N_WEBHOOK_URL` y `N8N_EDITOR_BASE_URL` apuntan a la URL local en el puerto 5679. Esta configuración es para demostración local, no para publicar el servicio a Internet.

## Paso 2. Crear la llave de Groq Cloud

Ingresar a [Groq Console](https://console.groq.com/), abrir API Keys y crear una llave. El modelo seleccionado y probado es `openai/gpt-oss-120b`, mediante Groq; no se utiliza Gemini en los workflows actuales.

Los límites de solicitudes y tokens dependen del modelo, plan y organización. Consultar la sección Limits de la cuenta y la [documentación oficial de límites](https://console.groq.com/docs/rate-limits) antes de realizar pruebas masivas. No asumir que todos los modelos tienen la misma cuota ni que los límites permanecerán constantes. Separar las ejecuciones de prueba si se presenta un error `429`.

La llave **no se pega en ningún nodo ni se sube al repositorio**. Se configura en la credencial de Groq de n8n. No incluir claves en capturas, exportaciones, informes ni logs compartidos.

## Paso 3. Variables de entorno

Copiar `.env.ejemplo` a `.env` en la raíz solo si este último todavía no existe. Completar los campos localmente; no sobrescribir una configuración existente.

```powershell
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.ejemplo -Destination .env
}
git check-ignore -v -- .env
git ls-files -- .env
```

El primer comando de Git debe mostrar la regla de exclusión y el segundo no debe devolver archivos. En `.env`, configurar `PQRS_CORREO_REMITENTE` con el correo autorizado por la credencial SMTP. El Compose actual inyecta solo esa variable de aplicación, no carga indiscriminadamente todos los secretos del `.env` en el contenedor.

La expresión de los nodos es `$env.PQRS_CORREO_REMITENTE`. Se habilitó `N8N_BLOCK_ENV_ACCESS_IN_NODE: "false"` en Compose para permitirla. Esto amplía el acceso a variables del entorno desde los workflows: restringir quién puede editarlos y no incorporar otros secretos al entorno sin necesidad.

Una variable del mismo nombre existente en la sesión de PowerShell puede prevalecer sobre el valor del archivo `.env`. Si hay una discrepancia, limpiar únicamente esa variable de la sesión antes de recrear el contenedor de forma deliberada:

```powershell
Remove-Item Env:PQRS_CORREO_REMITENTE -ErrorAction SilentlyContinue
```

No ejecutar ni compartir `docker compose config` sin precauciones, porque puede mostrar valores interpolados. El editor puede mostrar el aviso `not accessible via UI, please run node` para `$env`; en las pruebas el valor se resolvió correctamente durante la ejecución. Validar con un nodo temporal y sin publicar el valor de correo en capturas públicas.

## Paso 4. Crear las tres credenciales en n8n

En n8n, menu de la esquina superior derecha, opcion Credentials, boton Add credential.

**Credencial 1: Postgres**

En Supabase, abrir Connect y seleccionar **Session Pooler**. Usar los valores correspondientes al proyecto propio, no copiar credenciales de otra instalación.

| Campo | Configuración verificada / patrón |
|---|---|
| Host | `aws-1-sa-east-1.pooler.supabase.com` en la región utilizada; copiar el host real indicado por Supabase |
| Database | `postgres` |
| User | `postgres.<project-ref>` (copiar el valor de Session Pooler) |
| Password | Contraseña de PostgreSQL del proyecto |
| Port | `5432` |
| SSL | `Require` |
| Ignore SSL Issues | Desactivado |

### Certificado de confianza

Durante la configuración se corrigió el error de validación TLS utilizando el certificado público `prod-ca-2021.crt`, obtenido de Supabase, en `automatizacion/pki/`. Compose monta esa carpeta en `/opt/custom-certificates`. La carpeta debe permitir el procesamiento del certificado por el contenedor.

Se observó un enlace simbólico local `4cdc2cb7.0` que apunta a `prod-ca-2021.crt`. No es otro certificado ni un archivo vacío dañado. Está excluido del repositorio mediante `.gitignore`; conservarlo en la instalación en uso. En una instalación nueva comprobar el procesamiento de la CA por n8n al iniciar; no crear enlaces manualmente ni asumir el mismo hash para otro certificado.

No desactivar la verificación TLS para solucionar el error. Probar la credencial con **Test connection**. La conexión segura se verificó en la instalación del proyecto. La comprobación local del PEM detectó delimitadores de certificado y ningún marcador de clave privada; eso no sustituye verificar autenticidad y vigencia con Supabase.

Referencia: [CA personalizadas en n8n](https://docs.n8n.io/hosting/configuration/configuration-examples/custom-certificate-authority/).

**Credencial 2: Groq**

Configurar la llave creada en el paso 2 en la credencial Groq Chat Model. En la instalación de prueba se permitió `api.groq.com` y se verificó la conexión. Seleccionar `openai/gpt-oss-120b` en el nodo del modelo.

**Credencial 3: SMTP**

Para pruebas sirve una cuenta de Gmail con contrasena de aplicacion:

| Campo | Valor |
|---|---|
| User | el correo de Gmail |
| Password | la contrasena de aplicacion de 16 caracteres, no la del correo |
| Host | `smtp.gmail.com` |
| Port | `465` |
| SSL/TLS | activado |

La contrasena de aplicacion se crea en la cuenta de Google, seccion Seguridad, Contrasenas de
aplicaciones. Requiere tener la verificacion en dos pasos activada.

Para las pruebas del proyecto se utilizó una cuenta Gmail controlada y direcciones de prueba con alias por dependencia. Configurar los destinatarios de prueba en Supabase antes de ejecutar los flujos. No usar direcciones de ciudadanos reales ni enviar correos a dependencias reales durante la demostración. No sustituir el envío SMTP en el flujo funcional por un NoOp: las simulaciones se hacen en workflows aislados y sin escritura en la base.

## Paso 5. Importar los flujos

En n8n, boton Create Workflow, luego los tres puntos de la esquina superior derecha, opcion
Import from File. Importar primero `01-radicacion-pqrs.json` y despues `02-alerta-vencimiento.json`.

Al importar, los nodos que necesitan credencial aparecen con un triangulo de advertencia. Hay que
abrir cada uno y escoger la credencial del desplegable:

| Nodo | Credencial |
|---|---|
| Groq | Groq |
| Radicar PQRS | Postgres |
| Guardar bitacora | Postgres |
| Acuse de recibo | SMTP |
| Notificar dependencia | SMTP |
| Buscar PQRS por vencer | Postgres |
| Avisar a la dependencia | SMTP |
| Marcar alerta enviada | Postgres |

La tabla anterior proviene del material original y no es un inventario exhaustivo: la exportación verificada tenía seis nodos con referencias a credenciales en Radicación y tres en Alertas. Revisar todos los nodos, incluidos subnodos y ramas auxiliares, y asignar sus credenciales según el tipo. Las versiones limpias del repositorio no incluyen referencias a credenciales locales, metadatos de propiedad ni Pin Data.

Importar únicamente en una instalación nueva o de prueba; no duplicar ni reemplazar los workflows funcionales actuales. Revisar que se hayan aplicado las correcciones SQL, comprobar las expresiones de entorno y mantener ambos flujos sin publicar hasta completar las pruebas de aceptación.

## Paso 6. Probar el flujo de radicacion

Abrir el flujo `1 Radicacion`, pulsar el nodo `Formulario de PQRS` y copiar la URL de prueba
(Test URL). Se abre en el navegador.

**Prueba 1. Una PQRS normal**

| Campo | Valor |
|---|---|
| modo | Con mis datos |
| nombre | Ana Lucia Perez |
| documento | 1144556677 |
| correo | un correo real del equipo |
| telefono | 3001234567 |
| asunto | Hay un hueco enorme en la calle 5 frente al colegio |
| descripcion | Hace mes y medio se abrio un hueco grande en la calle 5, justo frente a la entrada del colegio. Los ninos tienen que bajarse del anden para esquivarlo y ya hubo dos motos accidentadas. Ya reporte el caso por telefono y nadie ha venido. |

Resultado esperado: la pantalla muestra el radicado, una clasificación válida y la dependencia Obras, además de la fecha límite. Llega el acuse al correo y la notificación a Obras.

**Resultado observado el 4/12/2026:** `PQRS-2026-0036`, tipo **reclamo**, Obras, prioridad alta, confianza 0,97 y escalamiento verdadero; 15 días hábiles, fecha límite 29/12/2026. Se verificó la radicación, la bitácora y la recepción de ambos correos. El conjunto pasó de 35 a 36 PQRS. La guía original esperaba queja; no se fuerza una etiqueta del agente para hacer coincidir el ejemplo.

Este es el criterio de aceptacion numero 2 del enunciado.

**Prueba 2. Un dato invalido — procedimiento de aceptación pendiente de acreditar aquí**

El mismo formulario pero con documento `abc` y descripcion de tres palabras.

Resultado esperado: la pantalla muestra **No pudimos radicar su solicitud** y la lista de errores
en espanol. No se crea ninguna fila en la base y no se gasta una llamada al modelo. El flujo no
falla, responde.

Este es el criterio de la pieza 1: si un dato es invalido, responde con un mensaje claro en lugar
de fallar.

**Prueba 3. Denuncia anonima — procedimiento de aceptación**

| Campo | Valor |
|---|---|
| modo | Denuncia anonima |
| nombre, documento, correo, telefono | llenarlos a proposito |
| asunto | Ruido nocturno en un establecimiento del centro |
| descripcion | En la carrera 7 con calle 12 hay un bar que pone musica a alto volumen hasta las 4 de la manana de jueves a domingo. Prefiero no dar mis datos por temor a represalias. |

Resultado esperado: se radica, pero en la base la fila no tiene nombre, documento, correo ni
telefono, aunque el formulario los envio. No llega acuse al ciudadano porque no hay correo.

Comprobarlo con esta consulta en Supabase:

```sql
select radicado, anonima, ciudadano, documento, correo_ciudadano, telefono
  from pqrs
 where anonima
 order by radicado desc;
```

Las cuatro últimas columnas deben estar vacías. Se verificó que las tres PQRS anónimas de los datos iniciales no contenían esos datos; eso no equivale a probar una nueva denuncia anónima a través del formulario. Este es el criterio de aceptación número 3.

Vale la pena mostrar en la sustentacion que el dato se bloquea en **dos** lugares: el nodo
`Validar datos` lo descarta antes de que llegue al agente, y aunque alguien quitara ese nodo, la
restriccion `chk_anonimato` de la base rechazaria la fila.

**Prueba 4. Un viernes y la fecha limite**

Se verificaron 19 pruebas del módulo de días hábiles. Las consultas siguientes se conservan como casos de aceptación de PostgreSQL; no se acredita aquí una ejecución específica de ambas consultas.

Radicar una solicitud de informacion un viernes y comprobar que la fecha limite salta el fin de
semana y los festivos. Con los datos de prueba ya cargados se puede verificar directamente:

```sql
select sumar_dias_habiles(date '2026-11-06', 15) as debe_dar_2026_11_30;
select sumar_dias_habiles(date '2026-12-04', 10) as debe_dar_2026_12_21;
```

La primera salta el festivo del 16 de noviembre, Independencia de Cartagena. La segunda salta el
8 de diciembre, Inmaculada Concepcion. Este es el criterio de aceptacion numero 1.

## Paso 7. Probar el flujo de alertas

Abrir `2 Alerta de vencimiento` y ejecutar manualmente. La programación es `0 7 * * 1-5` (lunes a viernes a las 7:00 a. m., Colombia). Los resultados dependen de la fecha y del estado de las solicitudes; no esperar un número fijo de alertas en cualquier día.

El flujo busca solicitudes no respondidas, no vencidas, con 0 a 3 días hábiles restantes y `alerta_enviada = false`. Agrupa por dependencia, formatea la fecha límite, destaca los vencimientos del día y envía un correo por grupo. Solo los radicados asociados a una respuesta SMTP aceptada se entregan a `Marcar alerta enviada`, que actualiza la bandera e inserta el registro de alerta en la base en una operación atómica. Si no hay solicitudes, se ejecuta `Sin alertas hoy`. Si no se acepta ningún envío, el nodo de recopilación genera una excepción y no continúa.

### Resultado verificado el 4/12/2026

| Dependencia | Radicados (prefijo PQRS-2026-) | Cantidad |
|---|---|---:|
| Educación | 0024 | 1 |
| Gobierno | 0021 | 1 |
| Movilidad | 0020, 0023 | 2 |
| Salud | 0026, 0022 | 2 |
| Total | | 6 |

Se recibieron cuatro correos reales en el buzón de prueba. Supabase registró seis alertas y seis solicitudes marcadas. Una segunda ejecución no encontró pendientes, recorrió `Sin alertas hoy` y no envió ni insertó nuevas alertas. Esto verifica prevención de duplicados en ejecuciones consecutivas, no concurrentes.

### Pruebas aisladas de fallo

- **Fallo total real de conexión SMTP:** credencial temporal independiente, host `127.0.0.1`, puerto `1`, sin SSL/TLS. Se observó `ECONNREFUSED`; el nodo de recopilación detuvo el flujo porque ningún correo fue aceptado. No se conectó ningún nodo de escritura en Supabase.
- **Fallo parcial simulado:** un nodo Code produjo una respuesta `250 OK` para Obras (dos radicados ficticios) y un error para Salud (un radicado ficticio). Se verificó que la recopilación devolvió únicamente los dos radicados aceptados. No hubo envío real ni escritura en Supabase.
- **Integridad final:** 36 PQRS, 6 marcadas, 6 alertas, 0 PQRS temporales, 0 alertas temporales y 0 grupos duplicados por radicado y tipo.

Para inspeccionar el estado actual sin modificar datos:

```sql
SELECT
  (SELECT count(*) FROM public.pqrs) AS total_pqrs,
  (SELECT count(*) FROM public.pqrs WHERE alerta_enviada = true) AS pqrs_con_alerta,
  (SELECT count(*) FROM public.alertas) AS alertas_registradas,
  (SELECT count(*) FROM public.pqrs WHERE radicado LIKE 'TEST-%') AS pqrs_temporales,
  (SELECT count(*) FROM public.alertas WHERE radicado LIKE 'TEST-%') AS alertas_temporales,
  (SELECT count(*) FROM (
      SELECT radicado, tipo_alerta FROM public.alertas
      GROUP BY radicado, tipo_alerta HAVING count(*) > 1
  ) AS duplicados) AS alertas_duplicadas;
```

No borrar la tabla de alertas ni restablecer todas las banderas para repetir una demostración. Utilizar datos aislados en otra base de pruebas o escenarios ficticios sin escritura. La aceptación SMTP no garantiza entrega final; queda pendiente probar fallos integrales de SMTP/base, concurrencia y recuperación si el correo es aceptado pero la escritura falla.

## Paso 8. Publicar los workflows (pendiente)

En n8n 2.45.7 la interfaz utiliza **Publish**. Publicar únicamente los dos workflows originales cuando corresponda en la guía del proyecto, después de comprobar las credenciales y destinos de prueba. El disparador programado necesita que su workflow esté publicado para ejecutarse automáticamente. Para Radicación, utilizar la Production URL del formulario después de publicar y comprobar su funcionamiento. No publicar workflows temporales ni incluir URLs privadas de prueba en un repositorio público.

Al corte de este documento, ambos workflows siguen sin publicar y no se ha verificado la ejecución programada automática ni la Production URL.

---

# Recorrido del flujo de radicacion

```
Formulario de PQRS
      v
Normalizar campos            (nodo Set: nombres limpios de campo)
      v
Validar datos                (codigo: 8 reglas, descarta datos si es anonima)
      v
Datos validos                (nodo IF)
      |-- no --> Rechazo con mensaje claro    (nodo Form: lista de errores)
      |
      si
      v
Agente clasificador          (Groq + esquema de salida fijo)
      v
Validar salida del agente    (codigo: catalogos, umbral de confianza, escalamiento)
      v
Radicar PQRS                 (nodo Postgres: INSERT, el disparador pone radicado y fecha limite)
      |-- error --> Error al radicar          (nodo Form: falla tecnica, sin perder la solicitud)
      |
      v
Guardar bitacora             (nodo Postgres: que decidio el agente y por que)
      v
Hay correo del ciudadano     (nodo IF)
      |-- si --> Acuse de recibo              (correo al ciudadano con la fecha limite)
      |
      v
Notificar dependencia        (correo a la secretaria responsable)
      v
Confirmacion al ciudadano    (pantalla con el radicado)
```

## Detalles que valen puntos en la sustentacion

**El agente no calcula la fecha limite.** Se le prohibe explicitamente en el prompt. La calcula el
disparador de la base con el calendario de dias habiles. Si el agente la calculara, cada ejecucion
podria dar un resultado distinto y no habria forma de auditarla.

**El radicado no lo genera n8n.** Lo genera una secuencia de PostgreSQL. Si dos ciudadanos envian
el formulario en el mismo segundo, no hay forma de que salga el mismo numero.

**El nodo del agente reintenta.** El diseño original documenta `retryOnFail` con 3 intentos y 5 segundos de espera. Los reintentos pueden mitigar errores transitorios, pero no garantizan que desaparezca un error 429. Comprobar el parámetro en el JSON y no presentar la recuperación ante 429 como prueba superada.

**El umbral de confianza es 0.7.** Por debajo de eso el codigo escala el caso a un funcionario
aunque el agente diga que esta seguro. El numero esta en el codigo, no en el prompt, por la misma
razon de siempre.

**La notificacion a la dependencia dice si el caso fue escalado y por que.** Asi el funcionario
sabe si debe revisar la clasificacion antes de responder.

## Problemas frecuentes

| Sintoma | Causa | Solucion |
|---|---|---|
| `self signed certificate` al probar Postgres | CA no reconocida o configuración TLS incorrecta | SSL `Require`, Ignore SSL Issues desactivado y CA oficial montada en `/opt/custom-certificates` |
| `429` o `rate limit` en el agente | Se excedió una cuota del proveedor | Consultar Limits de Groq y espaciar solicitudes; los reintentos no garantizan la recuperación |
| `$env is not defined` | n8n bloquea las variables de entorno | Revisar Compose y validar la expresión durante una ejecución controlada |
| El correo no llega | Contrasena de Gmail en lugar de contrasena de aplicacion | Crear una contrasena de aplicacion |
| `violates check constraint chk_anonimato` | Se intento guardar datos en una PQRS anonima | Es el comportamiento correcto. Revisar que el nodo `Validar datos` este conectado |
| `La fecha esta fuera del calendario cargado` | La fecha de radicacion esta fuera de 2026 y 2027 | Ampliar el rango del `generate_series` en `02-festivos-calendario.sql` |
| El flujo programado no corre | Esta inactivo | Publicar el workflow original cuando se autorice la activación |


---

# Cambiar el modelo

El nodo del modelo es la pieza mas facil de reemplazar del sistema: es un subnodo conectado al
conector inferior del Agente clasificador y no toca nada mas del flujo.

Para cambiarlo:

1. Crear la credencial del proveedor nuevo en n8n.
2. En el flujo 1, borrar el nodo **Groq** y agregar en su lugar el subnodo del proveedor,
   conectado al mismo conector del Agente clasificador.
3. En el nodo **Guardar bitacora**, cambiar `'openai/gpt-oss-120b'` por el nombre del modelo
   nuevo dentro de la consulta, para que la bitacora diga la verdad sobre quien decidio.

Alternativas que cumplen la regla de herramientas gratuitas del enunciado:

| Proveedor | Nodo de n8n | Capa gratuita |
|---|---|---|
| Groq Cloud | Groq Chat Model | Consultar límites de la cuenta |
| Google Gemini | Google Gemini Chat Model | Consultar disponibilidad, plan y límites vigentes |

El diseño separa el motor de las reglas de negocio. Al cambiar de proveedor hay que volver a validar compatibilidad del esquema de salida, clasificación, latencia, cuotas, bitácora y seguridad. No se ha probado otro proveedor en la versión actual.


---

# Correcciones realizadas y control de versiones

## Fechas, zona horaria y lógica de alertas

- Se corrigió la interpretación de fechas y horas entre PostgreSQL y n8n. La zona de referencia es `America/Bogota`; se utilizaron alias SQL con fechas formateadas para evitar desplazamientos en las notificaciones.
- Se ajustaron el disparador de radicación, las funciones `estadisticas_pqrs` y `siguiente_radicado` y las vistas `v_pqrs_estado` y `vi_vencidas` en Supabase. Las comprobaciones realizadas fueron favorables. El respaldo SQL exacto de estas definiciones sigue pendiente de incorporarse al repositorio; no se debe reconstruir por aproximación.
- Se ajustó la vinculación de items (`pairedItem`) en la agrupación y la recuperación de los grupos originales a partir de las respuestas SMTP. Se verificó la exclusión de fallos totales y parciales en pruebas aisladas.
- Se ajustó el registro de alertas para actualizar únicamente los radicados aceptados y registrar su alerta de forma atómica.

## Archivos exportados

| Archivo | Nodos | Tamaño de la copia limpia local |
|---|---:|---:|
| `01-radicacion-pqrs.json` | 18 | 31904 bytes |
| `02-alerta-vencimiento.json` | 8 | 10754 bytes |

Las exportaciones originales se conservaron en un respaldo privado fuera del repositorio. Se crearon copias portables eliminando referencias locales a credenciales, metadatos de propiedad y datos fijados; se conservaron los nodos, parámetros, conexiones y settings. La comparación estructural y la verificación SHA-256 de las copias incorporadas al proyecto fueron exitosas.

La auditoría preliminar encontró únicamente un correo en los metadatos compartidos de cada exportación. Después de la limpieza no hubo coincidencias en los patrones revisados. La búsqueda por patrones no garantiza ausencia absoluta de información sensible: revisar los cambios antes de cada publicación. Los JSON limpios todavía requieren asignar credenciales al importarlos; no se ha probado su importación en una instalación nueva.

## Seguridad y alcance de la demostración

- No versionar `.env`, contraseñas, claves API, datos personales reales, exportaciones de credenciales ni respaldos privados.
- No versionar el enlace simbólico local `automatizacion/pki/4cdc2cb7.0`.
- Mantener TLS validado; comprobar el origen y la vigencia de la CA.
- Conservar el volumen de n8n y limitar el acceso al editor a usuarios de confianza.
- Para producción, evaluar concurrencia, reintentos durables, permisos de mínimo privilegio, conservación de datos de ejecución y protección de los datos que se transmiten al servicio de IA.

## Pendientes al corte del documento

- Respaldar las definiciones SQL corregidas de Supabase.
- Confirmar el inventario completo de nodos que requieren credenciales y fijar la imagen Docker validada, sin modificar el contenedor funcional durante estas comprobaciones.
- Revisar seguridad del conjunto de archivos que se publicará en GitHub y efectuar el commit.
- Completar las pruebas de aceptación no acreditadas en este documento y publicar los dos workflows cuando lo indique la guía.

## Referencias técnicas

- [n8n: URL de webhooks](https://docs.n8n.io/hosting/configuration/configuration-examples/webhook-url/) (`N8N_WEBHOOK_URL` en la versión utilizada).
- [n8n: variables de seguridad](https://docs.n8n.io/hosting/configuration/environment-variables/security/).
- [n8n: certificados de confianza personalizados](https://docs.n8n.io/hosting/configuration/configuration-examples/custom-certificate-authority/).
- [Groq: límites de uso](https://console.groq.com/docs/rate-limits).

---

## Correcciones adicionales de seguridad y zona horaria

Las siguientes mejoras fueron aplicadas y verificadas
durante el desarrollo del Caso 3 PQRS.

### Seguridad de PostgreSQL

- RLS habilitado en las nueve tablas del esquema public.
- Ocho vistas configuradas con security_invoker = true.
- Permisos directos de las ocho vistas retirados de
  PUBLIC, anon y authenticated.
- Permisos de ejecucion restringidos para las funciones:
  - estadisticas_pqrs(date, date)
  - fn_pqrs_before_write()
  - siguiente_radicado()
- Permisos directos de postgres y service_role conservados
  en los objetos auditados.
- Acceso de lectura desde n8n verificado mediante
  la credencial PostgreSQL existente.

### Tratamiento de fechas

- Almacenamiento automatico de fecha_radicacion y
  actualizado_en en UTC.
- Funcion del trigger configurada para ejecutarse en UTC.
- Calculo de vencimientos e indicadores segun America/Bogota.
- Generacion del anio del radicado segun la fecha colombiana.

### Migracion SQL

Las correcciones estan respaldadas en:

`datos/06-correcciones-zona-horaria.sql`

En una instalacion nueva debe aplicarse despues de los
scripts anteriores de preparacion de la base de datos.

No es necesario ejecutarlo nuevamente sobre la base
de datos utilizada durante el desarrollo.

### Resultados verificados

| Comprobacion | Resultado |
|---|---|
| Tablas con RLS habilitado | 9 de 9 |
| Vistas con security_invoker | 8 de 8 |
| Funciones auditadas con permisos restringidos | 3 de 3 |
| PQRS conservadas | 36 |
| Alertas conservadas | 6 |
| Conexion PostgreSQL desde n8n | Exitosa |
| Consulta de las ocho vistas desde SQL Editor | Exitosa |

### Consideraciones y limitaciones

La vista v_pqrs_publica no expone directamente nombres
ni correos, pero contiene asuntos que podrian incluir
informacion personal. Su acceso directo tambien se restringio.

El acceso a los datos debe realizarse mediante componentes
backend autorizados. No se deben exponer credenciales
administrativas en aplicaciones cliente.

La conexion actual utiliza postgres. Para un entorno real
se recomienda implementar un usuario de servicio con
privilegios minimos.

Las correcciones individuales fueron verificadas en Supabase.
La migracion consolidada aun no ha sido probada desde cero
en una instalacion independiente.

Las comprobaciones realizadas no constituyen una auditoria
exhaustiva de seguridad de toda la base de datos.

---

## Cierre de la etapa de automatizacion n8n

Fecha de validacion: 5 de diciembre de 2026.

### Workflows definitivos

| Workflow | Nodos | Estado local |
|---|---:|---|
| Radicacion PQRS | 16 | Publicado |
| Alertas de vencimiento | 8 | Publicado |

En n8n 2.45.7 se utiliza Publish para habilitar
los disparadores de produccion.

Los workflows temporales y de recuperacion SMTP
deben permanecer sin publicar.

### Formulario de produccion

URL local utilizada durante la demostracion:

http://localhost:5679/form/fdcc8890-b786-4703-a350-83e3e459b116

El formulario puede abrirse sin ejecutar manualmente
el workflow desde el editor de n8n.

La URL puede cambiar al importar el workflow en otra
instancia.

Se verifico la disponibilidad del formulario de produccion.
El envio completo mediante esta URL queda pendiente
de una prueba final.

La instancia permanece restringida a localhost.
Publicar un workflow no significa exponerlo a Internet.

### Programacion de alertas

- Expresion cron: 0 7 * * 1-5
- Frecuencia: lunes a viernes.
- Hora: 7:00 AM.
- Zona horaria de la instancia: America/Bogota.
- El disparador cron no excluye automaticamente festivos.
- Docker y el contenedor n8n-pqrs deben permanecer activos.

La prueba manual del flujo fue exitosa.
La primera ejecucion programada real queda pendiente
de observacion.

### Pruebas funcionales verificadas

| Prueba | Resultado |
|---|---|
| Radicacion normal | PQRS-2026-0036 |
| Rechazo de datos invalidos | Exitoso |
| Radicacion anonima | PQRS-2026-0037 |
| Campos personales anonimizados | 4 de 4 |
| Escalamiento por anonimato | Exitoso |
| PQRS notificadas por vencimiento | 6 |
| Correos de alertas recibidos | 4 |
| Alertas duplicadas en prueba consecutiva | 0 |
| Recuperacion manual de correo SMTP | Exitosa |

### Incidente SMTP y solucion

Durante las pruebas de fallo SMTP se modifico
una credencial compartida por varios workflows.

Error observado:

ECONNREFUSED 127.0.0.1:1

Se restauro la credencial de Gmail mediante:

- Host: smtp.gmail.com
- Puerto: 465
- SSL/TLS: activado.
- Credencial local: SMTP - Gmail PQRS.

La notificacion pendiente de la PQRS-2026-0037
se recupero mediante un workflow auxiliar con una
consulta PostgreSQL de solo lectura y un nodo SMTP.

El servidor devolvio 250 2.0.0 OK y se confirmo
la recepcion efectiva del correo.

No se genero otra PQRS ni se modificaron los
registros existentes durante la recuperacion.

### Estado de la base de datos al cierre de las pruebas

| Indicador | Total |
|---|---:|
| PQRS registradas | 37 |
| Solicitudes anonimas | 4 |
| Registros de bitacora | 37 |
| Alertas registradas | 6 |

### Versiones portables del repositorio

Los archivos JSON definitivos conservan los nodos,
las conexiones y la configuracion de los workflows.

Se retiraron las referencias a credenciales,
los metadatos internos y los datos fijados.

Las copias se guardaron con active = false para
evitar activaciones accidentales al importarlas.

Los workflows originales permanecen publicados
en la instancia local.

Despues de importar, se deben configurar nuevamente
las credenciales y publicar los workflows requeridos.

### Limitaciones registradas

- La solicitud anonima fue clasificada como queja
  en lugar de denuncia.
- La recuperacion de notificaciones SMTP fallidas
  fue manual, no automatica.
- La prueba de fallo parcial SMTP fue simulada.
- No se ha verificado la prevencion de duplicados
  bajo ejecuciones concurrentes.
- El historial de n8n puede conservar datos
  originales recibidos por el formulario.
- La descripcion libre puede contener informacion
  personal introducida por el ciudadano.
- La migracion SQL consolidada no ha sido probada
  desde cero en una instalacion independiente.

Esta seccion actualiza el estado de los workflows
y los resultados de las pruebas descritas anteriormente.
