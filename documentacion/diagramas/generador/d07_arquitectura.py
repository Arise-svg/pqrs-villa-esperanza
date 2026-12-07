from diag import Diagram, P
FOOT = 'Fuentes: automatizacion/compose.yaml, mcp/servidor.js, mcp/servidor-dashboard.js, mcp/conexion.js, dashboard/src/*, datos/08-dashboard-lector.sql · filesystem-pqrs no forma parte del sistema'
AUTO, ADMIN, VIS, CLOUD, LOCAL = '#EAF2FB', '#F3EFFA', '#EDF6EE', '#FFF8EE', '#FBFCFE'

def build():
    d = Diagram('07-arquitectura-tecnologica', 2100, 1170, 'Arquitectura tecnológica',
                'Componentes realmente implementados, protocolos, roles de acceso, límites de confianza y dirección del flujo de datos', FOOT, base=14)
    d.zone(230, 100, 1100, 970, 'Equipo local (Windows) · límite de confianza local', fill=LOCAL, stroke=P['navy'], dash='8 5', sw=1.6, tcolor=P['navy'], tsize=15)
    d.zone(1400, 100, 670, 970, 'Servicios externos en la nube (Internet)', fill=CLOUD, stroke=P['amber'], dash='8 5', sw=1.6, tcolor='#8A5A00', tsize=15)
    d.zone(260, 140, 1040, 300, 'Automatización · Docker Desktop · contenedor n8n-pqrs (127.0.0.1:5679)', fill=AUTO, stroke=P['box'], dash=None, tcolor=P['box'], tsize=13.5)
    d.zone(260, 470, 1040, 330, 'Gestión administrativa · procesos Node.js iniciados por Claude Desktop', fill=ADMIN, stroke=P['purple'], dash=None, tcolor=P['purple'], tsize=13.5)
    d.zone(260, 830, 1040, 190, 'Visualización · dashboard local (127.0.0.1:8080)', fill=VIS, stroke=P['green'], dash=None, tcolor=P['green'], tsize=13.5)
    S = 14
    # actores
    d.node('ciu', 45, 200, 160, 60, 'Ciudadano', 'human', size=S)
    d.node('fun', 45, 555, 160, 60, 'Funcionario', 'human', size=S)
    d.node('dir', 45, 910, 160, 60, 'Directivo o funcionario', 'human', size=12.5)
    # automatizacion
    d.node('form', 290, 195, 200, 70, 'Formulario web', 'form', size=S, sub='Form Trigger de n8n')
    d.node('n8n', 530, 175, 280, 230, 'n8n 2.45.7', 'auto', size=15, weight=700, align='start',
           sub='WF1 Radicación (agente + 3 herramientas)\nWF2 Alertas (cron L-V 7:00)\nCredenciales Postgres, Gemini y SMTP\nCA de Supabase montada\nVolumen pqrs_n8n_data\nImagen fijada por digest sha256')
    # administrativa
    d.node('cd', 290, 545, 210, 80, 'Claude Desktop', 'ai', size=S, sub='cliente MCP')
    d.node('adm', 620, 535, 270, 100, 'MCP administrativo', 'auto', size=S, weight=700, sub='servidor.js · 7 herramientas (4 lectura, 3 escritura) · Zod · consultas.js')
    d.node('insp', 625, 665, 190, 60, 'MCP Inspector (solo pruebas, STDIO)', 'note', size=12.5)
    d.node('tools', 850, 655, 430, 112, 'Herramientas del MCP administrativo', 'note', size=13.5, weight=700, align='start', subsize=12.5,
           sub='Lectura: consultar_pqrs, listar_por_vencer, listar_vencidas, estadisticas_pqrs\nEscritura: asignar_dependencia, registrar_respuesta, radicar_pqrs')
    # visualizacion
    d.node('nav', 290, 900, 180, 80, 'Navegador', 'form', size=S, sub='HTML, CSS, JS, Chart.js local', icon='browser')
    d.node('back', 540, 890, 230, 100, 'Backend Node.js', 'auto', size=S, weight=700, sub='node:http · API REST GET · seguridad HTTP · caché 15 s')
    d.node('cli', 790, 895, 190, 90, 'Cliente MCP', 'auto', size=S, weight=700, sub='SDK 1.32.2 · lista cerrada · reconexión')
    d.node('srvd', 1040, 890, 240, 100, 'MCP de solo lectura', 'auto', size=S, weight=700, sub='servidor-dashboard.js · obtener_dashboard_pqrs · conexion.js')
    # nube
    d.node('groq', 1450, 165, 280, 80, 'Google Gemini API', 'cloud', size=S, sub='gemini-3.5-flash-lite · T = 0 · recibe asunto y descripción')
    d.node('gmail', 1450, 260, 280, 70, 'Gmail SMTP', 'cloud', size=S, sub='smtp.gmail.com:465 · SSL/TLS', icon='mail')
    d.node('supa', 1450, 370, 300, 270, 'Supabase PostgreSQL', 'db', size=S,
           sub='sa-east-1 · Session pooler 5432\nTLS con CA verificada\n9 tablas con RLS activada\nvistas security_invoker\ndisparadores y restricciones\nrol postgres (administrativo)\nrol dashboard_lector (solo lectura)\nfn_dashboard_pqrs() SECURITY DEFINER')
    d.node('anth', 1450, 975, 300, 80, 'Servicio de Claude (Anthropic)', 'cloud', size=S, sub='recibe los resultados de las herramientas MCP')
    # aristas
    d.edge('ciu', 'form', label='HTTP', lpos=(247, 230))
    d.edge('form', 'n8n', 'r', 'l', do=-60)
    d.edge('n8n', 'groq', 'r', 'l', so=-85, style='ai', label='HTTPS · API de Gemini', lpos=(1110, 205))
    d.edge('n8n', 'gmail', 'r', 'l', so=5, style='mail', label='SMTP · SSL 465 (acuse, notificación y alertas)', lpos=(1110, 295))
    d.edge('n8n', 'supa', 'r', 'l', so=80, do=-65, via=[('x', 1380)], style='rw',
           label='PostgreSQL/TLS · rol postgres · WF1 INSERT · WF2 SELECT y UPDATE', lpos=(1095, 365))
    d.edge('fun', 'cd')
    d.edge('cd', 'adm', label='STDIO/JSON-RPC', lpos=(560, 585), lsize=11.5)
    d.edge('insp', 'adm', 't', 'b', do=-35, style='assoc')
    d.edge('adm', 'supa', 'r', 'l', do=80, style='rw', label='PostgreSQL/TLS · DATABASE_URL · lectura y escritura', lpos=(1150, 585))
    d.edge('cd', 'anth', 'b', 'l', via=[('y', 785), ('x', 1390)], style='assoc',
           label='HTTPS · modelo de Claude (externo, fuera del repositorio)', lpos=(560, 785))
    d.edge('dir', 'nav', label='HTTP', lpos=(247, 940))
    d.edge('nav', 'back', label='GET', lpos=(505, 940), lsize=11.5)
    d.edge('back', 'cli')
    d.edge('cli', 'srvd', label='STDIO', lpos=(1010, 940), lsize=11.5)
    d.edge('srvd', 'supa', 'r', 'b', style='read', label='TLS · dashboard_lector', lpos=(1500, 940))
    d.legend(1780, 150, [('s:' + AUTO, 'Automatización'), ('s:' + ADMIN, 'Administración'), ('s:' + VIS, 'Visualización'),
                         ('s:' + CLOUD, 'Nube (externo)'), ('human', 'Actor'), ('auto', 'Componente local'), ('cloud', 'Servicio en la nube'),
                         ('db', 'Base de datos'), ('e:read', 'Lectura'), ('e:rw', 'Lectura y escritura'), ('e:ai', 'Llamada al modelo'),
                         ('e:mail', 'Correo SMTP'), ('e:assoc', 'Auxiliar o externo')], cols=1, colw=260, rowh=25)
    d.node('seg', 1780, 555, 280, 370, 'Mecanismos de seguridad', 'card', size=15, weight=700, align='start', icon=None, subsize=13.5,
           sub='• Puertos solo en 127.0.0.1 (5679 y 8080)\n• Credenciales en .env privado (no versionado)\n• TLS con CA verificada y sin desactivar la validación del certificado\n• Dos credenciales PostgreSQL separadas\n• RLS, vistas security_invoker y REVOKE a anon y authenticated\n• Host/Origin, CSP y solo GET en el dashboard\n• .env excluido de Git\n• Sin autenticación institucional de usuarios')
    return d

if __name__ == '__main__':
    d = build()
    for i in d.check(): print('!!', i)
    d.save()
