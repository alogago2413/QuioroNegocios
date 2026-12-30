import { Hono } from 'hono';
import { z } from 'zod';
import { anotarAcceso } from '../accesos.ts';
import { claveNueva, correo, nombrePersona, texto } from '../campos.ts';
import { config } from '../config.ts';
import { correoListo } from '../correo.ts';
import { avisar, correoClaveCambiada, correoOlvido } from '../correos-acceso.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, leerCuerpo } from '../errores.ts';
import { abrirSesion, alargarSesion, auditar, cerrarSesion, crearHash, exigirSesion, huella, iguales, ipDe, limitar, limpiarLimite, nuevoToken, usuarioDeSesion, verificarClave, type Entorno, type Usuario } from '../seguridad.ts';
import { crearEnlace, insertarUsuario } from '../usuarios.ts';

// Código de un solo uso que se muestra en la consola del servidor mientras no haya superadministrador.
let codigoInicial: string | null = null;
export async function prepararCodigoInicial(): Promise<string | null> {
  codigoInicial = await faltaSuperadmin() ? config.codigoInicial || nuevoToken(9) : null;
  return codigoInicial;
}
const faltaSuperadmin = async () => !await db.uno("SELECT 1 x FROM usuarios WHERE rol = 'superadmin' AND clave_hash IS NOT NULL");

export const acceso = new Hono<Entorno>();
const repetida = z.string().max(200);
const exigirIguales = (d: { clave: string; confirmar: string }) => { if (d.clave !== d.confirmar) throw new ErrorApi(422, 'Las contraseñas no coinciden.'); };
/** Quien usa su propio correo como contraseña la regala. */
const exigirAjena = (clave: string, correoCuenta: string) => {
  const usuario = correoCuenta.split('@')[0]!;
  if (usuario.length >= 4 && clave.toLowerCase().includes(usuario) && clave.length < usuario.length + 8) throw new ErrorApi(422, 'La contraseña no puede ser su correo.');
};

acceso.get('/estado', async (c) => {
  const usuario = (await usuarioDeSesion(c))?.usuario ?? null;
  const empresa = usuario?.empresa_id ? await db.uno('SELECT nombre, cedula, telefono, correo, direccion, logo, cobra_iva, vende_sin_existencia, prefijo, como_pagar, pie FROM empresas WHERE id = ?', [usuario.empresa_id]) : null;
  return c.json({ usuario, empresa, falta_superadmin: !usuario && await faltaSuperadmin(), olvido: correoListo() });
});

acceso.post('/inicial', async (c) => {
  await limitar(`inicial:${ipDe(c)}`, 10, 900);
  const d = await leerCuerpo(c, z.object({ codigo: texto(100), nombre: nombrePersona, correo, clave: claveNueva, confirmar: repetida }));
  exigirIguales(d);
  exigirAjena(d.clave, d.correo);
  if (!codigoInicial || !iguales(d.codigo, codigoInicial)) throw new ErrorApi(403, 'El código no es válido. Use el que aparece en la consola del servidor.');
  const hash = await crearHash(d.clave);
  const id = await transaccion(async (t) => {
    if (await t.uno("SELECT 1 x FROM usuarios WHERE rol = 'superadmin'")) throw new ErrorApi(409, 'El sistema ya está configurado.');
    const nuevo = await insertarUsuario(t, null, { ...d, rol: 'superadmin' });
    await t.correr('UPDATE usuarios SET clave_hash = ? WHERE id = ?', [hash, nuevo]);
    await auditar(t, { correo: d.correo, empresa_id: null }, 'Configuró el sistema');
    return nuevo;
  });
  codigoInicial = null;
  await abrirSesion(c, id);
  return c.json({ ok: true }, 201);
});

acceso.post('/entrar', async (c) => {
  const d = await leerCuerpo(c, z.object({ correo, clave: z.string().min(1).max(200) }));
  const claveLimite = `entrar:${huella(d.correo).slice(0, 24)}`;
  await limitar(`entrar-ip:${ipDe(c)}`, 60, 900);
  await limitar(claveLimite, 10, 900);
  const u = await db.uno<Usuario & { clave_hash: string | null; empresa_estado: string | null }>('SELECT u.*, e.estado empresa_estado FROM usuarios u LEFT JOIN empresas e ON e.id = u.empresa_id WHERE u.correo = ?', [d.correo]);
  const correcta = await verificarClave(d.clave, u?.clave_hash);
  const resultado = !correcta || !u ? 'clave' : u.estado === 'bloqueado' ? 'bloqueado' : u.empresa_estado === 'suspendida' ? 'suspendida' : 'entro';
  await anotarAcceso(c, d.correo, u?.id ?? null, resultado);
  if (!u || resultado === 'clave') throw new ErrorApi(401, 'El correo o la contraseña no coinciden.');
  if (resultado === 'bloqueado') throw new ErrorApi(403, 'Su usuario está bloqueado. Hable con quien administra su empresa.');
  if (resultado === 'suspendida') throw new ErrorApi(403, 'El servicio de su empresa está suspendido. Contacte al administrador del sistema.');
  await limpiarLimite(claveLimite);
  await abrirSesion(c, u.id);
  return c.json({ ok: true });
});
acceso.post('/seguir', exigirSesion, async (c) => { await alargarSesion(c.get('sesion')); return c.json({ ok: true }); });
acceso.post('/salir', async (c) => { await cerrarSesion(c); return c.json({ ok: true }); });

acceso.post('/olvido', async (c) => {
  await limitar(`olvido:${ipDe(c)}`, 5, 3600);
  if (!correoListo()) throw new ErrorApi(403, 'Pida a quien administra su empresa un enlace para cambiar la contraseña.');
  const d = await leerCuerpo(c, z.object({ correo }));
  // Misma respuesta y mismo ritmo en todos los casos, para no revelar quién tiene cuenta.
  const espera = new Promise((ok) => setTimeout(ok, config.produccion ? 3000 : 0));
  try {
    const u = await db.uno<{ id: number; correo: string }>("SELECT id, correo FROM usuarios WHERE correo = ? AND estado = 'activo'", [d.correo]);
    if (u) {
      await limitar(`olvido-correo:${u.id}`, 5, 86_400);
      await avisar(correoOlvido(u.correo, await crearEnlace(u.id, 1)));
    }
  } catch (e) { console.error(JSON.stringify({ nivel: 'error', tarea: 'olvido de contraseña', error: (e as Error).name })); }
  await espera;
  return c.json({ mensaje: 'Si ese correo tiene una cuenta, le llegará un enlace para poner una contraseña nueva. Vence en 1 hora; si no lo ve, revise Spam.' }, 202);
});

acceso.post('/restablecer', async (c) => {
  await limitar(`restablecer:${ipDe(c)}`, 10, 900);
  const d = await leerCuerpo(c, z.object({ token: texto(100), clave: claveNueva, confirmar: repetida }));
  exigirIguales(d);
  const hash = await crearHash(d.clave);
  const dueno = await transaccion(async (t) => {
    const e = await t.uno<{ id: number; correo: string; empresa_id: number | null }>('SELECT u.id, u.correo, u.empresa_id FROM enlaces_clave e JOIN usuarios u ON u.id = e.user_id WHERE e.token_hash = ? AND e.vence > ?', [huella(d.token), Date.now()]);
    if (!e) throw new ErrorApi(403, 'El enlace ya se usó o venció. Pida uno nuevo.');
    exigirAjena(d.clave, e.correo);
    await t.correr('UPDATE usuarios SET clave_hash = ? WHERE id = ?', [hash, e.id]);
    for (const tabla of ['enlaces_clave', 'sesiones']) await t.correr(`DELETE FROM ${tabla} WHERE user_id = ?`, [e.id]);
    await auditar(t, e, 'Puso su contraseña con un enlace');
    return e;
  });
  await limpiarLimite(`entrar:${huella(dueno.correo).slice(0, 24)}`);
  await avisar(correoClaveCambiada(dueno.correo));
  return c.json({ mensaje: 'Contraseña guardada. Ya puede entrar.' });
});

acceso.put('/perfil', exigirSesion, async (c) => {
  const d = await leerCuerpo(c, z.object({ nombre: nombrePersona }));
  await db.correr('UPDATE usuarios SET nombre = ? WHERE id = ?', [d.nombre, c.get('usuario').id]);
  return c.json({ ok: true });
});
acceso.put('/clave', exigirSesion, async (c) => {
  const u = c.get('usuario');
  await limitar(`clave:${u.id}`, 10, 900);
  const d = await leerCuerpo(c, z.object({ actual: z.string().min(1).max(200), clave: claveNueva, confirmar: repetida }));
  exigirIguales(d);
  exigirAjena(d.clave, u.correo);
  const fila = await db.uno<{ clave_hash: string }>('SELECT clave_hash FROM usuarios WHERE id = ?', [u.id]);
  if (!await verificarClave(d.actual, fila?.clave_hash)) throw new ErrorApi(403, 'La contraseña actual no es correcta.');
  await db.correr('UPDATE usuarios SET clave_hash = ? WHERE id = ?', [await crearHash(d.clave), u.id]);
  await db.correr('DELETE FROM sesiones WHERE user_id = ? AND token_hash <> ?', [u.id, c.get('sesion')]);
  await db.correr('DELETE FROM enlaces_clave WHERE user_id = ?', [u.id]);
  await auditar(db, u, 'Cambió su contraseña');
  await avisar(correoClaveCambiada(u.correo));
  return c.json({ ok: true });
});
