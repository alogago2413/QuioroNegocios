import { Hono } from 'hono';
import { z } from 'zod';
import { anotarAcceso } from '../accesos.ts';
import { claveNueva, correo, nombrePersona, texto } from '../campos.ts';
import { config } from '../config.ts';
import { correoListo } from '../correo.ts';
import { avisar, correoClaveCambiada, correoOlvido } from '../correos-acceso.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, leerCuerpo } from '../errores.ts';
import { abrirSesion, alargarSesion, auditar, cerrarSesion, crearHash, exigirSesion, huella, identidad, iguales, ipDe, limitar, limpiarLimite, nuevoToken, usuarioDeSesion, verificarClave, type Entorno, type Usuario } from '../seguridad.ts';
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
/** Con qué entra la persona. Con límite de largo y sin distinguir mayúsculas. */
const cuenta = z.string().trim().toLowerCase().min(1, 'es obligatorio').max(200);
/** Quien usa su propio correo o usuario como contraseña la regala. */
const exigirAjena = (clave: string, u: { usuario?: string; correo: string }) => {
  for (const usuario of [u.usuario ?? '', u.correo.split('@')[0]!]) if (usuario.length >= 4 && clave.toLowerCase().includes(usuario) && clave.length < usuario.length + 8) throw new ErrorApi(422, 'La contraseña no puede ser su usuario ni su correo.');
};

/** Guarda la contraseña que escogió la persona, cierra sus otras sesiones y le avisa. */
async function guardarClave(u: Usuario, d: { clave: string; confirmar: string }, sesion: string, accion: string): Promise<void> {
  exigirIguales(d);
  exigirAjena(d.clave, u);
  const fila = await db.uno<{ clave_hash: string }>('SELECT clave_hash FROM usuarios WHERE id = ?', [u.id]);
  if (await verificarClave(d.clave, fila?.clave_hash)) throw new ErrorApi(422, 'La contraseña nueva debe ser distinta de la que tiene.');
  const hash = await crearHash(d.clave);
  await transaccion(async (t) => {
    await t.correr('UPDATE usuarios SET clave_hash = ?, clave_temporal = 0 WHERE id = ?', [hash, u.id]);
    await t.correr('DELETE FROM sesiones WHERE user_id = ? AND token_hash <> ?', [u.id, sesion]);
    await t.correr('DELETE FROM enlaces_clave WHERE user_id = ?', [u.id]);
    await auditar(t, u, accion);
  });
  await avisar(correoClaveCambiada(u.correo));
}

acceso.get('/estado', async (c) => {
  const usuario = (await usuarioDeSesion(c))?.usuario ?? null;
  const empresa = usuario?.empresa_id ? await db.uno('SELECT nombre, cedula, telefono, correo, direccion, logo, cobra_iva, vende_sin_existencia, usa_caja, prefijo, como_pagar, pie FROM empresas WHERE id = ?', [usuario.empresa_id]) : null;
  return c.json({ usuario, empresa, falta_superadmin: !usuario && await faltaSuperadmin(), olvido: correoListo() });
});

acceso.post('/inicial', async (c) => {
  await limitar(`inicial:${ipDe(c)}`, 10, 900);
  const d = await leerCuerpo(c, z.object({ codigo: texto(100), nombre: nombrePersona, correo, clave: claveNueva, confirmar: repetida }));
  exigirIguales(d);
  exigirAjena(d.clave, d);
  if (!codigoInicial || !iguales(d.codigo, codigoInicial)) throw new ErrorApi(403, 'El código no es válido. Use el que aparece en la consola del servidor.');
  const hash = await crearHash(d.clave);
  const id = await transaccion(async (t) => {
    if (await t.uno("SELECT 1 x FROM usuarios WHERE rol = 'superadmin'")) throw new ErrorApi(409, 'El sistema ya está configurado.');
    const nuevo = await insertarUsuario(t, null, { ...d, rol: 'superadmin' }, { hash, vence: 0 });
    await auditar(t, { correo: d.correo, empresa_id: null }, 'Configuró el sistema');
    return nuevo;
  });
  codigoInicial = null;
  await abrirSesion(c, id);
  return c.json({ ok: true }, 201);
});

acceso.post('/entrar', async (c) => {
  const d = await leerCuerpo(c, z.object({ usuario: cuenta, clave: z.string().min(1).max(200) }));
  const claveLimite = `entrar:${huella(d.usuario).slice(0, 24)}`;
  await limitar(`entrar-ip:${ipDe(c)}`, 60, 900);
  await limitar(claveLimite, 10, 900);
  const u = await db.uno<Usuario & { clave_hash: string | null; clave_temporal: number; empresa_estado: string | null }>('SELECT u.*, e.estado empresa_estado FROM usuarios u LEFT JOIN empresas e ON e.id = u.empresa_id WHERE u.usuario = ? OR (u.usuario = \'\' AND u.correo = ?)', [d.usuario, d.usuario]);
  const correcta = await verificarClave(d.clave, u?.clave_hash);
  const resultado = !correcta || !u ? 'clave' : u.estado === 'bloqueado' ? 'bloqueado' : u.empresa_estado === 'suspendida' ? 'suspendida' : u.clave_temporal && u.clave_temporal < Date.now() ? 'vencida' : 'entro';
  await anotarAcceso(c, d.usuario, u?.id ?? null, resultado);
  if (!u || resultado === 'clave') throw new ErrorApi(401, 'El usuario o la contraseña no coinciden.');
  if (resultado === 'bloqueado') throw new ErrorApi(403, 'Su usuario está bloqueado. Hable con quien administra su empresa.');
  if (resultado === 'suspendida') throw new ErrorApi(403, 'El servicio de su empresa está suspendido. Contacte al administrador del sistema.');
  if (resultado === 'vencida') throw new ErrorApi(403, 'Su contraseña temporal venció. Use «¿Olvidó su contraseña?» o pida otra a quien administra su empresa.');
  await limpiarLimite(claveLimite);
  await abrirSesion(c, u.id);
  return c.json({ ok: true });
});
acceso.post('/seguir', exigirSesion, async (c) => { await alargarSesion(c.get('sesion')); return c.json({ ok: true }); });
acceso.post('/salir', async (c) => { await cerrarSesion(c); return c.json({ ok: true }); });

/** Primer ingreso: cambia la contraseña temporal por la propia. No pide la temporal porque acaba de entrar con ella. */
acceso.post('/estrenar', exigirSesion, async (c) => {
  const u = c.get('usuario');
  if (!u.temporal) throw new ErrorApi(409, 'Su contraseña ya no es temporal. Cámbiela en Mi cuenta.');
  await limitar(`clave:${u.id}`, 10, 900);
  const d = await leerCuerpo(c, z.object({ clave: claveNueva, confirmar: repetida }));
  await guardarClave(u, d, c.get('sesion'), 'Puso su contraseña al entrar por primera vez');
  return c.json({ ok: true });
});

acceso.post('/olvido', async (c) => {
  await limitar(`olvido:${ipDe(c)}`, 5, 3600);
  if (!correoListo()) throw new ErrorApi(403, 'Por ahora no se envían correos. Pida una contraseña temporal a quien administra su empresa.');
  const d = await leerCuerpo(c, z.object({ usuario: cuenta }));
  // Misma respuesta y mismo ritmo en todos los casos, para no revelar quién tiene cuenta.
  const espera = new Promise((ok) => setTimeout(ok, config.produccion ? 3000 : 0));
  try {
    const u = await db.uno<{ id: number; usuario: string; correo: string }>("SELECT id, usuario, correo FROM usuarios WHERE (usuario = ? OR correo = ?) AND estado = 'activo'", [d.usuario, d.usuario]);
    if (u) {
      await limitar(`olvido-correo:${u.id}`, 5, 86_400);
      await avisar(correoOlvido(u.correo, identidad(u), await crearEnlace(u.id, 1)));
    }
  } catch (e) { console.error(JSON.stringify({ nivel: 'error', tarea: 'olvido de contraseña', error: (e as Error).name })); }
  await espera;
  return c.json({ mensaje: 'Si la cuenta existe, a su correo le llegará un enlace para poner una contraseña nueva. Vence en 1 hora; si no lo ve, revise Spam.' }, 202);
});

acceso.post('/restablecer', async (c) => {
  await limitar(`restablecer:${ipDe(c)}`, 10, 900);
  const d = await leerCuerpo(c, z.object({ token: texto(100), clave: claveNueva, confirmar: repetida }));
  exigirIguales(d);
  const hash = await crearHash(d.clave);
  const dueno = await transaccion(async (t) => {
    const e = await t.uno<{ id: number; usuario: string; correo: string; empresa_id: number | null }>('SELECT u.id, u.usuario, u.correo, u.empresa_id FROM enlaces_clave e JOIN usuarios u ON u.id = e.user_id WHERE e.token_hash = ? AND e.vence > ?', [huella(d.token), Date.now()]);
    if (!e) throw new ErrorApi(403, 'El enlace ya se usó o venció. Pida uno nuevo.');
    exigirAjena(d.clave, e);
    await t.correr('UPDATE usuarios SET clave_hash = ?, clave_temporal = 0 WHERE id = ?', [hash, e.id]);
    for (const tabla of ['enlaces_clave', 'sesiones']) await t.correr(`DELETE FROM ${tabla} WHERE user_id = ?`, [e.id]);
    await auditar(t, e, 'Puso su contraseña con un enlace');
    return e;
  });
  await limpiarLimite(`entrar:${huella(identidad(dueno)).slice(0, 24)}`);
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
  const fila = await db.uno<{ clave_hash: string }>('SELECT clave_hash FROM usuarios WHERE id = ?', [u.id]);
  if (!await verificarClave(d.actual, fila?.clave_hash)) throw new ErrorApi(403, 'La contraseña actual no es correcta.');
  await guardarClave(u, d, c.get('sesion'), 'Cambió su contraseña');
  return c.json({ ok: true });
});
