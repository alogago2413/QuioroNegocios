import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Correo } from '../server/correo.ts';
import { cerrar, clave, crearEmpresa, Persona, superadmin } from './ayuda.ts';
const { sustituirEnvio } = await import('../server/correo.ts');
const { db } = await import('../server/db.ts');

let correos: Correo[] = [], sup: Persona, admin: Persona, empresa: number;
const temporalDe = (c: Correo) => /Contraseña temporal: (\S+)/.exec(c.texto)![1]!;
const enlaceDe = (c: Correo) => /restablecer#(\S+)/.exec(c.texto)![1]!;
const entrar = async (correo: string, contrasena: string) => { const p = new Persona(); const u = await db.uno<{ usuario: string }>('SELECT usuario FROM usuarios WHERE correo = ?', [correo]); return { p, ...await p.pedir('POST', '/acceso/entrar', { usuario: u?.usuario || correo, clave: contrasena }) }; };
beforeAll(async () => { sup = await superadmin(); ({ id: empresa, admin } = await crearEmpresa('Soda', 'soda@prueba.test')); });
beforeEach(async () => { correos = []; sustituirEnvio(async (c) => { correos.push(c); }); await db.correr('DELETE FROM limites'); });
afterAll(() => { sustituirEnvio(); cerrar(); });

describe('contraseña temporal', () => {
  it('llega al correo de la persona y no se le muestra a quien la creó', async () => {
    const r = await admin.hacer('/empresa/usuarios', { nombre: 'Ana', apellidos: 'Mora', correo: 'ana@prueba.test', rol: 'vendedor' });
    expect(r).toMatchObject({ enviado: true });
    expect(r.clave).toBeUndefined();
    expect(correos).toHaveLength(1);
    expect(correos[0]!.para).toBe('ana@prueba.test');
    expect(correos[0]!.asunto).not.toContain(temporalDe(correos[0]!));
    expect(correos[0]!.html).toContain(temporalDe(correos[0]!));
    expect((await db.uno<{ clave_hash: string }>("SELECT clave_hash FROM usuarios WHERE correo = 'ana@prueba.test'"))!.clave_hash).toMatch(/^scrypt\$/);
    expect(JSON.stringify(await admin.ver('/empresa/bitacora'))).not.toContain(temporalDe(correos[0]!));
  });
  it('la empresa nace sola, y cada usuario entra con el rol que se le indicó', async () => {
    const { id } = await sup.hacer('/admin/empresas', { nombre: 'Bazar', cedula: '', telefono: '' });
    expect((await sup.ver(`/admin/empresas/${id}`)).usuarios).toEqual([]);
    expect(correos).toHaveLength(0);
    const estrenar = async (correo: string) => { const { p } = await entrar(correo, temporalDe(correos.find((c) => c.para === correo)!)); await p.hacer('/acceso/estrenar', { clave, confirmar: clave }); return p; };
    await sup.hacer(`/admin/empresas/${id}/usuarios`, { nombre: 'Luis', apellidos: 'Mora', correo: 'luis@prueba.test', rol: 'admin' });
    await sup.hacer(`/admin/empresas/${id}/usuarios`, { nombre: 'Vera', apellidos: 'Mora', correo: 'vera@prueba.test', rol: 'vendedor' });
    const luis = await estrenar('luis@prueba.test'), vera = await estrenar('vera@prueba.test');
    expect((await luis.ver('/acceso/estado')).usuario).toMatchObject({ rol: 'admin', empresa_id: id });
    expect((await vera.ver('/acceso/estado')).usuario.rol).toBe('vendedor');
    // El administrador agrega a otros; el vendedor no, y nadie puede crear un superadministrador.
    await luis.hacer('/empresa/usuarios', { nombre: 'Olga', apellidos: 'Mora', correo: 'olga@prueba.test', rol: 'consulta' });
    expect((await (await estrenar('olga@prueba.test')).ver('/acceso/estado')).usuario).toMatchObject({ rol: 'consulta', empresa_id: id });
    expect((await vera.pedir('POST', '/empresa/usuarios', { nombre: 'X', apellidos: 'Mora', correo: 'x@prueba.test', rol: 'admin' })).estado).toBe(403);
    expect((await luis.pedir('POST', '/empresa/usuarios', { nombre: 'X', apellidos: 'Mora', correo: 'x@prueba.test', rol: 'superadmin' })).estado).toBe(422);
  });
  it('solo deja poner la propia, y después deja de servir', async () => {
    await admin.hacer('/empresa/usuarios', { nombre: 'Beto', apellidos: 'Mora', correo: 'beto@prueba.test', rol: 'admin' });
    const temporal = temporalDe(correos[0]!);
    const { p } = await entrar('beto@prueba.test', temporal);
    expect((await p.ver('/acceso/estado')).usuario.temporal).toBe(1);
    for (const r of ['/productos', '/resumen', '/empresa/usuarios']) expect((await p.pedir('GET', r)).estado, r).toBe(403);
    expect((await p.pedir('POST', '/acceso/estrenar', { clave: temporal, confirmar: temporal })).estado).toBe(422);
    expect((await p.pedir('POST', '/acceso/estrenar', { clave: 'corta', confirmar: 'corta' })).estado).toBe(422);
    expect((await p.pedir('POST', '/acceso/estrenar', { clave, confirmar: `${clave}x` })).estado).toBe(422);
    await p.hacer('/acceso/estrenar', { clave, confirmar: clave });
    await p.ver('/productos');
    expect((await p.pedir('POST', '/acceso/estrenar', { clave: `${clave}z`, confirmar: `${clave}z` })).estado).toBe(409);
    expect((await entrar('beto@prueba.test', temporal)).estado).toBe(401);
    expect((await entrar('beto@prueba.test', clave)).estado).toBe(200);
  });
  it('vence, y la persona puede recuperarse sola', async () => {
    await admin.hacer('/empresa/usuarios', { nombre: 'Caro', apellidos: 'Mora', correo: 'caro@prueba.test', rol: 'consulta' });
    const temporal = temporalDe(correos[0]!);
    await db.correr("UPDATE usuarios SET clave_temporal = 1 WHERE correo = 'caro@prueba.test'");
    expect((await entrar('caro@prueba.test', temporal)).estado).toBe(403);
    await new Persona().hacer('/acceso/olvido', { usuario: 'caro@prueba.test' });
    await new Persona().hacer('/acceso/restablecer', { token: enlaceDe(correos[1]!), clave, confirmar: clave });
    const { p, estado } = await entrar('caro@prueba.test', clave);
    expect(estado).toBe(200);
    await p.ver('/productos');
  });
  it('al generar otra se cierra lo abierto y la anterior deja de servir', async () => {
    const { p } = await entrar('beto@prueba.test', clave);
    const lista = await admin.ver('/empresa/usuarios');
    const id = (c: string) => lista.find((u: { correo: string }) => u.correo === c).id;
    await sup.hacer(`/admin/empresas/${empresa}/usuarios/${id('beto@prueba.test')}/temporal`);
    expect((await p.pedir('GET', '/productos')).estado).toBe(401);
    expect((await entrar('beto@prueba.test', clave)).estado).toBe(401);
    expect((await entrar('beto@prueba.test', temporalDe(correos[0]!))).estado).toBe(200);
    expect((await admin.pedir('POST', `/empresa/usuarios/${id('soda@prueba.test')}/temporal`)).estado).toBe(409);
  });
  it('si el correo falla, se muestra una vez para entregarla a mano', async () => {
    sustituirEnvio(async () => { throw new Error('sin conexión'); });
    const r = await admin.hacer('/empresa/usuarios', { nombre: 'Dani', apellidos: 'Mora', correo: 'dani@prueba.test', rol: 'vendedor' });
    expect(r.enviado).toBe(false);
    expect((await entrar('dani@prueba.test', r.clave)).estado).toBe(200);
  });
});

describe('¿olvidó su contraseña?', () => {
  it('responde igual exista o no la cuenta, y el enlace sirve una vez', async () => {
    const si = await new Persona().pedir('POST', '/acceso/olvido', { usuario: 'soda@prueba.test' });
    const no = await new Persona().pedir('POST', '/acceso/olvido', { usuario: 'nadie@prueba.test' });
    expect([si.estado, si.datos]).toEqual([no.estado, no.datos]);
    expect(correos.map((c) => c.para)).toEqual(['soda@prueba.test']);
    const token = enlaceDe(correos[0]!), nueva = 'Otra-clave-larga-22';
    await new Persona().hacer('/acceso/restablecer', { token, clave: nueva, confirmar: nueva });
    expect((await new Persona().pedir('POST', '/acceso/restablecer', { token, clave: nueva, confirmar: nueva })).estado).toBe(403);
    expect((await admin.pedir('GET', '/productos')).estado).toBe(401); // cierra lo que estaba abierto
    expect((await entrar('soda@prueba.test', nueva)).estado).toBe(200);
  });
  it('también le sirve al superadministrador', async () => {
    await new Persona().hacer('/acceso/olvido', { usuario: 'super@prueba.test' });
    expect(correos[0]!.para).toBe('super@prueba.test');
  });
  it('el enlace vence y no llega a quien está bloqueado', async () => {
    await new Persona().hacer('/acceso/olvido', { usuario: 'super@prueba.test' });
    await db.correr('UPDATE enlaces_clave SET vence = 1');
    expect((await new Persona().pedir('POST', '/acceso/restablecer', { token: enlaceDe(correos[0]!), clave: 'Otra-clave-larga-33', confirmar: 'Otra-clave-larga-33' })).estado).toBe(403);
    await db.correr("UPDATE usuarios SET estado = 'bloqueado' WHERE correo = 'dani@prueba.test'");
    await new Persona().hacer('/acceso/olvido', { usuario: 'dani@prueba.test' });
    expect(correos).toHaveLength(1);
  });
  it('sin correo configurado dice a quién acudir', async () => {
    sustituirEnvio();
    const r = await new Persona().pedir('POST', '/acceso/olvido', { usuario: 'soda@prueba.test' });
    expect(r.estado).toBe(403);
    expect(r.datos.error).toContain('contraseña temporal');
  });
});

describe('usuario para entrar', () => {
  it('es nombre.apellido.empresa, sin tildes, y no se repite', async () => {
    sustituirEnvio(); // sin correo, la temporal se entrega a mano
    const { admin: jefa } = await crearEmpresa('Garlí Shop', 'garli@prueba.test');
    sustituirEnvio(async (c) => { correos.push(c); });
    const crear = async (nombre: string, apellidos: string, correo: string) => (await jefa.hacer('/empresa/usuarios', { nombre, apellidos, correo, rol: 'vendedor' })).usuario;
    expect(await crear('Adriana', 'Garita Gómez', 'adri1@prueba.test')).toBe('adriana.garita.garlishop');
    expect(await crear('Adriana María', 'Garita', 'adri2@prueba.test')).toBe('adriana.garita2.garlishop');
    expect(await crear('José', 'De la O Peña', 'jose@prueba.test')).toBe('jose.delao.garlishop');
    const correo = correos.find((c) => c.para === 'adri1@prueba.test')!;
    expect(correo.texto).toContain('Usuario: adriana.garita.garlishop');
    const entra = (usuario: string) => new Persona().pedir('POST', '/acceso/entrar', { usuario, clave: temporalDe(correo) });
    expect((await entra('adri1@prueba.test')).estado).toBe(401); // con el correo no
    expect((await entra(' Adriana.Garita.GarliShop ')).estado).toBe(200);
    const u = (await jefa.ver('/empresa/usuarios')).find((x: { usuario: string }) => x.usuario === 'adriana.garita2.garlishop').id;
    const cambiar = (usuario: string) => jefa.pedir('PUT', `/empresa/usuarios/${u}`, { usuario });
    expect((await cambiar('adriana.garita.garlishop')).estado).toBe(409);
    expect((await cambiar('adriana.garita.otraempresa')).estado).toBe(422);
    expect((await cambiar('Adriana <b>')).estado).toBe(422);
    expect((await cambiar('adrianam.garita.garlishop')).estado).toBe(200);
  });
  it('se recupera con el usuario, y quien entraba con el correo recibe el suyo', async () => {
    await new Persona().hacer('/acceso/olvido', { usuario: 'adriana.garita.garlishop' });
    expect([correos[0]!.para, correos[0]!.texto.includes('Su usuario es adriana.garita.garlishop.')]).toEqual(['adri1@prueba.test', true]);
    await db.correr("UPDATE usuarios SET usuario = '' WHERE correo = 'jose@prueba.test'");
    expect((await new Persona().pedir('POST', '/acceso/entrar', { usuario: 'jose@prueba.test', clave: 'x' })).datos.error).toContain('no coinciden');
    const { id: u, empresa_id } = (await db.uno<{ id: number; empresa_id: number }>("SELECT id, empresa_id FROM usuarios WHERE correo = 'jose@prueba.test'"))!;
    expect((await sup.hacer(`/admin/empresas/${empresa_id}/usuarios/${u}/temporal`)).usuario).toBe('jose.delao.garlishop');
  });
});
