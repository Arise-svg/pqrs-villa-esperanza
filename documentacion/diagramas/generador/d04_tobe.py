from diag import Diagram, P
FOOT = 'Fuentes: automatizacion/01-radicacion-pqrs.json, 02-alerta-vencimiento.json, datos/01-esquema.sql, mcp/servidor.js, dashboard/ · Detalle de los subprocesos en los diagramas 05 (radicación) y 06 (alertas)'

def build():
    d = Diagram('04-diagrama-to-be-general', 2100, 1420, 'Diagrama TO-BE',
                'Proceso completo de gestión de PQRS con la solución implementada (n8n, Google Gemini 3.5 Flash Lite, Supabase PostgreSQL, SMTP, MCP y dashboard)', FOOT, base=14)
    LW = 170
    d.lane('Ciudadano', 100, 130, label_w=LW)
    d.lane('Formulario n8n', 230, 120, label_w=LW)
    d.lane('n8n (automatización)', 350, 150, label_w=LW)
    d.lane('Agente IA (Gemini Flash Lite)', 500, 110, label_w=LW)
    d.lane('PostgreSQL (Supabase)', 610, 150, label_w=LW)
    d.lane('Dependencia administrativa', 760, 140, label_w=LW)
    d.lane('Funcionario · Claude Desktop y MCP', 900, 150, label_w=LW)
    d.lane('Dashboard institucional', 1050, 140, label_w=LW)
    # Ciudadano
    d.node('s', 255, 120, 90, 90, 'Inicio: radicar PQRS', 'start', size=13.5)
    d.node('ebad', 640, 120, 90, 90, 'Fin: no radicada', 'endbad', size=13)
    d.node('ebad2', 1465, 120, 90, 90, 'Fin: no radicada', 'endbad', size=13)
    d.node('ack', 1600, 132, 170, 66, 'Recibe el acuse con radicado y fecha límite', 'human', size=13.5)
    d.node('eok', 1900, 120, 90, 90, 'Fin: PQRS radicada', 'endok', size=13)
    # Formulario
    d.node('f1', 205, 255, 200, 70, 'Diligencia el formulario: identificada o anónima', 'form', size=13.5)
    d.node('frej', 595, 255, 180, 70, 'Rechazo con lista de errores; sin agente ni INSERT', 'error', size=13.5)
    d.node('ferr', 1420, 255, 180, 70, 'Falla técnica: la solicitud no queda radicada', 'error', size=13.5)
    d.node('fconf', 1850, 255, 190, 70, 'Confirmación en pantalla: radicado y fecha límite', 'ok', size=13.5)
    # n8n
    d.node('n1', 420, 390, 170, 70, 'Normaliza y valida los datos (8 reglas)', 'code', size=13.5)
    d.node('q1', 615, 377, 140, 96, '¿Datos válidos?', 'decision', size=13.5)
    d.node('n2', 1010, 385, 190, 80, 'Valida la salida: catálogos, umbral 0,7; anónima ⇒ escala', 'code', size=13.5)
    d.node('q2', 1440, 377, 140, 96, '¿Radicación correcta?', 'decision', size=13)
    d.node('n3', 1620, 385, 190, 80, 'Guarda bitácora; envía acuse y notificación (SMTP)', 'mail', size=13.5)
    d.node('n5', 1850, 385, 190, 80, 'Alertas L-V 7:00 a. m. (subproceso, diagrama 06)', 'clock', size=13.5)
    # Agente
    d.node('g1', 790, 522, 240, 66, 'Clasifica tipo, dependencia, prioridad y escalamiento', 'ai', size=13)
    # PostgreSQL
    d.node('p3', 560, 645, 220, 80, 'INSERT en respuestas: el disparador cierra la PQRS y crea el evento', 'dbop', size=13)
    d.node('p1', 1230, 645, 200, 80, 'INSERT en pqrs: el disparador asigna radicado, plazo y fecha límite', 'dbop', size=13)
    d.node('pv', 1845, 628, 200, 114, 'Vistas e indicadores', 'db', size=13, sub='v_pqrs_estado, vi_*, fn_dashboard_pqrs()')
    # Dependencia
    d.node('eresp', 255, 785, 90, 90, 'Fin: PQRS respondida', 'end', size=13)
    d.node('qesc', 1430, 778, 160, 104, '¿Clasificación correcta?', 'decision', size=12.5)
    d.node('d1', 1620, 795, 190, 70, 'Recibe la notificación: prioridad, vencimiento, revisión', 'mail', size=13)
    d.node('d2', 1850, 795, 190, 70, 'Recibe alerta agrupada: vence en ≤ 3 días hábiles', 'mail', size=13)
    # Funcionario / MCP
    d.node('erej', 225, 930, 90, 90, 'Fin: rechazada sin cambios', 'endbad', size=12.5)
    d.node('rej', 370, 940, 170, 70, 'Rechazo controlado (p. ej. ya respondida)', 'error', size=13)
    d.node('qr', 600, 927, 140, 96, '¿Operación permitida?', 'decision', size=13)
    d.node('m1', 790, 935, 190, 80, 'MCP administrativo (STDIO): Zod, transacción y SQL parametrizado', 'auto', size=13)
    d.node('h2', 1010, 935, 200, 80, 'Pide en lenguaje natural: consultar, reasignar o registrar', 'human', size=13)
    d.node('h1', 1420, 940, 180, 70, 'Elabora la respuesta de fondo', 'human', size=13.5)
    # Dashboard
    d.node('w1', 215, 1085, 180, 66, 'Abre el panel en 127.0.0.1:8080', 'human', size=13.5)
    d.node('w2', 560, 1080, 240, 76, 'Backend y MCP de solo lectura: obtener_dashboard_pqrs', 'auto', size=13)
    d.node('w3', 900, 1080, 230, 76, 'KPI, gráficos, filtros, CSV e impresión', 'ok', size=13.5)
    # --- flujo de radicacion
    d.edge('s', 'f1', 'b', 't', do=-5)
    d.edge('f1', 'n1', 'r', 't', via=[('x', 505)])
    d.edge('n1', 'q1')
    d.edge('q1', 'frej', 't', 'b', style='no', label='No', lpos=(685, 350))
    d.edge('frej', 'ebad', 't', 'b')
    d.edge('q1', 'g1', 'b', 'l', style='yes', label='Sí', lpos=(685, 500))
    d.edge('g1', 'n2', 'r', 'b', do=-50, style='ai')
    d.edge('n2', 'p1', 'b', 'l', so=50, style='write', label='INSERT', lpos=(1160, 600))
    d.edge('p1', 'q2', 'r', 'b')
    d.edge('q2', 'ferr', 't', 'b', style='no', label='No', lpos=(1510, 350))
    d.edge('ferr', 'ebad2', 't', 'b')
    d.edge('q2', 'n3', style='yes', label='Sí', lpos=(1600, 405))
    d.edge('n3', 'ack', 't', 'b', so=-40, do=-10, style='mail')
    d.edge('n3', 'fconf', 't', 'l', so=60, via=[('y', 290)])
    d.edge('fconf', 'eok', 't', 'b')
    d.edge('n3', 'd1', 'b', 't', style='mail')
    # --- alertas
    d.edge('n5', 'pv', 'b', 't', style='read', label='lee', lpos=(1945, 500))
    d.edge('n5', 'd2', 'l', 'l', via=[('x', 1830)], style='mail')
    # --- gestion
    d.edge('d1', 'qesc', 'l', 'r')
    d.edge('qesc', 'h1', 'b', 't', style='yes', label='Sí', lpos=(1500, 905))
    d.edge('qesc', 'h2', 'l', 't', via=[('x', 1110)], style='no', label='No: reasignar', lpos=(1290, 830))
    d.edge('d2', 'h1', 'b', 'r', via=[('y', 975)])
    d.edge('h1', 'h2', 'l', 'r')
    d.edge('h2', 'm1', 'l', 'r')
    d.edge('m1', 'qr', 'l', 'r')
    d.edge('qr', 'p3', 't', 'b', style='yes', label='Sí', lpos=(670, 790))
    d.edge('qr', 'rej', 'l', 'r', style='no', label='No', lpos=(570, 960))
    d.edge('rej', 'erej', 'l', 'r')
    d.edge('p3', 'eresp', 'l', 't', via=[('x', 300)])
    # --- dashboard
    d.edge('w1', 'w2')
    d.edge('w2', 'w3')
    d.edge('pv', 'w2', 'r', 'b', via=[('x', 2060), ('y', 1172)], style='read', label='lee fn_dashboard_pqrs() con el rol dashboard_lector', lpos=(1500, 1172))
    O = P['orange']
    d.text(800, 282, '2. SIMPLIFICAR: un solo canal web de 7 campos', 12, 700, O, wrapw=240)
    d.text(780, 433, '4. AUTOMATIZAR: clasificar, radicar, calcular plazo y notificar', 12, 700, O, wrapw=200)
    d.text(830, 670, '3. INTEGRAR: n8n, MCP y dashboard comparten una sola base', 12, 700, O, wrapw=300)
    d.text(720, 800, '1. ELIMINADO: transcripción, reparto manual y cálculo manual de plazos', 12, 700, O, wrapw=350)
    d.legend(30, 1205, [('start', 'Inicio'), ('end', 'Fin'), ('endok', 'Fin correcto'), ('endbad', 'Fin con rechazo'),
                        ('human', 'Intervención humana'), ('auto', 'Actividad automática'), ('code', 'Nodo de código n8n'), ('ai', 'Agente de IA'),
                        ('mail', 'Notificación SMTP'), ('dbop', 'Operación PostgreSQL'), ('decision', 'Decisión'), ('error', 'Error o rechazo'),
                        ('e:yes', 'Ruta positiva'), ('e:no', 'Ruta negativa'), ('e:write', 'Escritura en BD'), ('e:read', 'Lectura de BD'),
                        ('e:mail', 'Envío de correo'), ('e:ai', 'Invocación del modelo')], cols=6, colw=220, rowh=26, title='Leyenda')
    d.node('nota', 1390, 1205, 680, 128, 'La entrega de la respuesta de fondo al ciudadano no está automatizada: el sistema la registra y cierra la PQRS, pero no la envía. '
           'No hay autenticación institucional: el nombre del funcionario se declara, no se verifica. Si Gemini falla (sin reintentos automáticos), la salida se valida con valores de respaldo, confianza 0,5 y se escala.',
           'note', size=13.5, align='start')
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
