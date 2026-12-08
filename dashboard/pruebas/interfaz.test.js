// Pruebas de las funciones puras del navegador (formato es-CO, etiquetas,
// nivel de atencion, colores de cumplimiento, nombres de archivo).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entero, decimal, porcentaje, fechaCalendario, fechaHoraBogota, etiqueta, SIN_DATO } from '../public/js/formato.js';
import { nivelAtencion } from '../public/js/tablas.js';
import { colorCumplimiento, partirEtiqueta, solicitudesATiempo } from '../public/js/graficos.js';
import { nombreArchivo } from '../public/js/exportar.js';

test('Formato es-CO y NULL como guion, nunca cero', () => {
  assert.equal(entero(1234), '1.234');
  assert.equal(decimal(14.1), '14,1');
  assert.equal(porcentaje(53.8), '53,8 %');
  assert.equal(porcentaje(0), '0,0 %');
  assert.equal(porcentaje(null), SIN_DATO);
  assert.equal(decimal(null), SIN_DATO);
  assert.equal(entero(undefined), SIN_DATO);
});

test('Fechas: limite sin desplazamiento de zona y hora en America/Bogota', () => {
  assert.match(fechaCalendario('2026-11-19'), /19.*nov.*2026/);
  assert.equal(fechaCalendario('19/11/2026'), SIN_DATO);
  assert.match(fechaHoraBogota('2026-12-06T03:16:00Z'), /05.*dic.*2026.*22:16:00/);
});

test('Etiquetas de presentacion con tildes y respaldo para codigos nuevos', () => {
  assert.equal(etiqueta('Educacion'), 'Educación');
  assert.equal(etiqueta('solicitud de informacion'), 'Solicitud de información');
  assert.equal(etiqueta('peticion'), 'Petición');
  assert.equal(etiqueta('nuevo tipo'), 'Nuevo tipo');
  assert.equal(etiqueta('__proto__'), '__proto__');
});

test('Nivel de atencion: criterio visual por dias habiles de mora', () => {
  assert.equal(nivelAtencion(0).texto, 'Reciente');
  assert.equal(nivelAtencion(1).texto, 'Reciente');
  assert.equal(nivelAtencion(2).texto, 'Alta');
  assert.equal(nivelAtencion(4).texto, 'Alta');
  assert.equal(nivelAtencion(5).texto, 'Crítica');
  assert.equal(nivelAtencion(null).texto, 'Sin cálculo');
});

test('Cumplimiento por dependencia: 0 % y sin datos se distinguen', () => {
  const c = { bien: 'B', aviso: 'A', riesgo: 'R', neutro: 'N' };
  assert.equal(colorCumplimiento(c, 100), 'B');
  assert.equal(colorCumplimiento(c, 80), 'B');
  assert.equal(colorCumplimiento(c, 79.9), 'A');
  assert.equal(colorCumplimiento(c, 50), 'A');
  assert.equal(colorCumplimiento(c, 0), 'R');
  assert.equal(colorCumplimiento(c, null), 'N');
});

test('Cumplimiento por dependencia: la cantidad a tiempo se recupera del porcentaje y de las respondidas', () => {
  assert.equal(solicitudesATiempo({ respondidas: 1, porcentaje_a_tiempo: 100 }), 1);
  assert.equal(solicitudesATiempo({ respondidas: 4, porcentaje_a_tiempo: 50 }), 2);
  assert.equal(solicitudesATiempo({ respondidas: 2, porcentaje_a_tiempo: 0 }), 0);
  assert.equal(solicitudesATiempo({ respondidas: 13, porcentaje_a_tiempo: 53.8 }), 7);
  assert.equal(solicitudesATiempo({ respondidas: 3, porcentaje_a_tiempo: 33.3 }), 1);
  // Sin respondidas o con datos incoherentes no se inventa ninguna cantidad
  assert.equal(solicitudesATiempo({ respondidas: 0, porcentaje_a_tiempo: null }), null);
  assert.equal(solicitudesATiempo({ respondidas: null, porcentaje_a_tiempo: 50 }), null);
  assert.equal(solicitudesATiempo({ respondidas: 4, porcentaje_a_tiempo: 55 }), null);
});

test('Etiquetas largas se parten en lineas', () => {
  assert.deepEqual(partirEtiqueta('Solicitud de información', 12), ['Solicitud de', 'información']);
  assert.equal(partirEtiqueta('Queja', 12), 'Queja');
});

test('Nombre de archivo CSV con fecha de Bogota y sin caracteres especiales', () => {
  assert.equal(nombreArchivo('vencidas', '2026-12-06T03:16:00Z'), 'pqrs-vencidas-2026-12-05-2216.csv');
});
