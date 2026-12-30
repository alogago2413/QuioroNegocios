import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { hoy } from '../shared/fechas.ts';
import { MIGRACIONES } from '../server/esquema.ts';
import { cerrar, crearEmpresa, crearUsuario, linea, producto, venta, type Json, type Persona } from './ayuda.ts';

afterAll(cerrar);
const dia = hoy(), rango = `desde=${dia}&hasta=${dia}`;
const deQuien = async (p: Persona, nombre: string): Promise<Json> => (await p.ver('/empleados')).find((x: Json) => x.nombre === nombre);

describe('quién vendió', () => {
  it('el administrador escoge, el vendedor siempre es él mismo, y todo cuadra por persona', async () => {
    const { admin: a } = await crearEmpresa('Con vendedores', 'jefe.vende@prueba.test');
    const v = await crearUsuario(a, 'vendedor', 'vende.uno@prueba.test');
    await crearUsuario(a, 'consulta', 'conta.vende@prueba.test');
    const maria = (await a.hacer('/empleados', { nombre: 'María Solano', telefono: '8888' })).id;
    expect((await a.ver('/empleados')).map((x: Json) => [x.nombre, x.rol])).toEqual([['Admin Mora', 'admin'], ['María Solano', null], ['Persona Mora', 'vendedor']]);
    const persona = await deQuien(a, 'Persona Mora'), jefe = await deQuien(a, 'Admin Mora');
    const p = (await a.hacer('/productos', producto(a, { inicial: 50_000 }))).id;
    const f1 = await a.hacer('/ventas', venta([linea(p, 4, 100_000)], { empleado_id: maria }));
    const f2 = await v.hacer('/ventas', venta([linea(p, 1, 100_000)], { empleado_id: maria }));
    const f3 = await a.hacer('/ventas', venta([linea(p, 1, 100_000)]));
    const de = async (id: number) => { const x = await a.ver(`/ventas/${id}`); return [x.vendedor, x.usuario]; };
    expect([await de(f1.id), await de(f2.id), await de(f3.id)]).toEqual([['María Solano', 'Admin Mora'], ['Persona Mora', 'Persona Mora'], ['Admin Mora', 'Admin Mora']]);

    const l = (await a.ver(`/ventas/${f1.id}`)).lineas[0];
    await a.hacer(`/ventas/${f1.id}/devolver`, { llave: crypto.randomUUID(), medio: 'efectivo', vuelve: true, nota: '', lineas: [{ id: l.id, cantidad: 1000 }] });
    await a.hacer(`/ventas/${f3.id}/anular`, { motivo: 'prueba' });
    const reporte = async () => (await a.ver(`/reportes/vendedores?${rango}`)).map((x: Json) => [x.nombre, x.cuantas, x.total, x.devuelto]);
    expect(await reporte()).toEqual([['María Solano', 1, 300_000, 100_000], ['Persona Mora', 1, 100_000, 0]]);
    const filtradas = async (id: number) => { const r = await a.ver(`/ventas?${rango}&vendedor=${id}`); return [r.cuantas, r.total]; };
    expect([await filtradas(maria), await filtradas(persona.id), await filtradas(jefe.id), (await a.ver(`/ventas?${rango}`)).cuantas]).toEqual([[2, 300_000], [1, 100_000], [1, 0], 4]);

    // Al corregirlo, la devolución se va con la factura.
    await a.hacer(`/ventas/${f1.id}/vendedor`, { empleado_id: persona.id }, 'PUT');
    expect(await reporte()).toEqual([['Persona Mora', 2, 400_000, 100_000]]);
    expect((await v.ver('/resumen')).hoy).toEqual({ cuantas: 2, total: 400_000 });
    expect((await a.pedir('PUT', `/ventas/${f3.id}/vendedor`, { empleado_id: maria })).estado).toBe(409);
    expect((await a.ver(`/exportar/vendedores?${rango}`))).toContain('Persona Mora;2;4000;');

    await a.hacer(`/empleados/${maria}`, { nombre: 'María Solano', activo: false }, 'PUT');
    expect((await a.pedir('POST', '/ventas', venta([linea(p, 1, 100_000)], { empleado_id: maria }))).estado).toBe(409);
    for (const [m, r, c] of [['POST', '/empleados', { nombre: 'X' }], ['PUT', `/empleados/${maria}`, { nombre: 'X' }], ['PUT', `/ventas/${f1.id}/vendedor`, { empleado_id: maria }], ['GET', `/reportes/vendedores?${rango}`, undefined]] as const) expect((await v.pedir(m, r, c)).estado, r).toBe(403);
    expect(Object.keys((await v.ver('/empleados'))[0]).sort()).toEqual(['activo', 'id', 'nombre', 'user_id']);
  });
  it('no mezcla empresas', async () => {
    const { admin: a } = await crearEmpresa('Vende A', 'vende.a@prueba.test'), { admin: b } = await crearEmpresa('Vende B', 'vende.b@prueba.test');
    const suyo = (await b.ver('/empleados'))[0].id;
    const p = (await a.hacer('/productos', producto(a, { inicial: 5000 }))).id;
    expect((await a.pedir('POST', '/ventas', venta([linea(p, 1, 100_000)], { empleado_id: suyo }))).estado).toBe(404);
    expect((await a.pedir('PUT', `/empleados/${suyo}`, { nombre: 'Robado' })).estado).toBe(404);
    const f = await a.hacer('/ventas', venta([linea(p, 1, 100_000)]));
    expect((await b.pedir('PUT', `/ventas/${f.id}/vendedor`, { empleado_id: suyo })).estado).toBe(404);
    expect((await a.ver(`/ventas?${rango}&vendedor=${suyo}`)).cuantas).toBe(0);
  });
  it('el empleado sigue a su usuario, y quien recibe usuario conserva sus ventas', async () => {
    const { admin: a } = await crearEmpresa('Sigue usuario', 'sigue@prueba.test');
    const { id } = await a.hacer('/empleados', { nombre: 'Persona Mora' });
    expect((await a.pedir('POST', '/empleados', { nombre: 'persona mora' })).estado).toBe(409);
    await crearUsuario(a, 'vendedor', 'sigue.uno@prueba.test');
    let x = await deQuien(a, 'Persona Mora');
    expect([x.id, x.rol, (await a.ver('/empleados')).length]).toEqual([id, 'vendedor', 2]);
    await a.hacer(`/empresa/usuarios/${x.user_id}`, { nombre: 'Ana Mora', estado: 'bloqueado' }, 'PUT');
    x = await deQuien(a, 'Ana Mora');
    expect([x.id, x.activo]).toEqual([id, 0]);
    await a.hacer(`/empleados/${id}`, { nombre: 'Otro', telefono: '7', activo: true }, 'PUT');
    x = await deQuien(a, 'Ana Mora');
    expect([x.activo, x.telefono]).toEqual([0, '7']);
  });
  it('las facturas de antes quedan con quien las registró', () => {
    const b = new DatabaseSync(':memory:');
    for (const s of MIGRACIONES.slice(0, 7).flat()) b.exec(s);
    b.exec(`INSERT INTO empresas (id, nombre, creada) VALUES (1, 'E', '');
      INSERT INTO usuarios (id, empresa_id, correo, nombre, rol, estado, creado) VALUES (1, NULL, 's', 'Super', 'superadmin', 'activo', ''), (2, 1, 'a', 'Ana', 'admin', 'activo', ''), (3, 1, 'b', 'Beto', 'vendedor', 'bloqueado', ''), (4, 1, 'c', 'Contador', 'consulta', 'activo', '');
      INSERT INTO ventas (empresa_id, numero, llave, cliente, fecha, hora, tipo, subtotal, descuento, impuesto, total, costo, saldo, user_id, usuario) VALUES (1, '1', '1', '', '', '', 'contado', 1, 0, 0, 1, 0, 0, 3, 'Beto viejo'), (1, '2', '2', '', '', '', 'contado', 1, 0, 0, 1, 0, 0, NULL, 'Nadie')`);
    for (const s of MIGRACIONES[7]!) b.exec(s);
    expect(b.prepare('SELECT nombre, activo FROM empleados ORDER BY id').all().map((x) => Object.values(x))).toEqual([['Ana', 1], ['Beto', 0]]);
    expect(b.prepare('SELECT v.vendedor, p.nombre FROM ventas v LEFT JOIN empleados p ON p.id = v.empleado_id ORDER BY v.id').all().map((x) => Object.values(x))).toEqual([['Beto viejo', 'Beto'], ['Nadie', null]]);
    b.close();
  });
});
