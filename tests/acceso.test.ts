import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Correo } from '../server/correo.ts';
import { cerrar, clave, crearEmpresa, Persona, superadmin } from './ayuda.ts';
const { sustituirEnvio } = await import('../server/correo.ts');
const { db } = await import('../server/db.ts');

let correos: Correo[] = [], sup: Persona, admin: Persona, empresa: number;
const temporalDe = (c: Correo) => /Contraseña temporal: (\S+)/.exec(c.texto)![1]!;
const enlaceDe = (c: Correo) => /restablecer#(\S+)/.exec(c.texto)![1]!;
const entrar = async (correo: string, contrasena: string) => { const p = new Persona(); return { p, ...await p.pedir('POST', '/acceso/entrar', { correo, clave: contrasena }) }; };
beforeAll(async () => { sup = await superadmin(); ({ id: empresa, admin } = await crearEmpresa('Soda', 'soda@prueba.test')); });
beforeEach(async () => { correos = []; sustituirEnvio(async (c) => { correos.push(c); }); await db.correr('DELETE FROM limites'); });
afterAll(() => { sustituirEnvio(); cerrar(); });

describe('contraseña temporal', () => {
  it('llega al correo de la persona y no se le muestra a quien la creó', async () => {
    const r = await admin.hacer('/empresa/usuarios', { nombre: 'Ana', correo: 'ana@prueba.test', rol: 'vendedor' });
    expect(r).toMatchObject({ enviado: true });
    expect(r.clave).toBeUndefined();
    expect(correos).toHaveLength(1);
    expect(correos[0]!.para).toBe('ana@prueba.test');
    expect(correos[0]!.asunto).not.toContain(temporalDe(correos[0]!));
    expect(correos[0]!.html).toContain(temporalDe(correos[0]!));
    expect((await db.uno<{ clave_hash: string }>("SELECT clave_hash FROM usuarios WHERE correo = 'ana@prueba.test'"))!.clave_hash).toMatch(/^scrypt\$/);
    expect(JSON.stringify(await admin.ver('/empresa/bitacora'))).not.toContain(temporalDe(correos[0]!));
  });
  it('también al administrador de una empresa nueva', async () => {
    const r = await sup.hacer('/admin/empresas', { nombre: 'Bazar', cedula: '', telefono: '', admin_nombre: 'Luis', admin_correo: 'luis@prueba.test' });
    expect(r.clave).toBeUndefined();
    expect((await entrar('luis@prueba.test', temporalDe(correos[0]!))).estado).toBe(200);
  });
  it('solo deja poner la propia, y después deja de servir', async () => {
    await admin.hacer('/empresa/usuarios', { nombre: 'Beto', correo: 'beto@prueba.test', rol: 'admin' });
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
    await admin.hacer('/empresa/usuarios', { nombre: 'Caro', correo: 'caro@prueba.test', rol: 'consulta' });
    const temporal = temporalDe(correos[0]!);
    await db.correr("UPDATE usuarios SET clave_temporal = 1 WHERE correo = 'caro@prueba.test'");
    expect((await entrar('caro@prueba.test', temporal)).estado).toBe(403);
    await new Persona().hacer('/acceso/olvido', { correo: 'caro@prueba.test' });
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
    const r = await admin.hacer('/empresa/usuarios', { nombre: 'Dani', correo: 'dani@prueba.test', rol: 'vendedor' });
    expect(r.enviado).toBe(false);
    expect((await entrar('dani@prueba.test', r.clave)).estado).toBe(200);
  });
});

describe('¿olvidó su contraseña?', () => {
  it('responde igual exista o no la cuenta, y el enlace sirve una vez', async () => {
    const si = await new Persona().pedir('POST', '/acceso/olvido', { correo: 'soda@prueba.test' });
    const no = await new Persona().pedir('POST', '/acceso/olvido', { correo: 'nadie@prueba.test' });
    expect([si.estado, si.datos]).toEqual([no.estado, no.datos]);
    expect(correos.map((c) => c.para)).toEqual(['soda@prueba.test']);
    const token = enlaceDe(correos[0]!), nueva = 'Otra-clave-larga-22';
    await new Persona().hacer('/acceso/restablecer', { token, clave: nueva, confirmar: nueva });
    expect((await new Persona().pedir('POST', '/acceso/restablecer', { token, clave: nueva, confirmar: nueva })).estado).toBe(403);
    expect((await admin.pedir('GET', '/productos')).estado).toBe(401); // cierra lo que estaba abierto
    expect((await entrar('soda@prueba.test', nueva)).estado).toBe(200);
  });
  it('también le sirve al superadministrador', async () => {
    await new Persona().hacer('/acceso/olvido', { correo: 'super@prueba.test' });
    expect(correos[0]!.para).toBe('super@prueba.test');
  });
  it('el enlace vence y no llega a quien está bloqueado', async () => {
    await new Persona().hacer('/acceso/olvido', { correo: 'super@prueba.test' });
    await db.correr('UPDATE enlaces_clave SET vence = 1');
    expect((await new Persona().pedir('POST', '/acceso/restablecer', { token: enlaceDe(correos[0]!), clave: 'Otra-clave-larga-33', confirmar: 'Otra-clave-larga-33' })).estado).toBe(403);
    await db.correr("UPDATE usuarios SET estado = 'bloqueado' WHERE correo = 'dani@prueba.test'");
    await new Persona().hacer('/acceso/olvido', { correo: 'dani@prueba.test' });
    expect(correos).toHaveLength(1);
  });
  it('sin correo configurado dice a quién acudir', async () => {
    sustituirEnvio();
    const r = await new Persona().pedir('POST', '/acceso/olvido', { correo: 'soda@prueba.test' });
    expect(r.estado).toBe(403);
    expect(r.datos.error).toContain('contraseña temporal');
  });
});
