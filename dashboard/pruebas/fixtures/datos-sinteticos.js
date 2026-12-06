// Datos SINTETICOS con la forma exacta de la salida de
// obtener_dashboard_pqrs. Solo para pruebas: no son datos reales ni se
// usan en la interfaz.
export function datosSinteticos() {
  return {
    version_esquema: '1.0',
    generado_en: '2026-12-06T03:16:00.123Z',
    zona_horaria: 'America/Bogota',
    resumen: {
      total_pqrs: 20, respondidas: 8, abiertas: 12, vencidas: 3, por_vencer_3_dias: 2,
      porcentaje_a_tiempo: 62.5, promedio_dias_habiles: 11.4, anonimas: 2, escaladas: 4
    },
    cumplimiento: { respondidas: 8, a_tiempo: 5, fuera_de_plazo: 3, porcentaje_a_tiempo: 62.5, porcentaje_fuera_de_plazo: 37.5 },
    por_tipo: [
      { tipo: 'peticion', total: 12, respondidas: 5, vencidas: 2, promedio_dias_habiles: 10.2, porcentaje_del_total: 60 },
      { tipo: 'queja', total: 8, respondidas: 3, vencidas: 1, promedio_dias_habiles: null, porcentaje_del_total: 40 }
    ],
    por_dependencia: [
      { dependencia: 'Obras', total: 11, respondidas: 4, abiertas: 7, abiertas_no_vencidas: 5, vencidas: 2, por_vencer: 1, porcentaje_a_tiempo: 0, promedio_dias_habiles: 15 },
      { dependencia: 'Salud', total: 9, respondidas: 4, abiertas: 5, abiertas_no_vencidas: 4, vencidas: 1, por_vencer: 1, porcentaje_a_tiempo: 100, promedio_dias_habiles: 8.5 }
    ],
    vencidas: [
      { radicado: 'PQRS-2026-0101', dependencia: 'Obras', tipo: 'peticion', fecha_limite: '2026-11-20', dias_habiles_de_mora: 4 },
      { radicado: 'PQRS-2026-0099', dependencia: 'Salud', tipo: 'peticion', fecha_limite: '2026-11-30', dias_habiles_de_mora: 0 },
      { radicado: 'PQRS-2026-0102', dependencia: 'Obras', tipo: 'queja', fecha_limite: '2026-11-30', dias_habiles_de_mora: 0 }
    ],
    coherencia: { ok: true, advertencias: [] }
  };
}
