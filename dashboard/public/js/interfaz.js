// =====================================================================
// Interfaz: tarjetas KPI, estado del encabezado, avisos, detalle de
// cumplimiento, panel de integracion MCP, navegacion y tema.
// =====================================================================

import { entero, decimal, porcentaje, fechaHoraBogota, antiguedad, SIN_DATO } from './formato.js';

export const KPIS = Object.freeze([
  { clave: 'total_pqrs', titulo: 'Total de PQRS', icono: 'i-total', tono: '', desc: 'Solicitudes registradas en el sistema.' },
  { clave: 'respondidas', titulo: 'Respondidas', icono: 'i-check', tono: 'bien', desc: 'Con respuesta de fondo registrada.' },
  { clave: 'abiertas', titulo: 'Abiertas', icono: 'i-carpeta', tono: '', desc: 'Radicadas o en trámite, sin respuesta.' },
  { clave: 'vencidas', titulo: 'Vencidas', icono: 'i-alerta', tono: 'riesgo', desc: 'Abiertas con la fecha límite superada.' },
  { clave: 'por_vencer_3_dias', titulo: 'Próximas a vencer', icono: 'i-reloj', tono: 'aviso', desc: 'Abiertas que vencen en 3 días hábiles o menos.' },
  { clave: 'porcentaje_a_tiempo', titulo: 'Cumplimiento de plazos', icono: 'i-grafica', tono: 'bien', unidad: '%', formato: 'porcentaje', desc: 'Respondidas dentro del plazo, sobre el total de respondidas.' },
  { clave: 'promedio_dias_habiles', titulo: 'Tiempo promedio de respuesta', icono: 'i-cronometro', tono: 'neutro', unidad: 'días hábiles', formato: 'decimal', desc: 'Entre la radicación y la respuesta de fondo.' },
  { clave: 'anonimas', titulo: 'Anónimas', icono: 'i-persona', tono: 'neutro', desc: 'Radicadas sin datos de identificación.' },
  { clave: 'escaladas', titulo: 'Escaladas', icono: 'i-escalar', tono: 'neutro', desc: 'Marcadas para revisión de un funcionario.' }
]);

function icono(id, clase = 'icono') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', clase);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  return svg;
}

function elemento(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function pintarKPIs(resumen) {
  const contenedor = document.getElementById('kpis');
  contenedor.setAttribute('aria-busy', resumen ? 'false' : 'true');
  contenedor.replaceChildren(...KPIS.map(k => {
    const valor = resumen ? resumen[k.clave] : undefined;
    const sinDato = resumen && (valor === null || valor === undefined);
    const tarjeta = elemento('article', `kpi${k.tono ? ' kpi--' + k.tono : ''}${!resumen ? ' kpi--cargando' : ''}${sinDato ? ' kpi--sin-dato' : ''}`);
    const caja = elemento('span', 'kpi__icono');
    caja.append(icono(k.icono));
    const titulo = elemento('h3', 'kpi__titulo', k.titulo);
    const v = elemento('p', 'kpi__valor');
    let texto;
    if (!resumen) texto = '…';
    else if (k.formato === 'porcentaje') texto = Number.isFinite(valor) ? decimal(valor) : SIN_DATO;
    else if (k.formato === 'decimal') texto = decimal(valor);
    else texto = entero(valor);
    v.append(elemento('span', '', texto));
    if (k.unidad && resumen && !sinDato) v.append(elemento('span', 'kpi__unidad', k.unidad));
    const desc = elemento('p', 'kpi__desc', sinDato ? 'Sin datos suficientes para calcularlo.' : k.desc);
    tarjeta.append(caja, titulo, v, desc);
    return tarjeta;
  }));
}

export function pintarDetalleCumplimiento(c) {
  const dl = document.getElementById('detalle-cumplimiento');
  const filas = [
    ['Solicitudes respondidas', entero(c.respondidas)],
    ['Respondidas a tiempo', entero(c.a_tiempo)],
    ['Respondidas fuera del plazo', entero(c.fuera_de_plazo)],
    ['Porcentaje a tiempo', porcentaje(c.porcentaje_a_tiempo)],
    ['Porcentaje fuera del plazo', porcentaje(c.porcentaje_fuera_de_plazo)]
  ];
  dl.replaceChildren(...filas.flatMap(([t, d]) => [elemento('dt', '', t), elemento('dd', '', d)]));
}

function chip(id, tono, texto) {
  const e = document.getElementById(id);
  e.className = `chip chip--${tono}`;
  e.querySelector('.chip__texto').textContent = texto;
}

const ESTADOS_MCP = Object.freeze({
  conectado: ['bien', 'MCP: conectado'],
  conectando: ['aviso', 'MCP: conectando'],
  reconectando: ['aviso', 'MCP: reconectando'],
  desconectado: ['riesgo', 'MCP: desconectado'],
  error: ['riesgo', 'MCP: sin conexión'],
  cerrado: ['riesgo', 'MCP: cerrado']
});

export function pintarEstadoMcp(estado) {
  const [tono, texto] = ESTADOS_MCP[estado] || ['neutro', 'MCP: sin información'];
  chip('chip-mcp', tono, texto);
}

export function pintarEstadoDatos({ hayDatos, actualizado, cargando }) {
  if (cargando && !hayDatos) return chip('chip-datos', 'neutro', 'Datos: cargando');
  if (!hayDatos) return chip('chip-datos', 'riesgo', 'Datos: no disponibles');
  if (!actualizado) return chip('chip-datos', 'aviso', 'Datos: desactualizados');
  chip('chip-datos', 'bien', 'Datos: actualizados');
}

export function pintarUltimaActualizacion(meta) {
  const t = document.getElementById('ultima-actualizacion');
  if (!meta?.generado_en) { t.textContent = 'Sin datos todavía'; t.removeAttribute('datetime'); return; }
  t.dateTime = meta.generado_en;
  t.textContent = fechaHoraBogota(meta.generado_en);
  t.title = `Lectura en PostgreSQL. Obtenido por MCP ${antiguedad(meta.antiguedad_segundos)}.`;
  document.getElementById('impresion-fecha').textContent = fechaHoraBogota(meta.generado_en);
}

// avisos: [{ tono: 'aviso'|'riesgo'|'info', texto }]
export function pintarAvisos(avisos) {
  const zona = document.getElementById('avisos');
  zona.replaceChildren(...avisos.map(a => {
    const div = elemento('div', `aviso aviso--${a.tono}`);
    div.append(icono(a.tono === 'info' ? 'i-mcp' : 'i-alerta'), elemento('p', '', a.texto));
    return div;
  }));
}

function valorLista(nombres) {
  const cont = elemento('span', 'detalle__lista');
  if (!nombres?.length) { cont.textContent = SIN_DATO; return cont; }
  for (const n of nombres) cont.append(elemento('span', 'etiqueta', n));
  return cont;
}

export function pintarPanelMcp(e) {
  const dl = document.getElementById('panel-mcp');
  const ult = e?.ultima_invocacion;
  const filas = [
    ['Servidor MCP', e?.servidor ? `${e.servidor.nombre} ${e.servidor.version}` : SIN_DATO],
    ['Estado del cliente', ESTADOS_MCP[e?.estado]?.[1].replace('MCP: ', '') ?? SIN_DATO],
    ['Transporte', e?.transporte ?? 'STDIO'],
    ['Versión negociada del protocolo', e?.protocolo ?? 'No disponible'],
    ['Versión del SDK', e?.sdk ? `@modelcontextprotocol/sdk ${e.sdk}` : SIN_DATO],
    ['Herramientas autorizadas', valorLista(e?.herramientas_autorizadas)],
    ['Herramientas habilitadas para el dashboard', e ? entero(e.numero_herramientas_habilitadas) : SIN_DATO],
    ['Última herramienta ejecutada', ult ? valorLista([ult.herramienta]) : 'Ninguna todavía'],
    ['Fecha y hora de la última consulta', ult ? fechaHoraBogota(ult.instante) : SIN_DATO],
    ['Tiempo de respuesta MCP', ult ? `${entero(ult.duracion_ms)} ms` : SIN_DATO],
    ['Estado de la última operación', ult ? (ult.ok ? 'Correcta' : 'Con error') : SIN_DATO],
    ['Última lectura exitosa de PostgreSQL', e?.ultima_consulta_exitosa ? fechaHoraBogota(e.ultima_consulta_exitosa) : 'Ninguna todavía'],
    ['Reconexiones de la sesión', e ? entero(e.reconexiones) : SIN_DATO]
  ];
  dl.replaceChildren(...filas.flatMap(([t, d]) => {
    const dd = elemento('dd');
    if (d instanceof Node) dd.append(d); else dd.textContent = d;
    return [elemento('dt', '', t), dd];
  }));
}

export function pintarVerificacion(r) {
  const p = document.getElementById('resultado-verificacion');
  p.className = 'verificacion__resultado ' + (r.ok ? 'verificacion__resultado--bien' : 'verificacion__resultado--riesgo');
  p.textContent = r.texto;
}

export function iniciarNavegacion() {
  const nav = document.querySelector('.navegacion');
  const alternar = nav.querySelector('.navegacion__alternar');
  const enlaces = [...nav.querySelectorAll('.navegacion__enlace')];
  alternar.addEventListener('click', () => {
    const abierta = nav.classList.toggle('navegacion--abierta');
    alternar.setAttribute('aria-expanded', String(abierta));
  });
  enlaces.forEach(a => a.addEventListener('click', () => {
    nav.classList.remove('navegacion--abierta');
    alternar.setAttribute('aria-expanded', 'false');
    const destino = document.querySelector(a.getAttribute('href'));
    destino?.setAttribute('tabindex', '-1');
    setTimeout(() => destino?.focus({ preventScroll: true }), 0);
  }));
  const marcar = id => enlaces.forEach(a => {
    if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(entradas => {
      const visible = entradas.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) marcar(visible.target.id);
    }, { rootMargin: '-10% 0px -60% 0px' });
    document.querySelectorAll('.seccion').forEach(s => obs.observe(s));
  }
}

export function iniciarTema(alCambiar) {
  const boton = document.getElementById('btn-tema');
  const actualizarRotulo = () => {
    const claro = document.documentElement.dataset.tema === 'claro';
    boton.setAttribute('aria-label', claro ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro');
  };
  actualizarRotulo();
  boton.addEventListener('click', () => {
    const nuevo = document.documentElement.dataset.tema === 'claro' ? 'oscuro' : 'claro';
    document.documentElement.dataset.tema = nuevo;
    try { localStorage.setItem('pqrs-tema', nuevo); } catch { /* sin almacenamiento */ }
    actualizarRotulo();
    alCambiar();
  });
}
