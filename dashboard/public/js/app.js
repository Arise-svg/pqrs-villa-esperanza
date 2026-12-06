// =====================================================================
// Dashboard PQRS Villa Esperanza - aplicacion del navegador.
//
// Obtiene los indicadores de /api/dashboard (backend local, que los lee
// mediante la herramienta MCP obtener_dashboard_pqrs). Si una
// actualizacion falla, conserva los ultimos datos validos y lo advierte;
// nunca los reemplaza por valores simulados. No usa IA ni tokens.
// =====================================================================

import { api, ErrorRed } from './api.js';
import { renderizarGraficos, redimensionarGraficos } from './graficos.js';
import { TablaVencidas, pintarTablaTipos, pintarTablaDependencias } from './tablas.js';
import {
  pintarKPIs, pintarDetalleCumplimiento, pintarEstadoMcp, pintarEstadoDatos,
  pintarUltimaActualizacion, pintarAvisos, pintarPanelMcp, pintarVerificacion,
  iniciarNavegacion, iniciarTema
} from './interfaz.js';
import { construirCSV, descargar, nombreArchivo } from './exportar.js';
import { etiqueta, fechaHoraBogota, antiguedad, entero } from './formato.js';

const estado = {
  datos: null,
  meta: null,
  error: null,
  cargando: false,
  intervalo: 60,
  temporizador: null,
  ultimoIntento: 0
};

const tabla = new TablaVencidas();
const btnActualizar = document.getElementById('btn-actualizar');

function avisos() {
  const lista = [];
  if (estado.error && estado.datos) {
    lista.push({ tono: 'aviso', texto: `Los datos mostrados no están actualizados (última lectura correcta: ${fechaHoraBogota(estado.meta?.generado_en)}). Motivo: ${estado.error.mensaje}` });
  } else if (estado.error) {
    lista.push({ tono: 'riesgo', texto: `No hay datos disponibles. ${estado.error.mensaje} El panel no muestra valores simulados; se reintentará automáticamente.` });
  } else if (estado.meta && !estado.meta.actualizado) {
    lista.push({ tono: 'aviso', texto: `Datos desactualizados: la última lectura correcta fue ${antiguedad(estado.meta.antiguedad_segundos)}.` });
  }
  if (estado.datos && !estado.datos.coherencia.ok) {
    lista.push({ tono: 'aviso', texto: 'Advertencias de coherencia en los datos de origen: ' + estado.datos.coherencia.advertencias.join('; ') + '.' });
  }
  if (!window.Chart) {
    lista.push({ tono: 'riesgo', texto: 'No se pudo cargar la librería de gráficos local (vendor/chart.umd.min.js). Las tablas siguen disponibles.' });
  }
  return lista;
}

function pintarTodo() {
  pintarAvisos(avisos());
  pintarEstadoDatos({ hayDatos: Boolean(estado.datos), actualizado: Boolean(estado.meta?.actualizado) && !estado.error, cargando: estado.cargando });
  if (!estado.datos) { pintarKPIs(estado.error ? {} : null); return; }
  const d = estado.datos;
  pintarUltimaActualizacion(estado.meta);
  pintarKPIs(d.resumen);
  pintarDetalleCumplimiento(d.cumplimiento);
  renderizarGraficos(d);
  pintarTablaTipos([...d.por_tipo].sort((a, b) => b.total - a.total));
  pintarTablaDependencias([...d.por_dependencia].sort((a, b) => b.total - a.total));
  tabla.establecer(d.vencidas);
  document.getElementById('vencidas-resumen').textContent =
    `${entero(d.vencidas.length)} ${d.vencidas.length === 1 ? 'solicitud abierta con la fecha límite superada' : 'solicitudes abiertas con la fecha límite superada'}, de mayor a menor mora.`;
}

async function actualizarPanelMcp() {
  try {
    const r = await api.estadoMcp();
    if (r.ok) { pintarPanelMcp(r.datos); pintarEstadoMcp(r.datos.estado); }
  } catch {
    pintarEstadoMcp(null);
  }
}

async function actualizar({ forzar = false } = {}) {
  if (estado.cargando) return;
  estado.cargando = true;
  estado.ultimoIntento = Date.now();
  btnActualizar.disabled = true;
  btnActualizar.classList.add('cargando');
  pintarEstadoDatos({ hayDatos: Boolean(estado.datos), actualizado: Boolean(estado.meta?.actualizado), cargando: true });
  try {
    const r = await api.dashboard({ forzar });
    if (r.ok && r.datos) {
      estado.datos = r.datos;
      estado.meta = r.meta;
      estado.error = r.error;
    } else {
      estado.error = r.error || { codigo: 'desconocido', mensaje: 'El backend no devolvió datos.' };
    }
  } catch (e) {
    estado.error = { codigo: e instanceof ErrorRed ? e.codigo : 'error', mensaje: e.message };
  } finally {
    estado.cargando = false;
    btnActualizar.disabled = false;
    btnActualizar.classList.remove('cargando');
    pintarTodo();
    actualizarPanelMcp();
  }
}

function programar() {
  clearInterval(estado.temporizador);
  estado.temporizador = null;
  if (estado.intervalo > 0) {
    estado.temporizador = setInterval(() => {
      if (!document.hidden) actualizar();
    }, estado.intervalo * 1000);
  }
}

// La actualizacion automatica se pausa con la pestana oculta y se
// retoma al volver si ya paso el intervalo.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && estado.intervalo > 0 && Date.now() - estado.ultimoIntento > estado.intervalo * 1000) actualizar();
});

btnActualizar.addEventListener('click', () => actualizar({ forzar: true }));

document.getElementById('sel-intervalo').addEventListener('change', e => {
  const v = Number(e.target.value);
  estado.intervalo = [0, 30, 60, 120, 300].includes(v) ? v : 60;
  programar();
});

document.getElementById('btn-imprimir').addEventListener('click', () => window.print());

// Al imprimir, los graficos se redibujan con la paleta de papel.
window.addEventListener('beforeprint', () => {
  document.documentElement.setAttribute('data-impresion', '');
  if (estado.datos) renderizarGraficos(estado.datos);
});
window.matchMedia('print').addEventListener('change', () => redimensionarGraficos());
window.addEventListener('afterprint', () => {
  document.documentElement.removeAttribute('data-impresion');
  if (estado.datos) renderizarGraficos(estado.datos);
});

document.getElementById('btn-verificar').addEventListener('click', async e => {
  const boton = e.currentTarget;
  boton.disabled = true;
  pintarVerificacion({ ok: true, texto: 'Verificando la conexión MCP…' });
  try {
    const r = await api.verificarMcp();
    if (r.ok) {
      const d = r.datos;
      pintarVerificacion({
        ok: true,
        texto: `Verificación correcta (${fechaHoraBogota(d.verificado_en)}): ping MCP ${entero(d.ping_ms)} ms; ` +
          `${d.herramienta} respondió en ${entero(d.duracion_ms)} ms con la lectura de PostgreSQL de ${fechaHoraBogota(d.generado_en)}; ` +
          `coherencia ${d.coherencia_ok ? 'correcta' : 'con advertencias'}.`
      });
      pintarPanelMcp(d);
      pintarEstadoMcp(d.estado);
    } else {
      pintarVerificacion({ ok: false, texto: `La verificación falló: ${r.error?.mensaje ?? 'error desconocido'}` });
      if (r.datos) { pintarPanelMcp(r.datos); pintarEstadoMcp(r.datos.estado); }
    }
  } catch (err) {
    pintarVerificacion({ ok: false, texto: `La verificación falló: ${err.message}` });
  } finally {
    boton.disabled = false;
  }
});

// Exportacion CSV de los datos ya recibidos.
const EXPORTACIONES = {
  resumen: d => construirCSV([
    ['Total de PQRS', d.resumen.total_pqrs],
    ['Respondidas', d.resumen.respondidas],
    ['Abiertas', d.resumen.abiertas],
    ['Vencidas', d.resumen.vencidas],
    ['Próximas a vencer (3 días hábiles)', d.resumen.por_vencer_3_dias],
    ['Cumplimiento de plazos (%)', d.resumen.porcentaje_a_tiempo],
    ['Tiempo promedio de respuesta (días hábiles)', d.resumen.promedio_dias_habiles],
    ['Anónimas', d.resumen.anonimas],
    ['Escaladas', d.resumen.escaladas],
    ['Respondidas a tiempo', d.cumplimiento.a_tiempo],
    ['Respondidas fuera del plazo', d.cumplimiento.fuera_de_plazo],
    ['Fuera del plazo (%)', d.cumplimiento.porcentaje_fuera_de_plazo],
    ['Lectura en PostgreSQL (UTC)', d.generado_en]
  ], [{ titulo: 'Indicador', valor: f => f[0] }, { titulo: 'Valor', valor: f => f[1] }]),
  tipos: d => construirCSV([...d.por_tipo].sort((a, b) => b.total - a.total), [
    { titulo: 'Tipo', valor: f => etiqueta(f.tipo) },
    { titulo: 'Total', valor: f => f.total },
    { titulo: '% del total', valor: f => f.porcentaje_del_total },
    { titulo: 'Respondidas', valor: f => f.respondidas },
    { titulo: 'Vencidas', valor: f => f.vencidas },
    { titulo: 'Promedio días hábiles', valor: f => f.promedio_dias_habiles }
  ]),
  dependencias: d => construirCSV([...d.por_dependencia].sort((a, b) => b.total - a.total), [
    { titulo: 'Dependencia', valor: f => etiqueta(f.dependencia) },
    { titulo: 'Total', valor: f => f.total },
    { titulo: 'Respondidas', valor: f => f.respondidas },
    { titulo: 'Abiertas', valor: f => f.abiertas },
    { titulo: 'Abiertas no vencidas', valor: f => f.abiertas_no_vencidas },
    { titulo: 'Vencidas', valor: f => f.vencidas },
    { titulo: 'Por vencer (3 días hábiles)', valor: f => f.por_vencer },
    { titulo: 'Cumplimiento (%)', valor: f => f.porcentaje_a_tiempo },
    { titulo: 'Promedio días hábiles', valor: f => f.promedio_dias_habiles }
  ]),
  vencidas: () => construirCSV(tabla.visibles(), [
    { titulo: 'Radicado', valor: f => f.radicado },
    { titulo: 'Dependencia', valor: f => etiqueta(f.dependencia) },
    { titulo: 'Tipo', valor: f => etiqueta(f.tipo) },
    { titulo: 'Fecha límite', valor: f => f.fecha_limite },
    { titulo: 'Días hábiles de mora', valor: f => f.dias_habiles_de_mora }
  ])
};

const menuExportar = document.getElementById('menu-exportar');
menuExportar.addEventListener('click', e => {
  const tipo = e.target.closest('button[data-exportar]')?.dataset.exportar;
  if (!tipo || !Object.hasOwn(EXPORTACIONES, tipo)) return;
  menuExportar.open = false;
  if (!estado.datos) {
    pintarAvisos([...avisos(), { tono: 'aviso', texto: 'No hay datos para exportar todavía.' }]);
    return;
  }
  descargar(nombreArchivo(tipo, estado.datos.generado_en), EXPORTACIONES[tipo](estado.datos));
});
document.addEventListener('click', e => { if (!menuExportar.contains(e.target)) menuExportar.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') menuExportar.open = false; });

iniciarNavegacion();
iniciarTema(() => { if (estado.datos) renderizarGraficos(estado.datos); });
pintarKPIs(null);
actualizar();
programar();
