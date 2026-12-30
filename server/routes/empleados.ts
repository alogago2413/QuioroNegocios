import { Hono } from 'hono';
import { z } from 'zod';
import { opcional, si, texto } from '../campos.ts';
import { actualizar, insertar, obtener } from '../datos.ts';
import { db } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';

/** La lista de donde se escoge quién vendió. */
export const empleados = new Hono<Entorno>();
const datos = z.object({ nombre: texto(160), telefono: opcional(30), activo: si.default(1) });
empleados.get('/', async (c) => {
  const admin = c.get('usuario').rol === 'admin';
  return c.json(await db.todos(`SELECT e.id, e.nombre, e.activo, e.user_id${admin ? ', e.telefono, u.usuario, u.rol' : ''} FROM empleados e LEFT JOIN usuarios u ON u.id = e.user_id WHERE e.empresa_id = ? ORDER BY e.nombre COLLATE NOCASE`, [c.get('empresa')]));
});
empleados.post('/', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, datos);
  if (await db.uno('SELECT 1 x FROM empleados WHERE empresa_id = ? AND nombre = ? COLLATE NOCASE', [e, d.nombre])) throw new ErrorApi(409, 'Ya hay un empleado con ese nombre.');
  const id = await insertar(db, 'empleados', e, d);
  await auditar(db, c.get('usuario'), 'Agregó un empleado', d.nombre);
  return c.json({ id }, 201);
});
empleados.put('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, datos);
  const x = await obtener<{ id: number; nombre: string; activo: number; user_id: number | null }>(db, 'empleados', e, idDe(c));
  if (await db.uno('SELECT 1 x FROM empleados WHERE empresa_id = ? AND nombre = ? COLLATE NOCASE AND id <> ?', [e, d.nombre, x.id])) throw new ErrorApi(409, 'Ya hay un empleado con ese nombre.');
  // El nombre y el acceso de quien tiene usuario se cambian en Usuarios, para que no digan cosas distintas.
  await actualizar(db, 'empleados', e, x.id, x.user_id ? { telefono: d.telefono } : d);
  await auditar(db, c.get('usuario'), 'Cambió un empleado', x.nombre);
  return c.json({ ok: true });
});
