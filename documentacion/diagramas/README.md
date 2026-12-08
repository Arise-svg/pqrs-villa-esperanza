# Galería de diagramas

Sistema de gestión de PQRS de la Alcaldía de Villa Esperanza (entidad ficticia del escenario académico). Los diez diagramas
describen el proceso antes y después de la solución, los subprocesos automatizados, la arquitectura tecnológica, la seguridad y los
indicadores. Las imágenes están en [`png/`](png/).

Las cifras del escenario (unas 40 PQRS diarias y 53,8 % de respuestas a tiempo) corresponden al caso académico y a datos de prueba
ficticios, no a una entidad real.

| N.º | Diagrama |
|---|---|
| 1 | [Diagrama AS-IS](#1-diagrama-as-is) |
| 2 | [Análisis del cuello de botella](#2-análisis-del-cuello-de-botella) |
| 3 | [Verbo TO-BE](#3-verbo-to-be) |
| 4 | [Diagrama TO-BE general](#4-diagrama-to-be-general) |
| 5 | [Subproceso de radicación](#5-subproceso-de-radicación-de-una-pqrs) |
| 6 | [Subproceso de alertas de vencimiento](#6-subproceso-de-alertas-de-vencimiento) |
| 7 | [Arquitectura tecnológica](#7-arquitectura-tecnológica) |
| 8 | [Capas de seguridad](#8-capas-de-seguridad) |
| 9 | [Indicadores de gestión](#9-indicadores-de-gestión) |
| 10 | [Comparación AS-IS frente a TO-BE](#10-comparación-as-is-frente-a-to-be) |

## 1. Diagrama AS-IS

![Diagrama AS-IS](png/01-diagrama-as-is.png)

Reconstrucción conceptual del proceso actual según el caso: la Alcaldía recibe unas 40 PQRS diarias por correo, ventanilla y redes
sociales, las reparte a mano entre seis dependencias y muchas se responden después del plazo legal, con riesgo de tutelas y sanciones.

## 2. Análisis del cuello de botella

![Análisis del cuello de botella](png/02-cuello-de-botella.png)

Todas las solicitudes pasaban por una única actividad humana de clasificación y reparto antes de que la dependencia empezara a
trabajar. El diagrama ubica esa actividad como causa del retraso y la relaciona con el indicador de cumplimiento de plazos (53,8 % en
los datos de prueba).

## 3. Verbo TO-BE

![Verbo TO-BE](png/03-verbo-to-be.png)

La solución elimina la transcripción, el reparto humano y el cálculo manual de plazos; simplifica la entrada con un formulario validado
y la gestión con lenguaje natural; integra todos los componentes sobre una sola base de datos; y automatiza la clasificación, la
radicación, los plazos, las notificaciones y las alertas.

## 4. Diagrama TO-BE general

![Diagrama TO-BE general](png/04-diagrama-to-be-general.png)

Proceso completo en ocho carriles: radicación con sus rutas de rechazo y de falla técnica, clasificación con escalamiento, notificaciones,
alertas, gestión administrativa desde Claude Desktop mediante el servidor MCP y consulta del dashboard mediante el servidor MCP de solo
lectura. Sigue el orden real de los workflows y del código.

## 5. Subproceso de radicación de una PQRS

![Subproceso de radicación de una PQRS](png/05-radicacion-detallada.png)

Los 19 nodos del workflow de radicación de n8n: formulario, normalización y validación de datos, agente clasificador (Gemini 3.5 Flash
Lite con las herramientas `consultar_tipos_pqrs`, `consultar_dependencias` y `evaluar_escalamiento`), validación determinista de la salida,
radicación en PostgreSQL (el radicado sale de una secuencia y la fecha límite la calcula un disparador), bitácora del agente, acuse al
ciudadano y notificación a la dependencia. Incluye las rutas de rechazo por datos inválidos y de falla técnica.

## 6. Subproceso de alertas de vencimiento

![Subproceso de alertas de vencimiento](png/06-alertas-vencimiento-detallado.png)

El workflow de alertas se ejecuta de lunes a viernes a las 7:00 (zona America/Bogota). Consulta las PQRS abiertas con 0 a 3 días hábiles
restantes y sin alerta previa, las agrupa por dependencia, envía un correo por dependencia y, solo para los correos aceptados por el
servidor SMTP, marca `alerta_enviada` y registra la alerta. Si no hay candidatas, termina sin enviar nada.

## 7. Arquitectura tecnológica

![Arquitectura tecnológica](png/07-arquitectura-tecnologica.png)

Componentes locales (n8n en Docker, los dos servidores MCP en Node.js, backend y navegador del dashboard) y servicios en la nube
(Google Gemini, Gmail SMTP, Supabase PostgreSQL y Claude Desktop), con sus protocolos, roles de acceso y límites de confianza. Es el
diagrama principal de arquitectura que aparece en el [README del proyecto](../../README.md).

## 8. Capas de seguridad

![Capas de seguridad del sistema](png/08-capas-de-seguridad.png)

Once capas de defensa en profundidad, desde la validación del formulario hasta la protección de archivos privados en Git, que
combinan controles en las instrucciones del agente, en el código y en la base de datos. Se complementa con la [matriz de exposición](../../seguridad/matriz-exposicion.md) y la
[prueba de inyección](../../seguridad/prueba-inyeccion.md).

## 9. Indicadores de gestión

![Indicadores de gestión](png/09-indicadores-de-gestion.png)

Indicadores calculados por las vistas de PostgreSQL y mostrados en el [dashboard institucional](../../dashboard/README.md):
cumplimiento del plazo legal, PQRS por tipo y por dependencia, tiempo promedio de respuesta, vencidas y por vencer. Los valores
corresponden a datos de prueba ficticios.

## 10. Comparación AS-IS frente a TO-BE

![Comparación AS-IS frente a TO-BE](png/10-comparativa-as-is-to-be.png)

Mejoras funcionales demostrables y beneficios esperados por actividad, con la tecnología utilizada, la evidencia disponible y el indicador
asociado.
