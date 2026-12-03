// =====================================================================
// Pruebas del calendario de dias habiles.
// Ejecutar con:  node comun/probar-dias-habiles.js
// Tiene que imprimir 0 fallas antes de tocar el servidor MCP.
// =====================================================================

import { festivosDeColombia, esHabil, sumarDiasHabiles, diasHabilesEntre, fechaLimite } from './dias-habiles.js';

let fallas = 0;

function comparar(descripcion, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallas += 1;
  console.log(`${ok ? 'OK  ' : 'FALLA'} ${descripcion}  ->  obtenido: ${JSON.stringify(obtenido)}  esperado: ${JSON.stringify(esperado)}`);
}

// --- festivos ---------------------------------------------------------
const f2026 = festivosDeColombia(2026);
comparar('2026 tiene 18 festivos', f2026.size, 18);
comparar('Reyes 2026 se corre al 12 de enero', f2026.has('2026-01-12'), true);
comparar('El 6 de enero de 2026 no es festivo', f2026.has('2026-01-06'), false);
comparar('Viernes santo 2026 es el 3 de abril', f2026.has('2026-04-03'), true);
comparar('Independencia de Cartagena 2026 cae el 16 de noviembre', f2026.has('2026-11-16'), true);

const f2027 = festivosDeColombia(2027);
comparar('2027 tiene 18 festivos', f2027.size, 18);
comparar('San Pedro 2027 se corre al 5 de julio', f2027.has('2027-07-05'), true);

// --- dias habiles -----------------------------------------------------
comparar('El sabado no es habil', esHabil('2026-12-05'), false);
comparar('El 8 de diciembre no es habil', esHabil('2026-12-08'), false);
comparar('El 2 de diciembre si es habil', esHabil('2026-12-02'), true);

// --- suma de dias habiles --------------------------------------------
comparar('Viernes 6 nov + 15 habiles', sumarDiasHabiles('2026-11-06', 15), '2026-11-30');
comparar('Viernes 4 dic + 10 habiles', sumarDiasHabiles('2026-12-04', 10), '2026-12-21');
comparar('18 dic + 15 habiles cruzando fin de ano', sumarDiasHabiles('2026-12-18', 15), '2027-01-13');
comparar('Sabado 5 dic + 1 habil', sumarDiasHabiles('2026-12-05', 1), '2026-12-07');

// --- diferencia -------------------------------------------------------
comparar('Habiles entre 30 nov y 7 dic', diasHabilesEntre('2026-11-30', '2026-12-07'), 5);
comparar('Fecha ya vencida da negativo', diasHabilesEntre('2026-12-02', '2026-11-25'), -5);

// --- plazos por tipo --------------------------------------------------
comparar('Peticion son 15 habiles', fechaLimite('2026-11-03', 'peticion'), { dias_plazo: 15, fecha_limite: '2026-11-25' });
comparar('Solicitud de informacion son 10 habiles', fechaLimite('2026-11-04', 'solicitud de informacion'), { dias_plazo: 10, fecha_limite: '2026-11-19' });
comparar('Consulta son 30 habiles', fechaLimite('2026-11-06', 'consulta'), { dias_plazo: 30, fecha_limite: '2026-12-22' });

console.log(`\n${fallas === 0 ? 'Todo en orden' : 'Hay errores'}: ${fallas} fallas`);
process.exit(fallas === 0 ? 0 : 1);
