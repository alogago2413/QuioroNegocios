import { z } from 'zod';
import type { Rol } from '../shared/negocio.ts';
import { correo, nombrePersona } from './campos.ts';
import { avisar, correoBienvenida } from './correos-acceso.ts';
import { db, transaccion, type Consultas } from './db.ts';
import { ErrorApi } from './errores.ts';
import { auditar, huella, nuevoToken, type Usuario } from './seguridad.ts';

// Lo que comparten el superadministrador y el administrador de cada empresa al gestionar usuarios.
const rol = z.enum(['admin', 'vendedor', 'consulta']);
export const usuarioNuevo = z.object({ nombre: nombrePersona, correo, rol });
export const usuarioCambios = z.object({ nombre: nombrePersona.optional(), rol: rol.optional(), estado: z.enum(['activo', 'bloqueado']).optional() });

export const usuariosDe = (empresa: number) => db.todos(`SELECT id, correo, nombre, rol, estado, creado, ultimo_ingreso, clave_hash IS NOT NULL con_clave FROM usuarios WHERE empresa_id = ? ORDER BY estado, nombre`, [empresa]);

/** Enlace de un solo uso para poner la contraseña. Pedir otro anula el anterior. */
export async function crearEnlace(id: number, horas = 24): Promise<string> {
  const t = nuevoToken();
  await db.correr('DELETE FROM enlaces_clave WHERE user_id = ? OR vence < ?', [id, Date.now()]);
  await db.correr('INSERT INTO enlaces_clave (token_hash, user_id, vence) VALUES (?, ?, ?)', [huella(t), id, Date.now() + horas * 3_600_000]);
  return t;
}
export async function insertarUsuario(t: Consultas, empresa: number | null, d: { nombre: string; correo: string; rol: Rol | 'superadmin' }): Promise<number> {
  if (await t.uno('SELECT 1 x FROM usuarios WHERE correo = ?', [d.correo])) throw new ErrorApi(409, 'Ya hay una cuenta con ese correo.');
  return (await t.correr('INSERT INTO usuarios (empresa_id, correo, nombre, rol, creado) VALUES (?, ?, ?, ?, ?)', [empresa, d.correo, d.nombre, d.rol, new Date().toISOString()])).id;
}
/** Quien crea al usuario nunca conoce su contraseña: la pone el dueño con el enlace. */
export async function invitar(id: number, correoDestino: string, empresa: string): Promise<{ id: number; token: string; enviado: boolean }> {
  const token = await crearEnlace(id);
  return { id, token, enviado: await avisar(correoBienvenida(correoDestino, empresa, token)) };
}
export async function usuarioDe(empresa: number, id: number): Promise<Usuario> {
  const u = await db.uno<Usuario>('SELECT id, correo, nombre, rol, estado, empresa_id FROM usuarios WHERE id = ? AND empresa_id = ?', [id, empresa]);
  if (!u) throw new ErrorApi(404, 'No se encontró a la persona.');
  return u;
}
export async function cambiarUsuario(yo: Usuario, u: Usuario, d: z.output<typeof usuarioCambios>): Promise<void> {
  if (u.id === yo.id && (d.rol || d.estado)) throw new ErrorApi(409, 'No puede cambiar su propio acceso.');
  await transaccion(async (t) => {
    await t.correr('UPDATE usuarios SET nombre = ?, rol = ?, estado = ? WHERE id = ?', [d.nombre ?? u.nombre, d.rol ?? u.rol, d.estado ?? u.estado, u.id]);
    if (!await t.uno("SELECT 1 x FROM usuarios WHERE empresa_id = ? AND rol = 'admin' AND estado = 'activo'", [u.empresa_id])) throw new ErrorApi(409, 'La empresa debe tener al menos un administrador activo.');
    if (d.estado === 'bloqueado') await t.correr('DELETE FROM sesiones WHERE user_id = ?', [u.id]);
    await auditar(t, yo, 'Cambió un usuario', `${u.correo}: ${[d.nombre && 'nombre', d.rol && `rol ${d.rol}`, d.estado].filter(Boolean).join(', ')}`);
  });
}
