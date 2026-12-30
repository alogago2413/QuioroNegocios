import type { InValue } from '@libsql/client';
import type { Consultas } from './db.ts';
import { ErrorApi } from './errores.ts';

// Los nombres de tablas y columnas salen siempre del código (esquemas zod), nunca de la solicitud.
export async function insertar(q: Consultas, tabla: string, empresa: number, datos: Record<string, InValue>): Promise<number> {
  const campos = Object.keys(datos);
  return (await q.correr(`INSERT INTO ${tabla} (empresa_id, ${campos.join(', ')}) VALUES (?${', ?'.repeat(campos.length)})`, [empresa, ...Object.values(datos)])).id;
}
export async function actualizar(q: Consultas, tabla: string, empresa: number, id: number, datos: Record<string, InValue>): Promise<void> {
  const r = await q.correr(`UPDATE ${tabla} SET ${Object.keys(datos).map((c) => `${c} = ?`).join(', ')} WHERE id = ? AND empresa_id = ?`, [...Object.values(datos), id, empresa]);
  if (!r.filas) throw new ErrorApi(404, 'No se encontró el registro.');
}
/** Un registro de otra empresa se comporta como si no existiera. */
export async function obtener<T>(q: Consultas, tabla: string, empresa: number, id: number): Promise<T> {
  const fila = await q.uno<T>(`SELECT * FROM ${tabla} WHERE id = ? AND empresa_id = ?`, [id, empresa]);
  if (!fila) throw new ErrorApi(404, 'No se encontró el registro.');
  return fila;
}
/** Consecutivo propio de cada empresa. Va dentro de la transacción: si algo falla, el número no se gasta. */
export async function siguiente(t: Consultas, empresa: number, columna: 'sig_factura' | 'sig_recibo' | 'sig_compra' | 'sig_cotizacion' | 'sig_devolucion'): Promise<string> {
  const f = await t.uno<{ n: number; prefijo: string }>(`UPDATE empresas SET ${columna} = ${columna} + 1 WHERE id = ? RETURNING ${columna} - 1 n, prefijo`, [empresa]);
  return `${{ sig_factura: f!.prefijo, sig_recibo: 'R-', sig_compra: 'C-', sig_cotizacion: 'COT-', sig_devolucion: 'DEV-' }[columna]}${String(f!.n).padStart(6, '0')}`;
}
/** Texto para buscar con LIKE, sin comodines de quien escribe. */
export const parecido = (t: string): string => `%${t.trim().replace(/[\\%_]/g, '\\$&')}%`;
