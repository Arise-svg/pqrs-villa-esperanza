import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, pbkdf2Sync, createHmac, createHash } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';

const raiz = path.resolve('..'); // ejecutar desde mcp
const archivo = path.join(raiz, '.env');
const rol = 'dashboard_lector';
let admin, lector, activado = false, guardado = false;
let fase = 'Preparacion';

function exigir(ok, mensaje) {
  if (!ok) throw new Error(mensaje);
}
function scram(password) {
  const sal = randomBytes(16);
  const salted = pbkdf2Sync(password, sal, 4096, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest();
  const serverKey = createHmac('sha256', salted).update('Server Key').digest();
  return `SCRAM-SHA-256$4096:${sal.toString('base64')}$${storedKey.toString('base64')}:${serverKey.toString('base64')}`;
}
function comprobarTLS(client) {
  const stream = client.connection.stream;
  exigir(stream.encrypted === true && stream.authorized === true, 'TLS_NO_VERIFICADO');
}
try {
  exigir(process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0', 'TLS_DESACTIVADO');
  exigir(path.basename(process.cwd()) === 'mcp' && fs.existsSync('servidor.js'), 'DIRECTORIO_INCORRECTO');
  const original = fs.readFileSync(archivo, 'utf8');
  const env = dotenv.parse(original);
  exigir(!Object.hasOwn(env, 'DASHBOARD_DATABASE_URL'), 'VARIABLE_YA_EXISTE');
  exigir(env.DATABASE_URL, 'FALTA_DATABASE_URL');
  const url = new URL(env.DATABASE_URL);
  const usuario = decodeURIComponent(url.username);
  exigir(/^postgres\.[a-z0-9]{10,40}$/.test(usuario), 'USUARIO_POOLER_NO_ESPERADO');
  exigir(/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) && (url.port || '5432') === '5432', 'HOST_POOLER_NO_ESPERADO');
  exigir(decodeURIComponent(url.pathname.slice(1)) === 'postgres', 'BASE_NO_ESPERADA');
  const cfg = {
    host: url.hostname, port: 5432, database: 'postgres',
    ssl: { rejectUnauthorized: true, ca: fs.readFileSync(path.join(raiz, 'automatizacion', 'pki', 'prod-ca-2021.crt'), 'utf8') },
    connectionTimeoutMillis: 12000, query_timeout: 15000
  };
  fase = 'Conexion administrativa TLS';
  admin = new pg.Client({ ...cfg, user: usuario, password: decodeURIComponent(url.password) });
  await admin.connect(); comprobarTLS(admin);
  const antes = (await admin.query(`SELECT current_user AS usuario_actual, rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication, rolinherit, rolconnlimit,
    has_function_privilege(oid, 'public.fn_dashboard_pqrs()'::regprocedure, 'EXECUTE') AS ejecuta,
    has_table_privilege(oid, 'public.pqrs'::regclass, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN') AS acceso_pqrs
    FROM pg_roles WHERE rolname = 'dashboard_lector'`)).rows[0];
  exigir(antes?.usuario_actual === 'postgres' && antes.rolcanlogin === false && !antes.rolsuper && !antes.rolbypassrls && !antes.rolcreatedb && !antes.rolcreaterole && !antes.rolreplication && !antes.rolinherit && antes.rolconnlimit === 3 && antes.ejecuta && !antes.acceso_pqrs, 'ROL_NO_COINCIDE');
  const password = randomBytes(32).toString('base64url');
  const verifier = scram(password);
  const user = rol + usuario.slice(usuario.indexOf('.'));
  fase = 'Activacion del rol independiente';
  // El verificador se genera localmente; no se envia la contrasena en claro en ALTER ROLE.
  await admin.query(`ALTER ROLE dashboard_lector LOGIN PASSWORD '${verifier}'`);
  activado = true;
  fase = 'Conexion autenticada dashboard_lector';
  lector = new pg.Client({ ...cfg, user, password });
  await lector.connect(); comprobarTLS(lector);
  const identidad = (await lector.query(`SELECT current_user AS usuario_efectivo, session_user AS usuario_sesion,
    current_setting('default_transaction_read_only') AS solo_lectura_por_defecto,
    has_table_privilege(current_user,'public.pqrs','SELECT') AS puede_leer_pqrs,
    has_table_privilege(current_user,'public.pqrs','INSERT, UPDATE, DELETE, TRUNCATE') AS puede_modificar_pqrs,
    has_any_column_privilege(current_user,'public.pqrs','SELECT, INSERT, UPDATE') AS permisos_columnas,
    has_function_privilege(current_user,'public.fn_dashboard_pqrs()','EXECUTE') AS ejecuta_dashboard`)).rows[0];
  exigir(identidad.usuario_efectivo === rol && identidad.usuario_sesion === rol && identidad.solo_lectura_por_defecto === 'on' && !identidad.puede_leer_pqrs && !identidad.puede_modificar_pqrs && !identidad.permisos_columnas && identidad.ejecuta_dashboard, 'PERMISOS_NO_ESPERADOS');
  fase = 'Prueba de lectura y contrato JSON';
  await lector.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const estado = (await lector.query('SHOW transaction_read_only')).rows[0].transaction_read_only;
  const datos = (await lector.query('SELECT public.fn_dashboard_pqrs() AS datos')).rows[0].datos;
  await lector.query('ROLLBACK');
  exigir(estado === 'on' && datos?.version_esquema === '1.0' && datos.tablero && datos.cumplimiento && Array.isArray(datos.por_tipo) && Array.isArray(datos.por_dependencia) && Array.isArray(datos.vencidas), 'CONTRATO_JSON_NO_VALIDO');
  exigir(datos.tablero.total_pqrs === datos.tablero.abiertas + datos.cumplimiento.respondidas && datos.tablero.vencidas === datos.vencidas.length, 'CONTEOS_NO_COHERENTES');
  fase = 'Prueba negativa de acceso directo';
  let denegado = false;
  try { await lector.query('SELECT 1 FROM public.pqrs LIMIT 0'); }
  catch (e) { if (e.code !== '42501') throw e; denegado = true; }
  exigir(denegado, 'LECTURA_DIRECTA_NO_BLOQUEADA');
  fase = 'Guardar credencial privada';
  exigir(fs.readFileSync(archivo, 'utf8') === original, 'ENV_CAMBIO_DURANTE_PRUEBA');
  const nueva = new URL(url.origin === 'null' ? `${url.protocol}//${url.host}/postgres` : `${url.origin}/postgres`);
  nueva.username = user; nueva.password = password;
  fs.appendFileSync(archivo, `${original.endsWith('\n') ? '' : '\r\n'}\r\nDASHBOARD_DATABASE_URL=${nueva.href}\r\n`, 'utf8');
  guardado = true;
  console.log(JSON.stringify({ ...identidad, TLS_cifrado: true, TLS_certificado_verificado: true, transaccion_solo_lectura: estado, lectura_directa_denegada: denegado, resumen: datos.tablero, cumplimiento: datos.cumplimiento, tipos: datos.por_tipo.length, dependencias: datos.por_dependencia.length, filas_vencidas: datos.vencidas.length, credencial_guardada: true }, null, 2));
} catch (e) {
  // No imprimir e.message, stack ni objetos que puedan contener credenciales.
  console.error('Fase fallida:', fase);
  const codigo = typeof e.code === 'string' && /^[A-Z0-9_]{2,50}$/.test(e.code) ? e.code : 'ERROR_VALIDACION_O_LOCAL';
  console.error('Codigo:', codigo);
  if (lector) { await lector.end().catch(() => {}); lector = undefined; }
  if (activado && !guardado && admin) {
    try { await admin.query('ALTER ROLE dashboard_lector NOLOGIN PASSWORD NULL'); console.error('Rol nuevamente deshabilitado; credencial no guardada.'); }
    catch { console.error('No se pudo confirmar la desactivacion. Revisar rol en SQL Editor antes de repetir.'); }
  } else if (!guardado) {
    console.error('No se guardo una nueva credencial. Verificar estado del rol antes de repetir.');
  }
  process.exitCode = 1;
} finally {
  if (lector) await lector.end().catch(() => {});
  if (admin) await admin.end().catch(() => {});
}
