import { Hono } from 'hono';
import { z } from 'zod';
import { correoOpcional, opcional, si, texto } from '../campos.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';
import { cambiarUsuario, crearTemporal, entregarTemporal, insertarUsuario, renovarTemporal, usuarioCambios, usuarioDe, usuarioNuevo, usuariosDe } from '../usuarios.ts';

/** Datos, usuarios y bitácora de la propia empresa. Solo para su administrador. */
export const empresa = new Hono<Entorno>();
empresa.use('*', permitir('admin'));

empresa.put('/', async (c) => {
  const d = await leerCuerpo(c, z.object({
    nombre: texto(120), cedula: opcional(30), telefono: opcional(30), correo: correoOpcional, direccion: opcional(200), como_pagar: opcional(300), pie: opcional(200),
    prefijo: z.string().trim().max(8).regex(/^[A-Za-z0-9-]*$/, 'solo puede llevar letras, números y guiones'), cobra_iva: si, vende_sin_existencia: si,
  }));
  await db.correr(`UPDATE empresas SET ${Object.keys(d).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(d), c.get('empresa')]);
  await auditar(db, c.get('usuario'), 'Cambió los datos de la empresa');
  return c.json({ ok: true });
});

// Solo PNG o JPEG, comprobado por el contenido y no por lo que diga la solicitud. Un SVG podría traer código.
const FIRMAS: Record<string, number[]> = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff] };
empresa.put('/logo', async (c) => {
  const { logo } = await leerCuerpo(c, z.object({ logo: z.string().max(280_000, 'es muy grande') }));
  if (logo) {
    const [, tipo, datos] = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(logo) ?? [];
    if (!tipo || !FIRMAS[tipo]!.every((b, i) => Buffer.from(datos!.slice(0, 16), 'base64')[i] === b)) throw new ErrorApi(422, 'El logo debe ser una imagen PNG o JPG.');
  }
  await db.correr('UPDATE empresas SET logo = ? WHERE id = ?', [logo, c.get('empresa')]);
  return c.json({ ok: true });
});

const nombreEmpresa = async (id: number) => (await db.uno<{ nombre: string }>('SELECT nombre FROM empresas WHERE id = ?', [id]))!.nombre;
empresa.get('/usuarios', async (c) => c.json(await usuariosDe(c.get('empresa'))));
empresa.post('/usuarios', async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, usuarioNuevo);
  const temporal = await crearTemporal(c.get('usuario'));
  const id = await transaccion(async (t) => { const n = await insertarUsuario(t, e, d, temporal); await auditar(t, c.get('usuario'), 'Creó un usuario', d.correo); return n; });
  return c.json(await entregarTemporal(id, d.correo, await nombreEmpresa(e), temporal.clave), 201);
});
empresa.put('/usuarios/:id', async (c) => {
  await cambiarUsuario(c.get('usuario'), await usuarioDe(c.get('empresa'), idDe(c)), await leerCuerpo(c, usuarioCambios));
  return c.json({ ok: true });
});
empresa.post('/usuarios/:id/temporal', async (c) => {
  const u = await usuarioDe(c.get('empresa'), idDe(c));
  return c.json(await renovarTemporal(c.get('usuario'), u, await nombreEmpresa(c.get('empresa'))), 201);
});
empresa.get('/bitacora', async (c) => c.json(await db.todos('SELECT id, fecha, actor, accion, detalle FROM auditoria WHERE empresa_id = ? ORDER BY id DESC LIMIT 300', [c.get('empresa')])));
