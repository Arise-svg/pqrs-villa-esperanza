# -*- coding: utf-8 -*-
"""Informe tecnico simplificado (version academica). HTML -> PDF con Chrome, una
pagina horizontal por diagrama, indice con numeros de pagina reales."""
import re, html, asyncio, pathlib, subprocess, io, base64

OUT = pathlib.Path(__file__).resolve().parent.parent
E = html.escape

DIAG = [  # archivo, titulo de figura, apartado, texto del apartado
    ('01-diagrama-as-is', 'Diagrama AS-IS', '5. Diagrama AS-IS',
     'Reconstrucción conceptual del escenario académico: según el caso, la Alcaldía recibía unas 40 PQRS diarias por correo, ventanilla y redes sociales, las repartía a mano y muchas se respondían después del plazo legal, con riesgo de tutelas y sanciones. '
     'El diagrama muestra cuatro actores y señala la transcripción repetitiva, la espera por aclaraciones, el reparto manual, el control manual de plazos y la consolidación manual de informes. '
     'El análisis se centra en las actividades y los puntos críticos del escenario académico.'),
    ('02-cuello-de-botella', 'Análisis del cuello de botella', '6. Análisis del cuello de botella',
     'Todas las solicitudes pasaban por una única actividad humana de clasificación y reparto antes de que la dependencia empezara a trabajar. Esta actividad constituye el cuello de botella principal identificado en el escenario. '
     'La tabla relaciona siete problemas con la actividad afectada, el actor, la causa, la consecuencia, el riesgo y la solución implementada.'),
    ('03-verbo-to-be', 'Verbo TO-BE', '7. Verbo TO-BE',
     'La solución elimina la transcripción, el reparto humano y el cálculo manual de plazos; simplifica la entrada con un formulario validado y la gestión con lenguaje natural; integra todos los componentes sobre una sola base de datos; '
     'y automatiza la clasificación, la radicación, los plazos, las notificaciones y las alertas. La respuesta de fondo sigue siendo una actividad humana.'),
    ('04-diagrama-to-be-general', 'Diagrama TO-BE general', '8. Diagrama TO-BE general',
     'Proceso completo en ocho carriles, en el orden real de los workflows y del código: radicación con sus rutas de rechazo y de falla técnica, clasificación con escalamiento, notificaciones, alertas, '
     'gestión administrativa desde Claude Desktop mediante el servidor MCP y consulta del dashboard mediante el servidor MCP de solo lectura. Los subprocesos de radicación y alertas se detallan en las figuras 5 y 6.'),
    ('05-radicacion-detallada', 'Subproceso de radicación de una PQRS', '9. Subproceso de radicación de PQRS',
     'Los 19 nodos del workflow «PQRS Villa Esperanza - 1 Radicacion» y sus conexiones reales. La validación de entrada ocurre antes de llamar al modelo; la salida del agente se valida con código; '
     'el radicado, el plazo y la fecha límite los asigna un disparador de PostgreSQL con el calendario de festivos. Los fallos de correo no detienen el flujo.'),
    ('06-alertas-vencimiento-detallado', 'Subproceso de alertas de vencimiento', '10. Subproceso de alertas de vencimiento',
     'El workflow «PQRS Villa Esperanza - 2 Alerta de vencimiento» se ejecuta de lunes a viernes a las 7:00 a. m. (el cron no excluye los festivos). Agrupa por dependencia las PQRS que vencen en tres días hábiles o menos, '
     'envía un correo por dependencia y marca como alertadas solo las PQRS cuyos correos aceptó el servidor SMTP, en una operación atómica que evita duplicados.'),
    ('07-arquitectura-tecnologica', 'Arquitectura tecnológica', '11. Arquitectura tecnológica',
     'Componentes locales (n8n en Docker, procesos Node.js de los dos servidores MCP, backend y navegador del dashboard) y servicios en la nube (Google Gemini, Gmail SMTP, Supabase PostgreSQL y el servicio de Claude que usa Claude Desktop), '
     'con sus protocolos, roles de acceso y límites de confianza. El único canal de entrada ciudadano implementado es el formulario web; la radicación por ventanilla se hace con la herramienta radicar_pqrs.'),
    ('08-capas-de-seguridad', 'Capas de seguridad del sistema', '12. Capas de seguridad',
     'Once capas de defensa en profundidad, desde la validación del formulario hasta la protección de archivos privados en Git. Cada capa indica sus controles y si su eficacia fue comprobada mediante pruebas registradas '
     'o si está implementada sin eficacia integral demostrada. El recuadro inferior señala lo que no está implementado.'),
    ('09-indicadores-de-gestion', 'Indicadores de gestión', '13. Indicadores de gestión',
     'Indicadores implementados en las vistas de PostgreSQL y mostrados en el dashboard. Los valores corresponden a la observación del 06/12/2026 con 37 PQRS registradas, antes de la prueba de inyección que elevó el total a 38. '
     'Son datos de prueba ficticios y los vencimientos dependen de la fecha de consulta.'),
    ('10-comparativa-as-is-to-be', 'Comparación AS-IS frente a TO-BE', '14. Comparación AS-IS frente a TO-BE',
     'Mejoras funcionales demostrables y beneficios esperados por actividad, con la tecnología utilizada, la evidencia disponible y el indicador asociado. La comparación se centra en la transformación funcional del proceso y los resultados de las pruebas.'),
]

TOC = [('1. Resumen ejecutivo', '1. Resumen ejecutivo'), ('2. Alcance y metodología', '2. Alcance y metodología'),
       ('3. Componentes tecnológicos del sistema', '3. Componentes tecnológicos del sistema'),
       ('4. Descripción del funcionamiento del sistema PQRS', '4. Descripción del funcionamiento del sistema PQRS')] + \
      [(d[2], d[2]) for d in DIAG] + [('15. Conclusiones', '15. Conclusiones')]


def size_of(name):
    s = (OUT / 'svg' / f'{name}.svg').read_text(encoding='utf-8')[:400]
    w, h = re.search(r'width="(\d+)" height="(\d+)"', s).groups()
    return int(w), int(h)


def table(rows, cls='t', widths=None):
    o = [f'<table class="{cls}">']
    if widths:
        o.append('<colgroup>' + ''.join(f'<col style="width:{w}">' for w in widths) + '</colgroup>')
    o.append('<thead><tr>' + ''.join(f'<th>{c}</th>' for c in rows[0]) + '</tr></thead><tbody>')
    for r in rows[1:]:
        o.append('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>')
    o.append('</tbody></table>')
    return '\n'.join(o)


INDICADORES = table([
    ['Indicador', 'Fórmula', 'Origen', 'Resultado (06/12/2026)'],
    ['Total de PQRS', 'count(*) de pqrs', 'vi_tablero.total_pqrs', '37'],
    ['Respondidas / abiertas', 'con fecha de respuesta / estado distinto de respondida', 'vi_cumplimiento, vi_tablero', '13 / 24'],
    ['Vencidas', 'sin respuesta y con fecha límite anterior a hoy (Bogotá)', 'vi_tablero.vencidas', '8'],
    ['Próximas a vencer', 'abiertas, no vencidas, ≤ 3 días hábiles restantes', 'vi_tablero.por_vencer_3_dias', '5'],
    ['Cumplimiento de plazos', '100 × respondidas a tiempo ÷ respondidas', 'vi_cumplimiento.porcentaje_a_tiempo', '53,8 % (7 de 13)'],
    ['Tiempo promedio de respuesta', 'promedio de días hábiles entre radicación y respuesta', 'vi_tablero.promedio_dias_habiles', '14,1 días hábiles'],
    ['Anónimas / escaladas', 'count(*) con anonima / con escalada', 'vi_tablero', '4 / 9'],
    ['Por tipo, por dependencia y cumplimiento por dependencia', 'conteos y porcentajes agrupados', 'vi_por_tipo, vi_por_dependencia', 'Ver la figura'],
], cls='t ind', widths=['22%', '38%', '24%', '16%'])


def fig_page(n, name, title, heading, text):
    w, h = size_of(name)
    img_w = 400
    img_h = img_w * h / w
    extra = INDICADORES if name.startswith('09-') else ''
    head_mm = 30
    extra_mm = 78 if extra else 0
    page_h = head_mm + img_h + 14 + extra_mm + 20
    css = f'@page {{ size: 420mm {page_h:.1f}mm; margin: 10mm 10mm 12mm 10mm; }}'
    svg_data = base64.b64encode((OUT / "svg" / f"{name}.svg").read_bytes()).decode("ascii")
    body = (f'<section class="fig"><h2 class="fh">{E(heading)}</h2><p class="ft">{text}</p>'
            f'<img src="data:image/svg+xml;base64,{svg_data}" style="width:{img_w}mm;height:{img_h:.1f}mm">'
            f'<p class="cap"><b>Figura {n}.</b> {E(title)}.</p>{extra}</section>')
    return css, body


CSS = '''
@page { size: A4; margin: 20mm 18mm 20mm 18mm; }
body { font-family: Arial, Helvetica, 'Liberation Sans', sans-serif; color: #1d2733; font-size: 11pt; line-height: 1.5; margin: 0; }
h1 { font-size: 26pt; color: #000; margin: 0 0 8pt; line-height: 1.15; }
h2 { font-size: 15pt; color: #000; border-bottom: 2px solid #2F7DC1; padding-bottom: 3pt; margin: 16pt 0 8pt; break-after: avoid; }
h3 { font-size: 12pt; color: #0B1D6B; margin: 10pt 0 3pt; break-after: avoid; }
p { margin: 0 0 7pt; text-align: justify; }
ul { margin: 0 0 8pt 16pt; padding: 0; } li { margin-bottom: 4pt; }
.t { border-collapse: collapse; width: 100%; margin: 6pt 0 10pt; font-size: 9.5pt; }
.t th { background: #FFF2CC; text-align: left; border: 1px solid #8c8c8c; padding: 4pt 6pt; }
.t td { border: 1px solid #bfbfbf; padding: 4pt 6pt; vertical-align: top; }
.t tr { break-inside: avoid; }
.ind { font-size: 11pt; margin-top: 5mm; }
.fig { margin: 0; }
.fig img { display: block; }
.fh { font-size: 19pt; margin: 0 0 3mm; }
.ft { font-size: 12.5pt; margin: 0 0 4mm; line-height: 1.45; }
.cap { font-size: 11pt; margin: 3mm 0 0; color: #333; }
.cover { height: 255mm; display: flex; flex-direction: column; justify-content: center; }
.cover .k { color: #2F7DC1; font-weight: bold; font-size: 11.5pt; letter-spacing: .5px; margin-bottom: 14pt; }
.cover h1 { font-size: 32pt; }
.cover .sub { font-size: 16pt; color: #333; margin: 6pt 0 26pt; }
.cover .meta { font-size: 10.5pt; color: #444; border-top: 2px solid #2F7DC1; padding-top: 10pt; }
.toc { list-style: none; margin: 0 0 6pt; padding: 0; columns: 1; }
.toc li { display: flex; margin: 0 0 3.5pt; font-size: 11pt; }
.toc li span.d { flex: 1; border-bottom: 1px dotted #999; margin: 0 6pt 4pt; }
.note { border-left: 4px solid #C55A11; padding: 5pt 10pt; background: #FDF3E6; margin: 8pt 0; }
code { font-family: 'Liberation Mono', monospace; font-size: 9.5pt; background: #F2F5F9; padding: 0 2pt; }
.newpage { break-before: page; }
'''


def toc_html(pages):
    items = ''.join(f'<li><span>{E(t)}</span><span class="d"></span><span>{pages.get(k, "")}</span></li>' for t, k in TOC)
    return f'<ul class="toc">{items}</ul>'


def text_parts(pages):
    cover = '''
<div class="cover">
  <p class="k">SEMINARIO DE ACTUALIZACIÓN 2026-2 · INGENIERÍA DE SISTEMAS</p>
  <h1>Sistema Integral de Gestión de PQRS — Alcaldía de Villa Esperanza</h1>
  <p class="sub">Análisis de procesos AS-IS, TO-BE y arquitectura tecnológica</p>
  <p class="meta">Caso 3 · Entidad ficticia, escenario académico con datos de prueba<br>
  Repositorio: commit 5bf6fb8 más los cambios del 07/12/2026 (agente Gemini 3.5 Flash Lite)<br>
  Diciembre de 2026</p>
</div>'''
    inventario = table([
        ['Capa', 'Componente', 'Tecnología'],
        ['Base de datos', '9 tablas, 8 vistas, funciones y disparadores; rol dashboard_lector', 'Supabase PostgreSQL (sa-east-1)'],
        ['Automatización', 'Workflow de radicación (19 nodos) y de alertas (8 nodos)', 'n8n 2.45.7 en Docker Desktop'],
        ['Inteligencia artificial', 'Agente clasificador con 3 herramientas y salida JSON validada por código', 'Google Gemini 3.5 Flash Lite · models/gemini-3.5-flash-lite · temperatura 0'],
        ['Notificaciones', 'Acuse de recibo, notificación y alertas', 'Gmail SMTP (465, SSL/TLS)'],
        ['MCP administrativo', '7 herramientas: 4 de lectura y 3 de escritura', 'Node.js · MCP SDK 1.32.2 · Zod 4.6.7 · pg 8.23.1'],
        ['Cliente conversacional', 'Consulta y gestión en lenguaje natural', 'Claude Desktop (STDIO / JSON-RPC)'],
        ['MCP del dashboard', '1 herramienta de solo lectura: obtener_dashboard_pqrs', 'Node.js · MCP SDK · Zod · pg'],
        ['Dashboard', 'Backend HTTP local, caché, cliente MCP e interfaz', 'node:http · Chart.js 4.6.2 servido desde public/vendor'],
        ['Seguridad', 'Matriz de exposición, prueba de inyección y auditoría de credenciales', 'Documentación y 13 evidencias en /seguridad'],
    ], widths=['20%', '45%', '35%'])
    p1 = f'''
<h2>Contenido</h2>
{toc_html(pages)}
<h2>1. Resumen ejecutivo</h2>
<p>El sistema recibe las PQRS por un formulario de n8n, valida los datos con código y clasifica cada solicitud con un agente de Google Gemini 3.5 Flash Lite (temperatura 0) que consulta tres herramientas: catálogo de tipos, competencias de las dependencias y reglas de escalamiento. Después valida la salida del modelo y registra la PQRS en Supabase PostgreSQL, donde un disparador asigna el radicado, el plazo legal y la fecha límite en días hábiles con el calendario de festivos de Colombia. Por último envía el acuse al ciudadano y la notificación a la dependencia. Un segundo workflow está programado de lunes a viernes a las 7:00 a. m. para alertar sobre las PQRS que vencen en tres días hábiles o menos.</p>
<p>La gestión administrativa se hace en lenguaje natural desde Claude Desktop con un servidor MCP propio de siete herramientas. Los indicadores se consultan en un dashboard institucional que no depende de Claude Desktop: su backend incluye un cliente MCP que consulta un segundo servidor MCP, de solo lectura, con un rol de privilegio mínimo. El documento compara el proceso anterior, reconstruido de forma conceptual, con el proceso implementado. También describe la arquitectura y las capas de seguridad, y presenta los indicadores observados en las pruebas.</p>
<h2>2. Alcance y metodología</h2>
<p>Se analizó una copia de solo lectura del repositorio del proyecto (commit 5bf6fb8), a la que se accedió exclusivamente mediante el servidor MCP filesystem-pqrs. Se revisaron los workflows de n8n, los scripts SQL, el código de los dos servidores MCP, el backend y el frontend del dashboard, la configuración y la documentación de seguridad. No se ejecutó código, no se ejecutaron workflows ni consultas SQL, y no se accedió a credenciales.</p>
<p>Las cifras de pruebas y los resultados observados provienen de la documentación del proyecto y de la Guía PQRS v26 y de las pruebas del 07/12/2026 con Gemini (radicados 0043 y 0044). El documento de referencia sobre AS-IS, cuello de botella y Verbo TO-BE se usó solo como guía visual y metodológica: sus cifras pertenecen a otro proceso.</p>
<div class="note">El análisis AS-IS caracteriza el proceso descrito en el escenario académico. Los indicadores corresponden a los datos de prueba del sistema.</div>
<h2>3. Componentes tecnológicos del sistema</h2>
{inventario}
<h2>4. Descripción del funcionamiento del sistema PQRS</h2>
<h3>Radicación</h3>
<p>El ciudadano diligencia el formulario como identificado o anónimo. Un nodo de código valida longitudes, documento, correo y teléfono, y en las radicaciones anónimas descarta los datos personales antes de que lleguen al agente. Si hay errores, el formulario los muestra y no se llama al modelo. Con datos válidos, el agente devuelve tipo, dependencia, prioridad, confianza y escalamiento. Un segundo nodo de código sustituye valores fuera de catálogo, escala los casos con confianza menor que 0,7 y todas las radicaciones anónimas. PostgreSQL asigna el radicado, el plazo (10, 15 o 30 días hábiles) y la fecha límite. El flujo guarda la bitácora del agente, envía los correos y muestra la confirmación.</p>
<h3>Alertas de vencimiento</h3>
<p>De lunes a viernes a las 7:00 a. m. (el cron no excluye los festivos), el segundo workflow consulta las PQRS abiertas que vencen en tres días hábiles o menos y que aún no tienen alerta. Las agrupa por dependencia, envía un correo por dependencia y registra la alerta solo para los correos aceptados por SMTP.</p>
<h3>Gestión administrativa con MCP</h3>
<p>Claude Desktop inicia el servidor MCP administrativo (<code>mcp/servidor.js</code>) y se comunica con él por STDIO mediante JSON-RPC. Las herramientas de lectura (<code>consultar_pqrs</code>, <code>listar_por_vencer</code>, <code>listar_vencidas</code>, <code>estadisticas_pqrs</code>) no devuelven nombre, documento, correo ni teléfono. Las de escritura (<code>asignar_dependencia</code>, <code>registrar_respuesta</code>, <code>radicar_pqrs</code>) validan los argumentos con Zod, usan transacciones con bloqueo de fila y rechazan operaciones no permitidas, como responder dos veces la misma PQRS. El nombre del funcionario se registra, pero no se autentica.</p>
<h3>Dashboard con MCP de solo lectura</h3>
<p>El navegador consulta una API REST local (127.0.0.1:8080). El backend no se conecta a PostgreSQL: su cliente MCP lanza el servidor <code>mcp/servidor-dashboard.js</code>, que publica una sola herramienta (<code>obtener_dashboard_pqrs</code>). Ese servidor se conecta con el rol <code>dashboard_lector</code>, que solo puede ejecutar la función <code>fn_dashboard_pqrs()</code>. Por eso el dashboard funciona sin Claude Desktop y sin que el navegador acceda a la base de datos. Los resultados se validan dos veces, se guardan 15 s en caché y, ante un fallo, se muestran los últimos datos válidos marcados como desactualizados, nunca valores simulados.</p>
'''
    concl = '''
<h2>15. Conclusiones</h2>
<ul>
<li><b>Un solo canal y reglas en código.</b> El formulario validado y los nodos de código reemplazan la transcripción manual. Las reglas de negocio (plazos, anonimato, cierre) residen en la base de datos y en el código, no en el modelo de IA.</li>
<li><b>Clasificación asistida con revisión humana.</b> El agente clasifica cada solicitud, pero la salida se valida y los casos dudosos, anónimos o con instrucciones sospechosas se escalan a un funcionario. La respuesta de fondo sigue siendo humana.</li>
<li><b>Plazos legales calculados por el sistema.</b> El radicado y la fecha límite en días hábiles los asigna PostgreSQL con el calendario de festivos, y las alertas programadas permiten avisar antes del vencimiento.</li>
<li><b>Integración sobre una fuente única de verdad.</b> n8n, los dos servidores MCP, Claude Desktop y el dashboard trabajan sobre la misma base de datos, con credenciales separadas para la gestión y para la consulta de indicadores.</li>
<li><b>Seguridad en capas, con alcance definido.</b> Los controles comprobados (validación, restricciones, rol de solo lectura, TLS, seguridad HTTP) conviven con límites reconocidos: no hay autenticación institucional ni autorización por dependencia.</li>
<li><b>Seguimiento mediante indicadores.</b> El sistema centraliza fechas, bitácora y alertas, y presenta indicadores de gestión para apoyar la toma de decisiones. Las pruebas demuestran las capacidades funcionales del prototipo.</li>
</ul>
'''
    return cover, p1, concl


async def render(pages):
    from playwright.async_api import async_playwright
    from pypdf import PdfReader, PdfWriter
    cover, p1, concl = text_parts(pages)
    segs = [('cover', CSS, cover), ('p1', CSS, p1)]
    for n, (name, title, heading, text) in enumerate(DIAG, 1):
        c, b = fig_page(n, name, title, heading, text)
        segs.append((name, CSS + c, b))
    segs.append(('concl', CSS, concl))
    files = []
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path=__import__('os').environ.get('PQRS_CHROME') or __import__('shutil').which('google-chrome') or __import__('shutil').which('chromium'), args=['--no-sandbox'])
        pg = await br.new_page()
        for k, (key, css, body) in enumerate(segs):
            h = OUT / f'_parte{k:02d}.html'
            if key in [d[0] for d in DIAG]:
                # medir la altura real del contenido con el ancho util de la pagina (400 mm)
                await pg.set_viewport_size({'width': round(400 * 96 / 25.4), 'height': 1000})
                h.write_text(f'<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>{CSS}</style></head><body>{body}</body></html>', encoding='utf-8')
                await pg.set_content(h.read_text(encoding='utf-8'), wait_until='load')
                alto_px = await pg.evaluate('document.querySelector(".fig").getBoundingClientRect().height')
                alto_mm = alto_px * 25.4 / 96 + 10 + 12 + 4
                css = CSS + f'@page {{ size: 420mm {alto_mm:.1f}mm; margin: 10mm 10mm 12mm 10mm; }}'
            h.write_text(f'<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>{css}</style></head><body>{body}</body></html>', encoding='utf-8')
            await pg.set_content(h.read_text(encoding='utf-8'), wait_until='load')
            f = OUT / f'_parte{k:02d}.pdf'
            await pg.pdf(path=str(f), prefer_css_page_size=True, print_background=True)
            files.append(f)
            h.unlink()
        await br.close()
    w = PdfWriter()
    for f in files:
        for page in PdfReader(str(f)).pages:
            w.add_page(page)
        f.unlink()
    from reportlab.pdfgen import canvas
    total = len(w.pages)
    for i, page in enumerate(w.pages, 1):
        if i == 1:
            continue
        W, H = float(page.mediabox.width), float(page.mediabox.height)
        buf = io.BytesIO()
        cv = canvas.Canvas(buf, pagesize=(W, H))
        cv.setFont('Helvetica', 8)
        cv.setFillGray(0.45)
        cv.drawCentredString(W / 2, 18, f'Sistema Integral de Gestión de PQRS · Alcaldía de Villa Esperanza · página {i} de {total}')
        cv.save()
        buf.seek(0)
        page.merge_page(PdfReader(buf).pages[0])
    dest = OUT / 'informe-tecnico-pqrs.pdf'
    with open(dest, 'wb') as fh:
        w.write(fh)
    return dest


def find_pages(pdf):
    found = {}
    n = int(re.search(r'Pages:\s+(\d+)', subprocess.run(['pdfinfo', str(pdf)], capture_output=True, text=True).stdout).group(1))
    for i in range(1, n + 1):
        txt = subprocess.run(['pdftotext', '-f', str(i), '-l', str(i), '-layout', str(pdf), '-'], capture_output=True, text=True).stdout
        if 'Contenido' in txt:
            # descartar el propio indice: el texto util empieza en la segunda aparicion del apartado 1
            pos = [m.start() for m in re.finditer(r'1\. Resumen ejecutivo', txt)]
            txt = txt[pos[1]:] if len(pos) > 1 else ''
        for t, k in TOC:
            if k in found:
                continue
            for line in txt.splitlines():
                if line.strip().startswith(k):
                    found[k] = i
                    break
    return found


if __name__ == '__main__':
    pdf = asyncio.run(render({}))
    pages = find_pages(pdf)
    pdf = asyncio.run(render(pages))
    pages2 = find_pages(pdf)
    print('paginas:', pages2)
    missing = [k for t, k in TOC if k not in pages2]
    print('sin pagina:', missing)
