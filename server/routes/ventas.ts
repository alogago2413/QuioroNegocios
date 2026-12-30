import { Hono } from 'hono';
import { z } from 'zod';
import { MIL } from '../../shared/dinero.ts';
import { horaLocal, hoy } from '../../shared/fechas.ts';
import { crearCuotas, estadoCuotas, FORMAS, repartir, type Cuota, type Forma } from '../../shared/negocio.ts';
import { fecha, fechaPasada, llave, medio, monto, montoPositivo, opcional, ref, texto } from '../campos.ts';
import { cartera } from '../cartera.ts';
import { insertar, obtener, parecido, siguiente } from '../datos.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { mover } from '../inventario.ts';
import { armarLineas, filaLinea, lineas } from '../lineas.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';
import { facturaDe } from './cotizaciones.ts';

interface Venta { id: number; numero: string; cliente_id: number | null; cliente: string; fecha: string; tipo: 'contado' | 'credito'; total: number; costo: number; prima: number; saldo: number; anulada: string }
export const ventas = new Hono<Entorno>();
const PAGINA = 50;
const rango = z.object({ desde: fecha, hasta: fecha, q: z.string().max(80).default(''), ver: z.enum(['todas', 'contado', 'credito', 'anuladas']).default('todas'), pagina: z.coerce.number().int().min(1).max(10_000).default(1) });

ventas.get('/', async (c) => {
  const f = rango.parse(c.req.query());
  const donde = `empresa_id = ? AND fecha BETWEEN ? AND ? AND (numero LIKE ? ESCAPE '\\' OR cliente LIKE ? ESCAPE '\\')${{ todas: '', contado: " AND tipo = 'contado' AND anulada = ''", credito: " AND tipo = 'credito' AND anulada = ''", anuladas: " AND anulada <> ''" }[f.ver]}`;
  const args = [c.get('empresa'), f.desde, f.hasta, parecido(f.q), parecido(f.q)];
  const r = await db.uno<{ cuantas: number; total: number }>(`SELECT COUNT(*) cuantas, COALESCE(SUM(CASE WHEN anulada = '' THEN total ELSE 0 END), 0) total FROM ventas WHERE ${donde}`, args);
  return c.json({ ...r, paginas: Math.max(1, Math.ceil(r!.cuantas / PAGINA)), lista: await db.todos(`SELECT id, numero, cliente, fecha, hora, tipo, total, saldo, anulada, usuario FROM ventas WHERE ${donde} ORDER BY fecha DESC, id DESC LIMIT ${PAGINA} OFFSET ?`, [...args, (f.pagina - 1) * PAGINA]) });
});
ventas.get('/:id', async (c) => {
  const e = c.get('empresa');
  const v = await obtener<Venta>(db, 'ventas', e, idDe(c));
  const oculto = c.get('usuario').rol === 'vendedor';
  const cuotas = await db.todos<Cuota>('SELECT n, fecha, monto FROM cuotas WHERE venta_id = ? AND empresa_id = ? ORDER BY n', [v.id, e]);
  return c.json({
    ...v, costo: oculto ? 0 : v.costo, contacto: v.cliente_id ? await db.uno('SELECT cedula, telefono, correo, direccion FROM clientes WHERE id = ? AND empresa_id = ?', [v.cliente_id, e]) : null,
    lineas: (await db.todos<{ costo: number }>('SELECT id, producto_id, codigo, nombre, unidad, cantidad, precio, descuento, tasa, impuesto, total, costo FROM venta_lineas WHERE venta_id = ? AND empresa_id = ? ORDER BY id', [v.id, e])).map((l) => (oculto ? { ...l, costo: 0 } : l)),
    cuotas: v.anulada ? [] : estadoCuotas(cuotas, v.total - v.prima - v.saldo, hoy()),
    cobros: await db.todos('SELECT c.id, c.fecha, c.monto, c.medio, c.anulado, c.recibo_id, r.numero recibo FROM cobros c LEFT JOIN recibos r ON r.id = c.recibo_id WHERE c.venta_id = ? AND c.empresa_id = ? ORDER BY c.id', [v.id, e]),
  });
});

const nueva = z.object({
  llave, cliente_id: ref.nullable().default(null), fecha: fechaPasada.optional(), tipo: z.enum(['contado', 'credito']), medio, nota: opcional(300), lineas,
  prima: monto.default(0), forma: z.enum(Object.keys(FORMAS) as [Forma, ...Forma[]]).default('unico'), cuotas: z.number().int().min(1).max(120).default(1), primera: fecha.optional(), cotizacion_id: ref.nullable().default(null),
});
ventas.post('/', permitir('admin', 'vendedor'), async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const d = await leerCuerpo(c, nueva);
  const dia = u.rol === 'admin' ? d.fecha ?? hoy() : hoy(); // solo el administrador registra ventas de otro día
  const r = await transaccion(async (t) => {
    const repetida = await t.uno<{ id: number; numero: string }>('SELECT id, numero FROM ventas WHERE empresa_id = ? AND llave = ?', [e, d.llave]);
    if (repetida) return repetida;
    if (d.cotizacion_id) {
      await obtener(t, 'cotizaciones', e, d.cotizacion_id);
      if (await facturaDe(t, d.cotizacion_id)) throw new ErrorApi(409, 'Esa cotización ya se facturó.');
    }
    const cfg = (await t.uno<{ cobra_iva: number; vende_sin_existencia: number }>('SELECT cobra_iva, vende_sin_existencia FROM empresas WHERE id = ?', [e]))!;
    const x = await armarLineas(t, e, d.lineas.map((l) => ({ ...l, tasa: undefined })), Boolean(cfg.cobra_iva)); // al vender, el IVA es siempre el del producto
    const cliente = d.cliente_id ? await obtener<{ id: number; nombre: string; limite: number; activo: number }>(t, 'clientes', e, d.cliente_id) : null;
    const credito = d.tipo === 'credito';
    if (credito) {
      if (!cliente) throw new ErrorApi(422, 'Para vender a crédito debe escoger el cliente.');
      if (!cliente.activo) throw new ErrorApi(409, 'Ese cliente está desactivado.');
      if (d.prima >= x.total) throw new ErrorApi(422, 'La prima cubre todo el total: registre la venta de contado.');
      if (!d.primera || d.primera < dia) throw new ErrorApi(422, 'La fecha del primer pago no puede ser anterior a la venta.');
      const debe = (await t.uno<{ s: number }>('SELECT COALESCE(SUM(saldo), 0) s FROM ventas WHERE empresa_id = ? AND cliente_id = ?', [e, cliente.id]))!.s;
      if (cliente.limite && debe + x.total - d.prima > cliente.limite) throw new ErrorApi(409, `${cliente.nombre} pasaría su límite de crédito. El administrador puede cambiarlo en su ficha.`);
    }
    const saldo = credito ? x.total - d.prima : 0;
    if (credito && d.forma !== 'unico' && d.cuotas > saldo) throw new ErrorApi(422, 'Son demasiados pagos para ese monto.');
    const costos = x.lineas.map((l) => Math.round(l.p.costo * l.cantidad / MIL));
    const numero = await siguiente(t, e, 'sig_factura');
    const id = await insertar(t, 'ventas', e, {
      numero, llave: d.llave, cliente_id: cliente?.id ?? null, cliente: cliente?.nombre ?? 'Cliente de contado', fecha: dia, hora: horaLocal(), tipo: d.tipo, forma: credito ? d.forma : '', subtotal: x.subtotal, descuento: x.descuento, impuesto: x.impuesto,
      total: x.total, costo: costos.reduce((s, n) => s + n, 0), prima: credito ? d.prima : 0, saldo, nota: d.nota, user_id: u.id, usuario: u.nombre,
    });
    for (const [i, l] of x.lineas.entries()) {
      if (!l.p.activo) throw new ErrorApi(409, `${l.p.nombre} está desactivado.`);
      await insertar(t, 'venta_lineas', e, { venta_id: id, ...filaLinea(l, costos[i]!) });
      if (l.p.inventario) await mover(t, e, u, l.p.id, -l.cantidad, 'venta', { detalle: numero, venta_id: id, negativo: Boolean(cfg.vende_sin_existencia) });
    }
    const entra = credito ? d.prima : x.total;
    if (entra) await insertar(t, 'cobros', e, { venta_id: id, fecha: dia, monto: entra, medio: d.medio });
    if (saldo) for (const q of crearCuotas(saldo, d.forma, d.cuotas, d.primera!)) await insertar(t, 'cuotas', e, { venta_id: id, ...q });
    if (d.cotizacion_id) await t.correr('UPDATE cotizaciones SET venta_id = ? WHERE id = ? AND empresa_id = ?', [id, d.cotizacion_id, e]);
    return { id, numero };
  });
  return c.json(r, 201);
});

/** La factura no se borra: queda anulada, el inventario vuelve y su dinero deja de contar. */
ventas.post('/:id/anular', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: texto(200) }));
  await transaccion(async (t) => {
    const v = await obtener<Venta>(t, 'ventas', e, idDe(c));
    if (v.anulada) throw new ErrorApi(409, 'Esta factura ya está anulada.');
    if (await t.uno('SELECT 1 x FROM cobros WHERE venta_id = ? AND recibo_id IS NOT NULL AND anulado = 0', [v.id])) throw new ErrorApi(409, 'Tiene abonos. Anule primero sus recibos.');
    for (const m of await t.todos<{ producto_id: number; cantidad: number }>("SELECT producto_id, -SUM(cantidad) cantidad FROM movimientos WHERE venta_id = ? AND empresa_id = ? AND tipo = 'venta' GROUP BY producto_id", [v.id, e])) {
      await mover(t, e, u, m.producto_id, m.cantidad, 'anula_venta', { detalle: v.numero, venta_id: v.id });
    }
    await t.correr('UPDATE cobros SET anulado = 1 WHERE venta_id = ? AND empresa_id = ?', [v.id, e]);
    await t.correr('UPDATE ventas SET anulada = ?, motivo = ?, saldo = 0 WHERE id = ? AND empresa_id = ?', [new Date().toISOString(), motivo, v.id, e]);
    await auditar(t, u, 'Anuló la factura', `${v.numero}: ${motivo}`);
  });
  return c.json({ ok: true });
});

/** Abonos de clientes. Con `venta_id` va a esa factura; sin ella, se reparte entre todas: primero lo que vence antes. */
export const cobranza = new Hono<Entorno>();
cobranza.get('/', async (c) => c.json(await cartera(db, c.get('empresa'), hoy())));
cobranza.post('/', permitir('admin', 'vendedor'), async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const d = await leerCuerpo(c, z.object({ llave, cliente_id: ref, venta_id: ref.nullable().default(null), fecha: fechaPasada.optional(), monto: montoPositivo, medio, nota: opcional(300) }));
  const dia = u.rol === 'admin' ? d.fecha ?? hoy() : hoy();
  const r = await transaccion(async (t) => {
    const repetido = await t.uno<{ id: number }>('SELECT id FROM recibos WHERE empresa_id = ? AND llave = ?', [e, d.llave]);
    if (repetido) return repetido;
    const cliente = await obtener<{ id: number; nombre: string }>(t, 'clientes', e, d.cliente_id);
    const deben = await cartera(t, e, hoy(), cliente.id);
    const elegidas = d.venta_id ? deben.filter((v) => v.id === d.venta_id) : deben;
    const debe = elegidas.reduce((s, v) => s + v.saldo, 0);
    if (!debe) throw new ErrorApi(409, 'No hay saldo pendiente.');
    if (d.monto > debe) throw new ErrorApi(422, 'El abono es mayor que lo que debe.');
    if (elegidas.some((v) => v.fecha > dia)) throw new ErrorApi(422, 'La fecha del abono es anterior a la factura.');
    const antes = deben.reduce((s, v) => s + v.saldo, 0);
    const id = await insertar(t, 'recibos', e, { numero: await siguiente(t, e, 'sig_recibo'), llave: d.llave, cliente_id: cliente.id, cliente: cliente.nombre, fecha: dia, monto: d.monto, medio: d.medio, saldo_antes: antes, saldo_despues: antes - d.monto, nota: d.nota, usuario: u.nombre });
    for (const [venta_id, parte] of repartir(elegidas, d.monto)) {
      await insertar(t, 'cobros', e, { venta_id, recibo_id: id, fecha: dia, monto: parte, medio: d.medio });
      await t.correr('UPDATE ventas SET saldo = saldo - ? WHERE id = ? AND empresa_id = ?', [parte, venta_id, e]);
    }
    return { id };
  });
  return c.json(r, 201);
});
cobranza.get('/recibos/:id', async (c) => {
  const e = c.get('empresa');
  const r = await obtener<{ id: number }>(db, 'recibos', e, idDe(c));
  return c.json({ ...r, aplicado: await db.todos('SELECT v.id, v.numero, c.monto FROM cobros c JOIN ventas v ON v.id = c.venta_id WHERE c.recibo_id = ? AND c.empresa_id = ? ORDER BY c.id', [r.id, e]) });
});
cobranza.post('/recibos/:id/anular', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  await transaccion(async (t) => {
    const r = await obtener<{ id: number; numero: string; anulado: string }>(t, 'recibos', e, idDe(c));
    if (r.anulado) throw new ErrorApi(409, 'Este recibo ya está anulado.');
    for (const k of await t.todos<{ venta_id: number; monto: number }>('SELECT venta_id, monto FROM cobros WHERE recibo_id = ? AND empresa_id = ? AND anulado = 0', [r.id, e])) await t.correr('UPDATE ventas SET saldo = saldo + ? WHERE id = ? AND empresa_id = ?', [k.monto, k.venta_id, e]);
    await t.correr('UPDATE cobros SET anulado = 1 WHERE recibo_id = ? AND empresa_id = ?', [r.id, e]);
    await t.correr('UPDATE recibos SET anulado = ? WHERE id = ? AND empresa_id = ?', [new Date().toISOString(), r.id, e]);
    await auditar(t, c.get('usuario'), 'Anuló el recibo', r.numero);
  });
  return c.json({ ok: true });
});
