from diag import Diagram, P
FOOT = 'Fuente: Guía de armado del Caso 3 (escenario del enunciado) · Caracterización del escenario académico · Repositorio analizado: commit 5bf6fb8'

def build():
    d = Diagram('01-diagrama-as-is', 1900, 1110, 'Diagrama AS-IS',
                'Gestión de PQRS antes de la automatización — reconstrucción conceptual del escenario académico de la Alcaldía de Villa Esperanza',
                FOOT)
    d.lane('Ciudadano', 100, 150, label_w=170)
    d.lane('Oficina de PQRS (ventanilla y radicación)', 250, 230, label_w=170)
    d.lane('Dependencia responsable', 480, 290, label_w=170)
    d.lane('Coordinación y control de gestión', 770, 190, label_w=170)
    # Ciudadano
    d.node('s', 245, 120, 110, 110, 'Inicio: presenta la PQRS', 'start', size=13)
    d.node('acl', 805, 135, 170, 70, 'Aclara o completa la información', 'manual', size=13.5, tag='AS-03')
    d.node('rec', 1660, 135, 180, 70, 'Recibe la respuesta de fondo', 'manual', size=13.5, tag='AS-10')
    d.node('fin', 1480, 120, 100, 100, 'Fin: PQRS respondida', 'end', size=12.5)
    # Oficina
    d.node('a1', 210, 320, 180, 80, 'Recibe la solicitud por correo, ventanilla o redes', 'manual', size=13.5, tag='AS-01')
    d.node('a2', 430, 320, 160, 80, 'Registra y transcribe los datos a mano', 'manual', size=13.5, tag='AS-02')
    d.node('a3', 630, 320, 150, 80, 'Lee y clasifica el tipo', 'manual', size=13.5, tag='AS-04')
    d.node('q1', 815, 310, 150, 100, '¿Tipo y dependencia claros?', 'decision', size=13)
    d.node('a4', 1000, 320, 190, 80, 'Asigna la dependencia y reparte a mano', 'bneck', size=13.5, tag='AS-05')
    # Dependencia
    d.node('a5', 1000, 515, 190, 80, 'Recibe el expediente y espera turno', 'manual', size=13.5, tag='AS-06')
    d.node('a6', 1230, 515, 200, 80, 'Calcula y controla el plazo a mano (hábiles y festivos)', 'error', size=13.5, tag='AS-07')
    d.node('a7', 1470, 515, 170, 80, 'Prepara la respuesta de fondo', 'manual', size=13.5, tag='AS-08')
    d.node('q2', 1680, 505, 130, 100, '¿Dentro del plazo legal?', 'decision', size=12.5)
    d.node('err', 1650, 665, 190, 75, 'Respuesta extemporánea: riesgo de tutela y sanción', 'error', size=13, tag='AS-09')
    d.node('finbad', 1490, 655, 95, 95, 'Fin: fuera de plazo', 'endbad', size=12)
    # Coordinación
    d.node('s2', 215, 805, 110, 110, 'Inicio: corte periódico de informe', 'start', size=12)
    d.node('b1', 420, 820, 230, 80, 'Pide el estado a cada dependencia por correo o llamada', 'manual', size=13.5, tag='AS-11')
    d.node('b2', 720, 820, 240, 80, 'Consolida el informe a mano en hojas de cálculo', 'manual', size=13.5, tag='AS-12')
    d.node('fin2', 1030, 805, 110, 110, 'Fin: informe con datos desfasados', 'end', size=12)
    # flujo
    d.edge('s', 'a1', 'b', 't')
    d.edge('a1', 'a2')
    d.edge('a2', 'a3')
    d.edge('a3', 'q1')
    d.edge('q1', 'acl', 't', 'b', style='no', label='No', lpos=(880, 262))
    d.edge('acl', 'a3', 'l', 't', via=[('x', 705)])
    d.edge('q1', 'a4', style='yes', label='Sí', lpos=(983, 345))
    d.edge('a4', 'a5', 'b', 't')
    d.edge('a5', 'a6')
    d.edge('a6', 'a7')
    d.edge('a7', 'q2')
    d.edge('q2', 'rec', 't', 'b', style='yes', label='Sí', lpos=(1745, 470), do=-5)
    d.edge('rec', 'fin', 'l', 'r')
    d.edge('q2', 'err', 'b', 't', style='no', label='No', lpos=(1745, 633))
    d.edge('err', 'finbad', 'l', 'r')
    d.edge('s2', 'b1')
    d.edge('b1', 'b2')
    d.edge('b2', 'fin2')
    d.edge('b1', 'a5', 't', 'b', via=[('y', 745), ('x', 1095)], style='assoc', label='Solicitud de avance (manual)', lpos=(820, 745))
    # anotaciones en naranja, como en el documento de referencia
    O = P['orange']
    d.text(430, 432, 'Actividad repetitiva: transcripción y reprocesos', 12.5, 700, O, wrapw=200)
    d.text(1210, 432, 'Sin trazabilidad: no queda registro de quién asignó ni cuándo', 12.5, 700, O, wrapw=230)
    d.text(1230, 628, 'Sin alerta temprana: el vencimiento se detecta tarde', 12.5, 700, O, wrapw=200)
    d.text(470, 150, 'Espera del ciudadano mientras se aclara', 12.5, 700, O, wrapw=190)
    d.legend(1300, 790, [('start', 'Inicio'), ('end', 'Fin'), ('endbad', 'Fin con incumplimiento'), ('manual', 'Actividad manual'),
                         ('decision', 'Decisión'), ('bneck', 'Cuello de botella identificado'), ('error', 'Riesgo o problema'), ('e:assoc', 'Comunicación informal')],
             cols=2, colw=270, rowh=28)
    d.node('nota', 30, 975, 1840, 88,
           'Reconstrucción conceptual del escenario académico. El enunciado describe ~40 PQRS diarias por correo, ventanilla y redes sociales, reparto manual y respuestas posteriores al plazo legal con riesgo de tutelas y sanciones. '
           'El análisis caracteriza las actividades manuales y los puntos críticos descritos en el caso, como base para el diseño de la solución.',
           'note', size=13.5, align='start')
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
