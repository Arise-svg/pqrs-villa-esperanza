from diag import Diagram, P
FOOT = 'Fuentes: datos/04-indicadores.sql (vistas vi_*), datos/08-dashboard-lector.sql (fn_dashboard_pqrs) y observaciones del dashboard · Datos de prueba ficticios; los vencimientos dependen de la fecha'

GREEN, BLUE, RED, AMBER = ('#82B366', '#5E8F48'), ('#7EA6E0', '#2F7DC1'), ('#E07B74', '#B85450'), ('#F2C14E', '#D79B00')
DEPS = [  # dependencia, total, respondidas, abiertas, vencidas, por vencer, a tiempo, cumplimiento, promedio
    ('Movilidad', 7, 2, 5, 1, 1, 1, 50, '12,5'), ('Obras', 7, 2, 5, 2, 0, 0, 0, '18,0'),
    ('Gobierno', 6, 2, 4, 1, 1, 2, 100, '11,0'), ('Hacienda', 6, 4, 2, 0, 0, 2, 50, '13,3'),
    ('Salud', 6, 2, 4, 2, 2, 1, 50, '16,5'), ('Educación', 5, 1, 4, 2, 1, 1, 100, '14,0')]


def bar(d, nid, x, y, w, h, col):
    if w > 0.5:
        d.node(nid, x, y, w, h, '', 'plain', fill=col[0], stroke=col[1], icon=None)


def build():
    d = Diagram('09-indicadores-de-gestion', 2000, 1170, 'Indicadores de gestión',
                'Valores observados en el dashboard el 06/12/2026 con 37 PQRS registradas, antes de la prueba de inyección. Datos de prueba ficticios.', FOOT, base=14)
    K = [('37', 'Total de PQRS', 'card'), ('13', 'Respondidas', 'card'), ('24', 'Abiertas', 'card'), ('8', 'Vencidas', 'yellowcard'),
         ('5', 'Por vencer (≤ 3 días hábiles)', 'card'), ('53,8 %', 'Cumplimiento de plazos', 'navycard'),
         ('14,1', 'Promedio de respuesta (días hábiles)', 'card'), ('4', 'Anónimas', 'card'), ('9', 'Escaladas a revisión', 'card')]
    for i, (v, l, kind) in enumerate(K):
        d.node(f'k{i}', 30 + i * 216, 100, 205, 118, v, kind, size=32, weight=700, icon=None, sub=l, subsize=14)
    Z = dict(fill='#FFFFFF', stroke='#999999', dash=None, tcolor=P['black'], tsize=16)
    d.zone(30, 245, 560, 440, 'Cumplimiento de plazos', **Z)
    d.zone(620, 245, 640, 440, 'PQRS por tipo', **Z)
    d.zone(1290, 245, 680, 440, 'Estado de las PQRS por dependencia', **Z)
    d.zone(30, 715, 960, 330, 'Cumplimiento y tiempo promedio por dependencia', **Z)
    d.zone(1020, 715, 950, 330, 'Mediciones en distintos momentos de prueba', **Z)
    # --- cumplimiento global
    W = 480
    a = round(W * 7 / 13)
    bar(d, 'ba', 70, 330, a, 56, GREEN)
    bar(d, 'bf', 70 + a, 330, W - a, 56, RED)
    d.text(70, 316, 'A tiempo: 7 (53,8 %)', 15, 700, P['green'])
    d.text(550, 316, 'Fuera de plazo: 6 (46,2 %)', 15, 700, P['red'], anchor='end')
    d.text(70, 428, '100 × respondidas a tiempo ÷ respondidas', 14.5, 700, P['ink'])
    d.text(70, 455, 'a tiempo: fecha de respuesta ≤ fecha límite legal', 14, 400, P['ink2'])
    d.node('kc', 70, 495, 480, 140, 'Escenario de prueba', 'yellowcard', size=15.5, weight=700, icon=None, align='start', subsize=13.5,
           sub='Los 35 registros iniciales representan el escenario académico. Las 13 respondidas provienen de ese conjunto de prueba.')
    # --- por tipo
    tipos = [('petición', 9), ('queja', 8), ('reclamo', 6), ('solicitud de información', 6), ('denuncia', 3), ('sugerencia', 3), ('consulta', 2)]
    for j, (lab, v) in enumerate(tipos):
        y = 292 + j * 52
        d.text(840, y + 21, lab, 14.5, 400, P['ink'], anchor='end')
        w = 330 * v / 9
        bar(d, f't{j}', 850, y, w, 32, BLUE)
        d.text(850 + w + 8, y + 21, str(v), 14.5, 700, P['ink'])
    d.text(640, 665, 'Suma 37 · vista vi_por_tipo', 13, 400, P['ink2'])
    # --- estado por dependencia (apilado)
    sc = 52
    for j, (dep, tot, resp, ab, ven, pv, at, pct, prom) in enumerate(DEPS):
        y = 300 + j * 54
        d.text(1420, y + 22, dep, 14.5, 400, P['ink'], anchor='end')
        x = 1430
        for k, (v, col) in enumerate(((resp, GREEN), (ab - ven, BLUE), (ven, RED))):
            bar(d, f'e{j}{k}', x, y, v * sc, 34, col)
            x += v * sc
        d.text(x + 8, y + 22, str(tot), 14.5, 700, P['ink'])
    ly = 640
    for k, (lab, col) in enumerate((('Respondidas', GREEN), ('Abiertas no vencidas', BLUE), ('Vencidas', RED))):
        lx = 1320 + k * 205
        bar(d, f'lg{k}', lx, ly, 26, 16, col)
        d.text(lx + 34, ly + 13, lab, 13.5, 400, P['ink'])
    # --- cumplimiento por dependencia
    d.text(205, 778, 'Dependencia', 13.5, 700, P['ink2'], anchor='end')
    d.text(220, 778, '0 %', 12.5, 400, P['ink3'])
    d.text(620, 778, '100 %', 12.5, 400, P['ink3'], anchor='end')
    d.text(645, 778, 'Respondidas a tiempo · promedio de respuesta', 13.5, 700, P['ink2'])
    for j, (dep, tot, resp, ab, ven, pv, at, pct, prom) in enumerate(DEPS):
        y = 792 + j * 38
        d.text(205, y + 19, dep, 14.5, 400, P['ink'], anchor='end')
        d.zone(220, y, 400, 26, None, fill='#F2F4F7', stroke='#D5DCE3', dash=None, sw=1, radius=2)
        col = GREEN if pct >= 80 else (AMBER if pct >= 50 else RED)
        bar(d, f'cb{j}', 220, y, 400 * pct / 100, 26, col)
        d.text(645, y + 19, f'{pct} %  ({at} de {resp})  ·  {prom} días hábiles', 14.5, 700 if pct < 50 else 400, P['red'] if pct < 50 else P['ink'])
    for k, (lab, col) in enumerate((('80 % o más', GREEN), ('50 % a 79,9 %', AMBER), ('Menos de 50 %', RED))):
        lx = 220 + k * 190
        bar(d, f'cl{k}', lx, 1018, 26, 14, col)
        d.text(lx + 34, 1030, lab, 13, 400, P['ink'])
    # --- mediciones en distintos momentos
    rows = [['Momento y fuente', 'Total', 'Abiertas', 'Vencidas', 'Por vencer', 'Cumplim.', 'Nota'],
            ['03/12 · vi_tablero', '35', '22', '5', '7', '53,8 %', 'Datos de prueba iniciales'],
            ['05/12 · estadisticas_pqrs (Inspector)', '37', '24', '8', 'n. d.', '53,8 %', 'Tras PQRS 0036 y 0037'],
            ['06/12 · dashboard', '37', '24', '8', '5', '53,8 %', 'Valores de esta figura'],
            ['06/12 01:38 · prueba de inyección', '37 → 38', 'n. d.', 'n. d.', 'n. d.', 'n. d.', 'Respuestas sin cambio (13)']]
    al = ['start'] + ['middle'] * 5 + ['start']
    d.table(1040, 765, [290, 80, 85, 85, 95, 90, 185], rows, rowh=[36, 46, 46, 46, 46], size=13.5, head_size=13.5, aligns=al,
            cell_fills={(3, c): '#FFF2CC' for c in range(7)})
    d.text(1040, 1018, 'n. d.: no disponible en la evidencia. Los vencimientos cambian con la fecha de consulta.', 13, 400, P['ink2'])
    d.text(30, 1088, 'Los indicadores describen el escenario de prueba. El promedio de respuesta corresponde a días hábiles de gestión de cada PQRS, no al tiempo de ejecución del software.',
           14, 700, P['orange'], wrapw=1940)
    return d


if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
