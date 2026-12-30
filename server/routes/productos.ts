import { Hono } from 'hono';
import { z } from 'zod';
import { formatoCantidad } from '../../shared/dinero.ts';
import { MOTIVOS, type Motivo } from '../../shared/negocio.ts';
import { cantidad, monto, opcional, si, tasa, texto } from '../campos.ts';
import { actualizar, insertar, obtener } from '../datos.ts';
import { db, transaccion, type Consultas } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { mover, vendeSinExistencia, type Producto } from '../inventario.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';

export const productos = new Hono<Entorno>();
const datos = z.object({ codigo: opcional(60), nombre: texto(120), categoria: opcional(60), unidad: texto(20), precio: monto, costo: monto, tasa, inventario: si, minimo: cantidad, activo: si, nota: opcional(500) });
/** El costo es información del dueño: a quien vende no se le envía. */
const visible = (p: Producto, rol: string) => (rol === 'vendedor' ? { ...p, costo: 0 } : p);
async function codigoLibre(q: Consultas, empresa: number, codigo: string, id = 0): Promise<void> {
  if (codigo && await q.uno('SELECT 1 x FROM productos WHERE empresa_id = ? AND codigo = ? AND id <> ?', [empresa, codigo, id])) throw new ErrorApi(409, 'Ya hay un producto con ese código.');
}

productos.get('/', async (c) => c.json((await db.todos<Producto>('SELECT * FROM productos WHERE empresa_id = ? ORDER BY nombre COLLATE NOCASE', [c.get('empresa')])).map((p) => visible(p, c.get('usuario').rol))));
productos.get('/:id', async (c) => {
  const e = c.get('empresa');
  const p = await obtener<Producto>(db, 'productos', e, idDe(c));
  const movimientos = await db.todos('SELECT id, fecha, tipo, cantidad, queda, detalle, venta_id, compra_id, usuario FROM movimientos WHERE producto_id = ? AND empresa_id = ? ORDER BY id DESC LIMIT 200', [p.id, e]);
  return c.json({ ...visible(p, c.get('usuario').rol), movimientos });
});
productos.post('/', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const { inicial, ...d } = await leerCuerpo(c, datos.extend({ inicial: cantidad.default(0) }));
  const id = await transaccion(async (t) => {
    await codigoLibre(t, e, d.codigo);
    const nuevo = await insertar(t, 'productos', e, d);
    if (d.inventario && inicial) await mover(t, e, c.get('usuario'), nuevo, inicial, 'inicial');
    return nuevo;
  });
  return c.json({ id }, 201);
});
productos.put('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  const d = await leerCuerpo(c, datos);
  await transaccion(async (t) => {
    const antes = await obtener<Producto>(t, 'productos', e, id);
    await codigoLibre(t, e, d.codigo, id);
    if (!d.inventario && antes.existencia !== 0) throw new ErrorApi(409, 'Todavía tiene existencia. Déjela en cero antes de dejar de llevar su inventario.');
    await actualizar(t, 'productos', e, id, d);
    if (antes.precio !== d.precio || antes.costo !== d.costo) await auditar(t, c.get('usuario'), 'Cambió precio o costo', d.nombre);
  });
  return c.json({ ok: true });
});
productos.delete('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  await transaccion(async (t) => {
    const p = await obtener<Producto>(t, 'productos', e, id);
    if (await t.uno('SELECT 1 x FROM venta_lineas WHERE producto_id = ? UNION ALL SELECT 1 FROM compra_lineas WHERE producto_id = ? LIMIT 1', [id, id])) throw new ErrorApi(409, 'Ya tiene ventas o compras. Edítelo y desactívelo para que no aparezca al facturar.');
    await t.correr('DELETE FROM movimientos WHERE producto_id = ? AND empresa_id = ?', [id, e]);
    await t.correr('DELETE FROM productos WHERE id = ? AND empresa_id = ?', [id, e]);
    await auditar(t, c.get('usuario'), 'Borró un producto', p.nombre);
  });
  return c.json({ ok: true });
});

/** `conto` fija lo que hay de verdad; `entro` y `salio` suman o restan. */
productos.post('/:id/ajuste', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  const d = await leerCuerpo(c, z.object({ modo: z.enum(['conto', 'entro', 'salio']), cantidad, motivo: z.enum(Object.keys(MOTIVOS) as [Motivo, ...Motivo[]]), nota: opcional(200) }));
  const queda = await transaccion(async (t) => {
    const p = await obtener<Producto>(t, 'productos', e, id);
    if (!p.inventario) throw new ErrorApi(409, 'Este producto no lleva inventario.');
    const cambio = d.modo === 'conto' ? d.cantidad - p.existencia : d.modo === 'entro' ? d.cantidad : -d.cantidad;
    if (!cambio) throw new ErrorApi(422, d.modo === 'conto' ? 'La existencia ya es esa: no hay nada que ajustar.' : 'La cantidad debe ser mayor que cero.');
    const q = await mover(t, e, c.get('usuario'), id, cambio, 'ajuste', { detalle: [MOTIVOS[d.motivo], d.nota].filter(Boolean).join(': '), negativo: await vendeSinExistencia(t, e) });
    await auditar(t, c.get('usuario'), 'Ajustó el inventario', `${p.nombre}: ${formatoCantidad(cambio)}`);
    return q;
  });
  return c.json({ queda });
});
