"""
Pruebas funcionales del frontend en un navegador real (seccion 19.4).

OPCIONAL: requiere Python 3 y Playwright para Python con un Chromium o
Chrome disponible. No forma parte de `npm test` ni es necesario para usar
el dashboard. El dashboard debe estar corriendo (npm start).

Uso:
  python pruebas/funcionales/navegador.py [URL] [carpeta_capturas] [ruta_chrome]
  URL por defecto: http://127.0.0.1:8080/

Solo lee datos: no ejecuta ninguna operacion de escritura.
"""
import asyncio
import json
import os
import sys
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
CAPTURAS = sys.argv[2] if len(sys.argv) > 2 else 'capturas'
CHROME = sys.argv[3] if len(sys.argv) > 3 else None

resultados = []


def registrar(nombre, ok, detalle=''):
    resultados.append((nombre, ok, detalle))
    print(('OK    ' if ok else 'FALLA ') + nombre + (f' ({detalle})' if detalle and not ok else ''))


async def comprobar(nombre, corrutina):
    try:
        detalle = await corrutina
        registrar(nombre, True, detalle or '')
    except Exception as e:  # noqa: BLE001
        registrar(nombre, False, str(e)[:200])


def fmt_pct(v):
    return '—' if v is None else f'{v:.1f}'.replace('.', ',')


async def main():
    os.makedirs(CAPTURAS, exist_ok=True)
    async with async_playwright() as p:
        opciones = {'args': ['--no-sandbox']}
        if CHROME:
            opciones['executable_path'] = CHROME
        navegador = await p.chromium.launch(**opciones)
        ctx = await navegador.new_context(viewport={'width': 1440, 'height': 900}, locale='es-CO',
                                          timezone_id='America/Bogota', accept_downloads=True)
        pagina = await ctx.new_page()
        errores = []
        pagina.on('pageerror', lambda e: errores.append(str(e)))
        pagina.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
        solicitudes = []
        pagina.on('request', lambda r: solicitudes.append(r.url) if '/api/' in r.url else None)

        await pagina.goto(URL, wait_until='networkidle')
        await pagina.wait_for_selector('.kpi:not(.kpi--cargando)')
        api = await (await pagina.request.get(URL + 'api/dashboard')).json()
        d = api['datos']

        async def kpis():
            tarjetas = await pagina.locator('.kpi').count()
            assert tarjetas == 9, f'{tarjetas} tarjetas'
            textos = await pagina.locator('.kpi__valor').all_inner_texts()
            assert textos[0].strip() == str(d['resumen']['total_pqrs']), textos[0]
            assert textos[3].strip() == str(d['resumen']['vencidas']), textos[3]
            assert fmt_pct(d['resumen']['porcentaje_a_tiempo']) in textos[5], textos[5]
        await comprobar('Nueve tarjetas KPI con valores reales de la API', kpis())

        async def graficos():
            n = await pagina.evaluate("() => ['grafico-cumplimiento','grafico-tipos','grafico-dependencias','grafico-cumplimiento-dependencias'].filter(id => window.Chart.getChart(document.getElementById(id))).length")
            assert n == 4, f'{n} graficos'
            centro = await pagina.locator('#dona-porcentaje').inner_text()
            assert centro == fmt_pct(d['cumplimiento']['porcentaje_a_tiempo']) + ' %', centro
            datos_dona = await pagina.evaluate("() => window.Chart.getChart(document.getElementById('grafico-cumplimiento')).data.datasets[0].data")
            assert datos_dona == [d['cumplimiento']['a_tiempo'], d['cumplimiento']['fuera_de_plazo']], datos_dona
            max_cump = await pagina.evaluate("() => window.Chart.getChart(document.getElementById('grafico-cumplimiento-dependencias')).scales.x.max")
            assert max_cump == 100, max_cump
            min_tipos = await pagina.evaluate("() => window.Chart.getChart(document.getElementById('grafico-tipos')).scales.x.min")
            assert min_tipos == 0, min_tipos
            pila = await pagina.evaluate("() => { const c = window.Chart.getChart(document.getElementById('grafico-dependencias')); return c.data.labels.map((_, i) => c.data.datasets.reduce((s, ds) => s + (ds.data[i] || 0), 0)); }")
            totales = sorted([f['total'] for f in d['por_dependencia']], reverse=True)
            assert sorted(pila, reverse=True) == totales, (pila, totales)
        await comprobar('Graficos con cantidades y porcentajes exactos (pila sin superposicion)', graficos())

        filas = lambda: pagina.locator('#tabla-vencidas tbody tr')

        async def tabla():
            n = await filas().count()
            assert n == min(10, len(d['vencidas'])), n
            primero = await filas().first.locator('td').first.inner_text()
            assert primero == d['vencidas'][0]['radicado'], primero
        await comprobar('Tabla de vencidas con radicados completos y orden de la vista', tabla())

        async def buscar():
            if not d['vencidas']:
                return 'sin vencidas'
            objetivo = d['vencidas'][-1]['radicado']
            await pagina.fill('#buscar-radicado', objetivo[-4:])
            assert await filas().count() >= 1
            assert objetivo in await filas().first.inner_text()
            await pagina.fill('#buscar-radicado', 'NO-EXISTE')
            assert await filas().count() == 0
            assert await pagina.locator('#vencidas-vacia').is_visible()
            await pagina.fill('#buscar-radicado', '')
        await comprobar('Buscador de radicados', buscar())

        async def filtrar():
            if not d['vencidas']:
                return 'sin vencidas'
            dep = d['vencidas'][0]['dependencia']
            await pagina.select_option('#filtro-dependencia', dep)
            esperadas = len([v for v in d['vencidas'] if v['dependencia'] == dep])
            assert await filas().count() == min(10, esperadas)
            await pagina.select_option('#filtro-dependencia', '')
        await comprobar('Filtro por dependencia', filtrar())

        async def ordenar():
            await pagina.click('th[data-columna="radicado"] .orden')
            primero = await filas().first.locator('td').first.inner_text()
            assert primero == sorted(v['radicado'] for v in d['vencidas'])[0] if d['vencidas'] else True
            assert await pagina.get_attribute('th[data-columna="radicado"]', 'aria-sort') == 'ascending'
            await pagina.click('th[data-columna="dias_habiles_de_mora"] .orden')
            assert await pagina.get_attribute('th[data-columna="dias_habiles_de_mora"]', 'aria-sort') == 'descending'
        await comprobar('Ordenamiento por columnas', ordenar())

        async def exportar():
            await pagina.click('#menu-exportar summary')
            async with pagina.expect_download() as info:
                await pagina.click('button[data-exportar="vencidas"]')
            descarga = await info.value
            ruta = await descarga.path()
            contenido = open(ruta, encoding='utf-8-sig', newline='').read()
            lineas = [l for l in contenido.split('\r\n') if l]
            assert lineas[0].startswith('Radicado;Dependencia'), lineas[0]
            assert len(lineas) == len(d['vencidas']) + 1, len(lineas)
            assert descarga.suggested_filename.startswith('pqrs-vencidas-')
            return descarga.suggested_filename
        await comprobar('Exportacion CSV', exportar())

        async def manual():
            antes = len([u for u in solicitudes if 'actualizar=1' in u])
            await pagina.click('#btn-actualizar')
            await pagina.wait_for_timeout(1500)
            assert len([u for u in solicitudes if 'actualizar=1' in u]) == antes + 1
        await comprobar('Actualizacion manual', manual())

        async def tema():
            await pagina.click('#btn-tema')
            assert await pagina.get_attribute('html', 'data-tema') == 'claro'
            guardado = await pagina.evaluate("() => localStorage.getItem('pqrs-tema')")
            assert guardado == 'claro'
            claves = await pagina.evaluate('() => Object.keys(localStorage)')
            assert claves == ['pqrs-tema'], claves
            await pagina.screenshot(path=os.path.join(CAPTURAS, 'funcional-tema-claro.png'))
            await pagina.click('#btn-tema')
            assert await pagina.get_attribute('html', 'data-tema') == 'oscuro'
        await comprobar('Modo claro y modo oscuro (solo el tema en localStorage)', tema())

        async def mcp():
            await pagina.click('#btn-verificar')
            await pagina.wait_for_function("() => /correcta|falló/.test(document.getElementById('resultado-verificacion').textContent)")
            texto = await pagina.locator('#resultado-verificacion').inner_text()
            assert 'Verificación correcta' in texto, texto
            panel = await pagina.locator('#panel-mcp').inner_text()
            assert 'STDIO' in panel and 'obtener_dashboard_pqrs' in panel
            await pagina.locator('#integracion').screenshot(path=os.path.join(CAPTURAS, 'funcional-panel-mcp.png'))
        await comprobar('Panel de integracion MCP y verificacion real', mcp())

        async def impresion():
            # Ancho de una hoja A4 a 96 ppp, como el dialogo de impresion.
            await pagina.set_viewport_size({'width': 794, 'height': 1123})
            await pagina.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
            await pagina.emulate_media(media='print')
            await pagina.wait_for_timeout(500)
            nav = await pagina.evaluate("() => getComputedStyle(document.querySelector('.navegacion')).display")
            botones = await pagina.evaluate("() => getComputedStyle(document.querySelector('.encabezado__acciones')).display")
            assert nav == 'none' and botones == 'none', (nav, botones)
            await pagina.pdf(path=os.path.join(CAPTURAS, 'reporte-impresion.pdf'), format='A4', print_background=True)
            await pagina.emulate_media(media='screen')
            await pagina.evaluate("() => window.dispatchEvent(new Event('afterprint'))")
            await pagina.set_viewport_size({'width': 1440, 'height': 900})
        await comprobar('Hoja de estilos de impresion y guardado como PDF', impresion())

        async def automatica():
            await pagina.select_option('#sel-intervalo', '30')
            antes = len([u for u in solicitudes if u.endswith('/api/dashboard')])
            await pagina.wait_for_timeout(31500)
            despues = len([u for u in solicitudes if u.endswith('/api/dashboard')])
            assert despues > antes, (antes, despues)
            await pagina.select_option('#sel-intervalo', '60')
        await comprobar('Actualizacion automatica (intervalo de 30 s)', automatica())

        movil = await navegador.new_context(viewport={'width': 390, 'height': 844}, locale='es-CO', timezone_id='America/Bogota')
        pm = await movil.new_page()

        async def responsive():
            await pm.goto(URL, wait_until='networkidle')
            assert not await pm.locator('.navegacion__lista').is_visible()
            await pm.click('.navegacion__alternar')
            assert await pm.locator('.navegacion__lista').is_visible()
            ancho = await pm.evaluate('() => document.documentElement.scrollWidth')
            assert ancho <= 390, f'desborde horizontal {ancho}px'
        await comprobar('Diseno responsive (390 px, menu plegable, sin desborde)', responsive())

        async def teclado():
            await pagina.keyboard.press('Tab')
            foco = await pagina.evaluate('() => document.activeElement.textContent.trim()')
            await pagina.goto(URL, wait_until='networkidle')
            await pagina.keyboard.press('Tab')
            foco = await pagina.evaluate('() => document.activeElement.className')
            assert 'saltar' in foco, foco
        await comprobar('Accesibilidad por teclado (enlace para saltar al contenido)', teclado())

        await comprobar('Sin errores en la consola del navegador', asyncio.sleep(0, result=None) if not errores else (_ for _ in ()).throw(AssertionError('; '.join(errores[:3]))))

        await movil.close()
        await navegador.close()

    aprobadas = sum(1 for r in resultados if r[1])
    print(f'{aprobadas} pruebas funcionales aprobadas, {len(resultados) - aprobadas} fallas')
    with open(os.path.join(CAPTURAS, 'resultados-funcionales.json'), 'w', encoding='utf-8') as f:
        json.dump([{'prueba': r[0], 'ok': r[1], 'detalle': r[2]} for r in resultados], f, ensure_ascii=False, indent=2)
    sys.exit(0 if aprobadas == len(resultados) else 1)


asyncio.run(main())
