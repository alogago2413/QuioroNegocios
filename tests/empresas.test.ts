import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hoy } from '../shared/fechas.ts';
import { cerrar, clave, crearEmpresa, crearUsuario, linea, Persona, producto, superadmin, venta } from './ayuda.ts';

let sup: Persona, a: Persona, b: Persona, vendedor: Persona, consulta: Persona, idA: number;
let prod: number, cli: number, prov: number, factura: number, recibo: number, compra: number, gasto: number;
beforeAll(async () => {
  sup = await superadmin();
  ({ admin: a, id: idA } = await crearEmpresa('Pulpería A', 'a@prueba.test'));
  ({ admin: b } = await crearEmpresa('Pulpería B', 'b@prueba.test'));
  vendedor = await crearUsuario(a, 'vendedor', 'vende@prueba.test');
  consulta = await crearUsuario(a, 'consulta', 'mira@prueba.test');
  prod = (await a.hacer('/productos', producto({ codigo: '750', inicial: 100_000 }))).id;
  cli = (await a.hacer('/clientes', { nombre: 'Marta' })).id;
  prov = (await a.hacer('/proveedores', { nombre: 'Distribuidora' })).id;
  factura = (await a.hacer('/ventas', venta([linea(prod, 2, 113_000)], { tipo: 'credito', cliente_id: cli, primera: hoy() }))).id;
  recibo = (await a.hacer('/cobranza', { llave: crypto.randomUUID(), cliente_id: cli, monto: 1_000, medio: 'sinpe', nota: '' })).id;
  compra = (await a.hacer('/compras', { llave: crypto.randomUUID(), proveedor_id: prov, factura: 'X1', fecha: hoy(), tipo: 'credito', vence: hoy(), medio: 'efectivo', nota: '', lineas: [linea(prod, 1, 67_800)] })).id;
  gasto = (await a.hacer('/gastos', { tipo: 'gasto', fecha: hoy(), concepto: 'Luz', categoria: '', monto: 5_000, medio: 'efectivo', pagado: false, vence: '', nota: '' })).id;
});
afterAll(cerrar);

describe('acceso', () => {
  it('sin sesión o sin el encabezado propio no se entra', async () => {
    for (const r of ['/ventas', '/productos', '/admin/empresas', '/resumen', '/empresa/usuarios']) expect((await new Persona().pedir('GET', r)).estado).toBe(401);
    expect((await a.pedir('POST', '/clientes', { nombre: 'X' }, { 'x-caudal': '' })).estado).toBe(403);
  });
  it('nadie se registra por su cuenta y el sistema se configura una sola vez', async () => {
    expect((await new Persona().pedir('POST', '/acceso/registro', { nombre: 'X', correo: 'x@prueba.test', clave, confirmar: clave })).estado).toBeGreaterThanOrEqual(400);
    expect((await new Persona().pedir('POST', '/acceso/inicial', { codigo: 'x', nombre: 'X', correo: 'x@prueba.test', clave, confirmar: clave })).estado).toBe(403);
  });
  it('un correo solo puede estar en una empresa, y el enlace sirve una vez', async () => {
    expect((await b.pedir('POST', '/empresa/usuarios', { nombre: 'X', correo: 'VENDE@prueba.test', rol: 'vendedor' })).estado).toBe(409);
    const { token } = await b.hacer('/empresa/usuarios', { nombre: 'Otro', correo: 'otro@prueba.test', rol: 'vendedor' });
    expect((await new Persona().pedir('POST', '/acceso/restablecer', { token, clave: 'corta', confirmar: 'corta' })).estado).toBe(422);
    await new Persona().hacer('/acceso/restablecer', { token, clave, confirmar: clave });
    expect((await new Persona().pedir('POST', '/acceso/restablecer', { token, clave, confirmar: clave })).estado).toBe(403);
  });
});

describe('superadministrador', () => {
  it('gestiona empresas pero no ve su información', async () => {
    for (const r of ['/ventas', '/productos', '/clientes', '/resumen', '/caja?fecha=2026-01-01', '/empresa/usuarios', '/exportar/inventario']) expect((await sup.pedir('GET', r)).estado, r).toBe(403);
    const e = await sup.ver(`/admin/empresas/${idA}`);
    expect(e.usuarios).toHaveLength(3);
    expect(JSON.stringify(e)).not.toMatch(/saldo|total|clave_hash/);
  });
  it('los demás no entran a la administración', async () => {
    for (const p of [a, vendedor, consulta]) { expect((await p.pedir('GET', '/admin/empresas')).estado).toBe(403); expect((await p.pedir('POST', '/admin/empresas', {})).estado).toBe(403); }
  });
  it('suspender saca a sus usuarios, reactivar los deja volver y borrar exige el nombre', async () => {
    const { id, admin } = await crearEmpresa('Temporal', 'temporal@prueba.test');
    const p = (await admin.hacer('/productos', producto({ inicial: 5_000 }))).id;
    await admin.hacer('/ventas', venta([linea(p, 1, 113_000)]));
    expect((await sup.pedir('DELETE', `/admin/empresas/${id}`, { nombre: 'Temporal' })).estado).toBe(409);
    await sup.hacer(`/admin/empresas/${id}/estado`, { estado: 'suspendida' }, 'PUT');
    expect((await admin.pedir('GET', '/productos')).estado).toBe(401);
    expect((await admin.pedir('POST', '/acceso/entrar', { correo: 'temporal@prueba.test', clave })).estado).toBe(403);
    await sup.hacer(`/admin/empresas/${id}/estado`, { estado: 'activa' }, 'PUT');
    await admin.hacer('/acceso/entrar', { correo: 'temporal@prueba.test', clave });
    await sup.hacer(`/admin/empresas/${id}/estado`, { estado: 'suspendida' }, 'PUT');
    expect((await sup.pedir('DELETE', `/admin/empresas/${id}`, { nombre: 'Otra' })).estado).toBe(422);
    await sup.hacer(`/admin/empresas/${id}`, { nombre: 'Temporal' }, 'DELETE');
    expect((await sup.pedir('GET', `/admin/empresas/${id}`)).estado).toBe(404);
    expect((await a.ver('/productos'))).toHaveLength(1); // las demás empresas siguen igual
  });
});

describe('una empresa no ve ni toca lo de otra', () => {
  it('las listas salen vacías', async () => {
    for (const r of ['/productos', '/clientes', '/proveedores', '/cobranza', '/gastos/por-pagar', `/compras?desde=2020-01-01&hasta=${hoy()}`, `/gastos?desde=2020-01-01&hasta=${hoy()}`]) expect(await b.ver(r), r).toEqual([]);
    expect((await b.ver(`/ventas?desde=2020-01-01&hasta=${hoy()}`)).cuantas).toBe(0);
    expect((await b.ver('/resumen')).cobrar.total).toBe(0);
    expect((await b.ver(`/caja?fecha=${hoy()}`)).lista).toEqual([]);
    expect((await b.ver(`/reportes?desde=2020-01-01&hasta=${hoy()}`)).ventas.total).toBe(0);
    expect((await b.pedir('GET', '/exportar/inventario')).datos).not.toContain('Arroz');
  });
  it('los números ajenos no existen para ella', async () => {
    const mio = (await b.hacer('/productos', producto({ codigo: '750', inicial: 5_000 }))).id; // el mismo código en otra empresa sí se puede
    for (const r of [`/productos/${prod}`, `/clientes/${cli}`, `/proveedores/${prov}`, `/ventas/${factura}`, `/compras/${compra}`, `/cobranza/recibos/${recibo}`]) expect((await b.pedir('GET', r)).estado, r).toBe(404);
    const pruebas: [string, string, unknown][] = [
      ['PUT', `/productos/${prod}`, producto()], ['DELETE', `/productos/${prod}`, undefined], ['POST', `/productos/${prod}/ajuste`, { modo: 'conto', cantidad: 1, motivo: 'conteo', nota: '' }],
      ['PUT', `/clientes/${cli}`, { nombre: 'Robo' }], ['DELETE', `/clientes/${cli}`, undefined], ['PUT', `/proveedores/${prov}`, { nombre: 'Robo' }],
      ['POST', `/ventas/${factura}/anular`, { motivo: 'x' }], ['POST', `/cobranza/recibos/${recibo}/anular`, {}], ['POST', '/cobranza', { llave: crypto.randomUUID(), cliente_id: cli, monto: 100, medio: 'efectivo', nota: '' }],
      ['POST', `/compras/${compra}/anular`, { motivo: 'x' }], ['POST', `/compras/${compra}/pagos`, { fecha: hoy(), monto: 100, medio: 'efectivo', nota: '' }], ['POST', `/gastos/${gasto}/pagar`, { fecha: hoy(), medio: 'efectivo' }], ['DELETE', `/gastos/${gasto}`, undefined],
      ['POST', '/ventas', venta([linea(mio, 1, 100)], { tipo: 'credito', cliente_id: cli, primera: hoy() })],
    ];
    for (const [m, r, c] of pruebas) expect((await b.pedir(m, r, c)).estado, `${m} ${r}`).toBe(404);
    expect((await b.pedir('POST', '/ventas', venta([linea(prod, 1, 100)]))).estado).toBe(422);
    const yo = (await a.ver('/empresa/usuarios')).find((u: { correo: string }) => u.correo === 'vende@prueba.test').id;
    expect((await b.pedir('PUT', `/empresa/usuarios/${yo}`, { rol: 'admin' })).estado).toBe(404);
    expect((await b.pedir('POST', `/empresa/usuarios/${yo}/enlace`)).estado).toBe(404);
    expect((await a.ver(`/clientes/${cli}`)).nombre).toBe('Marta');
  });
});

describe('permisos', () => {
  it('quien vende no ve costos, compras, gastos ni reportes', async () => {
    for (const r of [`/compras?desde=2020-01-01&hasta=${hoy()}`, '/proveedores', '/gastos/por-pagar', `/caja?fecha=${hoy()}`, `/reportes?desde=2020-01-01&hasta=${hoy()}`, '/exportar/inventario', '/empresa/usuarios', '/empresa/bitacora']) expect((await vendedor.pedir('GET', r)).estado, r).toBe(403);
    expect((await vendedor.ver('/productos'))[0].costo).toBe(0);
    expect((await vendedor.ver(`/productos/${prod}`)).costo).toBe(0);
    const v = await vendedor.ver(`/ventas/${factura}`);
    expect([v.costo, v.lineas[0].costo]).toEqual([0, 0]);
    const r = await vendedor.ver('/resumen');
    expect([r.meses, r.pagar]).toEqual([undefined, undefined]);
  });
  it('quien vende no anula, no cambia productos ni límites, y no elige la fecha', async () => {
    for (const [m, r, c] of [['POST', '/productos', producto()], ['PUT', `/productos/${prod}`, producto()], ['POST', `/ventas/${factura}/anular`, { motivo: 'x' }], ['POST', `/cobranza/recibos/${recibo}/anular`, {}], ['PUT', '/empresa', {}], ['DELETE', `/clientes/${cli}`, undefined]] as const) expect((await vendedor.pedir(m, r, c)).estado, `${m} ${r}`).toBe(403);
    const { id } = await vendedor.hacer('/clientes', { nombre: 'Nuevo', limite: 999 });
    expect((await a.ver(`/clientes/${id}`)).limite).toBe(0);
    await a.hacer(`/clientes/${id}`, { nombre: 'Nuevo', limite: 500 }, 'PUT');
    await vendedor.hacer(`/clientes/${id}`, { nombre: 'Nuevo 2', limite: 999_999 }, 'PUT');
    expect((await a.ver(`/clientes/${id}`)).limite).toBe(500);
    const v = await vendedor.hacer('/ventas', venta([linea(prod, 1, 113_000)], { fecha: '2025-01-01' }));
    expect((await a.ver(`/ventas/${v.id}`)).fecha).toBe(hoy());
  });
  it('consulta solo mira', async () => {
    await consulta.ver(`/reportes?desde=2020-01-01&hasta=${hoy()}`);
    for (const [m, r, c] of [['POST', '/ventas', venta([linea(prod, 1, 100)])], ['POST', '/clientes', { nombre: 'x' }], ['POST', '/cobranza', {}], ['POST', '/compras', {}], ['POST', '/gastos', {}], ['DELETE', `/gastos/${gasto}`, undefined], ['PUT', '/empresa/logo', { logo: '' }]] as const) expect((await consulta.pedir(m, r, c)).estado, `${m} ${r}`).toBe(403);
  });
  it('siempre queda un administrador, y bloquear saca de una vez', async () => {
    const lista = await a.ver('/empresa/usuarios');
    const id = (c: string) => lista.find((u: { correo: string }) => u.correo === c).id;
    expect((await a.pedir('PUT', `/empresa/usuarios/${id('a@prueba.test')}`, { rol: 'vendedor' })).estado).toBe(409);
    expect((await sup.pedir('PUT', `/admin/empresas/${idA}/usuarios/${id('a@prueba.test')}`, { estado: 'bloqueado' })).estado).toBe(409);
    await a.hacer(`/empresa/usuarios/${id('mira@prueba.test')}`, { estado: 'bloqueado' }, 'PUT');
    expect((await consulta.pedir('GET', '/productos')).estado).toBe(401);
  });
  it('el logo debe ser una imagen de verdad', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await a.hacer('/empresa/logo', { logo: png }, 'PUT');
    for (const logo of ['data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', 'data:image/png;base64,PHN2Zz48L3N2Zz4=', 'https://ejemplo.test/x.png']) expect((await a.pedir('PUT', '/empresa/logo', { logo })).estado).toBe(422);
    expect((await a.ver('/acceso/estado')).empresa.logo).toBe(png);
  });
});
