import { Hono } from 'hono';
import { z } from 'zod';
import { hoy } from '../../shared/fechas.ts';
import { correoOpcional, monto, opcional, si, texto } from '../campos.ts';
import { cartera } from '../cartera.ts';
import { actualizar, insertar, obtener } from '../datos.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';

const comunes = { nombre: texto(120), cedula: opcional(30), telefono: opcional(30), correo: correoOpcional, activo: si.default(1), nota: opcional(500) };

export const clientes = new Hono<Entorno>();
const cliente = z.object({ ...comunes, direccion: opcional(200), limite: monto.default(0) });
clientes.get('/', async (c) => {
  const e = c.get('empresa');
  const deben = Map.groupBy(await cartera(db, e, hoy()), (v) => v.cliente_id);
  return c.json((await db.todos<{ id: number }>('SELECT * FROM clientes WHERE empresa_id = ? ORDER BY nombre COLLATE NOCASE', [e])).map((x) => {
    const suyas = deben.get(x.id) ?? [];
    return { ...x, saldo: suyas.reduce((t, v) => t + v.saldo, 0), vencido: suyas.reduce((t, v) => t + v.vencido, 0) };
  }));
});
clientes.get('/:id', async (c) => {
  const e = c.get('empresa');
  const x = await obtener<{ id: number }>(db, 'clientes', e, idDe(c));
  const deben = await cartera(db, e, hoy(), x.id);
  return c.json({
    ...x, saldo: deben.reduce((t, v) => t + v.saldo, 0), vencido: deben.reduce((t, v) => t + v.vencido, 0), deben,
    ventas: await db.todos('SELECT id, numero, fecha, tipo, total, saldo, anulada, devuelve_id FROM ventas WHERE empresa_id = ? AND cliente_id = ? ORDER BY fecha DESC, id DESC LIMIT 200', [e, x.id]),
    recibos: await db.todos('SELECT id, numero, fecha, monto, medio, anulado FROM recibos WHERE empresa_id = ? AND cliente_id = ? ORDER BY fecha DESC, id DESC LIMIT 200', [e, x.id]),
  });
});
clientes.post('/', permitir('admin', 'vendedor'), async (c) => {
  const d = await leerCuerpo(c, cliente);
  if (c.get('usuario').rol !== 'admin') d.limite = 0;
  return c.json({ id: await insertar(db, 'clientes', c.get('empresa'), d) }, 201);
});
clientes.put('/:id', permitir('admin', 'vendedor'), async (c) => {
  const { limite, ...d } = await leerCuerpo(c, cliente);
  await actualizar(db, 'clientes', c.get('empresa'), idDe(c), c.get('usuario').rol === 'admin' ? { ...d, limite } : d); // el límite de crédito lo decide el administrador
  return c.json({ ok: true });
});

export const proveedores = new Hono<Entorno>();
proveedores.use('*', permitir('admin', 'consulta'));
const proveedor = z.object({ ...comunes, contacto: opcional(120) });
proveedores.get('/', async (c) => c.json(await db.todos(`SELECT p.*, COALESCE((SELECT SUM(saldo) FROM compras WHERE proveedor_id = p.id AND empresa_id = p.empresa_id AND saldo > 0), 0) saldo
  FROM proveedores p WHERE p.empresa_id = ? ORDER BY p.nombre COLLATE NOCASE`, [c.get('empresa')])));
proveedores.get('/:id', async (c) => {
  const e = c.get('empresa');
  const x = await obtener<{ id: number }>(db, 'proveedores', e, idDe(c));
  const compras = await db.todos<{ saldo: number }>('SELECT id, numero, factura, fecha, vence, tipo, total, saldo, anulada FROM compras WHERE empresa_id = ? AND proveedor_id = ? ORDER BY fecha DESC, id DESC LIMIT 200', [e, x.id]);
  return c.json({ ...x, saldo: compras.reduce((t, k) => t + k.saldo, 0), compras });
});
proveedores.post('/', permitir('admin'), async (c) => c.json({ id: await insertar(db, 'proveedores', c.get('empresa'), await leerCuerpo(c, proveedor)) }, 201));
proveedores.put('/:id', permitir('admin'), async (c) => { await actualizar(db, 'proveedores', c.get('empresa'), idDe(c), await leerCuerpo(c, proveedor)); return c.json({ ok: true }); });

for (const [rutas, tabla, usos, que] of [[clientes, 'clientes', [['ventas', 'cliente_id'], ['recibos', 'cliente_id']], 'cliente'], [proveedores, 'proveedores', [['compras', 'proveedor_id']], 'proveedor']] as const) {
  rutas.delete('/:id', permitir('admin'), async (c) => {
    const e = c.get('empresa');
    const id = idDe(c);
    await transaccion(async (t) => {
      const x = await obtener<{ nombre: string }>(t, tabla, e, id);
      for (const [u, col] of usos) if (await t.uno(`SELECT 1 x FROM ${u} WHERE ${col} = ? LIMIT 1`, [id])) throw new ErrorApi(409, 'Ya tiene movimientos registrados. Edítelo y desactívelo.');
      await t.correr(`DELETE FROM ${tabla} WHERE id = ? AND empresa_id = ?`, [id, e]);
      await auditar(t, c.get('usuario'), `Borró un ${que}`, x.nombre);
    });
    return c.json({ ok: true });
  });
}
