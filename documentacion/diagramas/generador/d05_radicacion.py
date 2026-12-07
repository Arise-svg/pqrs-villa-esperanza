from diag import Diagram, P
FOOT = 'Fuente: automatizacion/01-radicacion-pqrs.json (19 nodos, orden real de conexiones) y datos/01-esquema.sql + 06-correcciones-zona-horaria.sql (disparador)'

def build():
    d = Diagram('05-radicacion-detallada', 2160, 1440, 'Subproceso de radicación de una PQRS',
                'Workflow n8n «PQRS Villa Esperanza - 1 Radicacion»: nodos, decisiones, rutas alternativas y manejo de fallos', FOOT, base=14)
    LW = 175
    d.lane('Ciudadano', 100, 130, label_w=LW)
    d.lane('Formulario n8n (pantallas)', 230, 120, label_w=LW)
    d.lane('n8n · workflow 1', 350, 150, label_w=LW)
    d.lane('Agente IA (modelo y herramientas)', 500, 150, label_w=LW)
    d.lane('PostgreSQL (Supabase)', 650, 150, label_w=LW)
    d.lane('SMTP Gmail (puerto 465, SSL)', 800, 140, label_w=LW)
    S = 13.5
    d.node('s', 255, 120, 90, 90, 'Inicio: abre el formulario', 'start', size=12)
    d.node('eb1', 865, 120, 90, 90, 'Fin: no radicada', 'endbad', size=12)
    d.node('eb2', 1415, 120, 90, 90, 'Fin: no radicada', 'endbad', size=12)
    d.node('eok', 1950, 120, 90, 90, 'Fin: PQRS radicada', 'endok', size=12)
    d.node('r01', 205, 255, 200, 70, 'Formulario de PQRS', 'form', size=S, tag='R01', sub='formTrigger · 7 campos · ignoreBots')
    d.node('r05', 815, 255, 190, 70, 'Rechazo con mensaje claro', 'error', size=S, tag='R05', sub='form: lista de errores')
    d.node('r11', 1370, 255, 180, 70, 'Error al radicar', 'error', size=S, tag='R11', sub='form: «no quedó radicada»')
    d.node('r16', 1890, 250, 210, 80, 'Confirmación al ciudadano', 'ok', size=S, tag='R16', sub='radicado, tipo, fecha límite')
    d.node('r02', 430, 385, 180, 80, 'Normalizar campos', 'auto', size=S, tag='R02', sub='Set · canal = formulario')
    d.node('r03', 640, 385, 170, 80, 'Validar datos', 'code', size=S, tag='R03', sub='Code · reglas y anonimato')
    d.node('r04', 840, 377, 140, 96, '¿Datos válidos?', 'decision', size=S, tag='R04')
    d.node('r06', 1035, 385, 190, 80, 'Agente clasificador', 'ai', size=S, tag='R06', sub='Tools Agent · 10 iter. · sin reintentos · continúa si falla')
    d.node('r09', 1250, 385, 190, 80, 'Validar salida del agente', 'code', size=S, tag='R09', sub='Code · catálogos y umbral')
    d.node('r13', 1720, 377, 140, 96, '¿Hay correo del ciudadano?', 'decision', size=12, tag='R13')
    d.node('r07', 885, 530, 195, 80, 'Gemini 3.5 Flash Lite', 'ai', size=S, tag='R07', sub='gemini-3.5-flash-lite · T = 0')
    d.node('r08', 1100, 530, 215, 80, '3 herramientas', 'ai', size=S, tag='R08', sub='tipos, dependencias y escalamiento')
    d.node('trg', 1000, 685, 220, 80, 'Disparador trg_pqrs_before_write', 'dbop', size=12, tag='BD-01', sub='radicado, plazo, fecha límite; anula datos si es anónima')
    d.node('r10', 1250, 685, 190, 80, 'Radicar PQRS', 'dbop', size=S, tag='R10', sub='INSERT … RETURNING')
    d.node('r12', 1480, 685, 190, 80, 'Guardar bitácora', 'dbop', size=S, tag='R12', sub='INSERT bitacora_agente')
    d.node('r14', 1695, 830, 190, 80, 'Acuse de recibo', 'mail', size=S, tag='R14', sub='al correo del ciudadano')
    d.node('r15', 1910, 830, 190, 80, 'Notificar dependencia', 'mail', size=S, tag='R15', sub='correo_notificacion')
    # conexiones reales del workflow
    d.edge('s', 'r01', 'b', 't', do=-5)
    d.edge('r01', 'r02', 'r', 't', via=[('x', 520)])
    d.edge('r02', 'r03')
    d.edge('r03', 'r04')
    d.edge('r04', 'r05', 't', 'b', style='no', label='false', lpos=(910, 352))
    d.edge('r05', 'eb1', 't', 'b')
    d.edge('r04', 'r06', style='yes', label='true', lpos=(1007, 403))
    d.edge('r07', 'r06', 't', 'b', via=[('y', 495), ('x', 1050)], style='ai', label='ai_languageModel', lpos=(975, 495))
    d.edge('r08', 'r06', 't', 'b', via=[('y', 495), ('x', 1170)], style='ai', label='ai_tool', lpos=(1225, 495))
    d.edge('r06', 'r09')
    d.edge('r09', 'r10', 'b', 't', style='write')
    d.edge('r10', 'trg', 'l', 'r', style='assoc', label='BEFORE\nINSERT', lpos=(1235, 660), arrow=True)
    d.edge('r10', 'r11', 'r', 'b', so=-20, via=[('x', 1460)], style='err', label='salida de error', lpos=(1400, 610))
    d.edge('r11', 'eb2', 't', 'b', do=0, so=0)
    d.edge('r10', 'r12', 'r', 'l', so=20, do=20, style='write')
    d.edge('r12', 'r13', 't', 'l', via=[('y', 425)])
    d.edge('r13', 'r14', 'b', 't', style='yes', label='true', lpos=(1790, 650))
    d.edge('r13', 'r15', 'r', 't', via=[('x', 2005)], style='no', label='false', lpos=(2005, 600))
    d.edge('r14', 'r15', style='mail')
    d.edge('r15', 'r16', 'r', 'r', via=[('x', 2122)], style='flow')
    d.edge('r16', 'eok', 't', 'b', so=0, do=0)
    O = P['orange']
    d.text(205, 548, 'Anónima: nombre, documento, correo y teléfono pasan a null en R03, antes del agente', 12, 700, O, wrapw=300)
    d.text(1600, 560, 'Fallos SMTP: continúan (onError); la confirmación se muestra igual', 12, 700, O, wrapw=172)
    d.text(205, 725, 'Si Gemini falla, R09 recibe una salida vacía: aplica valores de respaldo, confianza 0,5 y escala', 12, 700, O, wrapw=330)
    # paneles de detalle
    d.text(30, 990, 'Reglas de los nodos de código y de la salida JSON del agente', 18, 700, P['black'], check=False)
    A = [['Validar datos (R03)', 'Regla'],
         ['Siempre', 'Asunto 5–200 caracteres; descripción 20–5000'],
         ['Identificada', 'Nombre ≥ 5; documento 6–12 dígitos; correo válido; teléfono 7–10 dígitos (opcional)'],
         ['Anónima', 'Los cuatro campos personales se descartan (null)'],
         ['Resultado', 'valido, lista de errores, canal «formulario»']]
    B = [['Salida JSON exigida (R09)', 'Valores permitidos'],
         ['tipo', 'peticion, queja, reclamo, sugerencia, denuncia, solicitud de informacion, consulta'],
         ['dependencia', 'Hacienda, Obras, Salud, Educacion, Gobierno, Movilidad'],
         ['prioridad', 'alta, normal, baja'],
         ['confianza · escalar · motivo', 'Número 0–1 · booleano · frase corta']]
    C = [['Validar salida (R09)', 'Acción'],
         ['Incidencia', 'Herramienta faltante, JSON inválido o fuera de catálogo → respaldo, confianza ≤ 0,5, se escala'],
         ['Confianza', 'Fuera de 0–1 → 0,5; menor que 0,7 → se escala'],
         ['Radicación anónima', 'Siempre se escala (no se puede pedir aclaración)'],
         ['Bitácora', 'Guarda la salida cruda (2000 car.) y el motivo (500 car.)']]
    rh = [36, 54, 54, 54, 54]
    d.table(30, 1010, [170, 510], A, rowh=rh, size=12.5, head_size=13)
    d.table(735, 1010, [190, 490], B, rowh=rh, size=12.5, head_size=13)
    d.table(1440, 1010, [190, 500], C, rowh=rh, size=12.5, head_size=13)
    d.legend(30, 1290, [('form', 'Formulario o pantalla'), ('auto', 'Nodo n8n'), ('code', 'Nodo de código'), ('ai', 'IA / LangChain'),
                        ('dbop', 'Operación PostgreSQL'), ('mail', 'Correo SMTP'), ('decision', 'Nodo IF'), ('error', 'Ruta de error'),
                        ('e:yes', 'Salida true'), ('e:no', 'Salida false'), ('e:err', 'Salida de error'), ('e:ai', 'Conexión de subnodo IA')],
             cols=6, colw=300, rowh=26)
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
