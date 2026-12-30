import { Hono } from 'hono';
import { z } from 'zod';
import { hoy } from '../../shared/fechas.ts';
import { fecha, llave, opcional, ref, texto } from '../campos.ts';
import { actualizar, insertar, obtener, parecido, siguiente } from '../datos.ts';
import { db, transaccion, type Consultas } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { armarLineas, filaLinea, lineas } from '../lineas.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';

export const cotizaciones = new Hono<Entorno>();
const PAGINA = 50;
/** La factura vigente de una cotización. Si se anuló, la cotización se puede volver a facturar. */
export const facturaDe = (q: Consultas, id: number) => q.uno<{ id: number; numero: string }>("SELECT v.id, v.numero FROM cotizaciones c JOIN ventas v ON v.id = c.venta_id AND v.anulada = '' WHERE c.id = ?", [id]);
const estado = "CASE WHEN v.id IS NOT NULL THEN 'facturada' WHEN c.vence < ? THEN 'vencida' ELSE 'pendiente' END";

cotizaciones.get('/', async (c) => {
  const f = z.object({ q: z.string().max(80).default(''), ver: z.enum(['todas', 'pendiente', 'facturada', 'vencida']).default('todas'), pagina: z.coerce.number().int().min(1).max(10_000).default(1) }).parse(c.req.query());
  const desde = `FROM (SELECT c.id, c.numero, c.cliente, c.fecha, c.vence, c.total, c.usuario, ${estado} estado FROM cotizaciones c LEFT JOIN ventas v ON v.id = c.venta_id AND v.anulada = '' WHERE c.empresa_id = ?) WHERE (numero LIKE ? ESCAPE '\\' OR cliente LIKE ? ESCAPE '\\') AND ? IN ('todas', estado)`;
  const args = [hoy(), c.get('empresa'), parecido(f.q), parecido(f.q), f.ver];
  const r = await db.uno<{ cuantas: number; total: number }>(`SELECT COUNT(*) cuantas, COALESCE(SUM(total), 0) total ${desde}`, args);
  return c.json({ ...r, paginas: Math.max(1, Math.ceil(r!.cuantas / PAGINA)), lista: await db.todos(`SELECT * ${desde} ORDER BY id DESC LIMIT ${PAGINA} OFFSET ?`, [...args, (f.pagina - 1) * PAGINA]) });
});
cotizaciones.get('/:id', async (c) => {
  const e = c.get('empresa');
  const q = await obtener<{ id: number; cliente_id: number | null; vence: string }>(db, 'cotizaciones', e, idDe(c));
  const factura = await facturaDe(db, q.id) ?? null;
  return c.json({
    ...q, factura, estado: factura ? 'facturada' : q.vence < hoy() ? 'vencida' : 'pendiente',
    contacto: q.cliente_id ? await db.uno('SELECT cedula, telefono, correo, direccion FROM clientes WHERE id = ? AND empresa_id = ?', [q.cliente_id, e]) : null,
    lineas: await db.todos('SELECT id, producto_id, codigo, nombre, unidad, cantidad, precio, descuento, tasa, impuesto, total FROM cotizacion_lineas WHERE cotizacion_id = ? AND empresa_id = ? ORDER BY id', [q.id, e]),
  });
});

const datos = z.object({ cliente_id: ref.nullable().default(null), cliente: texto(120), vence: fecha.refine((f) => f >= hoy(), 'no puede ser una fecha pasada'), nota: opcional(300), lineas });
/** Calcula los montos con los productos de la empresa; de la pantalla solo se toman cantidades, precios y descuentos. */
async function armar(t: Consultas, e: number, d: z.output<typeof datos>) {
  const cfg = (await t.uno<{ cobra_iva: number }>('SELECT cobra_iva FROM empresas WHERE id = ?', [e]))!;
  const x = await armarLineas(t, e, d.lineas.map((l) => ({ ...l, tasa: undefined })), Boolean(cfg.cobra_iva));
  const inactivo = x.lineas.find((l) => !l.p.activo);
  if (inactivo) throw new ErrorApi(409, `${inactivo.p.nombre} está desactivado.`);
  const cliente = d.cliente_id ? (await obtener<{ nombre: string }>(t, 'clientes', e, d.cliente_id)).nombre : d.cliente;
  return { fila: { cliente_id: d.cliente_id, cliente, vence: d.vence, nota: d.nota, subtotal: x.subtotal, descuento: x.descuento, impuesto: x.impuesto, total: x.total }, lineas: x.lineas };
}
async function guardarLineas(t: Consultas, e: number, id: number, lista: Awaited<ReturnType<typeof armar>>['lineas']) {
  for (const l of lista) { const { costo: _, ...fila } = filaLinea(l, 0); await insertar(t, 'cotizacion_lineas', e, { cotizacion_id: id, ...fila }); }
}
async function sinFacturar(t: Consultas, e: number, id: number) {
  const q = await obtener<{ id: number; numero: string }>(t, 'cotizaciones', e, id);
  if (await facturaDe(t, id)) throw new ErrorApi(409, 'Esta cotización ya se facturó.');
  return q;
}
cotizaciones.post('/', permitir('admin', 'vendedor'), async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, datos.extend({ llave }));
  const r = await transaccion(async (t) => {
    const repetida = await t.uno<{ id: number; numero: string }>('SELECT id, numero FROM cotizaciones WHERE empresa_id = ? AND llave = ?', [e, d.llave]);
    if (repetida) return repetida;
    const x = await armar(t, e, d);
    const numero = await siguiente(t, e, 'sig_cotizacion');
    const id = await insertar(t, 'cotizaciones', e, { numero, llave: d.llave, fecha: hoy(), ...x.fila, usuario: c.get('usuario').nombre });
    await guardarLineas(t, e, id, x.lineas);
    return { id, numero };
  });
  return c.json(r, 201);
});
cotizaciones.put('/:id', permitir('admin', 'vendedor'), async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, datos);
  const q = await transaccion(async (t) => {
    const q = await sinFacturar(t, e, idDe(c));
    const x = await armar(t, e, d);
    await actualizar(t, 'cotizaciones', e, q.id, x.fila);
    await t.correr('DELETE FROM cotizacion_lineas WHERE cotizacion_id = ? AND empresa_id = ?', [q.id, e]);
    await guardarLineas(t, e, q.id, x.lineas);
    return { id: q.id, numero: q.numero };
  });
  return c.json(q);
});
cotizaciones.delete('/:id', permitir('admin', 'vendedor'), async (c) => {
  const e = c.get('empresa');
  await transaccion(async (t) => {
    const q = await sinFacturar(t, e, idDe(c));
    await t.correr('DELETE FROM cotizacion_lineas WHERE cotizacion_id = ? AND empresa_id = ?', [q.id, e]);
    await t.correr('DELETE FROM cotizaciones WHERE id = ? AND empresa_id = ?', [q.id, e]);
    await auditar(t, c.get('usuario'), 'Borró una cotización', q.numero);
  });
  return c.json({ ok: true });
});
