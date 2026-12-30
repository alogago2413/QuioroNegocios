import { formatoCantidad } from '../shared/dinero.ts';
import { insertar } from './datos.ts';
import type { Consultas } from './db.ts';
import { ErrorApi } from './errores.ts';
import type { Usuario } from './seguridad.ts';

export interface Producto { id: number; codigo: string; barras: string; nombre: string; categoria_id: number; unidad: string; precio: number; costo: number; tasa: number; inventario: number; existencia: number; minimo: number; activo: number; nota: string }
export type TipoMovimiento = 'inicial' | 'compra' | 'venta' | 'ajuste' | 'anula_venta' | 'anula_compra' | 'devolucion' | 'anula_devolucion';

/** Única puerta para cambiar la existencia: la actualiza y deja el movimiento. Va siempre dentro de una transacción. */
export async function mover(t: Consultas, empresa: number, u: Usuario, producto_id: number, cantidad: number, tipo: TipoMovimiento, x: { detalle?: string; venta_id?: number; compra_id?: number; negativo?: boolean } = {}): Promise<number> {
  const p = await t.uno<{ nombre: string; existencia: number }>('UPDATE productos SET existencia = existencia + ? WHERE id = ? AND empresa_id = ? RETURNING nombre, existencia', [cantidad, producto_id, empresa]);
  if (!p) throw new ErrorApi(422, 'Uno de los productos ya no existe.');
  if (p.existencia < 0 && cantidad < 0 && !x.negativo) throw new ErrorApi(409, `No hay suficiente de ${p.nombre}. Quedan ${formatoCantidad(p.existencia - cantidad)}.`);
  await insertar(t, 'movimientos', empresa, { producto_id, fecha: new Date().toISOString(), tipo, cantidad, queda: p.existencia, detalle: x.detalle ?? '', venta_id: x.venta_id ?? null, compra_id: x.compra_id ?? null, usuario: u.nombre });
  return p.existencia;
}
export const vendeSinExistencia = async (q: Consultas, empresa: number) => Boolean((await q.uno<{ v: number }>('SELECT vende_sin_existencia v FROM empresas WHERE id = ?', [empresa]))?.v);
