# Evidencia: consulta "¿Qué PQRS de Salud vencen esta semana?"

Criterio de aceptación: el servidor MCP administrativo responde en lenguaje natural
consultas operativas sobre el sistema PQRS, sin exponer datos de identidad del ciudadano.

## Contexto de la prueba

| Campo | Valor |
|---|---|
| Fecha y hora | 2026-12-07, 03:36 (America/Bogota, UTC-05:00) |
| Cliente | Claude (conversación vinculada a Claude Desktop en el equipo del estudiante) |
| Servidor MCP | `pqrs-villa-esperanza` (`mcp/servidor.js`, transporte STDIO) |
| Base de datos | Supabase PostgreSQL (vista `v_pqrs_estado`) |
| Pregunta del usuario | ¿Qué PQRS de Salud vencen esta semana? |
| Herramienta elegida | `listar_por_vencer` (solo lectura) |
| Parámetros | `dependencia = "Salud"`, `dias = 5` (5 días hábiles = esta semana, según la descripción de la herramienta) |

## Respuesta del servidor (literal)

```text
PQRS que vencen dentro de 5 dias habiles en Salud (2)

[NORMAL] PQRS-2026-0026 | Salud | queja
  Mala atencion en la ventanilla del puesto de salud
  Fecha limite: 2026-12-07 (VENCE HOY)

[NORMAL] PQRS-2026-0022 | Salud | peticion
  Brigada de salud para el adulto mayor
  Fecha limite: 2026-12-09 (queda 1 dia habil)
```

## Verificación

- El agente seleccionó por sí mismo la herramienta de lectura adecuada y tradujo
  "esta semana" a 5 días hábiles; no se invocó ninguna herramienta de escritura.
- El filtro por dependencia se aplicó en el servidor (enum validado con Zod).
- Los resultados están ordenados de la más urgente a la menos urgente.
- La salida no incluye nombre, documento, correo ni teléfono del ciudadano.
- El cálculo de días restantes usa días hábiles (función `dias_habiles_entre`,
  que excluye fines de semana y festivos de la tabla `festivos`).

Resultado: **satisfactorio**.
