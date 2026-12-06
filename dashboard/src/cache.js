// =====================================================================
// Dashboard PQRS Villa Esperanza - cache temporal en memoria.
//
// No es una fuente de verdad: guarda solo la ultima respuesta MCP valida
// para que los endpoints individuales no repitan la consulta y para
// conservar los ultimos datos si una actualizacion falla. No escribe en
// disco. Cada respuesta indica cuando se obtuvo y si esta actualizada.
// =====================================================================

import { ErrorMCP } from './cliente-mcp.js';
import { HERRAMIENTA_DASHBOARD } from './configuracion.js';

export class CacheDashboard {
  constructor({
    cliente,
    validar,
    vigenciaMs = 15000,
    intervaloMinimoForzadoMs = 5000,
    umbralDesactualizadoMs = 120000,
    reloj = Date.now
  }) {
    this.cliente = cliente;
    this.validar = validar;
    this.vigenciaMs = vigenciaMs;
    this.intervaloMinimoForzadoMs = intervaloMinimoForzadoMs;
    this.umbralDesactualizadoMs = umbralDesactualizadoMs;
    this.reloj = reloj;
    this.valor = null;
    this.ultimoError = null;
    this.ultimoIntentoMs = 0;
    this.ultimaExitosa = null;
    this.enCurso = null;
  }

  // forzar: el usuario pidio actualizar. sinLimite: verificacion explicita
  // (tiene su propio limite de frecuencia en la API).
  async obtener({ forzar = false, sinLimite = false } = {}) {
    if (this.enCurso) return this.enCurso;
    const desdeIntento = this.reloj() - this.ultimoIntentoMs;
    if (this.valor) {
      // Datos recientes (o un fallo reciente): no se repite la consulta.
      if (!forzar && desdeIntento < this.vigenciaMs) return this._respuesta('cache');
      if (forzar && !sinLimite && desdeIntento < this.intervaloMinimoForzadoMs) return this._respuesta('cache');
    } else if (this.ultimoError && !sinLimite && desdeIntento < this.intervaloMinimoForzadoMs) {
      throw new ErrorMCP(this.ultimoError.codigo, 'Fallo reciente');
    }
    this.enCurso = this._refrescar().finally(() => { this.enCurso = null; });
    return this.enCurso;
  }

  async _refrescar() {
    this.ultimoIntentoMs = this.reloj();
    try {
      const { datos, duracionMs } = await this.cliente.invocar(HERRAMIENTA_DASHBOARD);
      const validos = this.validar(datos);
      const ahora = this.reloj();
      this.valor = { datos: validos, obtenidoMs: ahora, obtenidoEn: new Date(ahora).toISOString(), duracionMs };
      this.ultimoError = null;
      this.ultimaExitosa = this.valor.obtenidoEn;
      return this._respuesta('mcp');
    } catch (e) {
      const err = e instanceof ErrorMCP ? e : new ErrorMCP('mcp_no_disponible', e?.message);
      this.ultimoError = { codigo: err.codigo, mensaje: err.message, en: new Date(this.reloj()).toISOString() };
      if (this.valor) return this._respuesta('cache');
      throw err;
    }
  }

  estaActualizado() {
    if (!this.valor || this.ultimoError) return false;
    return this.reloj() - this.valor.obtenidoMs < this.umbralDesactualizadoMs;
  }

  _respuesta(origen) {
    const v = this.valor;
    return {
      datos: v.datos,
      meta: {
        origen,
        herramienta: HERRAMIENTA_DASHBOARD,
        obtenido_en: v.obtenidoEn,
        generado_en: v.datos.generado_en,
        antiguedad_segundos: Math.max(0, Math.round((this.reloj() - v.obtenidoMs) / 1000)),
        actualizado: this.estaActualizado(),
        duracion_mcp_ms: v.duracionMs
      },
      error: this.ultimoError ? { codigo: this.ultimoError.codigo, mensaje: this.ultimoError.mensaje } : null
    };
  }
}
