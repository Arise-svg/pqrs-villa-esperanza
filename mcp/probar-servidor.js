// Paso 31/33: pruebas MCP NO destructivas. No ejecuta escrituras validas.
// Las pruebas de escritura integrada se realizaran aparte, en una base aislada.
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { crearServidor, pool } from './servidor.js';

let db, cliente, servidor, txAbierta = false;
let pasadas = 0, fallas = 0, intentosEscritura = 0, consultas = 0;
const herramientas = ['consultar_pqrs','listar_por_vencer','listar_vencidas','estadisticas_pqrs',
  'asignar_dependencia','registrar_respuesta','radicar_pqrs'];
async function prueba(nombre, fn) {
  try { await fn(); pasadas++; console.log('OK   ' + nombre); }
  catch { fallas++; console.log('FALLA ' + nombre); }
}
async function invocar(name, args) {
  return cliente.callTool({name, arguments: args});
}
function salida(r) { return r.content?.[0]?.text ?? ''; }
function valida(r) { assert.notEqual(r.isError, true); assert.ok(salida(r)); return salida(r); }
async function invalida(name, args) {
  const antes = consultas, escrituras = intentosEscritura;
  const r = await invocar(name, args);
  assert.equal(r.isError, true);
  assert.equal(consultas, antes);
  assert.equal(intentosEscritura, escrituras);
}
try {
  db = await pool.connect();
  const tls = db.connection.stream;
  assert.equal(tls.encrypted, true); assert.equal(tls.authorized, true);
  console.log('TLS cifrado y certificado verificado');
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); txAbierta = true;
  assert.equal((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
  const baseline = await db.query(`SELECT
    (SELECT count(*) FROM public.pqrs) AS pqrs,
    (SELECT count(*) FROM public.respuestas) AS respuestas,
    (SELECT count(*) FROM public.eventos) AS eventos,
    (SELECT count(*) FROM public.alertas) AS alertas,
    (SELECT count(*) FROM public.bitacora_agente) AS bitacora`);
  console.table(baseline.rows);
  servidor = crearServidor({
    db: { query: (...args) => { consultas++; return db.query(...args); } },
    transaccion: async () => { intentosEscritura++; throw new Error('Escritura bloqueada en pruebas de lectura'); }
  });
  cliente = new Client({name:'pruebas-pqrs-lectura',version:'1.0.0'});
  const [c,s] = InMemoryTransport.createLinkedPair();
  await Promise.all([cliente.connect(c), servidor.connect(s)]);
  const {tools} = await cliente.listTools();
  await prueba('Siete herramientas exactas publicadas', () => {
    assert.deepEqual(tools.map(t=>t.name).sort(), [...herramientas].sort());
  });
  await prueba('Cuatro herramientas de lectura y tres de escritura', () => {
    assert.equal(tools.filter(t=>t.annotations?.readOnlyHint===true).length,4);
    assert.equal(tools.filter(t=>t.annotations?.readOnlyHint===false).length,3);
  });
  const normal = (await db.query("SELECT radicado, dependencia FROM public.pqrs WHERE NOT anonima ORDER BY radicado LIMIT 1")).rows[0];
  const anonima = (await db.query("SELECT radicado FROM public.pqrs WHERE anonima ORDER BY radicado LIMIT 1")).rows[0];
  await prueba('Consultar PQRS existente', async () => {
    assert.ok(normal);
    const t=valida(await invocar('consultar_pqrs',{radicado:normal.radicado}));
    assert.ok(t.includes(normal.radicado)); assert.ok(t.includes(normal.dependencia)); assert.ok(t.includes('Fecha limite:'));
    assert.doesNotMatch(t,/^Ciudadano:|^Correo:/m);
  });
  await prueba('Consultar anonima sin campos identificativos', async () => {
    assert.ok(anonima);
    const t=valida(await invocar('consultar_pqrs',{radicado:anonima.radicado}));
    assert.match(t,/anonima/i); assert.doesNotMatch(t,/^Ciudadano:|^Correo:/m);
    const r=await db.query('SELECT ciudadano IS NULL AND documento IS NULL AND correo_ciudadano IS NULL AND telefono IS NULL AS protegido FROM public.pqrs WHERE radicado=$1',[anonima.radicado]);
    assert.equal(r.rows[0].protegido,true);
  });
  await prueba('Radicado inexistente', async () => {
    assert.match(valida(await invocar('consultar_pqrs',{radicado:'PQRS-9999-9999'})),/No existe/);
  });
  async function lista(dias, dependencia) {
    const e=await db.query(`SELECT radicado FROM public.v_pqrs_publica WHERE estado <> 'respondida' AND NOT vencida AND dias_habiles_restantes BETWEEN 0 AND $1 AND ($2::text IS NULL OR dependencia=$2)`,[dias,dependencia??null]);
    const t=valida(await invocar('listar_por_vencer',dependencia?{dias,dependencia}:{dias}));
    assert.deepEqual([...new Set(t.match(/PQRS-\d{4}-\d{4}/g)??[])].sort(), e.rows.map(f=>f.radicado).sort());
  }
  await prueba('Proximas a vencer: coincide con PostgreSQL',()=>lista(3));
  await prueba('Filtro por Salud: coincide con PostgreSQL',()=>lista(5,'Salud'));
  await prueba('Vencidas: coincide con PostgreSQL',async()=>{
    const e=await db.query('SELECT radicado FROM public.v_pqrs_publica WHERE vencida');
    const t=valida(await invocar('listar_vencidas',{}));
    assert.deepEqual([...new Set(t.match(/PQRS-\d{4}-\d{4}/g)??[])].sort(),e.rows.map(f=>f.radicado).sort());
  });
  await prueba('Estadisticas anuales: total correcto',async()=>{
    const e=await db.query("SELECT public.estadisticas_pqrs('2026-01-01','2026-12-31') AS datos");
    const t=valida(await invocar('estadisticas_pqrs',{desde:'2026-01-01',hasta:'2026-12-31'}));
    assert.match(t,new RegExp(`^Total radicadas: ${e.rows[0].datos.total}$`,'m'));
  });
  await prueba('Periodo sin datos',async()=>assert.match(valida(await invocar('estadisticas_pqrs',{desde:'2020-01-01',hasta:'2020-01-31'})),/No se radico/));
  await prueba('Periodo invertido rechazado',()=>invalida('estadisticas_pqrs',{desde:'2026-12-31',hasta:'2026-01-01'}));
  await prueba('Fecha inexistente rechazada',()=>invalida('estadisticas_pqrs',{desde:'2026-02-31',hasta:'2026-12-31'}));
  await prueba('Radicado mal formado rechazado',()=>invalida('consultar_pqrs',{radicado:'ABC-123'}));
  await prueba('Dias negativos rechazados',()=>invalida('listar_por_vencer',{dias:-1}));
  await prueba('Dependencia invalida rechazada',()=>invalida('asignar_dependencia',{radicado:normal.radicado,dependencia:'Bomberos',funcionario:'Funcionario Prueba'}));
  await prueba('Respuesta corta rechazada',()=>invalida('registrar_respuesta',{radicado:normal.radicado,funcionario:'Funcionario Prueba',texto:'ok'}));
  await prueba('Tipo invalido rechazado',()=>invalida('radicar_pqrs',{tipo:'suplica',dependencia:'Obras',asunto:'Prueba invalida',texto:'Texto sintetico para prueba de validacion.'}));
  await prueba('Solicitud identificada sin nombre rechazada',()=>invalida('radicar_pqrs',{tipo:'peticion',dependencia:'Obras',asunto:'Prueba sin nombre',texto:'Texto sintetico para prueba de validacion.',anonima:false}));
  await prueba('Ninguna operacion de escritura fue iniciada',()=>assert.equal(intentosEscritura,0));
  const despues=await db.query(`SELECT
    (SELECT count(*) FROM public.pqrs) AS pqrs,
    (SELECT count(*) FROM public.respuestas) AS respuestas,
    (SELECT count(*) FROM public.eventos) AS eventos,
    (SELECT count(*) FROM public.alertas) AS alertas,
    (SELECT count(*) FROM public.bitacora_agente) AS bitacora`);
  await prueba('Conteos intactos dentro de la transaccion de solo lectura',()=>assert.deepEqual(despues.rows,baseline.rows));
  await db.query('ROLLBACK'); txAbierta=false;
  console.log('ROLLBACK completado. No se ejecutaron escrituras validas.');
} catch(e) { fallas++; console.error('Error de prueba:',e.code||e.name); }
finally {
  if(cliente) await cliente.close().catch(()=>{});
  if(servidor) await servidor.close().catch(()=>{});
  if(db) { if(txAbierta) await db.query('ROLLBACK').catch(()=>{}); db.release(); }
  await pool.end();
  console.log(`${pasadas} pruebas pasadas, ${fallas} fallas`);
  process.exitCode=fallas?1:0;
}
