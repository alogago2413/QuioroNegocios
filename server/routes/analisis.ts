import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { MIL } from '../../shared/dinero.ts';
import { cuantosDias, hoy, mesDe, mesesEntre, sumarDias, sumarMeses } from '../../shared/fechas.ts';
import { MEDIOS, nombreTasa, type Medio } from '../../shared/negocio.ts';
import { fecha } from '../campos.ts';
import { cartera } from '../cartera.ts';
import { db } from '../db.ts';
import { ErrorApi } from '../errores.ts';
import { permitir, type Entorno } from '../seguridad.ts';
import { porPagar } from './compras.ts';

export const analisis = new Hono<Entorno>();
const suma = <T,>(l: T[], f: (x: T) => number) => l.reduce((t, x) => t + f(x), 0);

analisis.get('/resumen', async (c) => {
  const e = c.get('empresa');
  const u = c.get('usuario');
  const dia = hoy();
  const vendedor = u.rol === 'vendedor';
  // Quien vende ve sus propias ventas; las cifras del negocio son del administrador.
  const mias = vendedor ? ' AND empleado_id = (SELECT id FROM empleados WHERE user_id = ?)' : '';
  const args = (...x: (string | number)[]) => [e, ...x, ...(vendedor ? [u.id] : [])];
  const cobrar = await cartera(db, e, dia);
  const comun = {
    hoy: await db.uno(`SELECT COALESCE(SUM(devuelve_id IS NULL), 0) cuantas, COALESCE(SUM(total), 0) total FROM ventas WHERE empresa_id = ? AND anulada = '' AND fecha = ?${mias}`, args(dia)),
    ultimas: await db.todos(`SELECT id, numero, cliente, fecha, hora, tipo, total, saldo FROM ventas WHERE empresa_id = ? AND anulada = '' AND devuelve_id IS NULL${mias} ORDER BY fecha DESC, id DESC LIMIT 6`, args()),
    cobrar: { total: suma(cobrar, (v) => v.saldo), vencido: suma(cobrar, (v) => v.vencido), atrasados: cobrar.filter((v) => v.vencido > 0).slice(0, 6) },
    bajos: await db.todos('SELECT id, nombre, unidad, existencia, minimo FROM productos WHERE empresa_id = ? AND activo = 1 AND inventario = 1 AND existencia <= minimo ORDER BY existencia > 0, nombre COLLATE NOCASE LIMIT 8', [e]),
    cuantos_bajos: (await db.uno<{ n: number }>('SELECT COUNT(*) n FROM productos WHERE empresa_id = ? AND activo = 1 AND inventario = 1 AND existencia <= minimo', [e]))!.n,
    productos: (await db.uno<{ n: number }>('SELECT COUNT(*) n FROM productos WHERE empresa_id = ?', [e]))!.n,
  };
  if (vendedor) return c.json(comun);
  const desde = sumarMeses(mesDe(dia), -5);
  const ventas = await db.todos<{ mes: string; venta: number; neto: number; costo: number }>("SELECT substr(fecha, 1, 7) mes, SUM(total) venta, SUM(subtotal) neto, SUM(costo) costo FROM ventas WHERE empresa_id = ? AND anulada = '' AND fecha >= ? GROUP BY 1", [e, `${desde}-01`]);
  const gastos = await db.todos<{ mes: string; monto: number }>("SELECT substr(fecha, 1, 7) mes, SUM(CASE WHEN tipo = 'gasto' THEN monto ELSE -monto END) monto FROM gastos WHERE empresa_id = ? AND fecha >= ? GROUP BY 1", [e, `${desde}-01`]);
  const meses = mesesEntre(desde, mesDe(dia)).map((mes) => {
    const v = ventas.find((x) => x.mes === mes);
    return { mes, ventas: v?.venta ?? 0, utilidad: (v?.neto ?? 0) - (v?.costo ?? 0) - (gastos.find((x) => x.mes === mes)?.monto ?? 0) };
  });
  const debe = await porPagar(e);
  return c.json({ ...comun, meses, pagar: { total: suma(debe, (x) => x.saldo), vencido: suma(debe.filter((x) => x.vencido), (x) => x.saldo), lista: debe.slice(0, 6) } });
});

const negocio = permitir('admin', 'consulta');

/** Cómo fue cambiando la venta: por día si son pocas fechas, por mes si son muchas. */
async function evolucion(e: number, desde: string, hasta: string) {
  const dias = cuantosDias(desde, hasta);
  const largo = dias <= 31 ? 10 : 7;
  const a = [largo, e, desde, hasta];
  const [v, g] = await Promise.all([
    db.todos<{ mes: string; ventas: number; margen: number }>("SELECT substr(fecha, 1, ?) mes, SUM(total) ventas, SUM(subtotal - costo) margen FROM ventas WHERE empresa_id = ? AND fecha BETWEEN ? AND ? AND anulada = '' GROUP BY 1", a),
    db.todos<{ mes: string; monto: number }>("SELECT substr(fecha, 1, ?) mes, SUM(CASE WHEN tipo = 'gasto' THEN monto ELSE -monto END) monto FROM gastos WHERE empresa_id = ? AND fecha BETWEEN ? AND ? GROUP BY 1", a),
  ]);
  const puntos = largo === 10 ? Array.from({ length: dias }, (_, i) => sumarDias(desde, i)) : mesesEntre(mesDe(desde), mesDe(hasta));
  return puntos.map((mes) => { const x = v.find((y) => y.mes === mes); return { mes, ventas: x?.ventas ?? 0, utilidad: (x?.margen ?? 0) - (g.find((y) => y.mes === mes)?.monto ?? 0) }; });
}
/** Lo que se acaba pronto según lo vendido en 30 días, y lo que lleva 60 días sin venderse. */
async function existencias(e: number) {
  const dia = hoy();
  const [pronto, quietos] = await Promise.all([
    db.todos<{ id: number; nombre: string; unidad: string; existencia: number; vendido: number }>(`SELECT p.id, p.nombre, p.unidad, p.existencia, SUM(l.cantidad) vendido FROM venta_lineas l JOIN ventas v ON v.id = l.venta_id JOIN productos p ON p.id = l.producto_id
      WHERE v.empresa_id = ? AND v.fecha > ? AND v.anulada = '' AND p.activo = 1 AND p.inventario = 1 GROUP BY p.id HAVING vendido > 0 AND p.existencia * 30 <= vendido * 10 ORDER BY 1.0 * p.existencia / vendido, vendido DESC LIMIT 10`, [e, sumarDias(dia, -30)]),
    db.todos<{ id: number; nombre: string; unidad: string; existencia: number; valor: number }>(`SELECT p.id, p.nombre, p.unidad, p.existencia, CAST(ROUND(p.existencia * p.costo / ${MIL}.0) AS INTEGER) valor FROM productos p WHERE p.empresa_id = ? AND p.activo = 1 AND p.inventario = 1 AND p.existencia > 0
      AND NOT EXISTS (SELECT 1 FROM venta_lineas l JOIN ventas v ON v.id = l.venta_id WHERE l.producto_id = p.id AND l.cantidad > 0 AND v.anulada = '' AND v.fecha > ?)
      AND EXISTS (SELECT 1 FROM movimientos m WHERE m.producto_id = p.id AND m.fecha <= ?) ORDER BY valor DESC LIMIT 10`, [e, sumarDias(dia, -60), sumarDias(dia, -60)]),
  ]);
  return { pronto: pronto.map((p) => ({ ...p, dias: Math.floor(Math.max(p.existencia, 0) * 30 / p.vendido), comprar: p.vendido - Math.max(p.existencia, 0) })), quietos };
}

/** Lo que entró y salió de verdad en un día, por forma de pago. Sirve para cuadrar la caja. */
analisis.get('/caja', negocio, async (c) => {
  const e = c.get('empresa');
  const dia = fecha.parse(c.req.query('fecha'));
  const lista = await db.todos<{ clase: string; id: number; nombre: string; detalle: string; medio: Medio; monto: number }>(
    `SELECT CASE WHEN c.recibo_id IS NOT NULL THEN 'abono' WHEN v.tipo = 'credito' THEN 'prima' ELSE 'venta' END clase, v.id, v.cliente nombre, v.numero detalle, c.medio, c.monto FROM cobros c JOIN ventas v ON v.id = c.venta_id WHERE c.empresa_id = ? AND c.fecha = ? AND c.anulado = 0
     UNION ALL SELECT 'devolucion', id, cliente, numero, medio_reembolso, -reembolso FROM ventas WHERE empresa_id = ? AND fecha = ? AND reembolso > 0 AND anulada = ''
     UNION ALL SELECT tipo, id, concepto, categoria, medio, CASE WHEN tipo = 'gasto' THEN -monto ELSE monto END FROM gastos WHERE empresa_id = ? AND pagado = ?
     UNION ALL SELECT 'pago', k.id, k.proveedor, k.numero, p.medio, -p.monto FROM pagos p JOIN compras k ON k.id = p.compra_id WHERE p.empresa_id = ? AND p.fecha = ? AND p.anulado = 0`, [e, dia, e, dia, e, dia, e, dia]);
  const medios = (Object.keys(MEDIOS) as Medio[]).map((medio) => { const l = lista.filter((x) => x.medio === medio); return { medio, entra: suma(l.filter((x) => x.monto > 0), (x) => x.monto), sale: -suma(l.filter((x) => x.monto < 0), (x) => x.monto) }; }).filter((m) => m.entra || m.sale);
  return c.json({ lista, medios, credito: (await db.uno<{ t: number }>("SELECT COALESCE(SUM(total - prima), 0) t FROM ventas WHERE empresa_id = ? AND fecha = ? AND tipo = 'credito' AND anulada = ''", [e, dia]))!.t });
});

const rango = (c: Context) => {
  const f = z.object({ desde: fecha, hasta: fecha }).parse(c.req.query());
  if (f.desde > f.hasta) throw new ErrorApi(422, 'La fecha inicial es posterior a la final.');
  return f;
};
/** Las ventas de cada quien, ya sin lo devuelto ni lo anulado. */
const POR_VENDEDOR = `SELECT v.empleado_id id, COALESCE(p.nombre, MAX(v.vendedor)) nombre, SUM(v.devuelve_id IS NULL) cuantas, SUM(v.total) total, COALESCE(SUM(CASE WHEN v.tipo = 'contado' THEN v.total END), 0) contado, COALESCE(SUM(CASE WHEN v.tipo = 'credito' THEN v.total END), 0) credito,
  SUM(v.descuento) descuento, COALESCE(-SUM(CASE WHEN v.devuelve_id IS NOT NULL THEN v.total END), 0) devuelto, SUM(v.subtotal - v.costo) ganancia, COALESCE(SUM(v.saldo), 0) pendiente
  FROM ventas v LEFT JOIN empleados p ON p.id = v.empleado_id WHERE v.empresa_id = ? AND v.fecha BETWEEN ? AND ? AND v.anulada = '' GROUP BY v.empleado_id ORDER BY total DESC`;
const porVendedor = (e: number, desde: string, hasta: string) => db.todos(POR_VENDEDOR, [e, desde, hasta]);
analisis.get('/reportes/vendedores', negocio, async (c) => { const { desde, hasta } = rango(c); return c.json(await porVendedor(c.get('empresa'), desde, hasta)); });
analisis.get('/reportes', negocio, async (c) => {
  const e = c.get('empresa');
  const { desde, hasta } = rango(c);
  const a = [e, desde, hasta];
  const v = (await db.uno<{ cuantas: number; total: number; neto: number; impuesto: number; costo: number; descuento: number; credito: number; devuelto: number }>(`SELECT COALESCE(SUM(devuelve_id IS NULL), 0) cuantas, COALESCE(-SUM(CASE WHEN devuelve_id IS NOT NULL THEN total END), 0) devuelto, COALESCE(SUM(total), 0) total, COALESCE(SUM(subtotal), 0) neto, COALESCE(SUM(impuesto), 0) impuesto, COALESCE(SUM(costo), 0) costo, COALESCE(SUM(descuento), 0) descuento,
    COALESCE(SUM(CASE WHEN tipo = 'credito' THEN total ELSE 0 END), 0) credito FROM ventas WHERE empresa_id = ? AND fecha BETWEEN ? AND ? AND anulada = ''`, a))!;
  const g = (await db.uno<{ gastos: number; ingresos: number }>("SELECT COALESCE(SUM(CASE WHEN tipo = 'gasto' THEN monto END), 0) gastos, COALESCE(SUM(CASE WHEN tipo = 'ingreso' THEN monto END), 0) ingresos FROM gastos WHERE empresa_id = ? AND fecha BETWEEN ? AND ?", a))!;
  const lineas = `FROM venta_lineas l JOIN ventas v ON v.id = l.venta_id JOIN productos p ON p.id = l.producto_id WHERE l.empresa_id = ? AND v.fecha BETWEEN ? AND ? AND v.anulada = ''`;
  const dias = cuantosDias(desde, hasta);
  const previo = await db.uno<{ total: number; margen: number; gastos: number }>(`SELECT COALESCE(SUM(total), 0) total, COALESCE(SUM(subtotal - costo), 0) margen, (SELECT COALESCE(SUM(CASE WHEN tipo = 'gasto' THEN monto ELSE -monto END), 0) FROM gastos WHERE empresa_id = ?1 AND fecha BETWEEN ?2 AND ?3) gastos
    FROM ventas WHERE empresa_id = ?1 AND fecha BETWEEN ?2 AND ?3 AND anulada = ''`, [e, sumarDias(desde, -dias), sumarDias(desde, -1)]);
  return c.json({
    ...(await existencias(e)), evolucion: await evolucion(e, desde, hasta), anterior: { total: previo!.total, utilidad: previo!.margen - previo!.gastos },
    semana: await db.todos("SELECT CAST(strftime('%w', fecha) AS INTEGER) dia, SUM(total) total, SUM(devuelve_id IS NULL) cuantas FROM ventas WHERE empresa_id = ? AND fecha BETWEEN ? AND ? AND anulada = '' GROUP BY 1 ORDER BY total DESC", a),
    ventas: v, ...g, utilidad: v.neto - v.costo - g.gastos + g.ingresos,
    productos: await db.todos(`SELECT p.id, p.nombre, p.unidad, SUM(l.cantidad) cantidad, SUM(l.total) total, SUM(l.total - l.impuesto - l.costo) ganancia ${lineas} GROUP BY p.id ORDER BY total DESC LIMIT 50`, a),
    categorias: await db.todos(`SELECT (SELECT k.nombre FROM categorias k WHERE k.id = p.categoria_id) nombre, SUM(l.total) total ${lineas} GROUP BY p.categoria_id ORDER BY total DESC`, a),
    vendedores: await porVendedor(e, desde, hasta),
    gastos_categoria: await db.todos("SELECT categoria nombre, SUM(monto) total FROM gastos WHERE empresa_id = ? AND fecha BETWEEN ? AND ? AND tipo = 'gasto' GROUP BY categoria ORDER BY total DESC", a),
    iva_ventas: await db.todos("SELECT l.tasa, SUM(l.total - l.impuesto) base, SUM(l.impuesto) impuesto FROM venta_lineas l JOIN ventas v ON v.id = l.venta_id WHERE l.empresa_id = ? AND v.fecha BETWEEN ? AND ? AND v.anulada = '' GROUP BY l.tasa ORDER BY l.tasa DESC", a),
    iva_compras: await db.todos("SELECT l.tasa, SUM(l.total - l.impuesto) base, SUM(l.impuesto) impuesto FROM compra_lineas l JOIN compras k ON k.id = l.compra_id WHERE l.empresa_id = ? AND k.fecha BETWEEN ? AND ? AND k.anulada = '' GROUP BY l.tasa ORDER BY l.tasa DESC", a),
    // La existencia es la de hoy, no la de las fechas escogidas.
    inventario: await db.uno(`SELECT COUNT(*) productos, COALESCE(SUM(CAST(ROUND(existencia * costo / ${MIL}.0) AS INTEGER)), 0) costo, COALESCE(SUM(CAST(ROUND(existencia * precio / ${MIL}.0) AS INTEGER)), 0) venta FROM productos WHERE empresa_id = ? AND activo = 1 AND inventario = 1 AND existencia > 0`, [e]),
  });
});

/** Un texto que empieza con = + - @ lo ejecutaría Excel como fórmula. */
const celda = (x: unknown) => { const t = typeof x === 'number' ? String(x).replace('.', ',') : String(x ?? '').replace(/^[=+\-@\t\r]/, "'$&"); return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
type Fila = Record<'subtotal' | 'impuesto' | 'total' | 'costo' | 'saldo' | 'monto' | 'existencia' | 'minimo' | 'precio' | 'tasa' | 'activo' | 'devuelve_id' | 'cuantas' | 'contado' | 'credito' | 'descuento' | 'devuelto' | 'ganancia' | 'pendiente', number>
  & Record<'numero' | 'fecha' | 'cliente' | 'tipo' | 'usuario' | 'vendedor' | 'anulada' | 'factura' | 'proveedor' | 'concepto' | 'categoria' | 'pagado' | 'codigo' | 'barras' | 'nombre' | 'unidad', string> & { medio: Medio };
const EXPORTA: Record<string, { sql: string; fechas: boolean; columnas: [string, (f: Fila) => unknown][] }> = {
  ventas: { fechas: true, sql: 'SELECT * FROM ventas WHERE empresa_id = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, id', columnas: [['Número', (f) => f.numero], ['Fecha', (f) => f.fecha], ['Cliente', (f) => f.cliente], ['Tipo', (f) => (f.devuelve_id ? 'devolución' : f.tipo)], ['Sin IVA', (f) => f.subtotal / 100], ['IVA', (f) => f.impuesto / 100], ['Total', (f) => f.total / 100], ['Costo', (f) => f.costo / 100], ['Saldo', (f) => f.saldo / 100], ['Vendedor', (f) => f.vendedor], ['Registró', (f) => f.usuario], ['Estado', (f) => (f.anulada ? 'Anulada' : 'Vigente')]] },
  compras: { fechas: true, sql: 'SELECT * FROM compras WHERE empresa_id = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, id', columnas: [['Número', (f) => f.numero], ['Factura', (f) => f.factura], ['Fecha', (f) => f.fecha], ['Proveedor', (f) => f.proveedor], ['Tipo', (f) => f.tipo], ['Sin IVA', (f) => f.subtotal / 100], ['IVA', (f) => f.impuesto / 100], ['Total', (f) => f.total / 100], ['Saldo', (f) => f.saldo / 100], ['Estado', (f) => (f.anulada ? 'Anulada' : 'Vigente')]] },
  gastos: { fechas: true, sql: 'SELECT * FROM gastos WHERE empresa_id = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, id', columnas: [['Fecha', (f) => f.fecha], ['Tipo', (f) => f.tipo], ['Concepto', (f) => f.concepto], ['Categoría', (f) => f.categoria], ['Monto', (f) => f.monto / 100], ['Forma de pago', (f) => MEDIOS[f.medio]], ['Pagado', (f) => f.pagado]] },
  vendedores: { fechas: true, sql: POR_VENDEDOR, columnas: [['Vendedor', (f) => f.nombre], ['Facturas', (f) => f.cuantas], ['Contado', (f) => f.contado / 100], ['Crédito', (f) => f.credito / 100], ['Descuentos', (f) => f.descuento / 100], ['Devuelto', (f) => f.devuelto / 100], ['Total', (f) => f.total / 100], ['Ganancia', (f) => f.ganancia / 100], ['Por cobrar', (f) => f.pendiente / 100]] },
  inventario: { fechas: false, sql: 'SELECT p.*, k.nombre categoria FROM productos p JOIN categorias k ON k.id = p.categoria_id WHERE p.empresa_id = ? ORDER BY p.nombre COLLATE NOCASE', columnas: [['Código', (f) => f.codigo], ['Código de barras', (f) => f.barras], ['Producto', (f) => f.nombre], ['Categoría', (f) => f.categoria], ['Unidad', (f) => f.unidad], ['Existencia', (f) => f.existencia / MIL], ['Mínimo', (f) => f.minimo / MIL], ['Costo', (f) => f.costo / 100], ['Precio', (f) => f.precio / 100], ['IVA', (f) => nombreTasa(f.tasa)], ['Activo', (f) => (f.activo ? 'Sí' : 'No')]] },
};
analisis.get('/exportar/:que', negocio, async (c) => {
  const que = c.req.param('que');
  const x = Object.hasOwn(EXPORTA, que) ? EXPORTA[que] : undefined;
  if (!x) throw new ErrorApi(404, 'Ese archivo no existe.');
  const f = x.fechas ? rango(c) : null;
  const filas = await db.todos<Fila>(x.sql, [c.get('empresa'), ...(f ? [f.desde, f.hasta] : [])]);
  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="${que}${f ? `-${f.desde}-a-${f.hasta}` : `-${hoy()}`}.csv"`);
  return c.body(`\uFEFF${[x.columnas.map(([t]) => t), ...filas.map((r) => x.columnas.map(([, v]) => v(r)))].map((r) => r.map(celda).join(';')).join('\r\n')}\r\n`);
});
