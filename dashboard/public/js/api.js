// =====================================================================
// Cliente de la API REST local (mismo origen). Solo GET a rutas fijas.
// =====================================================================

const TIEMPO_MAXIMO_MS = 25000;

export class ErrorRed extends Error {
  constructor(mensaje, codigo = 'sin_conexion') {
    super(mensaje);
    this.codigo = codigo;
  }
}

async function obtener(ruta) {
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
  let respuesta;
  try {
    respuesta = await fetch(ruta, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin',
      signal: control.signal
    });
  } catch (e) {
    throw new ErrorRed(
      e.name === 'AbortError' ? 'El backend no respondió a tiempo.' : 'No hay conexión con el backend del dashboard.',
      e.name === 'AbortError' ? 'tiempo_agotado' : 'sin_conexion'
    );
  } finally {
    clearTimeout(temporizador);
  }
  let cuerpo;
  try { cuerpo = await respuesta.json(); } catch {
    throw new ErrorRed('El backend devolvió una respuesta no válida.', 'respuesta_no_valida');
  }
  if (!cuerpo || typeof cuerpo !== 'object' || !('ok' in cuerpo)) {
    throw new ErrorRed('El backend devolvió una respuesta no válida.', 'respuesta_no_valida');
  }
  return cuerpo;
}

export const api = Object.freeze({
  dashboard: ({ forzar = false } = {}) => obtener(forzar ? '/api/dashboard?actualizar=1' : '/api/dashboard'),
  salud: () => obtener('/api/health'),
  estadoMcp: () => obtener('/api/mcp/estado'),
  verificarMcp: () => obtener('/api/mcp/verificar')
});
