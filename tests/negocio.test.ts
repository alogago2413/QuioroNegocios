import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hoy, sumarDias } from '../shared/fechas.ts';
import { cerrar, crearEmpresa, crearUsuario, linea, producto, venta, type Json, type Persona } from './ayuda.ts';

let a: Persona, n = 0;
beforeAll(async () => { ({ admin: a } = await crearEmpresa('Negocio', 'dueno@prueba.test')); });
afterAll(cerrar);
const nuevo = async (inicial: number, x: object = {}): Promise<number> => (await a.hacer('/productos', producto(a, { nombre: `Producto ${++n}`, inicial: inicial * 1000, ...x }))).id;
const hay = async (id: number): Promise<number> => (await a.ver(`/productos/${id}`)).existencia / 1000;
const cliente = async (x: object = {}): Promise<number> => (await a.hacer('/clientes', { nombre: `Cliente ${++n}`, ...x })).id;
const abonar = (cliente_id: number, monto: number, x: object = {}) => ({ llave: crypto.randomUUID(), cliente_id, monto, medio: 'sinpe', nota: '', ...x });
const compra = (proveedor_id: number, lineas: object[], x: object = {}) => ({ llave: crypto.randomUUID(), proveedor_id, factura: '', fecha: hoy(), tipo: 'contado', vence: '', medio: 'efectivo', nota: '', lineas, ...x });

describe('ventas de contado', () => {
  it('baja el inventario, separa el IVA y numera seguido', async () => {
    const p = await nuevo(10);
    const v1 = await a.hacer('/ventas', venta([linea(p, 3, 113_000, 39_000)]));
    const v2 = await a.hacer('/ventas', venta([linea(p, 1, 113_000)]));
    expect(Number(v2.numero.slice(2))).toBe(Number(v1.numero.slice(2)) + 1);
    const v = await a.ver(`/ventas/${v1.id}`);
    expect([v.total, v.subtotal, v.impuesto, v.descuento, v.costo, v.saldo]).toEqual([300_000, 265_487, 34_513, 39_000, 180_000, 0]);
    expect(v.cobros).toHaveLength(1);
    expect(await hay(p)).toBe(6);
  });
  it('repetir la misma solicitud no factura dos veces, ni aun a la vez', async () => {
    const p = await nuevo(10);
    const x = venta([linea(p, 1, 113_000)]);
    const r = await Promise.all([a.hacer('/ventas', x), a.hacer('/ventas', x), a.hacer('/ventas', x)]);
    expect(new Set(r.map((y) => y.id)).size).toBe(1);
    expect(await hay(p)).toBe(9);
  });
  it('no vende más de lo que hay, y si falla no deja nada a medias', async () => {
    const p1 = await nuevo(5), p2 = await nuevo(1);
    const antes = (await a.ver(`/ventas?desde=${hoy()}&hasta=${hoy()}`)).cuantas;
    const r = await a.pedir('POST', '/ventas', venta([linea(p1, 2, 100), linea(p2, 2, 100)]));
    expect([r.estado, r.datos.error]).toEqual([409, expect.stringContaining('Quedan 1')]);
    expect([await hay(p1), await hay(p2)]).toEqual([5, 1]);
    expect((await a.ver(`/ventas?desde=${hoy()}&hasta=${hoy()}`)).cuantas).toBe(antes);
    // Dos personas venden lo último al mismo tiempo: solo una puede.
    const e = await Promise.all([1, 2].map(() => a.pedir('POST', '/ventas', venta([linea(p2, 1, 100)]))));
    expect(e.map((x) => x.estado).sort()).toEqual([201, 409]);
  });
  it('rechaza datos que no tienen sentido', async () => {
    const p = await nuevo(5);
    for (const x of [venta([]), venta([linea(p, 0, 100)]), venta([linea(p, -1, 100)]), venta([linea(p, 1, -5)]), venta([linea(p, 1, 100, 101)]), venta([linea(p, 1, 1.5)]), venta([linea(p, 1, 100)], { fecha: sumarDias(hoy(), 1) }), venta([linea(p, 1, 100)], { llave: 'x' })]) expect((await a.pedir('POST', '/ventas', x)).estado).toBe(422);
    const { id } = await a.hacer('/ventas', venta([{ ...linea(p, 1, 113_000), tasa: 0 }]));
    expect((await a.ver(`/ventas/${id}`)).impuesto).toBe(13_000); // el IVA lo pone el producto, no la solicitud
  });
  it('anular devuelve el inventario y saca el dinero de la caja', async () => {
    const p = await nuevo(4);
    const dia = sumarDias(hoy(), -40);
    const { id } = await a.hacer('/ventas', venta([linea(p, 3, 113_000)], { fecha: dia }));
    expect((await a.ver(`/caja?fecha=${dia}`)).medios).toEqual([{ medio: 'efectivo', entra: 339_000, sale: 0 }]);
    await a.hacer(`/ventas/${id}/anular`, { motivo: 'Se equivocó' });
    expect((await a.pedir('POST', `/ventas/${id}/anular`, { motivo: 'otra' })).estado).toBe(409);
    expect(await hay(p)).toBe(4);
    expect((await a.ver(`/caja?fecha=${dia}`)).lista).toEqual([]);
    expect((await a.ver(`/reportes?desde=${dia}&hasta=${dia}`)).ventas.total).toBe(0);
  });
  it('los servicios no llevan inventario y lo inactivo no se vende', async () => {
    const s = await nuevo(0, { inventario: false });
    await a.hacer('/ventas', venta([linea(s, 5, 100)]));
    await a.hacer(`/productos/${s}`, producto(a, { inventario: false, activo: false }), 'PUT');
    expect((await a.pedir('POST', '/ventas', venta([linea(s, 1, 100)]))).estado).toBe(409);
    expect((await a.pedir('DELETE', `/productos/${s}`)).estado).toBe(409);
  });
});

describe('ventas a crédito', () => {
  it('exige cliente, prima menor al total y fecha válida', async () => {
    const p = await nuevo(5), c = await cliente();
    for (const x of [{ primera: hoy() }, { cliente_id: c }, { cliente_id: c, primera: sumarDias(hoy(), -1) }, { cliente_id: c, primera: hoy(), prima: 100_000 }]) expect((await a.pedir('POST', '/ventas', venta([linea(p, 1, 100_000)], { tipo: 'credito', ...x }))).estado).toBe(422);
  });
  it('prima, cuotas, atraso, abonos y sus anulaciones cuadran', async () => {
    const p = await nuevo(10), c = await cliente();
    const dia = sumarDias(hoy(), -20);
    const v = await a.hacer('/ventas', venta([linea(p, 1, 100_000)], { tipo: 'credito', cliente_id: c, fecha: dia, prima: 10_000, forma: 'semanal', cuotas: 3, primera: sumarDias(dia, 7) }));
    let x = await a.ver(`/ventas/${v.id}`);
    expect(x.cuotas.map((q: Json) => [q.monto, q.estado])).toEqual([[30_000, 'vencida'], [30_000, 'vencida'], [30_000, 'pendiente']]);
    let cl = await a.ver(`/clientes/${c}`);
    expect([cl.saldo, cl.vencido]).toEqual([90_000, 60_000]);
    expect((await a.pedir('POST', '/cobranza', abonar(c, 90_001))).estado).toBe(422);
    expect((await a.pedir('POST', '/cobranza', abonar(c, 1_000, { fecha: sumarDias(dia, -1) }))).estado).toBe(422);
    const cuerpo = abonar(c, 45_000);
    const [r1, r2] = await Promise.all([a.hacer('/cobranza', cuerpo), a.hacer('/cobranza', cuerpo)]);
    expect(r1.id).toBe(r2.id);
    x = await a.ver(`/ventas/${v.id}`);
    expect([x.saldo, x.cuotas.map((q: Json) => q.estado)]).toEqual([45_000, ['pagada', 'vencida', 'pendiente']]);
    expect((await a.pedir('POST', `/ventas/${v.id}/anular`, { motivo: 'x' })).estado).toBe(409);
    const rec = await a.ver(`/cobranza/recibos/${r1.id}`);
    expect([rec.saldo_antes, rec.saldo_despues, rec.aplicado[0].monto]).toEqual([90_000, 45_000, 45_000]);
    await a.hacer(`/cobranza/recibos/${r1.id}/anular`);
    expect((await a.pedir('POST', `/cobranza/recibos/${r1.id}/anular`)).estado).toBe(409);
    cl = await a.ver(`/clientes/${c}`);
    expect(cl.saldo).toBe(90_000);
    await a.hacer(`/ventas/${v.id}/anular`, { motivo: 'Devolvió' });
    expect((await a.ver(`/clientes/${c}`)).saldo).toBe(0);
    expect(await hay(p)).toBe(10);
  });
  it('un abono general paga primero lo que vence antes', async () => {
    const p = await nuevo(10), c = await cliente();
    const tarde = await a.hacer('/ventas', venta([linea(p, 1, 50_000)], { tipo: 'credito', cliente_id: c, primera: sumarDias(hoy(), 30) }));
    const pronto = await a.hacer('/ventas', venta([linea(p, 1, 20_000)], { tipo: 'credito', cliente_id: c, primera: sumarDias(hoy(), 5) }));
    await a.hacer('/cobranza', abonar(c, 30_000));
    expect([(await a.ver(`/ventas/${pronto.id}`)).saldo, (await a.ver(`/ventas/${tarde.id}`)).saldo]).toEqual([0, 40_000]);
    await a.hacer('/cobranza', abonar(c, 5_000, { venta_id: tarde.id }));
    expect((await a.pedir('POST', '/cobranza', abonar(c, 1, { venta_id: pronto.id }))).estado).toBe(409);
    expect((await a.ver('/cobranza')).filter((v: Json) => v.cliente_id === c).map((v: Json) => v.saldo)).toEqual([35_000]);
  });
  it('un abono general no adelanta una factura mientras otra se atrasa', async () => {
    const p = await nuevo(10), c = await cliente();
    const una = await a.hacer('/ventas', venta([linea(p, 1, 40_000)], { tipo: 'credito', cliente_id: c, forma: 'quincenal', cuotas: 4, primera: sumarDias(hoy(), 3) }));
    const otra = await a.hacer('/ventas', venta([linea(p, 1, 10_000)], { tipo: 'credito', cliente_id: c, primera: sumarDias(hoy(), 6) }));
    const v = await a.ver(`/ventas/${una.id}`);
    expect([v.forma, v.cuotas.length]).toEqual(['quincenal', 4]);
    await a.hacer('/cobranza', abonar(c, 20_000));
    expect([(await a.ver(`/ventas/${una.id}`)).saldo, (await a.ver(`/ventas/${otra.id}`)).saldo]).toEqual([30_000, 0]);
  });
  it('respeta el límite de crédito', async () => {
    const p = await nuevo(10), c = await cliente({ limite: 30_000 });
    const x = (precio: number, prima = 0) => venta([linea(p, 1, precio)], { tipo: 'credito', cliente_id: c, primera: hoy(), prima });
    await a.hacer('/ventas', x(20_000));
    expect((await a.pedir('POST', '/ventas', x(10_001))).estado).toBe(409);
    await a.hacer('/ventas', x(15_000, 5_000));
    expect((await a.pedir('DELETE', `/clientes/${c}`)).estado).toBe(409);
  });
});

describe('compras', () => {
  it('suma inventario, promedia el costo sin IVA y se puede anular', async () => {
    const prov = (await a.hacer('/proveedores', { nombre: 'Uno' })).id;
    const p = await nuevo(10, { costo: 100_000 });
    const cuerpo = compra(prov, [{ ...linea(p, 10, 226_000), tasa: 1300 }], { factura: 'A-1' });
    const [k, igual] = await Promise.all([a.hacer('/compras', cuerpo), a.hacer('/compras', cuerpo)]);
    expect(k.id).toBe(igual.id);
    let x = await a.ver(`/productos/${p}`);
    expect([x.existencia, x.costo]).toEqual([20_000, 150_000]);
    expect((await a.pedir('POST', '/compras', compra(prov, [linea(p, 1, 100)], { factura: 'A-1' }))).estado).toBe(409);
    await a.hacer(`/compras/${k.id}/anular`, { motivo: 'Mal escrita' });
    x = await a.ver(`/productos/${p}`);
    expect([x.existencia, x.costo]).toEqual([10_000, 100_000]);
  });
  it('a crédito: pagos parciales, sin pasarse y anulables', async () => {
    const prov = (await a.hacer('/proveedores', { nombre: 'Dos' })).id;
    const p = await nuevo(0);
    expect((await a.pedir('POST', '/compras', compra(prov, [linea(p, 1, 100)], { tipo: 'credito' }))).estado).toBe(422);
    const k = await a.hacer('/compras', compra(prov, [linea(p, 2, 50_000)], { tipo: 'credito', vence: sumarDias(hoy(), 10) }));
    const pago = { fecha: hoy(), monto: 60_000, medio: 'transferencia', nota: '' };
    await a.hacer(`/compras/${k.id}/pagos`, pago);
    expect((await a.pedir('POST', `/compras/${k.id}/pagos`, pago)).estado).toBe(422);
    expect((await a.pedir('POST', `/compras/${k.id}/anular`, { motivo: 'x' })).estado).toBe(409);
    expect((await a.ver('/gastos/por-pagar')).find((y: Json) => y.que === 'compra' && y.id === k.id).saldo).toBe(40_000);
    const { pagos } = await a.ver(`/compras/${k.id}`);
    await a.hacer(`/compras/${k.id}/pagos/${pagos[0].id}/anular`);
    expect((await a.ver(`/compras/${k.id}`)).saldo).toBe(100_000);
    await a.hacer('/ventas', venta([linea(p, 1, 80_000)]));
    expect((await a.pedir('POST', `/compras/${k.id}/anular`, { motivo: 'x' })).estado).toBe(409); // ya vendió una parte
  });
});

describe('inventario', () => {
  it('ajustes por conteo, entrada y salida con su historial', async () => {
    const p = await nuevo(10);
    const ajuste = (modo: string, cantidad: number) => a.pedir('POST', `/productos/${p}/ajuste`, { modo, cantidad: cantidad * 1000, motivo: 'dano', nota: 'Se quebró' });
    expect((await ajuste('conto', 7)).datos.queda).toBe(7_000);
    expect((await ajuste('conto', 7)).estado).toBe(422);
    expect((await ajuste('entro', 2.5)).datos.queda).toBe(9_500);
    expect((await ajuste('salio', 10)).estado).toBe(409);
    const { movimientos } = await a.ver(`/productos/${p}`);
    expect(movimientos.map((m: Json) => m.cantidad)).toEqual([2_500, -3_000, 10_000]);
    expect(movimientos.reduce((t: number, m: Json) => t + m.cantidad, 0)).toBe(9_500);
  });
  it('el código lo pone el sistema según la categoría', async () => {
    const { admin: z } = await crearEmpresa('Códigos', 'codigos@prueba.test');
    const crear = async (x: object) => (await z.hacer('/productos', producto(z, x))).id;
    const codigo = async (id: number) => (await z.ver(`/productos/${id}`)).codigo;
    const bebidas = (await z.hacer('/categorias', { nombre: 'Bebidas' })).id, bebes = (await z.hacer('/categorias', { nombre: 'Bebés' })).id;
    const varios = await Promise.all([1, 2, 3].map(() => crear({ categoria_id: bebidas, codigo: 'MIO-1' })));
    expect((await Promise.all(varios.map(codigo))).sort()).toEqual(['BEB-0001', 'BEB-0002', 'BEB-0003']);
    const otro = await crear({ categoria_id: bebes });
    expect(await codigo(otro)).toBe('BEE-0001');
    // Al pasar de categoría recibe código nuevo; al editarlo sin moverlo, conserva el suyo.
    await z.hacer(`/productos/${otro}`, producto(z, { categoria_id: bebidas }), 'PUT');
    expect(await codigo(otro)).toBe('BEB-0004');
    await z.hacer(`/productos/${otro}`, producto(z, { categoria_id: bebidas, precio: 5 }), 'PUT');
    expect(await codigo(otro)).toBe('BEB-0004');
    expect((await z.pedir('POST', '/productos', producto(z, { categoria_id: a.categoria }))).estado).toBe(422); // de otra empresa
    expect((await z.pedir('POST', '/productos', producto(z, { categoria_id: undefined }))).estado).toBe(422);
  });
  it('las categorías no se repiten ni se borran con productos', async () => {
    const { admin: z } = await crearEmpresa('Categorías', 'categorias@prueba.test');
    const limpieza = (await z.hacer('/categorias', { nombre: 'Limpieza', letras: 'lim' })).id;
    expect((await z.pedir('POST', '/categorias', { nombre: 'LIMPIEZA' })).estado).toBe(409);
    expect((await z.pedir('POST', '/categorias', { nombre: 'Limones', letras: 'LIM' })).estado).toBe(409);
    expect((await z.pedir('POST', '/categorias', { nombre: 'Otra', letras: 'Á-1' })).estado).toBe(422);
    await z.hacer(`/categorias/${limpieza}`, { nombre: 'Aseo', letras: 'ASE' }, 'PUT');
    const p = (await z.hacer('/productos', producto(z, { categoria_id: limpieza }))).id;
    expect((await z.pedir('PUT', `/categorias/${limpieza}`, { nombre: 'Aseo', letras: 'LIM' })).estado).toBe(409);
    await z.hacer(`/categorias/${limpieza}`, { nombre: 'Aseo personal' }, 'PUT');
    expect((await z.pedir('DELETE', `/categorias/${limpieza}`)).estado).toBe(409);
    await z.hacer(`/productos/${p}`, undefined, 'DELETE');
    await z.hacer(`/categorias/${limpieza}`, undefined, 'DELETE');
    expect((await z.ver('/categorias')).map((c: Json) => [c.nombre, c.letras, c.productos])).toEqual([['General', 'GEN', 0]]);
  });
  it('sube varios a la vez, crea las categorías y al repetir el archivo no duplica', async () => {
    const { admin: b } = await crearEmpresa('Sube productos', 'sube@prueba.test');
    const x = (nombre: string, categoria: string, mas: object = {}) => ({ nombre, categoria, precio: 113_000, costo: 60_000, tasa: 1300, unidad: 'unidad', inventario: true, minimo: 0, inicial: 5000, barras: '', nota: '', ...mas });
    const lista = [...Array.from({ length: 230 }, (_, i) => x(`Cosa ${i}`, 'Abarrotes')), x('Leche', 'Lácteos', { barras: '744' }), x('LECHE', 'lácteos'), x('Otra', 'Lácteos', { barras: '744' }), x('Envío', 'Servicios', { inventario: false })];
    expect(await b.hacer('/productos/subir', { lista })).toEqual({ creados: 232, repetidos: 2, categorias: 3 });
    expect((await b.hacer('/productos/subir', { lista })).creados).toBe(0);
    const todos = await b.ver('/productos');
    expect(new Set(todos.map((p: Json) => p.codigo)).size).toBe(232);
    const leche = todos.find((p: Json) => p.nombre === 'Leche');
    expect([leche.codigo, leche.existencia, (await b.ver(`/productos/${leche.id}`)).movimientos.length]).toEqual(['LAC-0001', 5000, 1]);
    expect(todos.find((p: Json) => p.nombre === 'Envío').existencia).toBe(0);
    const k = (await b.ver('/categorias')).find((y: Json) => y.nombre === 'Abarrotes');
    expect((await b.ver(`/productos/${(await b.hacer('/productos', { ...producto(b, { nombre: 'Nuevo' }), categoria_id: k.id })).id}`)).codigo).toBe('ABA-0231');
    expect((await b.pedir('POST', '/productos/subir', { lista: [x('Mal', 'A', { precio: -1 })] })).estado).toBe(422);
    const v = await crearUsuario(b, 'vendedor', 'vende.sube@prueba.test');
    expect((await v.pedir('POST', '/productos/subir', { lista: [x('Z', 'A')] })).estado).toBe(403);
  });
  it('no repite el código de barras', async () => {
    await nuevo(0, { barras: 'REP' });
    expect((await a.pedir('POST', '/productos', producto(a, { barras: 'REP' }))).estado).toBe(409);
  });
});

describe('devoluciones', () => {
  const devolver = (lineas: object[], x: object = {}) => ({ llave: crypto.randomUUID(), medio: 'efectivo', vuelve: true, nota: '', lineas, ...x });
  it('de contado: por partes suma lo mismo, entrega el dinero y los reportes quedan netos', async () => {
    const dia = hoy(), p = await nuevo(10), otro = await nuevo(5);
    const antes = await a.ver(`/reportes?desde=${dia}&hasta=${dia}`);
    const { id } = await a.hacer('/ventas', venta([linea(p, 3, 33_333, 1_000), linea(otro, 1, 50_000)]));
    const v = await a.ver(`/ventas/${id}`);
    const l = v.lineas[0];
    const cuerpo = devolver([{ id: l.id, cantidad: 1000 }]);
    const [d1, igual] = await Promise.all([a.hacer(`/ventas/${id}/devolver`, cuerpo), a.hacer(`/ventas/${id}/devolver`, cuerpo)]);
    expect(igual.id).toBe(d1.id);
    expect(await hay(p)).toBe(8);
    expect((await a.pedir('POST', `/ventas/${id}/devolver`, devolver([{ id: l.id, cantidad: 2001 }]))).estado).toBe(409);
    expect((await a.pedir('POST', `/ventas/${id}/anular`, { motivo: 'x' })).estado).toBe(409);
    const d2 = await a.hacer(`/ventas/${id}/devolver`, devolver([{ id: l.id, cantidad: 2000 }], { vuelve: false }));
    const [x1, x2] = [await a.ver(`/ventas/${d1.id}`), await a.ver(`/ventas/${d2.id}`)];
    expect(x1.total + x2.total).toBe(-l.total);
    expect(x1.impuesto + x2.impuesto).toBe(-l.impuesto);
    expect([x1.subtotal + x1.impuesto, x1.reembolso, x2.costo, x1.devuelve.id]).toEqual([x1.total, -x1.total, 0, id]);
    expect(await hay(p)).toBe(8); // lo dañado no vuelve
    const luego = await a.ver(`/reportes?desde=${dia}&hasta=${dia}`);
    expect(luego.ventas.total - antes.ventas.total).toBe(v.lineas[1].total);
    expect(luego.ventas.cuantas - antes.ventas.cuantas).toBe(1);
    expect((await a.ver(`/caja?fecha=${dia}`)).lista.filter((m: Json) => m.clase === 'devolucion').reduce((s: number, m: Json) => s + m.monto, 0)).toBe(-l.total);
    expect((await a.pedir('POST', `/ventas/${d1.id}/devolver`, devolver([{ id: x1.lineas[0].id, cantidad: 1000 }]))).estado).toBe(409);
    await a.hacer(`/ventas/${d1.id}/anular`, { motivo: 'No era' });
    expect(await hay(p)).toBe(7);
    expect((await a.ver(`/ventas/${id}`)).lineas[0].devuelto).toBe(2000);
  });
  it('a crédito: primero baja la deuda, quita los últimos pagos y lo que sobra se entrega', async () => {
    const p = await nuevo(10), k = await cliente();
    const { id } = await a.hacer('/ventas', venta([linea(p, 4, 100_000)], { tipo: 'credito', cliente_id: k, forma: 'mensual', cuotas: 4, primera: sumarDias(hoy(), 30) }));
    const l = (await a.ver(`/ventas/${id}`)).lineas[0].id;
    await a.hacer('/cobranza', abonar(k, 100_000, { venta_id: id }));
    const d = await a.hacer(`/ventas/${id}/devolver`, devolver([{ id: l, cantidad: 1000 }]));
    let v = await a.ver(`/ventas/${id}`);
    expect([v.saldo, v.rebajado, v.cuotas.map((c: Json) => c.estado)]).toEqual([200_000, 100_000, ['pagada', 'pendiente', 'pendiente']]);
    expect((await a.ver(`/clientes/${k}`)).deben[0].faltan).toHaveLength(2);
    const resto = await a.hacer(`/ventas/${id}/devolver`, devolver([{ id: l, cantidad: 3000 }], { medio: 'sinpe' }));
    v = await a.ver(`/ventas/${id}`);
    expect([v.saldo, v.rebajado, (await a.ver(`/ventas/${resto.id}`)).reembolso]).toEqual([0, 300_000, 100_000]);
    await a.hacer(`/ventas/${resto.id}/anular`, { motivo: 'x' });
    await a.hacer(`/ventas/${d.id}/anular`, { motivo: 'x' });
    v = await a.ver(`/ventas/${id}`);
    expect([v.saldo, v.rebajado, v.cuotas.length, await hay(p)]).toEqual([300_000, 0, 4, 6]);
  });
  it('solo el administrador, y nunca en la factura de otra empresa', async () => {
    const { admin: b } = await crearEmpresa('Ajena devoluciones', 'ajena.dev@prueba.test');
    const p = await nuevo(3);
    const { id } = await a.hacer('/ventas', venta([linea(p, 1, 1000)]));
    const l = (await a.ver(`/ventas/${id}`)).lineas[0].id;
    expect((await b.pedir('POST', `/ventas/${id}/devolver`, devolver([{ id: l, cantidad: 1000 }]))).estado).toBe(404);
    const v = await crearUsuario(a, 'vendedor', 'vende.dev@prueba.test');
    expect((await v.pedir('POST', `/ventas/${id}/devolver`, devolver([{ id: l, cantidad: 1000 }]))).estado).toBe(403);
  });
});

describe('cotizaciones', () => {
  const cotizar = (lineas: object[], x: object = {}) => ({ llave: crypto.randomUUID(), cliente: 'Interesado', vence: sumarDias(hoy(), 15), nota: '', lineas, ...x });
  it('no toca el inventario y al facturarla queda unida a su factura una sola vez', async () => {
    const p = await nuevo(10);
    const x = cotizar([linea(p, 3, 113_000, 39_000)]);
    const [q, otra] = await Promise.all([a.hacer('/cotizaciones', x), a.hacer('/cotizaciones', x)]);
    expect(otra.id).toBe(q.id);
    expect(q.numero).toMatch(/^COT-\d{6}$/);
    expect(await hay(p)).toBe(10);
    let d = await a.ver(`/cotizaciones/${q.id}`);
    expect([d.total, d.subtotal, d.impuesto, d.cliente, d.estado]).toEqual([300_000, 265_487, 34_513, 'Interesado', 'pendiente']);
    await a.hacer(`/cotizaciones/${q.id}`, { ...cotizar([linea(p, 2, 113_000)]), llave: undefined, cliente: 'Otra persona' }, 'PUT');
    const v = await a.hacer('/ventas', venta([linea(p, 2, 113_000)], { cotizacion_id: q.id }));
    expect(await hay(p)).toBe(8);
    d = await a.ver(`/cotizaciones/${q.id}`);
    expect([d.estado, d.factura.id, d.total, d.cliente, d.lineas.length]).toEqual(['facturada', v.id, 226_000, 'Otra persona', 1]);
    expect((await a.ver('/cotizaciones?ver=facturada')).lista.map((k: Json) => k.id)).toContain(q.id);
    expect((await a.ver('/cotizaciones?ver=pendiente')).lista.map((k: Json) => k.id)).not.toContain(q.id);
    expect((await a.pedir('POST', '/ventas', venta([linea(p, 2, 113_000)], { cotizacion_id: q.id }))).estado).toBe(409);
    expect((await a.pedir('DELETE', `/cotizaciones/${q.id}`)).estado).toBe(409);
    expect(await hay(p)).toBe(8);
    // Si la factura se anula, la cotización vuelve a quedar disponible.
    await a.hacer(`/ventas/${v.id}/anular`, { motivo: 'Error' });
    expect((await a.ver(`/cotizaciones/${q.id}`)).estado).toBe('pendiente');
    expect((await a.pedir('DELETE', `/productos/${p}`)).estado).toBe(409);
    await a.hacer(`/cotizaciones/${q.id}`, undefined, 'DELETE');
    expect((await a.pedir('GET', `/cotizaciones/${q.id}`)).estado).toBe(404);
  });
  it('cada empresa ve solo las suyas y consulta no puede crearlas', async () => {
    const p = await nuevo(1);
    const q = await a.hacer('/cotizaciones', cotizar([linea(p, 1, 113_000)]));
    const { admin: z } = await crearEmpresa('Ajena', 'ajena-cot@prueba.test');
    for (const [m, r, b] of [['GET', `/cotizaciones/${q.id}`], ['DELETE', `/cotizaciones/${q.id}`]] as [string, string, unknown?][]) expect((await z.pedir(m, r, b)).estado).toBe(404);
    const suyo = (await z.hacer('/productos', producto(z, { inicial: 5_000 }))).id;
    expect((await z.pedir('POST', '/ventas', venta([linea(suyo, 1, 113_000)], { cotizacion_id: q.id }))).estado).toBe(404);
    expect((await z.pedir('POST', '/cotizaciones', cotizar([linea(p, 1, 113_000)]))).estado).toBe(422);
    const mira = await crearUsuario(a, 'consulta', 'mira-cot@prueba.test');
    expect((await mira.pedir('POST', '/cotizaciones', cotizar([linea(p, 1, 113_000)]))).estado).toBe(403);
    expect((await a.pedir('POST', '/cotizaciones', cotizar([linea(p, 1, 113_000)], { vence: sumarDias(hoy(), -1) }))).estado).toBe(422);
  });
});

describe('dinero', () => {
  it('la caja y los reportes cuadran con lo registrado', async () => {
    const { admin: z } = await crearEmpresa('Cuentas', 'cuentas@prueba.test');
    const dia = sumarDias(hoy(), -3);
    const p = (await z.hacer('/productos', producto(z, { inicial: 50_000 }))).id; // costo 600, precio 1130 con IVA
    const c = (await z.hacer('/clientes', { nombre: 'Fía' })).id, prov = (await z.hacer('/proveedores', { nombre: 'P' })).id;
    await z.hacer('/ventas', venta([linea(p, 2, 113_000)], { fecha: dia }));
    await z.hacer('/ventas', venta([linea(p, 1, 113_000)], { fecha: dia, tipo: 'credito', cliente_id: c, prima: 13_000, primera: dia }));
    await z.hacer('/cobranza', abonar(c, 40_000, { fecha: dia }));
    await z.hacer('/compras', compra(prov, [{ ...linea(p, 1, 67_800), tasa: 1300 }], { fecha: dia }));
    const gasto = (x: object) => ({ tipo: 'gasto', fecha: dia, concepto: 'Luz', categoria: 'Servicios', monto: 20_000, medio: 'efectivo', pagado: true, vence: '', nota: '', ...x });
    await z.hacer('/gastos', gasto({}));
    const { id } = await z.hacer('/gastos', gasto({ concepto: 'Alquiler', monto: 30_000, pagado: false, vence: dia }));
    await z.hacer('/gastos', gasto({ tipo: 'ingreso', concepto: 'Otro', monto: 5_000 }));
    let k = await z.ver(`/caja?fecha=${dia}`);
    expect(k.medios).toEqual([{ medio: 'efectivo', entra: 226_000 + 13_000 + 5_000, sale: 67_800 + 20_000 }, { medio: 'sinpe', entra: 40_000, sale: 0 }]);
    expect(k.credito).toBe(100_000);
    await z.hacer(`/gastos/${id}/pagar`, { fecha: dia, medio: 'transferencia' });
    k = await z.ver(`/caja?fecha=${dia}`);
    expect(k.medios.find((m: Json) => m.medio === 'transferencia').sale).toBe(30_000);
    const r = await z.ver(`/reportes?desde=${dia}&hasta=${dia}`);
    expect([r.ventas.total, r.ventas.neto, r.ventas.costo, r.gastos, r.ingresos]).toEqual([339_000, 300_000, 180_000, 50_000, 5_000]);
    expect(r.utilidad).toBe(300_000 - 180_000 - 50_000 + 5_000);
    expect([r.iva_ventas[0].impuesto, r.iva_compras[0].impuesto]).toEqual([39_000, 7_800]);
    expect((await z.ver('/resumen')).meses.at(-1).ventas + ((await z.ver('/resumen')).meses.at(-2).ventas)).toBe(339_000);
  });
  it('los reportes comparan con antes y avisan qué comprar', async () => {
    const { admin: z } = await crearEmpresa('Ritmo', 'ritmo@prueba.test');
    const p = (await z.hacer('/productos', producto(z, { inicial: 5_000 }))).id;
    await z.hacer('/ventas', venta([linea(p, 3, 113_000)], { fecha: sumarDias(hoy(), -1) }));
    await z.hacer('/ventas', venta([linea(p, 1, 113_000)], { fecha: sumarDias(hoy(), -2) }));
    const r = await z.ver(`/reportes?desde=${sumarDias(hoy(), -1)}&hasta=${hoy()}`);
    expect([r.ventas.total, r.anterior.total, r.anterior.utilidad]).toEqual([339_000, 113_000, 40_000]);
    expect(r.evolucion).toEqual([{ mes: sumarDias(hoy(), -1), ventas: 339_000, utilidad: 120_000 }, { mes: hoy(), ventas: 0, utilidad: 0 }]);
    expect(r.semana).toMatchObject([{ dia: new Date(sumarDias(hoy(), -1)).getUTCDay(), total: 339_000 }]);
    expect(r.pronto).toMatchObject([{ id: p, existencia: 1_000, vendido: 4_000, dias: 7, comprar: 3_000 }]);
    expect(r.quietos).toEqual([]);
    expect((await z.ver('/reportes?desde=2025-01-01&hasta=2025-12-31')).evolucion).toHaveLength(12);
  });
  it('la empresa sin IVA no lo separa', async () => {
    const { admin: z } = await crearEmpresa('Sin IVA', 'siniva@prueba.test');
    await z.hacer('/empresa', { nombre: 'Sin IVA', cedula: '', telefono: '', correo: '', direccion: '', como_pagar: '', pie: '', prefijo: 'T-', cobra_iva: false, vende_sin_existencia: true, usa_caja: true }, 'PUT');
    const p = (await z.hacer('/productos', producto(z))).id;
    const v = await z.hacer('/ventas', venta([linea(p, 1, 113_000)]));
    expect(v.numero).toBe('T-000001');
    expect((await z.ver(`/ventas/${v.id}`)).impuesto).toBe(0);
    expect((await z.ver('/acceso/estado')).empresa).toMatchObject({ cobra_iva: 0, usa_caja: 1 });
    expect((await z.ver(`/productos/${p}`)).existencia).toBe(-1_000); // vende sin existencia si así lo decide
  });
  it('lo que se descarga no ejecuta fórmulas', async () => {
    await a.hacer('/productos', producto(a, { nombre: '=HYPERLINK("http://x")', barras: '+1' }));
    const { datos, r } = await a.pedir('GET', '/exportar/inventario');
    expect(r.headers.get('content-type')).toContain('text/csv');
    expect(datos).toContain(`"'=HYPERLINK`);
    expect(datos).toContain(`'+1`);
    expect((await a.pedir('GET', '/exportar/constructor')).estado).toBe(404);
    expect((await a.pedir('GET', '/reportes?desde=2026-02-01&hasta=2026-01-01')).estado).toBe(422);
  });
});
