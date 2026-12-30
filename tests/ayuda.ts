import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from 'vitest';

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), 'negocios-')), 'prueba.db')}`;
const { crearApp } = await import('../server/app.ts');
const { cliente, migrar } = await import('../server/db.ts');
const { prepararCodigoInicial } = await import('../server/routes/acceso.ts');
await migrar();
export const app = crearApp();
export const cerrar = () => cliente.close();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;
export const clave = 'Una-clave-de-prueba-1';
export class Persona {
  cookie = '';
  /** La categoría con que se crean los productos de prueba de su empresa. */
  categoria = 0;
  async pedir(metodo: string, ruta: string, cuerpo?: unknown, extra: Record<string, string> = {}): Promise<{ estado: number; datos: Json; r: Response }> {
    const r = await app.request(`/api${ruta}`, { method: metodo, headers: { 'content-type': 'application/json', 'x-quioro': '1', cookie: this.cookie, ...extra }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    const nueva = r.headers.get('set-cookie');
    if (nueva) this.cookie = nueva.split(';')[0]!;
    const texto = await r.text();
    let datos: Json = texto;
    try { datos = JSON.parse(texto); } catch { /* CSV */ }
    return { estado: r.status, datos, r };
  }
  async ver(ruta: string): Promise<Json> { const x = await this.pedir('GET', ruta); expect(x.estado, `GET ${ruta}: ${JSON.stringify(x.datos)}`).toBe(200); return x.datos; }
  /** Crea o ejecuta algo y exige que salga bien. */
  async hacer(ruta: string, cuerpo: unknown = {}, metodo = 'POST'): Promise<Json> { const x = await this.pedir(metodo, ruta, cuerpo); expect(x.estado, `${metodo} ${ruta}: ${JSON.stringify(x.datos)}`).toBeLessThan(300); return x.datos; }
}
/** Entra con la contraseña temporal y pone la suya, como lo haría la persona. */
export async function entrarCon(temporal: string, usuario: string): Promise<Persona> {
  const p = new Persona();
  await p.hacer('/acceso/entrar', { usuario, clave: temporal });
  await p.hacer('/acceso/estrenar', { clave, confirmar: clave });
  return p;
}
let jefe: Persona | null = null;
export async function superadmin(): Promise<Persona> {
  if (jefe) return jefe;
  jefe = new Persona();
  await jefe.hacer('/acceso/inicial', { codigo: await prepararCodigoInicial(), nombre: 'Super', correo: 'super@prueba.test', clave, confirmar: clave });
  return jefe;
}
export async function crearEmpresa(nombre: string, correo: string): Promise<{ id: number; admin: Persona }> {
  const sup = await superadmin();
  const { id } = await sup.hacer('/admin/empresas', { nombre, cedula: '', telefono: '' });
  const r = await sup.hacer(`/admin/empresas/${id}/usuarios`, { nombre: 'Admin', apellidos: 'Mora', correo, rol: 'admin' });
  const admin = await entrarCon(r.clave, r.usuario);
  admin.categoria = (await admin.hacer('/categorias', { nombre: 'General' })).id;
  return { id, admin };
}
export async function crearUsuario(admin: Persona, rol: string, correo: string): Promise<Persona> {
  const r = await admin.hacer('/empresa/usuarios', { nombre: 'Persona', apellidos: 'Mora', correo, rol });
  return entrarCon(r.clave, r.usuario);
}
export const producto = (de: Persona, x: object = {}) => ({ nombre: 'Arroz', categoria_id: de.categoria, barras: '', unidad: 'unidad', precio: 113_000, costo: 60_000, tasa: 1300, inventario: true, minimo: 0, activo: true, nota: '', ...x });
export const venta = (lineas: object[], x: object = {}) => ({ llave: crypto.randomUUID(), tipo: 'contado', medio: 'efectivo', nota: '', lineas, ...x });
export const linea = (producto_id: number, cantidad: number, precio: number, descuento = 0) => ({ producto_id, cantidad: cantidad * 1000, precio, descuento });
