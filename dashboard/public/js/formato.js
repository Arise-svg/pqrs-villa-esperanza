// =====================================================================
// Formato de numeros y fechas (es-CO, America/Bogota) y etiquetas de
// presentacion. Las etiquetas solo agregan tildes a los codigos de la
// base; si aparece un codigo nuevo, se muestra tal como llega.
// =====================================================================

export const LOCALE = 'es-CO';
export const ZONA = 'America/Bogota';

const enteros = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const unDecimal = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fechaHora = new Intl.DateTimeFormat(LOCALE, {
  timeZone: ZONA, day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
});
const soloHora = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONA, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const soloFecha = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });

export const SIN_DATO = '—';

export function entero(v) {
  return Number.isFinite(v) ? enteros.format(v) : SIN_DATO;
}

export function decimal(v) {
  return Number.isFinite(v) ? unDecimal.format(v) : SIN_DATO;
}

export function porcentaje(v) {
  return Number.isFinite(v) ? `${unDecimal.format(v)} %` : SIN_DATO;
}

export function fechaHoraBogota(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? SIN_DATO : fechaHora.format(d);
}

export function horaBogota(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? SIN_DATO : soloHora.format(d);
}

// 'AAAA-MM-DD' -> fecha legible, sin desplazamiento por zona horaria.
export function fechaCalendario(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto));
  if (!m) return SIN_DATO;
  return soloFecha.format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))));
}

const ETIQUETAS = Object.freeze({
  peticion: 'Petición',
  queja: 'Queja',
  reclamo: 'Reclamo',
  sugerencia: 'Sugerencia',
  denuncia: 'Denuncia',
  'solicitud de informacion': 'Solicitud de información',
  consulta: 'Consulta',
  Hacienda: 'Hacienda',
  Obras: 'Obras',
  Salud: 'Salud',
  Educacion: 'Educación',
  Gobierno: 'Gobierno',
  Movilidad: 'Movilidad'
});

export function etiqueta(codigo) {
  const c = String(codigo ?? '');
  if (Object.hasOwn(ETIQUETAS, c)) return ETIQUETAS[c];
  return c ? c.charAt(0).toUpperCase() + c.slice(1) : SIN_DATO;
}

export function antiguedad(segundos) {
  if (!Number.isFinite(segundos)) return '';
  if (segundos < 60) return `hace ${Math.max(0, Math.round(segundos))} s`;
  const min = Math.round(segundos / 60);
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.round(min / 60)} h`;
}
