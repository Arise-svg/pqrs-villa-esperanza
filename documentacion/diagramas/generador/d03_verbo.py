from diag import Diagram, P
FOOT = 'Cada bloque remite a componentes comprobables del repositorio (commit 5bf6fb8) · Estructura visual tomada del documento de referencia'

def build():
    d = Diagram('03-verbo-to-be', 1900, 860, 'Verbo TO-BE',
                'Eliminar, simplificar, integrar y automatizar: qué cambia en la gestión de PQRS con la solución implementada', FOOT)
    B = [
        ('1. Eliminar', 'verb', 'Transcripción manual de datos, lectura y reparto humano de cada solicitud, cálculo a mano de días hábiles y festivos, búsqueda manual de lo que está por vencer y consolidación manual de informes. Ninguna aporta valor al ciudadano.',
         '• Formulario de PQRS y Normalizar campos: captura estructurada\n• Agente clasificador: asigna tipo y dependencia\n• trg_pqrs_before_write y sumar_dias_habiles: plazo\n• Vistas vi_* y fn_dashboard_pqrs(): informes'),
        ('2. Simplificar', 'verb', 'Un solo formulario con 7 campos y validación inmediata con mensaje claro. Consulta y gestión en lenguaje natural desde Claude Desktop. Dashboard con filtros, exportación CSV e impresión.',
         '• Validar datos: reglas con lista completa de errores\n• Rechazo con mensaje claro: no llama al modelo\n• 7 herramientas MCP con validación Zod\n• API GET /api/dashboard y tabla filtrable'),
        ('3. Integrar', 'verb', 'n8n, Google Gemini, Supabase PostgreSQL, Gmail SMTP, Claude Desktop, dos servidores MCP y el dashboard trabajan sobre una sola base de datos: una fuente única de verdad, sin intermediarios que transcriban.',
         '• Credenciales Postgres, Gemini y SMTP en n8n\n• servidor.js: conexión DATABASE_URL (TLS)\n• servidor-dashboard.js: rol dashboard_lector\n• cliente-mcp.js: STDIO / JSON-RPC'),
        ('4. Automatizar', 'verb4', 'Lo que queda: clasificar, radicar con secuencia, calcular la fecha límite en días hábiles, registrar la bitácora, enviar acuse y notificación, y alertar a diario sin duplicados. La respuesta de fondo no se automatiza: la escribe un funcionario.',
         '• Agente clasificador + Esquema de salida (JSON)\n• siguiente_radicado() y disparador de plazo\n• Guardar bitácora, Acuse de recibo, Notificar dependencia\n• Workflow 2: Marcar alerta enviada (atómico)'),
    ]
    x0, bw, gap = 40, 385, 90
    for i, (t, k, body, ev) in enumerate(B):
        x = x0 + i * (bw + gap)
        d.node(f'b{i}', x, 110, bw, 340, t, k, size=21, weight=700, icon=None, sub=body)
        d.node(f'e{i}', x, 480, bw, 230, 'Evidencia en el código', 'card', size=17, weight=700, icon=None, align='start', sub=ev)
        if i < 3:
            d.block_arrow(x + bw + 13, 245, 64, 70)
    d.text(40, 752, 'Importante: la automatización cubre la clasificación, la radicación, los plazos, las notificaciones y las alertas. La respuesta de fondo de cada PQRS sigue siendo una actividad humana (registrar_respuesta exige el nombre del funcionario).',
           14, 700, P['orange'], wrapw=1820)
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
