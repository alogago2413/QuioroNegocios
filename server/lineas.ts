import { z } from 'zod';
import { calcularLinea } from '../shared/negocio.ts';
import { cantidadPositiva, monto, ref, tasa } from './campos.ts';
import type { Consultas } from './db.ts';
import { ErrorApi } from './errores.ts';
import type { Producto } from './inventario.ts';

export const lineas = z.array(z.object({ producto_id: ref, cantidad: cantidadPositiva, precio: monto, descuento: monto.default(0), tasa: tasa.optional() })).min(1, 'debe llevar al menos un producto').max(200);
export interface Linea { p: Producto; cantidad: number; precio: number; descuento: number; tasa: number; bruto: number; total: number; base: number; impuesto: number }

/** Relee los productos de la empresa y recalcula todo: de la pantalla solo se toman cantidades, precios y descuentos. */
export async function armarLineas(t: Consultas, empresa: number, entrada: z.output<typeof lineas>, conIva: boolean): Promise<{ lineas: Linea[]; total: number; subtotal: number; impuesto: number; descuento: number }> {
  const ids = [...new Set(entrada.map((l) => l.producto_id))];
  const hay = new Map((await t.todos<Producto>(`SELECT * FROM productos WHERE empresa_id = ? AND id IN (${ids.map(() => '?').join(', ')})`, [empresa, ...ids])).map((p) => [p.id, p]));
  const lista = entrada.map((l): Linea => {
    const p = hay.get(l.producto_id);
    if (!p) throw new ErrorApi(422, 'Uno de los productos ya no existe.');
    const x = { cantidad: l.cantidad, precio: l.precio, descuento: l.descuento, tasa: conIva ? l.tasa ?? p.tasa : 0 };
    const r = calcularLinea(x);
    if (!r) throw new ErrorApi(422, `Revise la cantidad, el precio y el descuento de ${p.nombre}.`);
    return { p, ...x, ...r };
  });
  const suma = (k: 'total' | 'base' | 'impuesto' | 'descuento') => lista.reduce((s, l) => s + l[k], 0);
  const total = suma('total');
  if (!Number.isSafeInteger(total) || total > 1_000_000_000_00) throw new ErrorApi(422, 'El total es demasiado alto. Revise cantidades y precios.');
  return { lineas: lista, total, subtotal: suma('base'), impuesto: suma('impuesto'), descuento: suma('descuento') };
}
export const filaLinea = (l: Linea, costo: number) => ({ producto_id: l.p.id, codigo: l.p.codigo, nombre: l.p.nombre, unidad: l.p.unidad, cantidad: l.cantidad, precio: l.precio, descuento: l.descuento, tasa: l.tasa, impuesto: l.impuesto, total: l.total, costo });
