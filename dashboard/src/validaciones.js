// =====================================================================
// Dashboard PQRS Villa Esperanza - validacion de la respuesta MCP.
//
// Segunda validacion, en el backend web, del structuredContent de
// obtener_dashboard_pqrs (la primera la hacen el servidor MCP y el SDK).
// Los campos que no estan en el esquema se descartan: al navegador solo
// llegan los campos autorizados.
// =====================================================================

import { z } from 'zod';
import { ErrorMCP } from './cliente-mcp.js';

const conteo = z.number().int().nonnegative();
const porcentaje = z.number().min(0).max(100).nullable();
const promedio = z.number().nonnegative().max(10000).nullable();
const etiqueta = z.string().min(1).max(80);

export const esquemaDashboard = z.object({
  version_esquema: z.literal('1.0'),
  generado_en: z.iso.datetime({ offset: true }),
  zona_horaria: z.literal('America/Bogota'),
  resumen: z.object({
    total_pqrs: conteo,
    respondidas: conteo,
    abiertas: conteo,
    vencidas: conteo,
    por_vencer_3_dias: conteo,
    porcentaje_a_tiempo: porcentaje,
    promedio_dias_habiles: promedio,
    anonimas: conteo,
    escaladas: conteo
  }),
  cumplimiento: z.object({
    respondidas: conteo,
    a_tiempo: conteo,
    fuera_de_plazo: conteo,
    porcentaje_a_tiempo: porcentaje,
    porcentaje_fuera_de_plazo: porcentaje
  }),
  por_tipo: z.array(z.object({
    tipo: etiqueta,
    total: conteo,
    respondidas: conteo,
    vencidas: conteo,
    promedio_dias_habiles: promedio,
    porcentaje_del_total: porcentaje
  })).max(100),
  por_dependencia: z.array(z.object({
    dependencia: etiqueta,
    total: conteo,
    respondidas: conteo.nullable(),
    abiertas: conteo,
    abiertas_no_vencidas: conteo.nullable(),
    vencidas: conteo,
    por_vencer: conteo,
    porcentaje_a_tiempo: porcentaje,
    promedio_dias_habiles: promedio
  })).max(100),
  vencidas: z.array(z.object({
    radicado: z.string().regex(/^PQRS-\d{4}-\d{4}$/),
    dependencia: etiqueta,
    tipo: etiqueta,
    fecha_limite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    dias_habiles_de_mora: conteo.nullable()
  })).max(5000),
  coherencia: z.object({
    ok: z.boolean(),
    advertencias: z.array(z.string().max(200)).max(50)
  })
});

export function validarDashboard(datos) {
  const r = esquemaDashboard.safeParse(datos);
  if (!r.success) throw new ErrorMCP('respuesta_no_valida', r.error.issues.slice(0, 3).map(i => i.path.join('.')).join(', '));
  return r.data;
}

// Secciones que exponen los endpoints individuales.
export const SECCIONES = Object.freeze({
  resumen: 'resumen',
  cumplimiento: 'cumplimiento',
  tipos: 'por_tipo',
  dependencias: 'por_dependencia',
  vencidas: 'vencidas'
});
