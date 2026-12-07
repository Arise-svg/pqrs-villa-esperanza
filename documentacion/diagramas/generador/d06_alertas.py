from diag import Diagram, P
FOOT = 'Fuente: automatizacion/02-alerta-vencimiento.json (8 nodos) y datos/01-esquema.sql · Resultados: Guía PQRS Groq v26 (revisiones v20–v22)'

def build():
    d = Diagram('06-alertas-vencimiento-detallado', 2000, 1320, 'Subproceso de alertas de vencimiento',
                'Workflow n8n «PQRS Villa Esperanza - 2 Alerta de vencimiento»: disparador programado, agrupación, envío y registro sin duplicados', FOOT, base=14)
    LW = 175
    d.lane('Programador n8n', 100, 130, label_w=LW)
    d.lane('n8n · workflow 2', 230, 170, label_w=LW)
    d.lane('PostgreSQL (Supabase)', 400, 150, label_w=LW)
    d.lane('SMTP Gmail', 550, 130, label_w=LW)
    d.lane('Dependencia', 680, 120, label_w=LW)
    S = 13.5
    d.node('s', 225, 120, 90, 90, 'Inicio: 7:00 a. m.', 'start', size=12)
    d.node('a01', 380, 125, 240, 80, 'Lunes a viernes a las 7 am', 'clock', size=S, tag='A01', sub='cron 0 7 * * 1-5 · America/Bogota')
    d.node('a04', 660, 130, 180, 70, 'Sin alertas hoy', 'auto', size=S, tag='A04', sub='noOp')
    d.node('e0', 890, 120, 90, 90, 'Fin: sin envíos', 'end', size=12)
    d.node('a10', 1545, 122, 240, 86, 'Excepción: ningún correo aceptado', 'error', size=S, tag='A07', sub='las alertas quedan pendientes para la siguiente ejecución')
    d.node('ebad', 1840, 120, 90, 90, 'Fin: ejecución con error', 'endbad', size=11.5)
    d.node('a03', 675, 265, 150, 100, '¿Hay algo por notificar?', 'decision', size=12.5, tag='A03')
    d.node('a05', 890, 275, 220, 80, 'Agrupar por dependencia', 'code', size=S, tag='A05', sub='un grupo por dependencia · pairedItem')
    d.node('a07', 1340, 275, 220, 80, 'Reunir radicados avisados', 'code', size=S, tag='A07', sub='solo destinatarios aceptados por SMTP')
    d.node('a09', 1590, 265, 150, 100, '¿Algún correo aceptado?', 'decision', size=12.5)
    d.node('a02', 380, 430, 240, 95, 'Buscar PQRS por vencer', 'dbop', size=S, tag='A02', sub='SELECT en v_pqrs_estado + dependencias')
    d.node('a08', 1545, 430, 240, 94, 'Marcar alerta enviada', 'dbop', size=S, tag='A08', sub='CTE atómica: UPDATE pqrs + INSERT alertas')
    d.node('eok', 1840, 432, 90, 90, 'Fin: alertas registradas', 'endok', size=11.5)
    d.node('a06', 1130, 575, 220, 80, 'Avisar a la dependencia', 'mail', size=S, tag='A06', sub='un correo por grupo · onError: continúa')
    d.node('dep', 1130, 705, 220, 70, 'Recibe la lista de radicados que vencen en ≤ 3 días hábiles', 'human', size=12.5)
    d.edge('s', 'a01')
    d.edge('a01', 'a02', 'b', 't', style='read')
    d.edge('a02', 'a03', 'r', 'b', via=[('x', 750)])
    d.edge('a03', 'a04', 't', 'b', style='no', label='No', lpos=(750, 240))
    d.edge('a04', 'e0')
    d.edge('a03', 'a05', style='yes', label='Sí', lpos=(857, 300))
    d.edge('a05', 'a06', 'r', 't', via=[('x', 1240)])
    d.edge('a06', 'dep', 'b', 't', style='mail')
    d.edge('a06', 'a07', 'r', 'b', via=[('x', 1450)])
    d.edge('a07', 'a09')
    d.edge('a09', 'a08', 'b', 't', style='yes', label='Sí', lpos=(1665, 398))
    d.edge('a09', 'a10', 't', 'b', style='no', label='No (y hubo fallas)', lpos=(1665, 244))
    d.edge('a10', 'ebad')
    d.edge('a08', 'eok', style='write')
    O = P['orange']
    d.text(790, 455, 'Prevención de duplicados: la consulta y el UPDATE exigen alerta_enviada = false', 12.5, 700, O, wrapw=330)
    d.text(1475, 590, 'Fallo parcial: solo se marcan los radicados de los correos aceptados; los demás siguen pendientes', 12.5, 700, O, wrapw=310)
    d.text(1010, 152, 'El cron no excluye festivos: también corre en un festivo entre semana', 12.5, 700, O, wrapw=420)
    d.text(30, 850, 'Criterios de elegibilidad y resultados de prueba', 18, 700, P['black'], check=False)
    A = [['Criterio', 'Condición en «Buscar PQRS por vencer»'],
         ['Estado', 'estado distinto de «respondida»'],
         ['Vencimiento', 'NOT vencida (fecha límite ≥ fecha actual en Bogotá)'],
         ['Días hábiles restantes', 'dias_habiles_restantes entre 0 y 3'],
         ['Alerta previa', 'alerta_enviada = false'],
         ['Registro', 'alertas: tipo «por vencer», días restantes y destino (el tipo «vencida» no se usa)']]
    B = [['Prueba', 'Resultado observado', 'Fecha'],
         ['Primera ejecución manual', '6 PQRS; 4 correos (Educación 1, Gobierno 1, Movilidad 2, Salud 2); 6 marcas y 6 alertas', '04/12/2026'],
         ['Segunda ejecución', 'Rama «Sin alertas hoy»: 0 pendientes y 0 duplicados', '04/12/2026'],
         ['Fallo SMTP total', 'Flujo temporal aislado: ECONNREFUSED y excepción intencional', 'Rev. v20'],
         ['Fallo parcial', 'Simulado con Code: 2 radicados aceptados y 1 fallido; sin escritura SQL', 'Rev. v20'],
         ['Ejecución programada real', 'No observada al cierre de la guía v26', 'Pendiente']]
    rh = [36, 48, 48, 48, 48, 48]
    d.table(30, 870, [200, 640], A, rowh=rh, size=12.5, head_size=13)
    d.table(900, 870, [220, 650, 200], B, rowh=rh, size=12.5, head_size=13)
    d.legend(30, 1170, [('start', 'Inicio'), ('end', 'Fin'), ('endok', 'Fin correcto'), ('endbad', 'Fin con error'),
                        ('code', 'Nodo de código'), ('dbop', 'Operación PostgreSQL'), ('mail', 'Correo SMTP'), ('decision', 'Decisión'),
                        ('e:read', 'Lectura'), ('e:write', 'Escritura'), ('e:mail', 'Envío de correo'), ('e:no', 'Ruta negativa')],
             cols=6, colw=310, rowh=26)
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
