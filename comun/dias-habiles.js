// =====================================================================
// Caso 3: Oficina de PQRS de la Alcaldia de Villa Esperanza
// Calendario de dias habiles de Colombia.
//
// Quien manda es la base de datos: la fecha limite real la calcula la
// funcion sumar_dias_habiles de PostgreSQL con la tabla calendario.
// Este modulo es la misma regla escrita en JavaScript y se usa para:
//   - validar antes de insertar desde el servidor MCP
//   - responder "cuantos dias habiles faltan" sin ir a la base
//   - las pruebas automaticas (probar-dias-habiles.js)
//
// Las dos implementaciones tienen que dar siempre el mismo resultado.
// Si se separan, la de la base es la que vale.
// =====================================================================

// Plazos de la Ley 1755 de 2015, articulo 14
export const PLAZOS = {
  'peticion': 15,
  'queja': 15,
  'reclamo': 15,
  'sugerencia': 15,
  'denuncia': 15,
  'solicitud de informacion': 10,
  'consulta': 30
};

// Domingo de pascua por el algoritmo de Meeus/Jones/Butcher
function domingoDePascua(anio) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(anio, mes - 1, dia));
}

function sumarDias(fecha, dias) {
  const d = new Date(fecha.getTime());
  d.setUTCDate(d.getUTCDate() + dias);
  return d;
}

// Ley 51 de 1983: los festivos trasladables pasan al lunes siguiente
function lunesSiguiente(fecha) {
  const diaSemana = fecha.getUTCDay(); // 0 domingo ... 6 sabado
  const faltan = (8 - diaSemana) % 7;
  return sumarDias(fecha, faltan);
}

export function aIso(fecha) {
  return fecha.toISOString().slice(0, 10);
}

function aFecha(valor) {
  if (valor instanceof Date) {
    return new Date(Date.UTC(valor.getUTCFullYear(), valor.getUTCMonth(), valor.getUTCDate()));
  }
  const [a, m, d] = String(valor).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

// Festivos de Colombia de un ano, en formato AAAA-MM-DD
export function festivosDeColombia(anio) {
  const pascua = domingoDePascua(anio);

  const fijos = [
    [new Date(Date.UTC(anio, 0, 1)), 'Ano nuevo'],
    [new Date(Date.UTC(anio, 4, 1)), 'Dia del trabajo'],
    [new Date(Date.UTC(anio, 6, 20)), 'Independencia de Colombia'],
    [new Date(Date.UTC(anio, 7, 7)), 'Batalla de Boyaca'],
    [new Date(Date.UTC(anio, 11, 8)), 'Inmaculada Concepcion'],
    [new Date(Date.UTC(anio, 11, 25)), 'Navidad']
  ];

  const trasladables = [
    [new Date(Date.UTC(anio, 0, 6)), 'Reyes Magos'],
    [new Date(Date.UTC(anio, 2, 19)), 'San Jose'],
    [new Date(Date.UTC(anio, 5, 29)), 'San Pedro y San Pablo'],
    [new Date(Date.UTC(anio, 7, 15)), 'Asuncion de la Virgen'],
    [new Date(Date.UTC(anio, 9, 12)), 'Dia de la Raza'],
    [new Date(Date.UTC(anio, 10, 1)), 'Todos los Santos'],
    [new Date(Date.UTC(anio, 10, 11)), 'Independencia de Cartagena']
  ];

  // Jueves y viernes santo no se trasladan
  const semanaSanta = [
    [sumarDias(pascua, -3), 'Jueves Santo'],
    [sumarDias(pascua, -2), 'Viernes Santo']
  ];

  // Estos tres ya vienen corridos al lunes
  const pascuales = [
    [sumarDias(pascua, 43), 'Ascension del Senor'],
    [sumarDias(pascua, 64), 'Corpus Christi'],
    [sumarDias(pascua, 71), 'Sagrado Corazon']
  ];

  const todos = [
    ...fijos,
    ...semanaSanta,
    ...pascuales,
    ...trasladables.map(([f, n]) => [lunesSiguiente(f), n])
  ];

  const mapa = new Map();
  for (const [f, n] of todos) mapa.set(aIso(f), n);
  return mapa;
}

const cache = new Map();
function festivosDelAnio(anio) {
  if (!cache.has(anio)) cache.set(anio, festivosDeColombia(anio));
  return cache.get(anio);
}

export function esFestivo(fecha) {
  const f = aFecha(fecha);
  return festivosDelAnio(f.getUTCFullYear()).has(aIso(f));
}

export function esHabil(fecha) {
  const f = aFecha(fecha);
  const dia = f.getUTCDay();
  if (dia === 0 || dia === 6) return false;
  return !esFestivo(f);
}

// Suma dias habiles empezando a contar el dia habil siguiente.
// sumarDiasHabiles('2026-11-06', 15) devuelve '2026-11-30'
export function sumarDiasHabiles(fecha, dias) {
  let d = aFecha(fecha);
  let contados = 0;
  while (contados < dias) {
    d = sumarDias(d, 1);
    if (esHabil(d)) contados += 1;
  }
  return aIso(d);
}

// Dias habiles entre dos fechas, sin contar la de inicio.
// Devuelve negativo cuando la fecha final ya paso.
export function diasHabilesEntre(desde, hasta) {
  let a = aFecha(desde);
  let b = aFecha(hasta);
  const signo = b < a ? -1 : 1;
  if (signo === -1) { const t = a; a = b; b = t; }
  let contados = 0;
  let d = a;
  while (d < b) {
    d = sumarDias(d, 1);
    if (esHabil(d)) contados += 1;
  }
  return signo * contados;
}

// Fecha limite de respuesta segun el tipo de PQRS
export function fechaLimite(fechaRadicacion, tipo) {
  const dias = PLAZOS[tipo];
  if (!dias) throw new Error(`Tipo de PQRS no valido: ${tipo}`);
  return { dias_plazo: dias, fecha_limite: sumarDiasHabiles(fechaRadicacion, dias) };
}
