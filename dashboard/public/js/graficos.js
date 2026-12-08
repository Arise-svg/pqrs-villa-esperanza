// =====================================================================
// Graficos con Chart.js (servido localmente desde vendor/).
// Reglas: escala lineal desde cero, barras finas con extremo redondeado,
// separacion de 2 px entre segmentos, etiquetas de valor visibles,
// colores leidos de las variables CSS del tema activo (paleta validada
// para daltonismo) y sin animacion si el usuario prefiere movimiento
// reducido. NULL se muestra como "sin datos", nunca como 0.
// =====================================================================

import { entero, porcentaje, decimal, etiqueta, SIN_DATO } from './formato.js';

const graficos = new Map();

function variables() {
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  return {
    texto: v('--texto'), texto2: v('--texto-2'), texto3: v('--texto-3'),
    superficie: v('--superficie'), rejilla: v('--rejilla'), borde: v('--borde'),
    bien: v('--bien'), aviso: v('--aviso'), riesgo: v('--riesgo'), abierto: v('--abierto'),
    acento: v('--acento'), neutro: v('--neutro')
  };
}

const movimientoReducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
  document.documentElement.hasAttribute('data-impresion');

function base(c) {
  const Chart = window.Chart;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = c.texto2;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: movimientoReducido() ? false : { duration: 450 },
    locale: 'es-CO'
  };
}

function reemplazar(id, config) {
  graficos.get(id)?.destroy();
  const lienzo = document.getElementById(id);
  if (!lienzo || !window.Chart) return null;
  const g = new window.Chart(lienzo, config);
  graficos.set(id, g);
  return g;
}

// Etiquetas de valor al final de cada barra horizontal (o de la pila).
function pluginEtiquetas(formatear, color) {
  return {
    id: 'etiquetasValor',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const ultimo = chart.data.datasets.length - 1;
      const meta = chart.getDatasetMeta(ultimo);
      ctx.save();
      ctx.font = `600 12px ${getComputedStyle(document.body).fontFamily}`;
      ctx.fillStyle = color;
      ctx.textBaseline = 'middle';
      meta.data.forEach((barra, i) => {
        const texto = formatear(i);
        if (!texto) return;
        const x = (Number.isFinite(barra.x) ? barra.x : chart.scales.x.getPixelForValue(0)) + 6;
        ctx.textAlign = 'left';
        ctx.fillText(texto, x, barra.y);
      });
      ctx.restore();
    }
  };
}

// Parte etiquetas largas en varias lineas (pantallas angostas).
export function partirEtiqueta(texto, max) {
  const palabras = String(texto).split(' ');
  const lineas = [];
  let actual = '';
  for (const p of palabras) {
    if (actual && (actual + ' ' + p).length > max) { lineas.push(actual); actual = p; }
    else actual = actual ? actual + ' ' + p : p;
  }
  if (actual) lineas.push(actual);
  return lineas.length > 1 ? lineas : lineas[0] ?? '';
}

const ejeCategorias = c => ({
  grid: { display: false },
  border: { display: false },
  ticks: {
    color: c.texto,
    font: { size: 12 },
    autoSkip: false,
    callback(valor) {
      return partirEtiqueta(this.getLabelForValue(valor), window.innerWidth < 640 ? 12 : 28);
    }
  }
});

const ejeValores = (c, extra = {}) => ({
  beginAtZero: true,
  grid: { color: c.rejilla },
  border: { display: false },
  ticks: { color: c.texto3, precision: 0 },
  ...extra
});

function tooltip(c, callbacks) {
  return {
    backgroundColor: c.superficie,
    titleColor: c.texto,
    bodyColor: c.texto2,
    footerColor: c.texto2,
    borderColor: c.borde,
    borderWidth: 1,
    padding: 10,
    callbacks
  };
}

// ---------------------------------------------------------------------
// 1. Dona de cumplimiento
// ---------------------------------------------------------------------
export function graficoCumplimiento(cumplimiento) {
  const c = variables();
  const vacio = cumplimiento.respondidas === 0;
  document.getElementById('dona-contenedor').hidden = vacio;
  document.getElementById('dona-vacia').hidden = !vacio;
  document.getElementById('dona-porcentaje').textContent = porcentaje(cumplimiento.porcentaje_a_tiempo);

  const leyenda = document.getElementById('dona-leyenda');
  leyenda.replaceChildren();
  const items = [
    { nombre: 'Respondidas a tiempo', valor: cumplimiento.a_tiempo, pct: cumplimiento.porcentaje_a_tiempo, clase: 'muestra--bien' },
    { nombre: 'Respondidas fuera del plazo', valor: cumplimiento.fuera_de_plazo, pct: cumplimiento.porcentaje_fuera_de_plazo, clase: 'muestra--riesgo' }
  ];
  for (const it of items) {
    const li = document.createElement('li');
    li.className = 'leyenda__item';
    const m = document.createElement('span'); m.className = `muestra ${it.clase}`; m.setAttribute('aria-hidden', 'true');
    const n = document.createElement('span'); n.textContent = it.nombre;
    const v = document.createElement('span'); v.className = 'leyenda__valor'; v.textContent = entero(it.valor);
    const s = document.createElement('span'); s.className = 'leyenda__sub'; s.textContent = porcentaje(it.pct) + ' de las respondidas';
    li.append(m, n, v, s);
    leyenda.append(li);
  }
  const total = document.createElement('li');
  total.className = 'leyenda__item';
  const sm = document.createElement('span'); sm.className = 'muestra'; sm.setAttribute('aria-hidden', 'true');
  const sn = document.createElement('span'); sn.textContent = 'Total respondidas';
  const sv = document.createElement('span'); sv.className = 'leyenda__valor'; sv.textContent = entero(cumplimiento.respondidas);
  total.append(sm, sn, sv);
  leyenda.append(total);

  const lienzo = document.getElementById('grafico-cumplimiento');
  lienzo.setAttribute('aria-label',
    `Cumplimiento de plazos: ${porcentaje(cumplimiento.porcentaje_a_tiempo)} a tiempo. ` +
    `${entero(cumplimiento.a_tiempo)} respondidas a tiempo y ${entero(cumplimiento.fuera_de_plazo)} fuera del plazo, ` +
    `de ${entero(cumplimiento.respondidas)} respondidas.`);

  if (vacio) { graficos.get('grafico-cumplimiento')?.destroy(); graficos.delete('grafico-cumplimiento'); return; }

  reemplazar('grafico-cumplimiento', {
    type: 'doughnut',
    data: {
      labels: ['A tiempo', 'Fuera del plazo'],
      datasets: [{
        data: [cumplimiento.a_tiempo, cumplimiento.fuera_de_plazo],
        backgroundColor: [c.bien, c.riesgo],
        borderColor: c.superficie,
        borderWidth: 2,
        hoverOffset: 4
      }]
    },
    options: {
      ...base(c),
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: tooltip(c, {
          label: ctx => {
            const pct = ctx.dataIndex === 0 ? cumplimiento.porcentaje_a_tiempo : cumplimiento.porcentaje_fuera_de_plazo;
            return ` ${ctx.label}: ${entero(ctx.parsed)} (${porcentaje(pct)})`;
          }
        })
      }
    }
  });
}

// ---------------------------------------------------------------------
// 2. Barras por tipo
// ---------------------------------------------------------------------
export function graficoTipos(porTipo) {
  const c = variables();
  const filas = [...porTipo].sort((a, b) => b.total - a.total || etiqueta(a.tipo).localeCompare(etiqueta(b.tipo), 'es'));
  const lienzo = document.getElementById('grafico-tipos');
  lienzo.setAttribute('aria-label', 'PQRS por tipo: ' + filas.map(f => `${etiqueta(f.tipo)} ${entero(f.total)} (${porcentaje(f.porcentaje_del_total)})`).join('; '));
  lienzo.parentElement.classList.toggle('lienzo--vacio', filas.length === 0);
  reemplazar('grafico-tipos', {
    type: 'bar',
    data: {
      labels: filas.map(f => etiqueta(f.tipo)),
      datasets: [{
        label: 'Solicitudes',
        data: filas.map(f => f.total),
        backgroundColor: c.acento,
        borderRadius: { topRight: 4, bottomRight: 4 },
        borderSkipped: false,
        maxBarThickness: 22
      }]
    },
    options: {
      ...base(c),
      indexAxis: 'y',
      layout: { padding: { right: 84 } },
      scales: { x: ejeValores(c, { type: 'linear', min: 0 }), y: ejeCategorias(c) },
      plugins: {
        legend: { display: false },
        tooltip: tooltip(c, {
          label: ctx => ` ${entero(ctx.parsed.x)} solicitudes · ${porcentaje(filas[ctx.dataIndex].porcentaje_del_total)} del total`,
          footer: items => {
            const f = filas[items[0].dataIndex];
            return `Respondidas: ${entero(f.respondidas)} · Vencidas: ${entero(f.vencidas)}`;
          }
        })
      }
    },
    plugins: [pluginEtiquetas(i => `${entero(filas[i].total)} · ${porcentaje(filas[i].porcentaje_del_total)}`, c.texto)]
  });
  return filas;
}

// ---------------------------------------------------------------------
// 3. Barras apiladas por dependencia (categorias excluyentes)
// ---------------------------------------------------------------------
export function graficoDependencias(porDependencia) {
  const c = variables();
  const filas = [...porDependencia].sort((a, b) => b.total - a.total || etiqueta(a.dependencia).localeCompare(etiqueta(b.dependencia), 'es'));
  const lienzo = document.getElementById('grafico-dependencias');
  lienzo.setAttribute('aria-label', 'PQRS por dependencia: ' + filas.map(f =>
    `${etiqueta(f.dependencia)}: total ${entero(f.total)}, respondidas ${entero(f.respondidas)}, abiertas ${entero(f.abiertas)}, vencidas ${entero(f.vencidas)}`).join('; '));
  const segmento = (label, datos, color, ultimo) => ({
    label,
    data: datos,
    backgroundColor: color,
    borderColor: c.superficie,
    borderWidth: { right: 2 },
    borderSkipped: false,
    borderRadius: ultimo ? { topRight: 4, bottomRight: 4 } : 0,
    maxBarThickness: 22,
    stack: 'estado'
  });
  reemplazar('grafico-dependencias', {
    type: 'bar',
    data: {
      labels: filas.map(f => etiqueta(f.dependencia)),
      datasets: [
        segmento('Respondidas', filas.map(f => f.respondidas), c.bien, false),
        segmento('Abiertas no vencidas', filas.map(f => f.abiertas_no_vencidas), c.abierto, false),
        segmento('Abiertas vencidas', filas.map(f => f.vencidas), c.riesgo, true)
      ]
    },
    options: {
      ...base(c),
      indexAxis: 'y',
      layout: { padding: { right: 40 } },
      scales: {
        x: ejeValores(c, { stacked: true, type: 'linear', min: 0 }),
        y: { ...ejeCategorias(c), stacked: true }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: c.texto2, boxWidth: 12, boxHeight: 12, useBorderRadius: true, borderRadius: 3 }
        },
        tooltip: tooltip(c, {
          label: ctx => ` ${ctx.dataset.label}: ${entero(ctx.parsed.x)}`,
          footer: items => {
            const f = filas[items[0].dataIndex];
            return `Total: ${entero(f.total)} · Abiertas: ${entero(f.abiertas)} · Por vencer: ${entero(f.por_vencer)}`;
          }
        })
      }
    },
    plugins: [pluginEtiquetas(i => entero(filas[i].total), c.texto)]
  });
  return filas;
}

// ---------------------------------------------------------------------
// 4. Cumplimiento por dependencia (0 a 100 %)
// ---------------------------------------------------------------------
export function colorCumplimiento(c, v) {
  if (!Number.isFinite(v)) return c.neutro;
  if (v >= 80) return c.bien;
  if (v >= 50) return c.aviso;
  return c.riesgo;
}

// Cantidad de solicitudes respondidas a tiempo de una dependencia. El dato
// llega como porcentaje redondeado a un decimal sobre las respondidas
// (a_tiempo / respondidas), por lo que la cantidad se recupera de forma exacta
// mientras haya menos de 1000 respondidas. Si los datos no son coherentes
// devuelve null y la etiqueta muestra solo el porcentaje.
export function solicitudesATiempo(fila) {
  const r = fila.respondidas, p = fila.porcentaje_a_tiempo;
  if (!Number.isInteger(r) || r <= 0 || r >= 1000 || !Number.isFinite(p)) return null;
  const k = Math.round(p * r / 100);
  if (k < 0 || k > r) return null;
  if (Math.round(1000 * k / r) / 10 !== Math.round(p * 10) / 10) return null;
  return k;
}

export function graficoCumplimientoDependencias(porDependencia) {
  const c = variables();
  const filas = [...porDependencia].sort((a, b) => {
    const va = a.porcentaje_a_tiempo, vb = b.porcentaje_a_tiempo;
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    return (vb ?? 0) - (va ?? 0) || etiqueta(a.dependencia).localeCompare(etiqueta(b.dependencia), 'es');
  });
  const lienzo = document.getElementById('grafico-cumplimiento-dependencias');
  const compacto = (lienzo.parentElement?.clientWidth || 600) < 520;
  const proporcion = f => {
    const k = solicitudesATiempo(f);
    if (k === null) return '';
    return compacto ? ` (${entero(k)}/${entero(f.respondidas)})` : ` (${entero(k)} de ${entero(f.respondidas)} a tiempo)`;
  };
  lienzo.setAttribute('aria-label', 'Cumplimiento de plazos por dependencia: ' + filas.map(f => {
    const k = solicitudesATiempo(f);
    return `${etiqueta(f.dependencia)} ${f.porcentaje_a_tiempo === null ? 'sin respondidas' : porcentaje(f.porcentaje_a_tiempo)}` +
      (k === null ? '' : `, ${entero(k)} de ${entero(f.respondidas)} a tiempo`);
  }).join('; '));
  reemplazar('grafico-cumplimiento-dependencias', {
    type: 'bar',
    data: {
      labels: filas.map(f => etiqueta(f.dependencia)),
      datasets: [{
        label: 'Cumplimiento',
        data: filas.map(f => f.porcentaje_a_tiempo),
        backgroundColor: filas.map(f => colorCumplimiento(c, f.porcentaje_a_tiempo)),
        borderRadius: { topRight: 4, bottomRight: 4 },
        borderSkipped: false,
        maxBarThickness: 22
      }]
    },
    options: {
      ...base(c),
      indexAxis: 'y',
      layout: { padding: { right: compacto ? 112 : 190 } },
      scales: {
        x: ejeValores(c, { type: 'linear', min: 0, max: 100, ticks: { color: c.texto3, stepSize: 25, callback: v => `${v} %` } }),
        y: ejeCategorias(c)
      },
      plugins: {
        legend: { display: false },
        tooltip: tooltip(c, {
          label: ctx => {
            const f = filas[ctx.dataIndex];
            if (f.porcentaje_a_tiempo === null) return ' Sin respondidas: no hay información suficiente';
            const k = solicitudesATiempo(f);
            return ` ${porcentaje(f.porcentaje_a_tiempo)} a tiempo` + (k === null ? '' : ` (${entero(k)} de ${entero(f.respondidas)} respondidas)`);
          },
          footer: items => {
            const f = filas[items[0].dataIndex];
            return `Respondidas: ${entero(f.respondidas)} · Promedio: ${decimal(f.promedio_dias_habiles)} días hábiles`;
          }
        })
      }
    },
    plugins: [pluginEtiquetas(i => {
      const v = filas[i].porcentaje_a_tiempo;
      return v === null ? 'Sin respondidas' : porcentaje(v) + proporcion(filas[i]);
    }, c.texto)]
  });
  return filas;
}

// Ajusta cada grafico al tamano actual de su contenedor (p. ej. al pasar
// al diseno de impresion).
export function redimensionarGraficos() {
  for (const g of graficos.values()) g.resize();
}

export function renderizarGraficos(datos) {
  if (!window.Chart) return false;
  graficoCumplimiento(datos.cumplimiento);
  graficoTipos(datos.por_tipo);
  graficoDependencias(datos.por_dependencia);
  graficoCumplimientoDependencias(datos.por_dependencia);
  return true;
}

export { SIN_DATO };
