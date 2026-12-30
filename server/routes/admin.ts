import { Hono } from 'hono';
import { z } from 'zod';
import { correo, nombrePersona, opcional, texto } from '../campos.ts';
import { db, transaccion } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { TABLAS_EMPRESA } from '../esquema.ts';
import { auditar, type Entorno } from '../seguridad.ts';
import { cambiarUsuario, crearTemporal, entregarTemporal, insertarUsuario, renovarTemporal, usuarioCambios, usuarioDe, usuarioNuevo, usuariosDe } from '../usuarios.ts';

// El superadministrador crea empresas y sus usuarios. Nunca ve ventas, inventario ni montos.
export const admin = new Hono<Entorno>();
interface Empresa { id: number; nombre: string; cedula: string; telefono: string; correo: string; estado: 'activa' | 'suspendida'; creada: string }
async function empresaDe(id: number): Promise<Empresa> {
  const e = await db.uno<Empresa>('SELECT id, nombre, cedula, telefono, correo, estado, creada FROM empresas WHERE id = ?', [id]);
  if (!e) throw new ErrorApi(404, 'No se encontró la empresa.');
  return e;
}

admin.get('/empresas', async (c) => c.json(await db.todos(`SELECT e.id, e.nombre, e.cedula, e.telefono, e.correo, e.estado, e.creada, COUNT(u.id) usuarios, MAX(u.ultimo_ingreso) ultimo_ingreso
  FROM empresas e LEFT JOIN usuarios u ON u.empresa_id = e.id GROUP BY e.id ORDER BY e.nombre COLLATE NOCASE`)));
admin.post('/empresas', async (c) => {
  const yo = c.get('usuario');
  const d = await leerCuerpo(c, z.object({ nombre: texto(120), cedula: opcional(30), telefono: opcional(30), admin_nombre: nombrePersona, admin_correo: correo }));
  const temporal = await crearTemporal(yo);
  const { id, user } = await transaccion(async (t) => {
    const { id } = await t.correr('INSERT INTO empresas (nombre, cedula, telefono, creada) VALUES (?, ?, ?, ?)', [d.nombre, d.cedula, d.telefono, new Date().toISOString()]);
    const user = await insertarUsuario(t, id, { nombre: d.admin_nombre, correo: d.admin_correo, rol: 'admin' }, temporal);
    await auditar(t, yo, 'Creó la empresa', `${d.nombre}, administrada por ${d.admin_correo}`);
    return { id, user };
  });
  return c.json({ ...await entregarTemporal(user, d.admin_correo, d.nombre, temporal.clave), id }, 201);
});
admin.get('/empresas/:id', async (c) => { const e = await empresaDe(idDe(c)); return c.json({ ...e, usuarios: await usuariosDe(e.id) }); });
admin.put('/empresas/:id', async (c) => {
  const e = await empresaDe(idDe(c));
  const d = await leerCuerpo(c, z.object({ nombre: texto(120), cedula: opcional(30), telefono: opcional(30) }));
  await db.correr('UPDATE empresas SET nombre = ?, cedula = ?, telefono = ? WHERE id = ?', [d.nombre, d.cedula, d.telefono, e.id]);
  await auditar(db, c.get('usuario'), 'Editó la empresa', d.nombre);
  return c.json({ ok: true });
});
admin.put('/empresas/:id/estado', async (c) => {
  const e = await empresaDe(idDe(c));
  const { estado } = await leerCuerpo(c, z.object({ estado: z.enum(['activa', 'suspendida']) }));
  await transaccion(async (t) => {
    await t.correr('UPDATE empresas SET estado = ? WHERE id = ?', [estado, e.id]);
    if (estado === 'suspendida') await t.correr('DELETE FROM sesiones WHERE user_id IN (SELECT id FROM usuarios WHERE empresa_id = ?)', [e.id]);
    await auditar(t, c.get('usuario'), estado === 'activa' ? 'Reactivó la empresa' : 'Suspendió la empresa', e.nombre);
  });
  return c.json({ ok: true });
});
admin.delete('/empresas/:id', async (c) => {
  const e = await empresaDe(idDe(c));
  const { nombre } = await leerCuerpo(c, z.object({ nombre: z.string() }));
  if (e.estado !== 'suspendida') throw new ErrorApi(409, 'Primero suspenda la empresa.');
  if (nombre.trim() !== e.nombre) throw new ErrorApi(422, 'El nombre escrito no coincide con el de la empresa.');
  await transaccion(async (t) => {
    for (const tabla of TABLAS_EMPRESA) await t.correr(`DELETE FROM ${tabla} WHERE empresa_id = ?`, [e.id]);
    for (const tabla of ['sesiones', 'enlaces_clave', 'accesos']) await t.correr(`DELETE FROM ${tabla} WHERE user_id IN (SELECT id FROM usuarios WHERE empresa_id = ?)`, [e.id]);
    await t.correr('DELETE FROM usuarios WHERE empresa_id = ?', [e.id]);
    await t.correr('DELETE FROM empresas WHERE id = ?', [e.id]);
    await auditar(t, c.get('usuario'), 'Borró la empresa y todos sus datos', e.nombre);
  });
  return c.json({ ok: true });
});

admin.post('/empresas/:id/usuarios', async (c) => {
  const e = await empresaDe(idDe(c));
  const d = await leerCuerpo(c, usuarioNuevo);
  const temporal = await crearTemporal(c.get('usuario'));
  const id = await transaccion(async (t) => { const n = await insertarUsuario(t, e.id, d, temporal); await auditar(t, c.get('usuario'), 'Creó un usuario', `${d.correo} en ${e.nombre}`); return n; });
  return c.json(await entregarTemporal(id, d.correo, e.nombre, temporal.clave), 201);
});
admin.put('/empresas/:id/usuarios/:uid', async (c) => {
  await cambiarUsuario(c.get('usuario'), await usuarioDe(idDe(c), idDe(c, 'uid')), await leerCuerpo(c, usuarioCambios));
  return c.json({ ok: true });
});
admin.post('/empresas/:id/usuarios/:uid/temporal', async (c) => {
  const e = await empresaDe(idDe(c));
  return c.json(await renovarTemporal(c.get('usuario'), await usuarioDe(e.id, idDe(c, 'uid')), e.nombre), 201);
});

admin.get('/accesos', async (c) => c.json(await db.todos(`SELECT a.id, a.correo, u.nombre, e.nombre empresa, a.fecha, a.resultado, a.ip, a.lugar, a.equipo
  FROM accesos a LEFT JOIN usuarios u ON u.id = a.user_id LEFT JOIN empresas e ON e.id = u.empresa_id ORDER BY a.id DESC LIMIT 500`)));
admin.get('/bitacora', async (c) => c.json(await db.todos('SELECT id, fecha, actor, accion, detalle FROM auditoria WHERE empresa_id IS NULL ORDER BY id DESC LIMIT 500')));
