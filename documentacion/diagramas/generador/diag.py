# -*- coding: utf-8 -*-
"""Generador de diagramas: una sola definicion -> SVG, PNG (rsvg) y draw.io.
Incluye un verificador geometrico (solapes, flechas que cruzan nodos,
textos que no caben, elementos fuera del lienzo)."""
from PIL import ImageFont
from xml.sax.saxutils import escape
import math, subprocess, os

FONT_DIR = '/usr/share/fonts/truetype/liberation/'
FAMILY = "Arial, Helvetica, 'Liberation Sans', sans-serif"
_FILES = {400: 'LiberationSans-Regular.ttf', 500: 'LiberationSans-Regular.ttf', 600: 'LiberationSans-Bold.ttf', 700: 'LiberationSans-Bold.ttf'}
_cache = {}


def _font(size, weight):
    k = (round(size * 4), weight)
    if k not in _cache:
        _cache[k] = ImageFont.truetype(FONT_DIR + _FILES[weight], k[0])
    return _cache[k]


def tw(text, size, weight=400):
    return _font(size, weight).getlength(text) / 4.0


def wrap(text, width, size, weight=400):
    lines = []
    for par in str(text).split('\n'):
        words = par.split(' ')
        cur = ''
        for w in words:
            cand = (cur + ' ' + w).strip()
            if cur and tw(cand, size, weight) > width:
                lines.append(cur)
                cur = w
            else:
                cur = cand
        lines.append(cur)
    return lines


# ---------------------------------------------------------------- paleta
# Estilo tomado del PDF de referencia (draw.io): carriles azul claro, cajas
# blancas con borde azul, rombos naranja claro, inicio/fin en circulo,
# cuello de botella en rojo, anotaciones en naranja.
P = dict(
    navy='#1F3A5F', lane_t='#0B1D6B', box='#2F7DC1', ink='#0B1D5C', ink2='#333F4F', ink3='#6B7A89', black='#000000',
    green='#2E7D32', green_l='#D5E8D4', red='#CC0000', red_l='#F8CECC', amber='#D79B00', amber_l='#FFE6CC',
    yellow_l='#FFF2CC', teal='#2F7DC1', teal_l='#E3F0FA', purple='#6A4C93', purple_l='#F1ECFA', slate='#555555',
    grey='#9AA5B1', grey_l='#F5F7F9', orange='#C55A11', white='#FFFFFF', lane_s='#A6B9DA',
    read='#1E6FB8', write='#C0561B', mail='#7B4FA0', verb='#EBF1FB', arrow_f='#BAC8D3', arrow_s='#23445D')

LANE_FILLS = ['#EBF1FB', '#EAF5EE', '#F2EEFA', '#FDF3E6', '#EEF2F6', '#E8F3FA', '#FBEFF1', '#F0F5E8', '#F6F3EC']

KIND = {
    # kind: fill, stroke, stroke-width, text color, weight, icon, shape
    'human':   (P['white'], P['box'], 1.4, P['ink'], 400, 'person', 'rect'),
    'manual':  (P['white'], P['box'], 1.4, P['ink'], 400, 'person', 'rect'),
    'act':     (P['white'], P['box'], 1.4, P['ink'], 400, None, 'rect'),
    'auto':    (P['white'], P['box'], 1.4, P['ink'], 400, 'gear', 'rect'),
    'code':    (P['white'], P['box'], 1.4, P['ink'], 400, 'code', 'rect'),
    'form':    (P['white'], P['box'], 1.4, P['ink'], 400, 'form', 'rect'),
    'mail':    (P['white'], P['box'], 1.4, P['ink'], 400, 'mail', 'rect'),
    'ai':      (P['white'], P['purple'], 1.6, P['ink'], 400, 'ai', 'rect'),
    'dbop':    (P['white'], P['box'], 1.4, P['ink'], 400, 'db', 'rect'),
    'clock':   (P['white'], P['box'], 1.4, P['ink'], 400, 'clock', 'rect'),
    'error':   (P['white'], P['red'], 1.6, P['ink'], 400, 'warn', 'rect'),
    'ok':      (P['white'], P['green'], 1.6, P['ink'], 400, 'check', 'rect'),
    'bneck':   (P['white'], '#B20000', 1.8, P['ink'], 700, None, 'rect'),
    'note':    (P['grey_l'], P['grey'], 1.2, P['ink2'], 400, None, 'rect'),
    'plain':   (P['white'], P['grey'], 1.2, P['ink'], 400, None, 'rect'),
    'card':    (P['white'], '#666666', 1.2, P['ink'], 400, None, 'rect'),
    'verb':    (P['verb'], '#666666', 1.4, P['black'], 400, None, 'rect'),
    'verb4':   (P['amber_l'], P['amber'], 1.4, P['black'], 400, None, 'rect'),
    'navycard': (P['navy'], P['navy'], 1.2, P['white'], 400, None, 'rect'),
    'yellowcard': (P['yellow_l'], P['amber'], 1.2, '#7A5A00', 400, None, 'rect'),
    'greencard': (P['green_l'], '#82B366', 1.2, P['ink'], 400, None, 'rect'),
    'redcard': (P['red_l'], '#B85450', 1.2, P['ink'], 400, None, 'rect'),
    'decision': (P['amber_l'], P['amber'], 1.4, P['ink'], 400, None, 'diamond'),
    'start':   (P['white'], P['black'], 1.2, P['black'], 400, None, 'circle'),
    'end':     (P['white'], P['black'], 3.0, P['black'], 400, None, 'circle'),
    'endok':   (P['white'], P['green'], 3.0, P['black'], 400, None, 'circle'),
    'endbad':  (P['white'], P['red'], 3.0, P['black'], 400, None, 'circle'),
    'db':      (P['teal_l'], P['box'], 1.4, P['ink'], 700, None, 'cyl'),
    'cloud':   (P['white'], P['box'], 1.4, P['ink'], 700, 'cloud', 'rect'),
    'anchor':  ('none', 'none', 0, P['ink'], 400, None, 'none'),
}

EDGE = {
    'flow':  (P['black'], 1.4, None),
    'yes':   (P['green'], 1.6, None),
    'no':    (P['red'], 1.6, None),
    'err':   (P['red'], 1.4, '6 4'),
    'read':  (P['read'], 1.8, None),
    'write': (P['write'], 2.2, None),
    'rw':    (P['purple'], 2.0, None),
    'mail':  (P['mail'], 1.6, '6 4'),
    'ai':    (P['purple'], 1.6, '4 3'),
    'assoc': (P['grey'], 1.3, '3 3'),
    'sub':   (P['navy'], 1.8, '8 4'),
    'ret':   (P['ink2'], 1.4, '6 4'),
    'reterr': (P['red'], 1.5, '6 4'),
}


def _icon(kind, x, y, s, color):
    """Iconos minimos en trazo, caja de s x s con esquina superior izquierda (x, y)."""
    c = color
    sw = max(1.2, s / 11)
    g = f'<g fill="none" stroke="{c}" stroke-width="{sw:.2f}" stroke-linecap="round" stroke-linejoin="round">'
    cx, cy = x + s / 2, y + s / 2
    if kind == 'person':
        g += f'<circle cx="{cx:.1f}" cy="{y + s * 0.32:.1f}" r="{s * 0.2:.1f}"/>'
        g += f'<path d="M{x + s * 0.15:.1f} {y + s * 0.95:.1f} a{s * 0.35:.1f} {s * 0.35:.1f} 0 0 1 {s * 0.7:.1f} 0"/>'
    elif kind == 'gear':
        g += f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{s * 0.18:.1f}"/>'
        for i in range(8):
            a = i * math.pi / 4
            g += (f'<line x1="{cx + math.cos(a) * s * 0.3:.1f}" y1="{cy + math.sin(a) * s * 0.3:.1f}" '
                  f'x2="{cx + math.cos(a) * s * 0.46:.1f}" y2="{cy + math.sin(a) * s * 0.46:.1f}"/>')
        g += f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{s * 0.32:.1f}"/>'
    elif kind == 'code':
        g += f'<path d="M{x + s * 0.32:.1f} {y + s * 0.2:.1f} L{x + s * 0.08:.1f} {cy:.1f} L{x + s * 0.32:.1f} {y + s * 0.8:.1f}"/>'
        g += f'<path d="M{x + s * 0.68:.1f} {y + s * 0.2:.1f} L{x + s * 0.92:.1f} {cy:.1f} L{x + s * 0.68:.1f} {y + s * 0.8:.1f}"/>'
        g += f'<line x1="{x + s * 0.57:.1f}" y1="{y + s * 0.12:.1f}" x2="{x + s * 0.43:.1f}" y2="{y + s * 0.88:.1f}"/>'
    elif kind == 'form':
        g += f'<rect x="{x + s * 0.15:.1f}" y="{y + s * 0.05:.1f}" width="{s * 0.7:.1f}" height="{s * 0.9:.1f}" rx="{s * 0.08:.1f}"/>'
        for k in (0.3, 0.5, 0.7):
            g += f'<line x1="{x + s * 0.3:.1f}" y1="{y + s * k:.1f}" x2="{x + s * 0.7:.1f}" y2="{y + s * k:.1f}"/>'
    elif kind == 'mail':
        g += f'<rect x="{x + s * 0.05:.1f}" y="{y + s * 0.2:.1f}" width="{s * 0.9:.1f}" height="{s * 0.62:.1f}" rx="{s * 0.06:.1f}"/>'
        g += f'<path d="M{x + s * 0.07:.1f} {y + s * 0.24:.1f} L{cx:.1f} {y + s * 0.56:.1f} L{x + s * 0.93:.1f} {y + s * 0.24:.1f}"/>'
    elif kind == 'ai':
        g += f'<rect x="{x + s * 0.12:.1f}" y="{y + s * 0.28:.1f}" width="{s * 0.76:.1f}" height="{s * 0.6:.1f}" rx="{s * 0.14:.1f}"/>'
        g += f'<line x1="{cx:.1f}" y1="{y + s * 0.28:.1f}" x2="{cx:.1f}" y2="{y + s * 0.1:.1f}"/>'
        g += f'<circle cx="{x + s * 0.36:.1f}" cy="{y + s * 0.56:.1f}" r="{s * 0.05:.1f}" fill="{c}"/>'
        g += f'<circle cx="{x + s * 0.64:.1f}" cy="{y + s * 0.56:.1f}" r="{s * 0.05:.1f}" fill="{c}"/>'
    elif kind == 'db':
        g += f'<ellipse cx="{cx:.1f}" cy="{y + s * 0.22:.1f}" rx="{s * 0.36:.1f}" ry="{s * 0.13:.1f}"/>'
        g += f'<path d="M{x + s * 0.14:.1f} {y + s * 0.22:.1f} V{y + s * 0.78:.1f} a{s * 0.36:.1f} {s * 0.13:.1f} 0 0 0 {s * 0.72:.1f} 0 V{y + s * 0.22:.1f}"/>'
        g += f'<path d="M{x + s * 0.14:.1f} {y + s * 0.5:.1f} a{s * 0.36:.1f} {s * 0.13:.1f} 0 0 0 {s * 0.72:.1f} 0"/>'
    elif kind == 'clock':
        g += f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{s * 0.42:.1f}"/>'
        g += f'<path d="M{cx:.1f} {y + s * 0.25:.1f} V{cy:.1f} L{x + s * 0.7:.1f} {y + s * 0.62:.1f}"/>'
    elif kind == 'warn':
        g += f'<path d="M{cx:.1f} {y + s * 0.08:.1f} L{x + s * 0.95:.1f} {y + s * 0.9:.1f} H{x + s * 0.05:.1f} Z"/>'
        g += f'<line x1="{cx:.1f}" y1="{y + s * 0.38:.1f}" x2="{cx:.1f}" y2="{y + s * 0.62:.1f}"/>'
        g += f'<circle cx="{cx:.1f}" cy="{y + s * 0.76:.1f}" r="{s * 0.03:.1f}" fill="{c}"/>'
    elif kind == 'check':
        g += f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{s * 0.42:.1f}"/>'
        g += f'<path d="M{x + s * 0.3:.1f} {cy:.1f} L{x + s * 0.45:.1f} {y + s * 0.66:.1f} L{x + s * 0.72:.1f} {y + s * 0.36:.1f}"/>'
    elif kind == 'cloud':
        g += (f'<path d="M{x + s * 0.25:.1f} {y + s * 0.78:.1f} H{x + s * 0.78:.1f} a{s * 0.18:.1f} {s * 0.18:.1f} 0 0 0 0 {-s * 0.36:.1f} '
              f'a{s * 0.26:.1f} {s * 0.26:.1f} 0 0 0 {-s * 0.5:.1f} {-s * 0.06:.1f} a{s * 0.2:.1f} {s * 0.2:.1f} 0 0 0 {-s * 0.03:.1f} {s * 0.42:.1f} Z"/>')
    elif kind == 'shield':
        g += f'<path d="M{cx:.1f} {y + s * 0.06:.1f} L{x + s * 0.88:.1f} {y + s * 0.22:.1f} V{y + s * 0.5:.1f} C{x + s * 0.88:.1f} {y + s * 0.75:.1f} {cx:.1f} {y + s * 0.94:.1f} {cx:.1f} {y + s * 0.94:.1f} C{cx:.1f} {y + s * 0.94:.1f} {x + s * 0.12:.1f} {y + s * 0.75:.1f} {x + s * 0.12:.1f} {y + s * 0.5:.1f} V{y + s * 0.22:.1f} Z"/>'
    elif kind == 'lock':
        g += f'<rect x="{x + s * 0.2:.1f}" y="{y + s * 0.45:.1f}" width="{s * 0.6:.1f}" height="{s * 0.45:.1f}" rx="{s * 0.06:.1f}"/>'
        g += f'<path d="M{x + s * 0.32:.1f} {y + s * 0.45:.1f} V{y + s * 0.3:.1f} a{s * 0.18:.1f} {s * 0.18:.1f} 0 0 1 {s * 0.36:.1f} 0 V{y + s * 0.45:.1f}"/>'
    elif kind == 'browser':
        g += f'<rect x="{x + s * 0.05:.1f}" y="{y + s * 0.15:.1f}" width="{s * 0.9:.1f}" height="{s * 0.7:.1f}" rx="{s * 0.08:.1f}"/>'
        g += f'<line x1="{x + s * 0.05:.1f}" y1="{y + s * 0.35:.1f}" x2="{x + s * 0.95:.1f}" y2="{y + s * 0.35:.1f}"/>'
    elif kind == 'chart':
        g += f'<path d="M{x + s * 0.1:.1f} {y + s * 0.9:.1f} H{x + s * 0.9:.1f}"/>'
        for i, hh in enumerate((0.35, 0.6, 0.8)):
            xx = x + s * (0.25 + i * 0.25)
            g += f'<line x1="{xx:.1f}" y1="{y + s * 0.85:.1f}" x2="{xx:.1f}" y2="{y + s * (0.85 - hh * 0.8):.1f}"/>'
    elif kind == 'docker':
        g += f'<rect x="{x + s * 0.08:.1f}" y="{y + s * 0.42:.1f}" width="{s * 0.84:.1f}" height="{s * 0.36:.1f}" rx="{s * 0.1:.1f}"/>'
        for i in range(3):
            g += f'<rect x="{x + s * (0.18 + i * 0.22):.1f}" y="{y + s * 0.2:.1f}" width="{s * 0.17:.1f}" height="{s * 0.17:.1f}"/>'
    g += '</g>'
    return g


class Diagram:
    def __init__(self, name, w, h, title, subtitle=None, footer=None, base=15):
        self.name, self.W, self.H = name, w, h
        self.title, self.subtitle, self.footer = title, subtitle, footer
        self.base = base
        self.lanes, self.zones, self.nodes, self.edges, self.texts, self.legends, self.raw = [], [], {}, [], [], [], []
        self.order = []
        self.issues = []
        self.blocks = []   # flechas de bloque
        self.lifelines = []
        self.tables = []

    # ------------------------------------------------------------ elementos
    def lane(self, label, y, h, fill=None, x0=30, label_w=150, x1=None, color=None):
        self.lanes.append(dict(label=label, y=y, h=h, fill=fill or LANE_FILLS[len(self.lanes) % len(LANE_FILLS)],
                               x0=x0, label_w=label_w, x1=x1 if x1 is not None else self.W - 30,
                               color=color or P['navy']))

    def zone(self, x, y, w, h, title=None, fill='none', stroke=P['grey'], dash='6 4', sw=1.4, tcolor=None, tsize=13, radius=10):
        self.zones.append(dict(x=x, y=y, w=w, h=h, title=title, fill=fill, stroke=stroke, dash=dash, sw=sw,
                               tcolor=tcolor or stroke, tsize=tsize, r=radius))

    def node(self, nid, x, y, w, h, text, kind='auto', tag=None, size=None, sub=None, align='middle', icon='default',
             weight=None, fill=None, stroke=None, subsize=None):
        assert nid not in self.nodes, nid
        self.nodes[nid] = dict(id=nid, x=x, y=y, w=w, h=h, text=text, kind=kind, tag=tag, size=size or self.base,
                               sub=sub, align=align, icon=icon, weight=weight, fill=fill, stroke=stroke, subsize=subsize)
        self.order.append(nid)
        return nid

    def text(self, x, y, s, size=None, weight=400, color=None, anchor='start', wrapw=None, bg=None, check=True, lh=1.3):
        self.texts.append(dict(x=x, y=y, s=s, size=size or self.base - 2, weight=weight, color=color or P['ink2'],
                               anchor=anchor, wrapw=wrapw, bg=bg, check=check, lh=lh))

    def edge(self, a, b, s='r', d='l', via=None, label=None, lpos=None, style='flow', so=0, do=0, lsize=None,
             arrow=True, start_arrow=False):
        self.edges.append(dict(a=a, b=b, s=s, d=d, via=via, label=label, lpos=lpos, style=style, so=so, do=do,
                               lsize=lsize or self.base - 2, arrow=arrow, start_arrow=start_arrow))

    def legend(self, x, y, items, title='Leyenda', cols=1, colw=250, rowh=30):
        self.legends.append(dict(x=x, y=y, items=items, title=title, cols=cols, colw=colw, rowh=rowh))

    def svgraw(self, s):
        self.raw.append(s)


    def lifeline(self, x, y1, y2):
        self.lifelines.append((x, y1, y2))

    def block_arrow(self, x, y, w, h, direction='r'):
        self.blocks.append(dict(x=x, y=y, w=w, h=h, d=direction))

    def table(self, x, y, colw, rows, rowh=34, head_fill=None, head_fills=None, size=None, head_size=None,
              aligns=None, bold_first=True, zebra=None, cell_fills=None, line='#555555', pad=8, valign_top=False):
        """rows[0] es el encabezado. rowh puede ser lista. cell_fills: dict {(r,c): color}."""
        size = size or self.base - 1
        head_size = head_size or size
        if not isinstance(rowh, list):
            rowh = [rowh] * len(rows)
        self.tables.append(dict(x=x, y=y, colw=colw, rows=rows, rowh=rowh, head_fill=head_fill or P['yellow_l'],
                                head_fills=head_fills or {}, size=size, head_size=head_size,
                                aligns=aligns or ['start'] * len(colw), bold_first=bold_first, zebra=zebra,
                                cell_fills=cell_fills or {}, line=line, pad=pad, top=valign_top))
        return x + sum(colw), y + sum(rowh)

    def _table_cells(self, T):
        """Genera (x, y, w, h, lines, size, weight, fill, align) por celda."""
        out = []
        yy = T['y']
        for r, row in enumerate(T['rows']):
            xx = T['x']
            h = T['rowh'][r]
            for c, val in enumerate(row):
                w = T['colw'][c]
                head = r == 0
                weight = 700 if head or (T['bold_first'] and c == 0) else 400
                size = T['head_size'] if head else T['size']
                if isinstance(val, tuple):
                    val, extra = val
                    weight = extra.get('weight', weight)
                    color = extra.get('color')
                else:
                    color = None
                fill = T['head_fills'].get(c, T['head_fill']) if head else (T['cell_fills'].get((r, c)) or (T['zebra'] if (T['zebra'] and r % 2 == 0) else '#FFFFFF'))
                lines = wrap(str(val), w - 2 * T['pad'], size, weight)
                out.append(dict(x=xx, y=yy, w=w, h=h, lines=lines, size=size, weight=weight, fill=fill,
                                align=T['aligns'][c] if not head else 'start', color=color or P['black'], head=head))
                xx += w
            yy += h
        return out

    def _svg_tables(self):
        o = []
        for T in self.tables:
            for C in self._table_cells(T):
                o.append(f'<rect x="{C["x"]}" y="{C["y"]}" width="{C["w"]}" height="{C["h"]}" fill="{C["fill"]}" stroke="{T["line"]}" stroke-width="1"/>')
                lh = C['size'] * 1.25
                tot = len(C['lines']) * lh
                ty = (C['y'] + T['pad'] + C['size'] * 0.9) if T['top'] and not C['head'] else (C['y'] + C['h'] / 2 - tot / 2 + C['size'] * 0.9)
                if C['align'] == 'middle':
                    tx, an = C['x'] + C['w'] / 2, 'middle'
                elif C['align'] == 'end':
                    tx, an = C['x'] + C['w'] - T['pad'], 'end'
                else:
                    tx, an = C['x'] + T['pad'], 'start'
                for i, ln in enumerate(C['lines']):
                    o.append(f'<text x="{tx:.1f}" y="{ty + i * lh:.1f}" text-anchor="{an}" font-size="{C["size"]}" font-weight="{C["weight"]}" fill="{C["color"]}">{escape(ln)}</text>')
        for B in self.blocks:
            x, y, w, h = B['x'], B['y'], B['w'], B['h']
            sh = h * 0.28
            hx = x + w - h * 0.5
            d = f'M{x} {y + sh} H{hx} V{y} L{x + w} {y + h / 2} L{hx} {y + h} V{y + h - sh} H{x} Z'
            o.append(f'<path d="{d}" fill="{P["arrow_f"]}" stroke="{P["arrow_s"]}" stroke-width="1.5" stroke-linejoin="round"/>')
        return '\n'.join(o)

    def _check_tables(self, iss):
        for T in self.tables:
            for C in self._table_cells(T):
                need = len(C['lines']) * C['size'] * 1.25 + 6
                if need > C['h'] + 0.5:
                    iss.append(f'celda no cabe ({C["lines"][:2]}...) {need:.0f}>{C["h"]}')
                for ln in C['lines']:
                    if tw(ln, C['size'], C['weight']) > C['w'] - 2 * T['pad'] + 0.5:
                        iss.append(f'palabra larga en celda: {ln}')
            x2, y2 = T['x'] + sum(T['colw']), T['y'] + sum(T['rowh'])
            if x2 > self.W - 6 or y2 > self.H - 6:
                iss.append('tabla fuera de lienzo')

    def _drawio_tables(self, cells, nid, esc):
        for T in self.tables:
            for C in self._table_cells(T):
                al = {'start': 'left', 'middle': 'center', 'end': 'right'}[C['align']]
                st = (f'rounded=0;whiteSpace=nowrap;html=0;fillColor={C["fill"]};strokeColor={T["line"]};fontFamily=Helvetica;'
                      f'fontSize={C["size"]};fontColor={C["color"]};align={al};spacingLeft={T["pad"]};spacingRight={T["pad"]};' +
                      ('fontStyle=1;' if C['weight'] >= 600 else '') + ('verticalAlign=top;spacingTop=4;' if T['top'] and not C['head'] else ''))
                cells.append(f'<mxCell id="{nid()}" value="{esc(chr(10).join(C["lines"]))}" style="{st}" vertex="1" parent="1"><mxGeometry x="{C["x"]}" y="{C["y"]}" width="{C["w"]}" height="{C["h"]}" as="geometry"/></mxCell>')
        for B in self.blocks:
            st = f'shape=singleArrow;whiteSpace=wrap;html=0;arrowWidth=0.44;arrowSize=0.38;fillColor={P["arrow_f"]};strokeColor={P["arrow_s"]};strokeWidth=1.5;'
            cells.append(f'<mxCell id="{nid()}" value="" style="{st}" vertex="1" parent="1"><mxGeometry x="{B["x"]}" y="{B["y"]}" width="{B["w"]}" height="{B["h"]}" as="geometry"/></mxCell>')

    # ------------------------------------------------------------ geometria
    def port(self, n, side, off=0):
        x, y, w, h = n['x'], n['y'], n['w'], n['h']
        if side == 'r': return (x + w, y + h / 2 + off)
        if side == 'l': return (x, y + h / 2 + off)
        if side == 't': return (x + w / 2 + off, y)
        if side == 'b': return (x + w / 2 + off, y + h)
        raise ValueError(side)

    def route(self, e):
        A, B = self.nodes[e['a']], self.nodes[e['b']]
        p1, p2 = self.port(A, e['s'], e['so']), self.port(B, e['d'], e['do'])
        if e['via'] is not None:
            pts = [p1]
            cur = p1
            for v in e['via']:
                # 'v' puede ser ('x', valor) o ('y', valor) para segmentos ortogonales, o un punto
                if isinstance(v, tuple) and len(v) == 2 and isinstance(v[0], str):
                    if v[0] == 'x': cur = (v[1], cur[1])
                    else: cur = (cur[0], v[1])
                else:
                    cur = v
                pts.append(cur)
            # cierre ortogonal hacia el destino
            last = pts[-1]
            if last[0] != p2[0] and last[1] != p2[1]:
                if e['d'] in ('l', 'r'): pts.append((last[0], p2[1]))
                else: pts.append((p2[0], last[1]))
            pts.append(p2)
            return pts
        s, d = e['s'], e['d']
        if p1[0] == p2[0] or p1[1] == p2[1]:
            return [p1, p2]
        if s in ('r', 'l') and d in ('r', 'l'):
            mx = (p1[0] + p2[0]) / 2
            return [p1, (mx, p1[1]), (mx, p2[1]), p2]
        if s in ('t', 'b') and d in ('t', 'b'):
            my = (p1[1] + p2[1]) / 2
            return [p1, (p1[0], my), (p2[0], my), p2]
        if s in ('r', 'l') and d in ('t', 'b'):
            return [p1, (p2[0], p1[1]), p2]
        return [p1, (p1[0], p2[1]), p2]

    def node_lines(self, n):
        size = n['size']
        weight = n['weight'] or KIND[n['kind']][4]
        shape = KIND[n['kind']][6]
        pad = 10
        has_icon = self._icon_of(n) is not None
        if shape == 'diamond':
            avail = n['w'] * 0.56
        elif shape == 'circle':
            avail = n['w'] * 0.74
        else:
            avail = n['w'] - 2 * pad - (36 if has_icon and n['align'] == 'middle' else (22 if has_icon else 0))
        lines = wrap(n['text'], avail, size, weight)
        ss = n.get('subsize') or size - 2
        sub = wrap(n['sub'], avail, ss, 400) if n['sub'] else []
        return lines, sub, size, weight, avail

    def _icon_of(self, n):
        if n['icon'] == 'default':
            return KIND[n['kind']][5]
        return n['icon']

    # ------------------------------------------------------------ verificador
    def check(self):
        iss = []
        M = 6
        boxes = []
        for nid in self.order:
            n = self.nodes[nid]
            if n['kind'] == 'anchor':
                continue
            bb = [n['x'], n['y'] - (30 if n['kind'] == 'bneck' else (9 if n['tag'] else 0)), n['x'] + n['w'], n['y'] + n['h']]
            boxes.append((nid, bb))
            if bb[0] < M or bb[1] < M or bb[2] > self.W - M or bb[3] > self.H - M:
                iss.append(f'fuera de lienzo: {nid}')
            lines, sub, size, weight, avail = self.node_lines(n)
            ss = n.get('subsize') or size - 2
            th = (len(lines) * size * 1.25 if n['text'] else 0) + (len(sub) * ss * 1.25 + 4 if sub else 0)
            shape = KIND[n['kind']][6]
            limit = n['h'] - 14 if shape == 'rect' else (n['h'] * 0.62 if shape == 'diamond' else n['h'] * 0.74)
            if shape == 'cyl':
                limit = n['h'] - 34
            if th > limit + 0.5:
                iss.append(f'texto no cabe en {nid}: {th:.0f}>{limit:.0f} ({lines})')
            for ln in lines:
                if tw(ln, size, weight) > avail + 0.5:
                    iss.append(f'palabra larga en {nid}: "{ln}"')
            for ln in sub:
                if tw(ln, n.get('subsize') or size - 2, 400) > avail + 0.5:
                    iss.append(f'palabra larga (detalle) en {nid}: "{ln}"')
        for i in range(len(boxes)):
            for j in range(i + 1, len(boxes)):
                a, b = boxes[i][1], boxes[j][1]
                if a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 1 and b[1] < a[3] - 1:
                    iss.append(f'solape de nodos: {boxes[i][0]} / {boxes[j][0]}')
        label_boxes = []
        for e in self.edges:
            pts = self.route(e)
            for k in range(len(pts) - 1):
                (x1, y1), (x2, y2) = pts[k], pts[k + 1]
                if abs(x1 - x2) > 0.5 and abs(y1 - y2) > 0.5:
                    iss.append(f'segmento diagonal {e["a"]}->{e["b"]}')
                seg = abs(x1 - x2) + abs(y1 - y2)
                if len(pts) > 2 and 0 < seg < 14:
                    iss.append(f'quiebre corto ({seg:.0f}px) en {e["a"]}->{e["b"]}')
                for nid, bb in boxes:
                    if nid in (e['a'], e['b']):
                        continue
                    n = self.nodes[nid]
                    r = (n['x'] + 1, n['y'] + 1, n['x'] + n['w'] - 1, n['y'] + n['h'] - 1)
                    if _seg_hits(x1, y1, x2, y2, r):
                        iss.append(f'flecha {e["a"]}->{e["b"]} cruza {nid}')
            if e['label']:
                lb = self._label_box(e, pts)
                label_boxes.append((f'etq {e["a"]}->{e["b"]}', lb))
        for t in self.texts:
            if not t['check']:
                continue
            tb = self._text_box(t)
            label_boxes.append((f'texto "{str(t["s"])[:20]}"', tb))
            for e in self.edges:
                pts = self.route(e)
                for k in range(len(pts) - 1):
                    (x1, y1), (x2, y2) = pts[k], pts[k + 1]
                    if _seg_hits(x1, y1, x2, y2, tb):
                        iss.append(f'flecha {e["a"]}->{e["b"]} cruza texto "{str(t["s"])[:25]}"')
        for T in self.tables:
            tb = (T['x'], T['y'], T['x'] + sum(T['colw']), T['y'] + sum(T['rowh']))
            for nid, bb in boxes:
                if tb[0] < bb[2] - 1 and bb[0] < tb[2] - 1 and tb[1] < bb[3] - 1 and bb[1] < tb[3] - 1:
                    iss.append(f'tabla se superpone a nodo {nid}')
        for name, lb in label_boxes:
            if lb[0] < M or lb[2] > self.W - M or lb[1] < M or lb[3] > self.H - M:
                iss.append(f'{name} fuera de lienzo')
            for nid, bb in boxes:
                if lb[0] < bb[2] - 1 and bb[0] < lb[2] - 1 and lb[1] < bb[3] - 1 and bb[1] < lb[3] - 1:
                    iss.append(f'{name} se superpone a nodo {nid}')
        for i in range(len(label_boxes)):
            for j in range(i + 1, len(label_boxes)):
                a, b = label_boxes[i][1], label_boxes[j][1]
                if a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 1 and b[1] < a[3] - 1:
                    iss.append(f'{label_boxes[i][0]} se superpone a {label_boxes[j][0]}')
        self._check_tables(iss)
        self.issues = iss
        return iss

    def _label_pos(self, e, pts):
        if e['lpos']:
            return e['lpos']
        best, L = 0, -1
        for k in range(len(pts) - 1):
            l = abs(pts[k][0] - pts[k + 1][0]) + abs(pts[k][1] - pts[k + 1][1])
            if l > L: best, L = k, l
        (x1, y1), (x2, y2) = pts[best], pts[best + 1]
        return ((x1 + x2) / 2, (y1 + y2) / 2)

    def _label_box(self, e, pts):
        x, y = self._label_pos(e, pts)
        lines = str(e['label']).split('\n')
        w = max(tw(l, e['lsize'], 600) for l in lines) + 10
        h = len(lines) * e['lsize'] * 1.25 + 4
        return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]

    def _text_lines(self, t):
        return wrap(t['s'], t['wrapw'], t['size'], t['weight']) if t['wrapw'] else str(t['s']).split('\n')

    def _text_box(self, t):
        lines = self._text_lines(t)
        w = max(tw(l, t['size'], t['weight']) for l in lines)
        h = len(lines) * t['size'] * t['lh']
        x = t['x'] - (w / 2 if t['anchor'] == 'middle' else (w if t['anchor'] == 'end' else 0))
        return [x - 2, t['y'] - t['size'] * 0.95, x + w + 2, t['y'] - t['size'] * 0.95 + h]

    # ------------------------------------------------------------ SVG
    def svg(self):
        o = []
        o.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.W}" height="{self.H}" viewBox="0 0 {self.W} {self.H}" '
                 f'font-family="{FAMILY}">')
        o.append('<defs>')
        for st, (col, sw, dash) in EDGE.items():
            o.append(f'<marker id="ah-{st}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
                     f'markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="{col}"/></marker>')
        o.append('<filter id="sombra" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.4" flood-color="#1F3A5F" flood-opacity="0.13"/></filter>')
        o.append('</defs>')
        o.append(f'<rect width="{self.W}" height="{self.H}" fill="#FFFFFF"/>')
        # cabecera al estilo del documento de referencia: titulo grande en negro
        o.append(f'<text x="30" y="52" font-size="34" font-weight="700" fill="{P["black"]}">{escape(self.title)}</text>')
        if self.subtitle:
            o.append(f'<text x="30" y="80" font-size="15" fill="{P["ink2"]}">{escape(self.subtitle)}</text>')
        for L in self.lanes:
            x0, x1 = L['x0'], L['x1']
            o.append(f'<rect x="{x0}" y="{L["y"]}" width="{x1 - x0}" height="{L["h"]}" fill="{L["fill"]}" stroke="{P["lane_s"]}" stroke-width="1"/>')
            lines = wrap(L['label'], L['label_w'] - 22, self.base, 700)
            lh = self.base * 1.25
            ty = L['y'] + L['h'] / 2 - (len(lines) - 1) * lh / 2 + self.base * 0.35
            for i, ln in enumerate(lines):
                o.append(f'<text x="{x0 + 12}" y="{ty + i * lh:.1f}" font-size="{self.base}" font-weight="700" fill="{P["lane_t"]}">{escape(ln)}</text>')
        for Z in self.zones:
            o.append(f'<rect x="{Z["x"]}" y="{Z["y"]}" width="{Z["w"]}" height="{Z["h"]}" rx="{Z["r"]}" fill="{Z["fill"]}" stroke="{Z["stroke"]}" '
                     f'stroke-width="{Z["sw"]}"' + (f' stroke-dasharray="{Z["dash"]}"' if Z['dash'] else '') + '/>')
            if Z['title']:
                o.append(f'<text x="{Z["x"] + 14}" y="{Z["y"] + Z["tsize"] + 9}" font-size="{Z["tsize"]}" font-weight="700" fill="{Z["tcolor"]}">{escape(Z["title"])}</text>')
        for r in self.raw:
            o.append(r)
        o.append(self._svg_tables())
        for (lx, ly1, ly2) in self.lifelines:
            o.append(f'<line x1="{lx}" y1="{ly1}" x2="{lx}" y2="{ly2}" stroke="#8796A5" stroke-width="1.4" stroke-dasharray="7 5"/>')
        # aristas debajo de nodos
        for e in self.edges:
            col, sw, dash = EDGE[e['style']]
            pts = self.route(e)
            d = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts)
            o.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{sw}"' + (f' stroke-dasharray="{dash}"' if dash else '') +
                     (f' marker-end="url(#ah-{e["style"]})"' if e['arrow'] else '') +
                     (f' marker-start="url(#ah-{e["style"]})"' if e['start_arrow'] else '') + ' stroke-linejoin="round"/>')
        for nid in self.order:
            o.append(self._svg_node(self.nodes[nid]))
        for e in self.edges:
            if e['label']:
                col = EDGE[e['style']][0]
                pts = self.route(e)
                x, y = self._label_pos(e, pts)
                lb = self._label_box(e, pts)
                o.append(f'<rect x="{lb[0]:.1f}" y="{lb[1]:.1f}" width="{lb[2] - lb[0]:.1f}" height="{lb[3] - lb[1]:.1f}" rx="4" fill="#FFFFFF" fill-opacity="0.96"/>')
                lines = str(e['label']).split('\n')
                lh = e['lsize'] * 1.25
                ty = y - (len(lines) - 1) * lh / 2 + e['lsize'] * 0.35
                for i, ln in enumerate(lines):
                    o.append(f'<text x="{x:.1f}" y="{ty + i * lh:.1f}" text-anchor="middle" font-size="{e["lsize"]}" font-weight="600" fill="{col}">{escape(ln)}</text>')
        for t in self.texts:
            lines = self._text_lines(t)
            if t['bg']:
                bb = self._text_box(t)
                o.append(f'<rect x="{bb[0] - 4:.1f}" y="{bb[1] - 3:.1f}" width="{bb[2] - bb[0] + 8:.1f}" height="{bb[3] - bb[1] + 6:.1f}" rx="5" fill="{t["bg"]}"/>')
            for i, ln in enumerate(lines):
                o.append(f'<text x="{t["x"]:.1f}" y="{t["y"] + i * t["size"] * t["lh"]:.1f}" text-anchor="{t["anchor"]}" font-size="{t["size"]}" '
                         f'font-weight="{t["weight"]}" fill="{t["color"]}">{escape(ln)}</text>')
        for Lg in self.legends:
            o.append(self._svg_legend(Lg))
        if self.footer:
            o.append(f'<line x1="30" y1="{self.H - 34}" x2="{self.W - 30}" y2="{self.H - 34}" stroke="#D5DCE3" stroke-width="1"/>')
            o.append(f'<text x="30" y="{self.H - 14}" font-size="12" fill="{P["ink3"]}">{escape(self.footer)}</text>')
        o.append('</svg>')
        return '\n'.join(o)

    def _svg_node(self, n):
        if n['kind'] == 'anchor':
            return ''
        fill, stroke, sw, tcol, weight, icon, shape = KIND[n['kind']]
        fill = n['fill'] or fill
        stroke = n['stroke'] or stroke
        x, y, w, h = n['x'], n['y'], n['w'], n['h']
        o = []
        if shape == 'rect':
            rx = 10 if n['kind'] in ('verb', 'verb4', 'card', 'navycard', 'yellowcard', 'greencard', 'redcard') else 0
            o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"' +
                     (' stroke-dasharray="5 4"' if n['kind'] == 'note' else '') + '/>')
        elif shape == 'diamond':
            cx, cy = x + w / 2, y + h / 2
            o.append(f'<path d="M{cx} {y} L{x + w} {cy} L{cx} {y + h} L{x} {cy} Z" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>')
        elif shape == 'circle':
            o.append(f'<circle cx="{x + w / 2}" cy="{y + h / 2}" r="{w / 2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
        elif shape == 'cyl':
            ry = 12
            o.append(f'<path d="M{x} {y + ry} V{y + h - ry} A{w / 2} {ry} 0 0 0 {x + w} {y + h - ry} V{y + ry}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
            o.append(f'<ellipse cx="{x + w / 2}" cy="{y + ry}" rx="{w / 2}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
        ic = self._icon_of(n)
        if ic and shape == 'rect':
            o.append(_icon(ic, x + w - 24, y + 7, 16, stroke))
        lines, sub, size, weight, avail = self.node_lines(n)
        lh = size * 1.25
        ssz = n.get('subsize') or size - 2
        slh = ssz * 1.25
        total = len(lines) * lh + (len(sub) * slh + 4 if sub else 0)
        cy = y + h / 2 + (6 if shape == 'cyl' else 0)
        ty = cy - total / 2 + size * 0.9
        if n['align'] == 'start':
            tx, anchor = x + 12, 'start'
        else:
            tx, anchor = x + w / 2, 'middle'
        for i, ln in enumerate(lines):
            o.append(f'<text x="{tx:.1f}" y="{ty + i * lh:.1f}" text-anchor="{anchor}" font-size="{size}" font-weight="{weight}" fill="{tcol}">{escape(ln)}</text>')
        sy = ty + len(lines) * lh + 4
        for i, ln in enumerate(sub):
            o.append(f'<text x="{tx:.1f}" y="{sy + i * slh:.1f}" text-anchor="{anchor}" font-size="{ssz}" fill="{"#DCE6F2" if tcol == P["white"] else P["ink2"]}">{escape(ln)}</text>')
        if n['kind'] == 'bneck':
            o.append(f'<text x="{x + w / 2:.1f}" y="{y - 10}" text-anchor="middle" font-size="15" font-weight="700" fill="{P["red"]}">CUELLO DE BOTELLA</text>')
        if n['tag']:
            tg = n['tag']
            pw = tw(tg, 10.5, 700) + 10
            tx0 = x + w - pw - 6 if n['kind'] == 'bneck' else x + 6
            o.append(f'<rect x="{tx0:.1f}" y="{y - 8}" width="{pw:.1f}" height="16" rx="8" fill="#DCE6F2" stroke="{P["box"]}" stroke-width="0.8"/>')
            o.append(f'<text x="{tx0 + pw / 2:.1f}" y="{y + 3.8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="{P["navy"]}">{escape(tg)}</text>')
        return '\n'.join(o)

    def _svg_legend(self, Lg):
        o = []
        x, y = Lg['x'], Lg['y']
        n = len(Lg['items'])
        rows = math.ceil(n / Lg['cols'])
        W = Lg['cols'] * Lg['colw'] + 20
        H = rows * Lg['rowh'] + 44
        o.append(f'<rect x="{x}" y="{y}" width="{W}" height="{H}" rx="4" fill="#FFFFFF" stroke="#999999"/>')
        o.append(f'<text x="{x + 12}" y="{y + 22}" font-size="13" font-weight="700" fill="{P["navy"]}">{escape(Lg["title"])}</text>')
        for i, (kind, label) in enumerate(Lg['items']):
            c, r = i // rows, i % rows
            ix, iy = x + 12 + c * Lg['colw'], y + 36 + r * Lg['rowh']
            o.append(self._legend_glyph(kind, ix, iy))
            o.append(f'<text x="{ix + 46}" y="{iy + 14}" font-size="12.5" fill="{P["ink"]}">{escape(label)}</text>')
        return '\n'.join(o)

    def legend_size(self, Lg):
        n = len(Lg['items']); rows = math.ceil(n / Lg['cols'])
        return Lg['cols'] * Lg['colw'] + 20, rows * Lg['rowh'] + 44

    def _legend_glyph(self, kind, x, y):
        if kind.startswith('e:'):
            st = kind[2:]
            col, sw, dash = EDGE[st]
            return (f'<path d="M{x} {y + 10} H{x + 34}" stroke="{col}" stroke-width="{sw}"' + (f' stroke-dasharray="{dash}"' if dash else '') +
                    f' marker-end="url(#ah-{st})"/>')
        if kind == 'tag':
            return f'<rect x="{x}" y="{y + 2}" width="34" height="16" rx="8" fill="{P["navy"]}"/><text x="{x + 17}" y="{y + 14}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">ID</text>'
        if kind.startswith('s:'):
            # estado (pastilla de color)
            col = kind[2:]
            return f'<rect x="{x}" y="{y + 2}" width="34" height="16" rx="8" fill="{col}"/>'
        fill, stroke, sw, tcol, weight, icon, shape = KIND[kind]
        if shape == 'diamond':
            return f'<path d="M{x + 17} {y} L{x + 34} {y + 10} L{x + 17} {y + 20} L{x} {y + 10} Z" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>'
        if shape == 'circle':
            return f'<circle cx="{x + 17}" cy="{y + 10}" r="9" fill="{fill}" stroke="{stroke}" stroke-width="{min(sw, 3)}"/>'
        if shape == 'cyl':
            return (f'<path d="M{x + 6} {y + 4} V{y + 17} A11 3 0 0 0 {x + 28} {y + 17} V{y + 4}" fill="{fill}" stroke="{stroke}" stroke-width="1.4"/>'
                    f'<ellipse cx="{x + 17}" cy="{y + 4}" rx="11" ry="3" fill="{fill}" stroke="{stroke}" stroke-width="1.4"/>')
        g = f'<rect x="{x}" y="{y}" width="34" height="20" rx="5" fill="{fill}" stroke="{stroke}" stroke-width="{min(sw, 2.4)}"' + (' stroke-dasharray="4 3"' if kind == 'note' else '') + '/>'
        if icon:
            g += _icon(icon, x + 10, y + 3, 14, stroke)
        return g

    # ------------------------------------------------------------ draw.io
    def drawio(self):
        cells = []
        cid = [2]

        def nid():
            cid[0] += 1
            return f'c{cid[0]}'

        def esc(s):
            return escape(str(s), {'"': '&quot;', '\n': '&#xa;'})

        def text_cell(x, y, w, h, s, size, weight=400, color=P['ink2'], align='left', bg='none'):
            st = (f'text;html=0;whiteSpace=wrap;align={align};verticalAlign=top;fontFamily=Helvetica;fontSize={size};'
                  f'fontColor={color};' + ('fontStyle=1;' if weight >= 600 else '') + (f'labelBackgroundColor={bg};' if bg != 'none' else ''))
            cells.append(f'<mxCell id="{nid()}" value="{esc(s)}" style="{st}" vertex="1" parent="1"><mxGeometry x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" as="geometry"/></mxCell>')

        text_cell(30, 18, self.W - 60, 42, self.title, 34, 700, P['black'])
        if self.subtitle:
            text_cell(30, 62, self.W - 60, 24, self.subtitle, 15, 400, P['ink2'])
        for L in self.lanes:
            st = f'rounded=0;whiteSpace=wrap;html=0;fillColor={L["fill"]};strokeColor={P["lane_s"]};'
            cells.append(f'<mxCell id="{nid()}" value="" style="{st}" vertex="1" parent="1"><mxGeometry x="{L["x0"]}" y="{L["y"]}" width="{L["x1"] - L["x0"]}" height="{L["h"]}" as="geometry"/></mxCell>')
            st2 = f'text;html=0;whiteSpace=nowrap;fontFamily=Helvetica;fontSize={self.base};fontStyle=1;fontColor={P["lane_t"]};align=left;verticalAlign=middle;spacingLeft=12;'
            lab = '\n'.join(wrap(L['label'], L['label_w'] - 22, self.base, 700))
            cells.append(f'<mxCell id="{nid()}" value="{esc(lab)}" style="{st2}" vertex="1" parent="1"><mxGeometry x="{L["x0"]}" y="{L["y"]}" width="{L["label_w"]}" height="{L["h"]}" as="geometry"/></mxCell>')
        for Z in self.zones:
            st = (f'rounded=1;arcSize=3;whiteSpace=wrap;html=0;fillColor={Z["fill"] if Z["fill"] != "none" else "none"};strokeColor={Z["stroke"]};'
                  f'strokeWidth={Z["sw"]};' + ('dashed=1;' if Z['dash'] else '') + f'verticalAlign=top;align=left;spacingLeft=12;spacingTop=4;fontFamily=Helvetica;fontSize={Z["tsize"]};fontStyle=1;fontColor={Z["tcolor"]};')
            cells.append(f'<mxCell id="{nid()}" value="{esc(Z["title"] or "")}" style="{st}" vertex="1" parent="1"><mxGeometry x="{Z["x"]}" y="{Z["y"]}" width="{Z["w"]}" height="{Z["h"]}" as="geometry"/></mxCell>')
        self._drawio_tables(cells, nid, esc)
        for (lx, ly1, ly2) in self.lifelines:
            cells.append(f'<mxCell id="{nid()}" value="" style="endArrow=none;html=0;dashed=1;dashPattern=7 5;strokeColor=#8796A5;strokeWidth=1.4;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="{lx}" y="{ly1}" as="sourcePoint"/><mxPoint x="{lx}" y="{ly2}" as="targetPoint"/></mxGeometry></mxCell>')
        ids = {}
        for k in self.order:
            n = self.nodes[k]
            fill, stroke, sw, tcol, weight, icon, shape = KIND[n['kind']]
            if shape == 'none':
                i = nid(); ids[k] = i
                cells.append(f'<mxCell id="{i}" value="" style="text;fillColor=none;strokeColor=none;" vertex="1" parent="1"><mxGeometry x="{n["x"]}" y="{n["y"]}" width="{max(n["w"],1)}" height="{max(n["h"],1)}" as="geometry"/></mxCell>')
                continue
            fill = n['fill'] or fill
            stroke = n['stroke'] or stroke
            base = (f'whiteSpace=nowrap;html=0;fillColor={fill};strokeColor={stroke};strokeWidth={sw};fontFamily=Helvetica;'
                    f'fontSize={n["size"]};fontColor={tcol};' + ('fontStyle=1;' if (n['weight'] or weight) >= 600 else ''))
            if shape == 'rect':
                st = ('rounded=1;arcSize=6;' if n['kind'] in ('verb','verb4','card','navycard','yellowcard','greencard','redcard') else 'rounded=0;') + base + ('dashed=1;' if n['kind'] == 'note' else '') + ('align=left;spacingLeft=10;' if n['align'] == 'start' else '')
            elif shape == 'diamond':
                st = 'rhombus;' + base
            elif shape == 'circle':
                st = 'ellipse;aspect=fixed;' + base
            else:
                st = 'shape=cylinder3;boundedLbl=1;size=12;' + base
            ln_, sb_, sz_, wt_, _ = self.node_lines(n)
            if sb_:
                # titulo y detalle con tamanos distintos: etiqueta HTML de draw.io
                subcol = '#DCE6F2' if tcol == P['white'] else P['ink2']
                val = (f'<span style="font-size:{sz_}px;font-weight:{"bold" if wt_ >= 600 else "normal"}">' + '<br>'.join(escape(x) for x in ln_) +
                       f'</span><br><span style="font-size:{n.get("subsize") or sz_ - 2}px;font-weight:normal;color:{subcol}">' + '<br>'.join(escape(x) for x in sb_) + '</span>')
                st = st.replace('html=0;', 'html=1;').replace('fontStyle=1;', '')
            else:
                val = '\n'.join(ln_)
            i = nid()
            ids[k] = i
            cells.append(f'<mxCell id="{i}" value="{esc(val)}" style="{st}" vertex="1" parent="1"><mxGeometry x="{n["x"]}" y="{n["y"]}" width="{n["w"]}" height="{n["h"]}" as="geometry"/></mxCell>')
            if n['kind'] == 'bneck':
                text_cell(n['x'], n['y'] - 30, n['w'], 22, 'CUELLO DE BOTELLA', 15, 700, P['red'], 'center')
            if n['tag']:
                pw = tw(n['tag'], 10.5, 700) + 10
                tx0 = n['x'] + n['w'] - pw - 6 if n['kind'] == 'bneck' else n['x'] + 6
                st = f'rounded=1;arcSize=50;whiteSpace=wrap;html=0;fillColor=#DCE6F2;strokeColor={P["box"]};fontColor={P["navy"]};fontSize=10;fontStyle=1;fontFamily=Helvetica;'
                cells.append(f'<mxCell id="{nid()}" value="{esc(n["tag"])}" style="{st}" vertex="1" parent="1"><mxGeometry x="{tx0:.1f}" y="{n["y"] - 8}" width="{pw:.1f}" height="16" as="geometry"/></mxCell>')
        for e in self.edges:
            col, sw, dash = EDGE[e['style']]
            pts = self.route(e)
            A, B = self.nodes[e['a']], self.nodes[e['b']]

            def rel(n, p):
                return (max(0, min(1, (p[0] - n['x']) / n['w'])), max(0, min(1, (p[1] - n['y']) / n['h'])))
            ex, ey = rel(A, pts[0])
            nx_, ny_ = rel(B, pts[-1])
            st = (f'edgeStyle=none;rounded=0;html=0;strokeColor={col};strokeWidth={sw};' + (f'dashed=1;dashPattern={dash};' if dash else '') +
                  ('endArrow=block;endFill=1;' if e['arrow'] else 'endArrow=none;') + ('startArrow=block;startFill=1;' if e['start_arrow'] else '') +
                  f'exitX={ex:.3f};exitY={ey:.3f};exitDx=0;exitDy=0;entryX={nx_:.3f};entryY={ny_:.3f};entryDx=0;entryDy=0;')
            mids = ''.join(f'<mxPoint x="{x:.1f}" y="{y:.1f}"/>' for x, y in pts[1:-1])
            arr = f'<Array as="points">{mids}</Array>' if mids else ''
            cells.append(f'<mxCell id="{nid()}" value="" style="{st}" edge="1" parent="1" source="{ids[e["a"]]}" target="{ids[e["b"]]}"><mxGeometry relative="1" as="geometry">{arr}</mxGeometry></mxCell>')
            if e['label']:
                lb = self._label_box(e, pts)
                text_cell(lb[0], lb[1] - 2, lb[2] - lb[0] + 6, lb[3] - lb[1] + 4, e['label'], e['lsize'], 600, col, 'center', '#FFFFFF')
        for t in self.texts:
            bb = self._text_box(t)
            text_cell(bb[0], bb[1] - 2, bb[2] - bb[0] + 10, bb[3] - bb[1] + 6, '\n'.join(self._text_lines(t)), t['size'], t['weight'], t['color'],
                      {'start': 'left', 'middle': 'center', 'end': 'right'}[t['anchor']], t['bg'] or 'none')
        for Lg in self.legends:
            W, H = self.legend_size(Lg)
            st = 'rounded=1;arcSize=4;whiteSpace=wrap;html=0;fillColor=#FFFFFF;strokeColor=#999999;verticalAlign=top;align=left;spacingLeft=10;fontFamily=Helvetica;fontSize=13;fontStyle=1;fontColor=#1F3A5F;'
            cells.append(f'<mxCell id="{nid()}" value="{esc(Lg["title"])}" style="{st}" vertex="1" parent="1"><mxGeometry x="{Lg["x"]}" y="{Lg["y"]}" width="{W}" height="{H}" as="geometry"/></mxCell>')
            rows = math.ceil(len(Lg['items']) / Lg['cols'])
            for i, (kind, label) in enumerate(Lg['items']):
                c, r = i // rows, i % rows
                ix, iy = Lg['x'] + 12 + c * Lg['colw'], Lg['y'] + 36 + r * Lg['rowh']
                if kind.startswith('e:'):
                    col, sw, dash = EDGE[kind[2:]]
                    st = f'endArrow=block;endFill=1;html=0;strokeColor={col};strokeWidth={sw};' + (f'dashed=1;dashPattern={dash};' if dash else '')
                    cells.append(f'<mxCell id="{nid()}" value="" style="{st}" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="{ix}" y="{iy + 10}" as="sourcePoint"/><mxPoint x="{ix + 34}" y="{iy + 10}" as="targetPoint"/></mxGeometry></mxCell>')
                elif kind.startswith('s:') or kind == 'tag':
                    col = kind[2:] if kind.startswith('s:') else P['navy']
                    cells.append(f'<mxCell id="{nid()}" value="" style="rounded=1;arcSize=50;fillColor={col};strokeColor=none;" vertex="1" parent="1"><mxGeometry x="{ix}" y="{iy + 2}" width="34" height="16" as="geometry"/></mxCell>')
                else:
                    fill, stroke, sw, tcol, weight, icon, shape = KIND[kind]
                    sh = {'rect': 'rounded=1;', 'diamond': 'rhombus;', 'circle': 'ellipse;', 'cyl': 'shape=cylinder3;size=4;'}[shape]
                    cells.append(f'<mxCell id="{nid()}" value="" style="{sh}fillColor={fill};strokeColor={stroke};strokeWidth={min(sw, 2.4)};" vertex="1" parent="1"><mxGeometry x="{ix}" y="{iy}" width="34" height="20" as="geometry"/></mxCell>')
                text_cell(ix + 44, iy + 1, Lg['colw'] - 50, 20, label, 12.5, 400, P['ink'])
        if self.footer:
            text_cell(30, self.H - 30, self.W - 60, 20, self.footer, 12, 400, P['ink3'])
        body = '\n'.join(cells)
        return (f'<mxfile host="app.diagrams.net" type="device"><diagram id="{self.name}" name="{escape(self.title[:60])}">'
                f'<mxGraphModel dx="{self.W}" dy="{self.H}" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" '
                f'page="1" pageScale="1" pageWidth="{self.W}" pageHeight="{self.H}" math="0" shadow="0" background="#FFFFFF"><root>'
                f'<mxCell id="0"/><mxCell id="1" parent="0"/>\n{body}\n</root></mxGraphModel></diagram></mxfile>')

    # ------------------------------------------------------------ salida
    def save(self, outdir=None, png=True):
        from pathlib import Path
        import shutil
        root = Path(outdir) if outdir else Path(__file__).resolve().parent.parent
        for folder in ('svg', 'drawio', 'png'):
            (root / folder).mkdir(parents=True, exist_ok=True)
        svg = root / 'svg' / (self.name + '.svg')
        drawio = root / 'drawio' / (self.name + '.drawio')
        img = root / 'png' / (self.name + '.png')
        svg.write_text(self.svg(), encoding='utf-8')
        drawio.write_text(self.drawio(), encoding='utf-8')
        if png:
            if shutil.which('rsvg-convert'):
                subprocess.run(['rsvg-convert', '-z', '2', '-b', 'white', '-o', str(img), str(svg)], check=True)
            else:
                import cairosvg
                cairosvg.svg2png(url=str(svg), write_to=str(img), scale=2, background_color='white')
        return str(svg)


def _seg_hits(x1, y1, x2, y2, r):
    rx1, ry1, rx2, ry2 = r
    if abs(y1 - y2) < 0.5:  # horizontal
        y = y1
        if not (ry1 < y < ry2):
            return False
        a, b = sorted((x1, x2))
        return a < rx2 and b > rx1
    if abs(x1 - x2) < 0.5:  # vertical
        x = x1
        if not (rx1 < x < rx2):
            return False
        a, b = sorted((y1, y2))
        return a < ry2 and b > ry1
    return False
