from diag import Diagram, P
FOOT = 'Fuentes: workflows n8n, datos/01, 01b, 06, 07 y 08, mcp/*, dashboard/src/seguridad.js, .gitignore, seguridad/*.md · Estados según las pruebas registradas en la guía v26 y en /seguridad'

L = [
    ('1. Entrada del formulario', 'Validar datos (R03): longitudes, regex de documento, correo y teléfono; anónima descarta los 4 campos personales; ignoreBots',
     'g', 'Comprobado: dato inválido rechazado y anónima sin datos (pasos 25 y 26)'),
    ('2. Instrucciones del agente', 'Mensaje de sistema; texto ciudadano entre etiquetas <asunto> y <descripcion>; escalar si hay órdenes al sistema; temperatura 0; sin herramientas de cierre',
     'y', 'Comprobado en una variante (PQRS-2026-0042); resistencia universal no demostrada'),
    ('3. Validación por código', 'Validar salida del agente (R09): catálogos cerrados, umbral de confianza 0,7, anónima ⇒ escalada, valores por defecto si el modelo falla',
     'g', 'Comprobado: escalamiento en 0036, 0037 y 0042'),
    ('4. Consultas parametrizadas', 'n8n con queryReplacement ($1 … $13); MCP con pg y parámetros; consultas fijas, sin herramienta de SQL arbitrario',
     'y', 'Implementado (revisión de código); sin prueba específica de inyección SQL'),
    ('5. Validación de esquemas', 'Zod en las 7 herramientas (radicado, catálogos, longitudes, fechas ISO); outputSchema y segunda validación en el backend del dashboard',
     'g', 'Comprobado: 20 pruebas MCP con entradas inválidas y 43 del backend'),
    ('6. Integridad PostgreSQL', 'chk_anonimato, chk_estado_respuesta, claves foráneas, CHECK de catálogos, UNIQUE(radicado) en respuestas, disparadores, transacciones y FOR UPDATE',
     'g', 'Comprobado: 11 pruebas de escritura con ROLLBACK, 23505 y fuga de datos = 0'),
    ('7. Rol del dashboard', 'dashboard_lector sin privilegios sobre tablas; solo EXECUTE de fn_dashboard_pqrs(); READ ONLY; el servidor no arranca con privilegio excesivo',
     'g', 'Comprobado: lectura directa denegada y conexión real con el rol'),
    ('8. RLS y permisos de vistas', 'RLS activada en 9 tablas, sin políticas por dependencia; vistas security_invoker; REVOKE a PUBLIC, anon y authenticated',
     'y', 'Implementado; la conexión administrativa (postgres) omite RLS'),
    ('9. Credenciales y TLS', 'DATABASE_URL y DASHBOARD_DATABASE_URL separadas; TLS con CA verificada (rejectUnauthorized); comprobación encrypted y authorized; SSL Require en n8n',
     'g', 'Comprobado: conexiones TLS verificadas en las pruebas MCP y de integración'),
    ('10. Seguridad HTTP del dashboard', 'Solo 127.0.0.1; Host, Origin y Sec-Fetch-Site; solo GET/HEAD; CSP sin unsafe-inline; 120 solicitudes/min; sin recorrido de directorios; CSV sin fórmulas',
     'g', 'Comprobado: suite de seguridad del backend (npm test)'),
    ('11. Archivos privados y Git', '.gitignore (.env, .env.*, *.key, *.pem, node_modules); auditoría de 7 commits y 78 objetos frente a 15 valores privados',
     'y', 'Sin coincidencias con secretos; alcance limitado (no cubre objetos inalcanzables ni imágenes)'),
]

def build():
    d = Diagram('08-capas-de-seguridad', 2000, 1300, 'Capas de seguridad del sistema',
                'Defensa en profundidad: controles implementados, archivo de origen y estado de la evidencia', FOOT, base=14)
    d.node('ext', 40, 110, 165, 80, 'Dato o solicitud externa (no confiable)', 'error', size=13, icon=None)
    d.node('dat', 40, 990, 165, 100, 'Datos de las PQRS', 'db', size=13.5)
    d.edge('ext', 'dat', 'b', 't', style='sub', label='defensa\nen\nprofundidad', lpos=(122, 560))
    y = 110
    for i, (t, c, st, ev) in enumerate(L):
        kind = {'g': 'greencard', 'y': 'yellowcard', 'r': 'redcard'}[st]
        d.node(f't{i}', 235, y, 300, 72, t, 'verb', size=14.5, weight=700, icon=None, align='start')
        d.node(f'c{i}', 550, y, 960, 72, c, 'plain', size=13, align='start', icon=None)
        d.node(f's{i}', 1525, y, 445, 72, ev, kind, size=12.5, icon=None, align='start')
        y += 82
    d.node('no', 235, y + 8, 1735, 120, 'No implementado (no se representa como control): autenticación institucional y autorización por funcionario o dependencia; políticas RLS por dependencia; '
           'protección del formulario contra abuso masivo (solo ignoreBots); control de retención de datos en el historial de ejecuciones de n8n; pruebas de concurrencia; auditoría integral de ciberseguridad.',
           'redcard', size=13.5, align='start', icon=None)
    d.legend(235, y + 145, [('greencard', 'Comprobado mediante pruebas registradas'), ('yellowcard', 'Implementado; eficacia integral no demostrada'),
                            ('redcard', 'No implementado')], cols=3, colw=420, rowh=26, title='Estado de la evidencia')
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
