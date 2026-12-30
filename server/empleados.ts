import { insertar } from './datos.ts';
import type { Consultas } from './db.ts';
import { ErrorApi } from './errores.ts';
import type { Usuario } from './seguridad.ts';

// Quien vende puede tener usuario o no. Quien tiene usuario y factura es siempre un empleado.
export interface Empleado { id: number; nombre: string; activo: number }

/** Deja al empleado igual que su usuario. Quien solo consulta no vende, así que no se agrega. */
export async function igualarEmpleado(t: Consultas, empresa: number, u: { id: number; nombre: string; rol: string; estado: string }): Promise<void> {
  const activo = Number(u.rol !== 'consulta' && u.estado === 'activo');
  const r = await t.correr('UPDATE empleados SET nombre = ?, activo = ? WHERE user_id = ? AND empresa_id = ?', [u.nombre, activo, u.id, empresa]);
  if (r.filas || u.rol === 'consulta') return;
  // Si ya estaba en la lista sin usuario, es la misma persona: conserva sus ventas.
  const ya = await t.uno<{ id: number }>('SELECT id FROM empleados WHERE empresa_id = ? AND user_id IS NULL AND nombre = ? COLLATE NOCASE', [empresa, u.nombre]);
  if (ya) await t.correr('UPDATE empleados SET user_id = ?, activo = ? WHERE id = ?', [u.id, activo, ya.id]);
  else await insertar(t, 'empleados', empresa, { nombre: u.nombre, user_id: u.id, activo });
}
/** Quién vendió: el que escoja el administrador o, si no escoge o es un vendedor, la propia persona. */
export async function quienVende(t: Consultas, empresa: number, u: Usuario, escogido: number | null): Promise<Empleado> {
  if (escogido && u.rol === 'admin') {
    const x = await t.uno<Empleado>('SELECT id, nombre, activo FROM empleados WHERE id = ? AND empresa_id = ?', [escogido, empresa]);
    if (!x) throw new ErrorApi(404, 'No se encontró a quien vendió.');
    if (!x.activo) throw new ErrorApi(409, `${x.nombre} está desactivado en la lista de empleados.`);
    return x;
  }
  const propio = () => t.uno<Empleado>('SELECT id, nombre, activo FROM empleados WHERE user_id = ? AND empresa_id = ?', [u.id, empresa]);
  const x = await propio();
  if (x) return x;
  await igualarEmpleado(t, empresa, { ...u, estado: 'activo' });
  return (await propio())!;
}
