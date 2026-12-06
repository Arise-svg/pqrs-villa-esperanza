// Caso 3 PQRS: prueba de escritura MCP con datos sinteticos y ROLLBACK.
// Ejecutar solo en el prototipo academico. Las secuencias NO se revierten.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { crearServidor, pool } from './servidor.js';

const marca = `PRUEBA-MCP-${randomUUID()}`;
const funcionario = 'Funcionario ficticio MCP';
const cuerpo = 'Texto sintetico de prueba academica, sin datos personales.';
const conteosSQL = `SELECT
 (SELECT count(*) FROM public.pqrs) AS pqrs,
 (SELECT count(*) FROM public.respuestas) AS respuestas,
 (SELECT count(*) FROM public.eventos) AS eventos,
 (SELECT count(*) FROM public.alertas) AS alertas,
 (SELECT count(*) FROM public.bitacora_agente) AS bitacora`;
let db, cliente, servidor, abierta = false, baseline, verificado = false;
let pasadas = 0, fallas = 0, n = 0, identificada, anonima, simularFallo = false;
const creados = new Set();
async function prueba(nombre, fn) {
  try { await fn(); pasadas++; console.log('OK   ' + nombre); }
  catch(e) { fallas++; console.error('FALLA ' + nombre + ' (' + (e.code || e.name) + ')'); throw e; }
}
function texto(r) { return r.content?.[0]?.text ?? ''; }
async function llamar(name, args, esperaError = false) {
  const r = await cliente.callTool({name, arguments:args});
  assert.equal(r.isError === true, esperaError);
  assert.ok(texto(r));
  return texto(r);
}
async function fila(radicado) {
  assert.ok(creados.has(radicado));
  const r = await db.query(`SELECT radicado, dependencia, tipo, estado, anonima, escalada,
    clasificado_por, dias_plazo, fecha_limite::text, fecha_respuesta::text, responsable,
    ciudadano IS NULL AND documento IS NULL AND correo_ciudadano IS NULL AND telefono IS NULL AS protegido
    FROM public.pqrs WHERE radicado=$1 AND asunto LIKE $2`, [radicado, marca+'%']);
  assert.equal(r.rowCount, 1); return r.rows[0];
}
async function eventos(radicado, evento) {
  assert.ok(creados.has(radicado));
  return Number((await db.query('SELECT count(*) AS n FROM public.eventos WHERE radicado=$1 AND evento=$2',[radicado,evento])).rows[0].n);
}
async function radicar(args) {
  const t = await llamar('radicar_pqrs', {asunto:marca+' '+args.tipo, texto:cuerpo, canal:'ventanilla', ...args});
  const radicado = t.match(/PQRS-\d{4}-\d{4}/)?.[0];
  assert.ok(radicado); assert.ok(!creados.has(radicado));
  // Verificar la pertenencia a esta prueba antes de habilitar otros cambios.
  const r = await db.query('SELECT 1 FROM public.pqrs WHERE radicado=$1 AND asunto LIKE $2',[radicado,marca+'%']);
  assert.equal(r.rowCount,1); creados.add(radicado); return radicado;
}
try {
  db = await pool.connect();
  assert.equal(db.connection.stream.encrypted,true);
  assert.equal(db.connection.stream.authorized,true);
  console.log('TLS cifrado y certificado verificado');
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); abierta=true;
  await db.query("SET LOCAL TIME ZONE 'UTC'");
  await db.query('SET LOCAL search_path TO public, pg_catalog');
  await db.query("SET LOCAL lock_timeout = '5s'");
  baseline=(await db.query(conteosSQL)).rows[0];
  console.log('Conteos iniciales:'); console.table([baseline]);
  // Todas las herramientas usan la MISMA conexion. Ningun COMMIT real.
  // Cada operacion tiene un savepoint para simular su limite transaccional.
  servidor=crearServidor({db, transaccion:async fn=>{
    const sp='mcp_prueba_'+(++n);
    await db.query('SAVEPOINT '+sp);
    try {
      const r=await fn({query:async(sql,params)=>{
        if(simularFallo && /insert\s+into\s+public\.eventos/i.test(sql)) {
          const e=new Error('Fallo simulado de evento'); e.code='TEST_EVENTO'; throw e;
        }
        return db.query(sql,params);
      }});
      await db.query('RELEASE SAVEPOINT '+sp); return r;
    } catch(e) {
      await db.query('ROLLBACK TO SAVEPOINT '+sp);
      await db.query('RELEASE SAVEPOINT '+sp); throw e;
    }
  }});
  cliente=new Client({name:'prueba-escritura-pqrs',version:'1.0.0'});
  const [c,s]=InMemoryTransport.createLinkedPair();
  await Promise.all([cliente.connect(c),servidor.connect(s)]);
  await prueba('Radicacion manual identificada: plazo 10 dias y evento',async()=>{
    identificada=await radicar({tipo:'solicitud de informacion',dependencia:'Hacienda',anonima:false,ciudadano:'Persona ficticia MCP'});
    const f=await fila(identificada);
    assert.equal(f.dias_plazo,10); assert.equal(f.estado,'radicada'); assert.equal(f.clasificado_por,'funcionario');
    assert.equal(f.anonima,false); assert.equal(await eventos(identificada,'radicada'),1);
  });
  await prueba('Radicacion anonima: cuatro campos nulos, escalada y plazo',async()=>{
    anonima=await radicar({tipo:'denuncia',dependencia:'Gobierno',anonima:true,ciudadano:'Persona ficticia MCP',correo_ciudadano:'prueba@example.invalid'});
    const f=await fila(anonima);
    assert.equal(f.anonima,true); assert.equal(f.protegido,true); assert.equal(f.escalada,true); assert.equal(f.dias_plazo,15);
    assert.equal(await eventos(anonima,'radicada'),1);
  });
  await prueba('Reasignacion y evento sin alterar fecha limite',async()=>{
    const antes=await fila(identificada);
    await llamar('asignar_dependencia',{radicado:identificada,dependencia:'Movilidad',funcionario});
    const f=await fila(identificada);
    assert.equal(f.dependencia,'Movilidad'); assert.equal(f.fecha_limite,antes.fecha_limite);
    assert.equal(await eventos(identificada,'reasignada'),1);
  });
  await prueba('Reasignacion repetida no crea otro evento',async()=>{
    await llamar('asignar_dependencia',{radicado:identificada,dependencia:'Movilidad',funcionario});
    assert.equal(await eventos(identificada,'reasignada'),1);
  });
  await prueba('Fallo simulado del evento revierte la reasignacion',async()=>{
    simularFallo=true;
    try { await llamar('asignar_dependencia',{radicado:identificada,dependencia:'Obras',funcionario},true); }
    finally { simularFallo=false; }
    assert.equal((await fila(identificada)).dependencia,'Movilidad');
    assert.equal(await eventos(identificada,'reasignada'),1);
  });
  await prueba('Respuesta de fondo cierra la PQRS y registra evento',async()=>{
    await llamar('registrar_respuesta',{radicado:identificada,funcionario,texto:cuerpo});
    const f=await fila(identificada);
    assert.equal(f.estado,'respondida'); assert.equal(f.responsable,funcionario);
    assert.equal(f.fecha_respuesta,(await db.query("SELECT (now() AT TIME ZONE 'America/Bogota')::date::text AS fecha")).rows[0].fecha);
    assert.equal(await eventos(identificada,'respondida'),1);
  });
  await prueba('MCP rechaza segunda respuesta',async()=>{
    await llamar('registrar_respuesta',{radicado:identificada,funcionario,texto:cuerpo},true);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.respuestas WHERE radicado=$1',[identificada])).rows[0].n,1);
  });
  await prueba('MCP rechaza reasignar una PQRS cerrada',async()=>{
    await llamar('asignar_dependencia',{radicado:identificada,dependencia:'Obras',funcionario},true);
    assert.equal((await fila(identificada)).dependencia,'Movilidad');
  });
  await prueba('PostgreSQL rechaza duplicado con 23505 y restriccion esperada',async()=>{
    await db.query('SAVEPOINT duplicado');
    let e;
    try { await db.query(`INSERT INTO public.respuestas (radicado,fecha,funcionario,texto)
      VALUES ($1,(now() AT TIME ZONE 'America/Bogota')::date,$2,$3)`,[identificada,funcionario,cuerpo]); }
    catch(err) { e=err; }
    finally { await db.query('ROLLBACK TO SAVEPOINT duplicado'); await db.query('RELEASE SAVEPOINT duplicado'); }
    assert.equal(e?.code,'23505'); assert.equal(e?.constraint,'respuestas_radicado_unique');
    assert.equal(await eventos(identificada,'respondida'),1);
  });
  await prueba('Conteos temporales: dos PQRS, una respuesta y cuatro eventos adicionales',async()=>{
    const a=(await db.query(conteosSQL)).rows[0];
    const delta={pqrs:2,respuestas:1,eventos:4,alertas:0,bitacora:0};
    for(const k of Object.keys(delta)) assert.equal(Number(a[k])-Number(baseline[k]),delta[k]);
    console.table([a]);
  });
} catch(e) {
  if(!fallas) { fallas++; console.error('FALLA general ('+(e.code||e.name)+')'); }
} finally {
  // Revertir antes de cerrar el transporte y verificar fuera de la transaccion.
  if(db && abierta) {
    try {
      await db.query('ROLLBACK'); abierta=false;
      console.log('ROLLBACK completado');
      const restantes=(await db.query('SELECT count(*)::int AS n FROM public.pqrs WHERE asunto LIKE $1',[marca+'%'])).rows[0].n;
      const final=(await db.query(conteosSQL)).rows[0];
      console.log('Conteos finales:'); console.table([final]);
      assert.equal(restantes,0);
      assert.deepEqual(final,baseline);
      verificado=true; pasadas++;
      console.log('OK   Sin PQRS sinteticas persistidas y conteos originales intactos');
    } catch(e) { fallas++; console.error('FALLA verificacion posterior a ROLLBACK ('+(e.code||e.name)+')'); }
  }
  if(cliente) await cliente.close().catch(()=>{});
  if(servidor) await servidor.close().catch(()=>{});
  if(db) db.release(abierta?new Error('Rollback no confirmado'):undefined);
  await pool.end();
  console.log(`${pasadas} pruebas pasadas, ${fallas} fallas`);
  console.log('Las secuencias pueden haber avanzado; no se reinician.');
  process.exitCode=fallas||!verificado?1:0;
}
