// =====================================================================
// Tablas: solicitudes vencidas (ordenamiento, busqueda, filtro y
// paginacion), detalle por tipo y por dependencia.
// Todo texto se inserta con textContent. Los vencimientos no se
// recalculan: se muestran tal como los entrega la vista vi_vencidas.
// =====================================================================

import { entero, porcentaje, decimal, etiqueta, fechaCalendario } from './formato.js';

// Criterio visual de presentacion (no reclasifica prioridades oficiales).
export function nivelAtencion(mora) {
  if (!Number.isInteger(mora)) return { clase: 'nivel--sin', texto: 'Sin cálculo' };
  if (mora >= 5) return { clase: 'nivel--critico', texto: 'Crítica' };
  if (mora >= 2) return { clase: 'nivel--alto', texto: 'Alta' };
  return { clase: 'nivel--reciente', texto: 'Reciente' };
}

function celda(texto, clase) {
  const td = document.createElement('td');
  if (clase) td.className = clase;
  td.textContent = texto;
  return td;
}

const POR_PAGINA = 10;

export class TablaVencidas {
  constructor() {
    this.tabla = document.getElementById('tabla-vencidas');
    this.cuerpo = this.tabla.querySelector('tbody');
    this.buscador = document.getElementById('buscar-radicado');
    this.filtro = document.getElementById('filtro-dependencia');
    this.contador = document.getElementById('vencidas-contador');
    this.vacia = document.getElementById('vencidas-vacia');
    this.paginacion = document.getElementById('paginacion-vencidas');
    this.filas = [];
    this.orden = { columna: 'dias_habiles_de_mora', direccion: 'desc' };
    this.pagina = 1;

    this.buscador.addEventListener('input', () => { this.pagina = 1; this.pintar(); });
    this.filtro.addEventListener('change', () => { this.pagina = 1; this.pintar(); });
    this.tabla.querySelectorAll('th[data-columna] .orden').forEach(boton => {
      boton.addEventListener('click', () => this.ordenarPor(boton.closest('th').dataset.columna));
    });
    this.paginacion.addEventListener('click', e => {
      const accion = e.target.closest('button')?.dataset.pagina;
      if (accion === 'anterior' && this.pagina > 1) this.pagina--;
      if (accion === 'siguiente') this.pagina++;
      this.pintar();
    });
  }

  establecer(vencidas) {
    this.filas = vencidas;
    const actual = this.filtro.value;
    const dependencias = [...new Set(vencidas.map(f => f.dependencia))].sort((a, b) => etiqueta(a).localeCompare(etiqueta(b), 'es'));
    this.filtro.replaceChildren(new Option('Todas', ''));
    for (const d of dependencias) this.filtro.append(new Option(etiqueta(d), d));
    this.filtro.value = dependencias.includes(actual) ? actual : '';
    this.pintar();
  }

  ordenarPor(columna) {
    if (this.orden.columna === columna) {
      this.orden.direccion = this.orden.direccion === 'asc' ? 'desc' : 'asc';
    } else {
      this.orden = { columna, direccion: columna === 'dias_habiles_de_mora' ? 'desc' : 'asc' };
    }
    this.pagina = 1;
    this.pintar();
  }

  visibles() {
    const termino = this.buscador.value.trim().toUpperCase();
    const dependencia = this.filtro.value;
    const { columna, direccion } = this.orden;
    const signo = direccion === 'asc' ? 1 : -1;
    const valor = f => (columna === 'dependencia' || columna === 'tipo') ? etiqueta(f[columna]) : f[columna];
    return this.filas
      .filter(f => (!termino || f.radicado.includes(termino)) && (!dependencia || f.dependencia === dependencia))
      .sort((a, b) => {
        const va = valor(a), vb = valor(b);
        let r;
        if (va === null || va === undefined) r = 1;
        else if (vb === null || vb === undefined) r = -1;
        else if (typeof va === 'number') r = signo * (va - vb);
        else r = signo * String(va).localeCompare(String(vb), 'es');
        return r || a.radicado.localeCompare(b.radicado);
      });
  }

  pintar() {
    const lista = this.visibles();
    const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
    this.pagina = Math.min(Math.max(1, this.pagina), paginas);
    const inicio = (this.pagina - 1) * POR_PAGINA;
    const pagina = lista.slice(inicio, inicio + POR_PAGINA);

    this.tabla.querySelectorAll('th[data-columna]').forEach(th => {
      if (th.dataset.columna === this.orden.columna) th.setAttribute('aria-sort', this.orden.direccion === 'asc' ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    });

    this.cuerpo.replaceChildren(...pagina.map(f => {
      const tr = document.createElement('tr');
      const nivel = nivelAtencion(f.dias_habiles_de_mora);
      const tdNivel = document.createElement('td');
      const chip = document.createElement('span');
      chip.className = `nivel ${nivel.clase}`;
      chip.textContent = nivel.texto;
      tdNivel.append(chip);
      const mora = Number.isInteger(f.dias_habiles_de_mora)
        ? `${entero(f.dias_habiles_de_mora)} ${f.dias_habiles_de_mora === 1 ? 'día' : 'días'}`
        : 'Sin cálculo';
      tr.append(
        celda(f.radicado, 'radicado'),
        celda(etiqueta(f.dependencia)),
        celda(etiqueta(f.tipo)),
        celda(fechaCalendario(f.fecha_limite)),
        celda(mora, 'num'),
        tdNivel
      );
      return tr;
    }));

    this.vacia.hidden = lista.length > 0;
    this.vacia.textContent = this.filas.length === 0
      ? 'No hay solicitudes vencidas.'
      : 'No hay solicitudes vencidas con los filtros actuales.';
    this.contador.textContent = lista.length === this.filas.length
      ? `${entero(lista.length)} ${lista.length === 1 ? 'solicitud vencida' : 'solicitudes vencidas'}`
      : `${entero(lista.length)} de ${entero(this.filas.length)} solicitudes vencidas`;
    this.paginacion.hidden = paginas <= 1;
    this.paginacion.querySelector('.paginacion__estado').textContent =
      lista.length ? `Mostrando ${entero(inicio + 1)}–${entero(inicio + pagina.length)} de ${entero(lista.length)}` : '';
    this.paginacion.querySelector('[data-pagina="anterior"]').disabled = this.pagina <= 1;
    this.paginacion.querySelector('[data-pagina="siguiente"]').disabled = this.pagina >= paginas;
  }
}

export function pintarTablaTipos(filas) {
  const cuerpo = document.querySelector('#tabla-tipos tbody');
  cuerpo.replaceChildren(...filas.map(f => {
    const tr = document.createElement('tr');
    tr.append(
      celda(etiqueta(f.tipo)),
      celda(entero(f.total), 'num'),
      celda(porcentaje(f.porcentaje_del_total), 'num'),
      celda(entero(f.respondidas), 'num'),
      celda(entero(f.vencidas), 'num'),
      celda(decimal(f.promedio_dias_habiles), 'num')
    );
    return tr;
  }));
}

export function pintarTablaDependencias(filas) {
  const cuerpo = document.querySelector('#tabla-dependencias tbody');
  cuerpo.replaceChildren(...filas.map(f => {
    const tr = document.createElement('tr');
    tr.append(
      celda(etiqueta(f.dependencia)),
      celda(entero(f.total), 'num'),
      celda(entero(f.respondidas), 'num'),
      celda(entero(f.abiertas), 'num'),
      celda(entero(f.vencidas), 'num'),
      celda(entero(f.por_vencer), 'num'),
      celda(f.porcentaje_a_tiempo === null ? 'Sin respondidas' : porcentaje(f.porcentaje_a_tiempo), 'num'),
      celda(decimal(f.promedio_dias_habiles), 'num')
    );
    return tr;
  }));
}
