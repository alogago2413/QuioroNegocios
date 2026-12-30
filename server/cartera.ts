import { atraso, rebajarCuotas, type Cuota } from '../shared/negocio.ts';
import type { Consultas } from './db.ts';

export interface Pendiente { id: number; numero: string; cliente_id: number; cliente: string; telefono: string; fecha: string; total: number; saldo: number; vencido: number; proxima: string | null; /** Los pagos que faltan, del más viejo al más nuevo. */ faltan: { fecha: string; monto: number }[] }
/** Facturas a crédito con saldo. Lo vencido se calcula con sus cuotas y lo abonado; primero va lo que vence antes. */
export async function cartera(q: Consultas, empresa: number, hoy: string, cliente?: number): Promise<Pendiente[]> {
  const filtro = cliente ? ' AND v.cliente_id = ?' : '';
  const args = cliente ? [empresa, cliente] : [empresa];
  const ventas = await q.todos<Omit<Pendiente, 'vencido' | 'proxima' | 'faltan'> & { prima: number; rebajado: number }>(`SELECT v.id, v.numero, v.cliente_id, k.nombre cliente, k.telefono, v.fecha, v.total - v.rebajado total, v.prima, v.rebajado, v.saldo
    FROM ventas v JOIN clientes k ON k.id = v.cliente_id WHERE v.empresa_id = ? AND v.saldo > 0${filtro}`, args);
  if (!ventas.length) return [];
  const cuotas = Map.groupBy(await q.todos<Cuota & { venta_id: number }>(`SELECT c.venta_id, c.n, c.fecha, c.monto FROM cuotas c JOIN ventas v ON v.id = c.venta_id WHERE v.empresa_id = ? AND v.saldo > 0${filtro} ORDER BY c.venta_id, c.n`, args), (c) => c.venta_id);
  return ventas.map(({ prima, rebajado, ...v }) => ({ ...v, ...atraso(rebajarCuotas(cuotas.get(v.id) ?? [], rebajado), v.total - prima - v.saldo, hoy) }))
    .sort((a, b) => (a.proxima ?? '').localeCompare(b.proxima ?? '') || a.id - b.id);
}
