import { createClient } from '@libsql/client';
import { expect, it } from 'vitest';
import { MIGRACIONES } from '../server/esquema.ts';

it('los productos que ya existían reciben categoría y código sin perder nada', async () => {
  const c = createClient({ url: 'file::memory:' });
  for (const m of MIGRACIONES.slice(0, 4)) await c.batch(m, 'write');
  const poner = (sql: string, args: (string | number)[]) => c.execute({ sql, args });
  for (const n of ['A', 'B']) await poner("INSERT INTO empresas (nombre, creada) VALUES (?, '')", [n]);
  for (const [e, codigo, nombre, categoria] of [[1, '750', 'Arroz', 'Granos'], [1, '', 'Frijol', ' granos '], [1, '', 'Vela', ''], [2, '750', 'Jugo', 'Bebidas'], [1, 'C01-0001', 'Maíz', 'Granos']] as const) await poner('INSERT INTO productos (empresa_id, codigo, nombre, categoria, precio, costo, existencia) VALUES (?, ?, ?, ?, 1000, 600, 5000)', [e, codigo, nombre, categoria]);
  await c.batch(MIGRACIONES[4]!, 'write');
  const { rows } = await c.execute('SELECT p.empresa_id e, p.nombre, p.barras, p.codigo, LOWER(k.nombre) categoria, k.siguiente, p.existencia, p.costo FROM productos p JOIN categorias k ON k.id = p.categoria_id AND k.empresa_id = p.empresa_id ORDER BY p.id');
  expect(rows.map((r) => [r.e, r.nombre, r.barras, r.codigo, r.categoria, r.siguiente, r.existencia, r.costo])).toEqual([
    [1, 'Arroz', '750', 'C02-0001', 'granos', 4, 5000, 600], [1, 'Frijol', '', 'C02-0002', 'granos', 4, 5000, 600], [1, 'Vela', '', 'C01-0001', 'general', 2, 5000, 600],
    [2, 'Jugo', '750', 'C01-0001', 'bebidas', 2, 5000, 600], [1, 'Maíz', 'C01-0001', 'C02-0003', 'granos', 4, 5000, 600]]);
  c.close();
});
