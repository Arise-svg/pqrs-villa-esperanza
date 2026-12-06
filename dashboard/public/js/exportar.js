// =====================================================================
// Exportacion CSV de los datos autorizados.
//   - Separador ';' y coma decimal (configuracion regional es-CO), con
//     BOM UTF-8 para que Excel muestre las tildes.
//   - Proteccion contra inyeccion de formulas: un texto que empieza por
//     =, +, -, @, tabulador o retorno de carro se antepone con '.
//   - Solo usa los datos ya recibidos; no consulta nada nuevo.
// Las funciones puras se prueban en Node (pruebas/seguridad.test.js).
// =====================================================================

export const SEPARADOR = ';';
const PELIGROSOS = /^[=+\-@\t\r]/;

export function escaparCeldaCSV(valor) {
  if (valor === null || valor === undefined) return '';
  let texto;
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) return '';
    texto = String(valor).replace('.', ',');
  } else {
    texto = String(valor);
    if (PELIGROSOS.test(texto)) texto = "'" + texto;
  }
  if (/[";\n\r]/.test(texto) || texto !== texto.trim()) {
    texto = '"' + texto.replace(/"/g, '""') + '"';
  }
  return texto;
}

// columnas: [{ titulo, valor: fila => ... }]
export function construirCSV(filas, columnas) {
  const lineas = [columnas.map(c => escaparCeldaCSV(c.titulo)).join(SEPARADOR)];
  for (const f of filas) lineas.push(columnas.map(c => escaparCeldaCSV(c.valor(f))).join(SEPARADOR));
  return '﻿' + lineas.join('\r\n') + '\r\n';
}

export function nombreArchivo(base, iso) {
  const d = new Date(iso);
  const partes = Number.isNaN(d.getTime()) ? ['sin-fecha'] : new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(d).filter(p => p.type !== 'literal').map(p => p.value);
  const sello = partes.length === 5 ? `${partes[0]}-${partes[1]}-${partes[2]}-${partes[3]}${partes[4]}` : partes.join('');
  return `pqrs-${base}-${sello}.csv`.replace(/[^A-Za-z0-9._-]/g, '');
}

export function descargar(nombre, contenido) {
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
