from diag import Diagram, P
FOOT = 'AS-IS: caracterización del escenario del caso · TO-BE: evidencia del repositorio (commit 5bf6fb8) y de la guía PQRS v26 y pruebas del 07/12/2026'

def build():
    d = Diagram('10-comparativa-as-is-to-be', 2000, 840, 'Comparación AS-IS frente a TO-BE',
                'Comparación funcional del proceso anterior y la solución implementada, con evidencia e indicadores asociados', FOOT, base=14)
    rows = [['Actividad', 'Situación anterior (AS-IS)', 'Situación posterior (TO-BE)', 'Tecnología', 'Beneficio esperado', 'Evidencia disponible', 'Indicador asociado'],
            ['Recepción', 'Correo, ventanilla y redes; transcripción manual', 'Formulario único con validación; radicar_pqrs para ventanilla', 'n8n (Form Trigger, Code); MCP', 'Datos completos y estructurados', 'Pruebas de los pasos 24–26 (0036, rechazo, 0037); 31 pruebas MCP', 'Total de PQRS'],
            ['Clasificación', 'Lectura y criterio de una persona', 'Agente con salida estructurada, validación por código y escalamiento', 'Gemini 3.5 Flash Lite; n8n', 'Asignación inmediata; revisión humana en casos dudosos', 'Groq: 0036 reclamo/Obras, 0042 queja/Obras escalada · Gemini: 0043 queja/Obras, 0044 denuncia anónima escalada', 'Escaladas'],
            ['Radicado y plazo', 'Número y fecha límite asignados a mano', 'Secuencia y disparador con calendario de festivos', 'PostgreSQL (Supabase)', 'Radicado único y fecha legal coherente', '19 pruebas JavaScript iguales al SQL; 4 comprobaciones de fechas', 'Promedio de respuesta'],
            ['Notificación', 'Reparto físico o correo manual', 'Acuse al ciudadano y aviso a la dependencia', 'SMTP Gmail', 'Aviso inmediato a ambos actores', 'Correos de 0036 recibidos; recuperación manual de 0037; 0042 sin confirmar', 'Sin indicador propio'],
            ['Seguimiento de plazos', 'Revisión manual sin alertas', 'Alertas L-V 7:00 agrupadas por dependencia y sin duplicados', 'n8n (cron) y PostgreSQL', 'Alerta temprana antes del vencimiento', '6 PQRS, 4 correos y 0 duplicados (04/12/2026); ejecución programada pendiente', 'Por vencer y vencidas'],
            ['Gestión y respuesta', 'Expediente sin rastro de cambios', 'Consulta, reasignación y respuesta en lenguaje natural con reglas en código', 'Claude Desktop; MCP SDK; Zod', 'Trazabilidad en eventos; menos errores de estado', 'Reasignación de 0035 (evento 82); rechazo de segunda respuesta a 0001', 'Cumplimiento de plazos'],
            ['Informes', 'Consolidación manual en hojas de cálculo', 'Vistas, estadisticas_pqrs y dashboard en tiempo de consulta', 'PostgreSQL; MCP; Chart.js', 'Información vigente para decidir', '80 pruebas del dashboard; observación del 06/12/2026', '9 indicadores del tablero'],
            ['Protección de datos', 'Datos copiados y circulados a mano', 'Anonimato en dos capas; vistas y herramientas sin datos personales', 'n8n; PostgreSQL; MCP', 'Menor exposición de datos personales', 'Fuga de datos = 0; 0037 con 4 campos en null', 'Anónimas']]
    hf = {1: P['red_l'], 2: P['green_l']}
    cf = {}
    d.table(30, 110, [170, 270, 320, 230, 265, 435, 250], rows, rowh=[40] + [66] * 8, size=12.5, head_size=13, head_fills=hf, cell_fills=cf)
    d.text(30, 745, 'La comparación destaca los cambios funcionales y los beneficios esperados. Las evidencias corresponden a las pruebas del sistema implementado.',
           13.5, 700, P['orange'], wrapw=1940)
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
