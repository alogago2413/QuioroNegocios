import { Hono } from 'hono';
import { z } from 'zod';
import { formatoCantidad, MIL } from '../../shared/dinero.ts';
import { hoy } from '../../shared/fechas.ts';
import { costoPromedio } from '../../shared/negocio.ts';
import { fecha, fechaOpcional, fechaPasada, llave, medio, montoPositivo, opcional, ref, si, texto } from '../campos.ts';
import { actualizar, insertar, obtener, parecido, siguiente } from '../datos.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { mover, type Producto } from '../inventario.ts';
import { armarLineas, filaLinea, lineas } from '../lineas.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';

interface Compra { id: number; numero: string; proveedor: string; fecha: string; total: number; saldo: number; anulada: string }
export const compras = new Hono<Entorno>();
compras.use('*', permitir('admin', 'consulta'));

compras.get('/', async (c) => {
  const f = z.object({ desde: fecha, hasta: fecha, q: z.string().max(80).default('') }).parse(c.req.query());
  const b = parecido(f.q);
  return c.json(await db.todos(`SELECT id, numero, proveedor, factura, fecha, vence, tipo, total, saldo, anulada FROM compras WHERE empresa_id = ? AND fecha BETWEEN ? AND ?
    AND (numero LIKE ? ESCAPE '\\' OR proveedor LIKE ? ESCAPE '\\' OR factura LIKE ? ESCAPE '\\') ORDER BY fecha DESC, id DESC LIMIT 500`, [c.get('empresa'), f.desde, f.hasta, b, b, b]));
});
compras.get('/:id', async (c) => {
  const e = c.get('empresa');
  const k = await obtener<Compra>(db, 'compras', e, idDe(c));
  return c.json({
    ...k, lineas: await db.todos('SELECT id, producto_id, codigo, nombre, unidad, cantidad, precio, descuento, tasa, impuesto, total, costo FROM compra_lineas WHERE compra_id = ? AND empresa_id = ? ORDER BY id', [k.id, e]),
    pagos: await db.todos('SELECT id, fecha, monto, medio, nota, anulado, usuario FROM pagos WHERE compra_id = ? AND empresa_id = ? ORDER BY id', [k.id, e]),
  });
});
compras.post('/', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const d = await leerCuerpo(c, z.object({ llave, proveedor_id: ref, factura: opcional(60), fecha: fechaPasada, tipo: z.enum(['contado', 'credito']), vence: fechaOpcional, medio, nota: opcional(300), lineas }));
  if (d.tipo === 'credito' && (!d.vence || d.vence < d.fecha)) throw new ErrorApi(422, 'Indique cuándo vence el pago. No puede ser antes de la compra.');
  const r = await transaccion(async (t) => {
    const repetida = await t.uno<{ id: number }>('SELECT id FROM compras WHERE empresa_id = ? AND llave = ?', [e, d.llave]);
    if (repetida) return repetida;
    const { cobra_iva } = (await t.uno<{ cobra_iva: number }>('SELECT cobra_iva FROM empresas WHERE id = ?', [e]))!;
    const proveedor = await obtener<{ id: number; nombre: string }>(t, 'proveedores', e, d.proveedor_id);
    if (d.factura && await t.uno("SELECT 1 x FROM compras WHERE empresa_id = ? AND proveedor_id = ? AND factura = ? AND anulada = ''", [e, proveedor.id, d.factura])) throw new ErrorApi(409, `La factura ${d.factura} de ${proveedor.nombre} ya está registrada.`);
    const x = await armarLineas(t, e, d.lineas, Boolean(cobra_iva));
    const numero = await siguiente(t, e, 'sig_compra');
    const id = await insertar(t, 'compras', e, { numero, llave: d.llave, proveedor_id: proveedor.id, proveedor: proveedor.nombre, factura: d.factura, fecha: d.fecha, vence: d.tipo === 'credito' ? d.vence : '', tipo: d.tipo, subtotal: x.subtotal, descuento: x.descuento, impuesto: x.impuesto, total: x.total, saldo: d.tipo === 'credito' ? x.total : 0, nota: d.nota, usuario: u.nombre });
    for (const l of x.lineas) {
      // Si la empresa cobra IVA, el que paga aquí se acredita y no es costo; si no, la base ya es el total.
      await insertar(t, 'compra_lineas', e, { compra_id: id, ...filaLinea(l, l.base) });
      if (!l.p.inventario) { await t.correr('UPDATE productos SET costo = ? WHERE id = ? AND empresa_id = ?', [Math.round(l.base * MIL / l.cantidad), l.p.id, e]); continue; }
      const p = (await t.uno<Producto>('SELECT existencia, costo FROM productos WHERE id = ? AND empresa_id = ?', [l.p.id, e]))!; // se relee: el mismo producto puede venir en dos líneas
      await t.correr('UPDATE productos SET costo = ? WHERE id = ? AND empresa_id = ?', [costoPromedio(p.existencia, p.costo, l.cantidad, l.base), l.p.id, e]);
      await mover(t, e, u, l.p.id, l.cantidad, 'compra', { detalle: `${numero}, ${proveedor.nombre}`, compra_id: id });
    }
    if (d.tipo === 'contado' && x.total) await insertar(t, 'pagos', e, { compra_id: id, fecha: d.fecha, monto: x.total, medio: d.medio, usuario: u.nombre });
    return { id };
  });
  return c.json(r, 201);
});
compras.post('/:id/pagos', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const d = await leerCuerpo(c, z.object({ fecha: fechaPasada, monto: montoPositivo, medio, nota: opcional(300) }));
  await transaccion(async (t) => {
    const k = await obtener<Compra>(t, 'compras', e, idDe(c));
    if (d.monto > k.saldo) throw new ErrorApi(422, 'El pago es mayor que lo que se debe.');
    if (d.fecha < k.fecha) throw new ErrorApi(422, 'La fecha del pago es anterior a la compra.');
    await insertar(t, 'pagos', e, { compra_id: k.id, ...d, usuario: u.nombre });
    await t.correr('UPDATE compras SET saldo = saldo - ? WHERE id = ? AND empresa_id = ?', [d.monto, k.id, e]);
  });
  return c.json({ ok: true }, 201);
});
compras.post('/:id/pagos/:pago/anular', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  await transaccion(async (t) => {
    const k = await obtener<Compra & { tipo: string }>(t, 'compras', e, idDe(c));
    const p = await t.uno<{ id: number; monto: number }>('SELECT id, monto FROM pagos WHERE id = ? AND compra_id = ? AND empresa_id = ? AND anulado = 0', [idDe(c, 'pago'), k.id, e]);
    if (!p) throw new ErrorApi(404, 'No se encontró el pago.');
    if (k.tipo === 'contado') throw new ErrorApi(409, 'La compra fue de contado: anule la compra completa.');
    await t.correr('UPDATE pagos SET anulado = 1 WHERE id = ?', [p.id]);
    await t.correr('UPDATE compras SET saldo = saldo + ? WHERE id = ? AND empresa_id = ?', [p.monto, k.id, e]);
    await auditar(t, c.get('usuario'), 'Anuló un pago a proveedor', k.numero);
  });
  return c.json({ ok: true });
});
compras.post('/:id/anular', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: texto(200) }));
  await transaccion(async (t) => {
    const k = await obtener<Compra & { tipo: string }>(t, 'compras', e, idDe(c));
    if (k.anulada) throw new ErrorApi(409, 'Esta compra ya está anulada.');
    if (k.tipo === 'credito' && await t.uno('SELECT 1 x FROM pagos WHERE compra_id = ? AND anulado = 0', [k.id])) throw new ErrorApi(409, 'Tiene pagos. Anúlelos primero.');
    for (const l of await t.todos<{ producto_id: number; cantidad: number; costo: number }>("SELECT l.producto_id, SUM(l.cantidad) cantidad, SUM(l.costo) costo FROM compra_lineas l WHERE l.compra_id = ? AND l.empresa_id = ? AND EXISTS (SELECT 1 FROM movimientos m WHERE m.compra_id = l.compra_id AND m.producto_id = l.producto_id) GROUP BY l.producto_id", [k.id, e])) {
      const p = await obtener<Producto>(t, 'productos', e, l.producto_id);
      const queda = p.existencia - l.cantidad;
      if (queda < 0) throw new ErrorApi(409, `Ya se vendió parte de ${p.nombre}: quedan ${formatoCantidad(p.existencia)} y la compra trajo ${formatoCantidad(l.cantidad)}.`);
      const valor = p.existencia * p.costo / MIL - l.costo;
      if (queda > 0 && valor > 0) await t.correr('UPDATE productos SET costo = ? WHERE id = ? AND empresa_id = ?', [Math.round(valor * MIL / queda), p.id, e]);
      await mover(t, e, u, p.id, -l.cantidad, 'anula_compra', { detalle: k.numero, compra_id: k.id });
    }
    await t.correr('UPDATE pagos SET anulado = 1 WHERE compra_id = ? AND empresa_id = ?', [k.id, e]);
    await t.correr('UPDATE compras SET anulada = ?, motivo = ?, saldo = 0 WHERE id = ? AND empresa_id = ?', [new Date().toISOString(), motivo, k.id, e]);
    await auditar(t, u, 'Anuló la compra', `${k.numero}: ${motivo}`);
  });
  return c.json({ ok: true });
});

export const gastos = new Hono<Entorno>();
gastos.use('*', permitir('admin', 'consulta'));
const gasto = z.object({ tipo: z.enum(['gasto', 'ingreso']), fecha: fechaPasada, concepto: texto(120), categoria: opcional(60), monto: montoPositivo, medio, pagado: si, vence: fechaOpcional, nota: opcional(300) })
  .transform((d) => ({ ...d, pagado: d.pagado || d.tipo === 'ingreso' ? d.fecha : '', vence: d.pagado || d.tipo === 'ingreso' ? '' : d.vence }));
gastos.get('/', async (c) => {
  const f = z.object({ desde: fecha, hasta: fecha }).parse(c.req.query());
  return c.json(await db.todos('SELECT * FROM gastos WHERE empresa_id = ? AND fecha BETWEEN ? AND ? ORDER BY fecha DESC, id DESC LIMIT 1000', [c.get('empresa'), f.desde, f.hasta]));
});
gastos.get('/categorias', async (c) => c.json((await db.todos<{ categoria: string }>("SELECT DISTINCT categoria FROM gastos WHERE empresa_id = ? AND categoria <> '' ORDER BY categoria COLLATE NOCASE", [c.get('empresa')])).map((x) => x.categoria)));
gastos.post('/', permitir('admin'), async (c) => c.json({ id: await insertar(db, 'gastos', c.get('empresa'), { ...await leerCuerpo(c, gasto), usuario: c.get('usuario').nombre }) }, 201));
gastos.put('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  const d = await leerCuerpo(c, gasto);
  const antes = await obtener<{ pagado: string }>(db, 'gastos', e, id);
  await actualizar(db, 'gastos', e, id, { ...d, pagado: d.pagado && antes.pagado ? (antes.pagado > d.fecha ? antes.pagado : d.fecha) : d.pagado }); // corregirlo no mueve el día en que se pagó
  await auditar(db, c.get('usuario'), 'Editó un gasto o ingreso', d.concepto);
  return c.json({ ok: true });
});
gastos.post('/:id/pagar', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, z.object({ fecha: fechaPasada, medio }));
  const g = await obtener<{ id: number; fecha: string; pagado: string }>(db, 'gastos', e, idDe(c));
  if (g.pagado) throw new ErrorApi(409, 'Este gasto ya está pagado.');
  if (d.fecha < g.fecha) throw new ErrorApi(422, 'La fecha del pago es anterior al gasto.');
  await actualizar(db, 'gastos', e, g.id, { pagado: d.fecha, medio: d.medio, vence: '' });
  return c.json({ ok: true });
});
gastos.delete('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const g = await obtener<{ id: number; concepto: string }>(db, 'gastos', e, idDe(c));
  await db.correr('DELETE FROM gastos WHERE id = ? AND empresa_id = ?', [g.id, e]);
  await auditar(db, c.get('usuario'), 'Borró un gasto o ingreso', g.concepto);
  return c.json({ ok: true });
});

/** Lo que el negocio debe: compras a crédito y gastos sin pagar. */
export const porPagar = async (empresa: number) => {
  const lista = await db.todos<{ id: number; que: 'compra' | 'gasto'; nombre: string; detalle: string; fecha: string; vence: string; total: number; saldo: number }>(
    `SELECT id, 'compra' que, proveedor nombre, CASE WHEN factura = '' THEN numero ELSE 'Factura ' || factura END detalle, fecha, vence, total, saldo FROM compras WHERE empresa_id = ? AND saldo > 0
     UNION ALL SELECT id, 'gasto', concepto, categoria, fecha, vence, monto, monto FROM gastos WHERE empresa_id = ? AND tipo = 'gasto' AND pagado = '' ORDER BY vence, fecha`, [empresa, empresa]);
  return lista.map((x) => ({ ...x, vencido: x.vence !== '' && x.vence < hoy() }));
};
gastos.get('/por-pagar', async (c) => c.json(await porPagar(c.get('empresa'))));
