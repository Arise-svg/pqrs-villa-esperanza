from diag import Diagram, P
FOOT = 'Fuentes: guía de armado del Caso 3 (escenario), datos/modelo-de-datos.md, workflows n8n, mcp/servidor.js · Caracterización cualitativa del proceso anterior'

def build():
    d = Diagram('02-cuello-de-botella', 1900, 1120, 'Análisis del cuello de botella',
                'Dónde se concentra el problema del proceso AS-IS y qué componente del proyecto lo resuelve', FOOT)
    d.zone(30, 100, 1210, 380, 'Embudo del proceso AS-IS', fill='#FAFBFD', stroke='#999999', dash=None, tcolor=P['black'], tsize=15)
    ch = [('c1', 'Correo electrónico'), ('c2', 'Ventanilla'), ('c3', 'Redes sociales')]
    for i, (k, t) in enumerate(ch):
        d.node(k, 60, 150 + i * 80, 180, 54, t, 'act', size=14)
    d.node('neck', 330, 211, 230, 92, 'Clasificación y reparto manual', 'bneck', size=15, tag='AS-04/05')
    deps = ['Hacienda', 'Obras', 'Salud', 'Educación', 'Gobierno', 'Movilidad']
    for i, t in enumerate(deps):
        d.node(f'd{i}', 680, 138 + i * 50, 170, 38, t, 'act', size=13.5)
    d.node('risk', 970, 211, 240, 92, 'Control manual de plazos y vencimientos', 'error', size=14.5, tag='AS-07')
    for k, _ in ch:
        d.edge(k, 'neck', via=[('x', 285)])
    for i in range(6):
        d.edge('neck', f'd{i}', via=[('x', 620)])
        d.edge(f'd{i}', 'risk', via=[('x', 910)])
    O = P['orange']
    d.text(60, 410, 'Tres canales sin registro único: se transcribe a mano', 12.5, 700, O, wrapw=220)
    d.text(330, 360, 'Todas las solicitudes pasan por una sola actividad humana antes de llegar a la dependencia', 12.5, 700, O, wrapw=240)
    d.text(970, 360, 'Sin alertas: el vencimiento se descubre tarde y el informe se arma a mano', 12.5, 700, O, wrapw=240)
    # tarjetas al estilo de la referencia
    d.node('k1', 1270, 110, 600, 110, 'Cuello de botella principal: reparto manual', 'navycard', size=17, weight=700, align='start', icon=None,
           sub='Centraliza la clasificación y la asignación antes de que la dependencia pueda iniciar la atención.')
    d.node('k2', 1270, 238, 600, 110, '53,8 % respondidas a tiempo (dato de prueba)', 'card', size=17, weight=700, align='start', icon=None,
           sub='7 de 13 respondidas dentro del plazo (vi_cumplimiento). Indicador obtenido del conjunto de datos de prueba del proyecto.')
    d.node('k3', 1270, 366, 600, 110, 'Oportunidad de mejora', 'yellowcard', size=17, weight=700, align='start', icon=None,
           sub='Automatizar la clasificación y el reparto, controlar los plazos y centralizar la información para el seguimiento.')
    rows = [['ID', 'Problema', 'Actividad AS-IS', 'Actor', 'Causa', 'Consecuencia', 'Riesgo', 'Solución implementada (TO-BE)', 'Evidencia en el repositorio'],
            ['P1', 'Recepción multicanal sin registro único', 'AS-01, AS-02', 'Oficina de PQRS', 'Correo, ventanilla y redes sin formato común', 'Transcripción y datos incompletos', 'Solicitudes perdidas o mal registradas', 'Formulario n8n de 7 campos con validación; radicar_pqrs para ventanilla', '01-radicacion-pqrs.json (Formulario, Validar datos); mcp/servidor.js'],
            ['P2', 'Clasificación y reparto manual (cuello principal)', 'AS-04, AS-05', 'Oficina de PQRS', 'Cada solicitud la lee y asigna una persona', 'Cola de espera antes de llegar a la dependencia', 'Retraso acumulado; dependencia equivocada', 'Agente Gemini 3.5 Flash Lite (T=0) con 3 herramientas, validación por código, umbral 0,7 y escalamiento', 'Nodos Agente clasificador y Validar salida del agente'],
            ['P3', 'Cálculo manual del plazo', 'AS-07', 'Dependencia', 'Días hábiles y festivos contados a mano', 'Fechas límite inconsistentes', 'Incumplimiento de la Ley 1755 de 2015', 'Disparador fn_pqrs_before_write con calendario y sumar_dias_habiles', '01-esquema.sql, 02-festivos-calendario.sql, 06-correcciones'],
            ['P4', 'Sin alerta temprana de vencimiento', 'AS-07', 'Dependencia', 'Nadie avisa antes de que venza el plazo', 'El vencimiento se detecta tarde', 'Tutelas y sanciones disciplinarias', 'Workflow programado L-V 7:00: ≤ 3 días hábiles, agrupado por dependencia', '02-alerta-vencimiento.json'],
            ['P5', 'Trazabilidad débil', 'AS-05, AS-06', 'Oficina y dependencia', 'No se registran reasignaciones ni decisiones', 'No se puede auditar quién hizo qué', 'Pérdida de control y disputas', 'Tablas eventos, bitacora_agente y alertas (la radicación por formulario no crea evento)', '01-esquema.sql; servidor.js (asignar_dependencia, radicar_pqrs)'],
            ['P6', 'Consolidación manual de informes', 'AS-11, AS-12', 'Coordinación', 'Datos dispersos en correos y hojas de cálculo', 'Informes desfasados', 'Decisiones con información vieja', 'Vistas vi_*, estadisticas_pqrs y dashboard por MCP de solo lectura', '04-indicadores.sql, 08-dashboard-lector.sql, dashboard/'],
            ['P7', 'Exposición de datos y anonimato', 'AS-02', 'Oficina de PQRS', 'Datos personales copiados y circulados a mano', 'Denuncias anónimas con datos del ciudadano', 'Incumplimiento de la Ley 1581 de 2012', 'chk_anonimato, disparador y vistas sin datos personales', 'Validar datos; 01-esquema.sql; consultas.js']]
    hl = {(2, c): '#FFF2CC' for c in range(9)}
    d.table(30, 510, [60, 190, 125, 130, 210, 205, 200, 370, 350], rows, rowh=[40] + [66] * 7, size=13, head_size=13.5,
            head_fill='#EFEFEF', cell_fills=hl, line='#BFBFBF')
    d.text(30, 1040, 'Fila resaltada: cuello de botella principal. Las causas, consecuencias y riesgos se analizan a partir del escenario del caso; la última columna identifica la evidencia técnica.', 13, 400, P['ink2'])
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
