import { Hono } from 'hono';
import { z } from 'zod';
import { formatoCantidad } from '../../shared/dinero.ts';
import { hoy, sumarDias } from '../../shared/fechas.ts';
import { codigoDe, letrasDe, MOTIVOS, type Motivo } from '../../shared/negocio.ts';
import { cantidad, monto, opcional, ref, si, tasa, texto } from '../campos.ts';
import { actualizar, insertar, obtener } from '../datos.ts';
import { db, transaccion, type Consultas } from '../db.ts';
import { ErrorApi, idDe, leerCuerpo } from '../errores.ts';
import { mover, vendeSinExistencia, type Producto } from '../inventario.ts';
import { auditar, permitir, type Entorno } from '../seguridad.ts';

export const productos = new Hono<Entorno>();
const datos = z.object({ nombre: texto(120), categoria_id: ref, barras: opcional(60), unidad: texto(20), precio: monto, costo: monto, tasa, inventario: si, minimo: cantidad, activo: si, nota: opcional(500) });
/** El costo es información del dueño: a quien vende no se le envía. */
const visible = (p: Producto, rol: string) => (rol === 'vendedor' ? { ...p, costo: 0 } : p);
async function barrasLibre(q: Consultas, empresa: number, barras: string, id = 0): Promise<void> {
  const otro = barras && await q.uno<{ nombre: string }>('SELECT nombre FROM productos WHERE empresa_id = ? AND barras = ? AND id <> ?', [empresa, barras, id]);
  if (otro) throw new ErrorApi(409, `${otro.nombre} ya tiene ese código de barras.`);
}
/** El código lo pone siempre el sistema: las letras de la categoría y su consecutivo. */
async function nuevoCodigo(t: Consultas, empresa: number, categoria: number): Promise<string> {
  const c = await t.uno<{ letras: string; n: number }>('UPDATE categorias SET siguiente = siguiente + 1 WHERE id = ? AND empresa_id = ? RETURNING letras, siguiente - 1 n', [categoria, empresa]);
  if (!c) throw new ErrorApi(422, 'Escoja la categoría del producto.');
  return codigoDe(c.letras, c.n);
}
const LISTA = 'SELECT p.*, k.nombre categoria FROM productos p JOIN categorias k ON k.id = p.categoria_id WHERE p.empresa_id = ?';

productos.get('/', async (c) => c.json((await db.todos<Producto>(`${LISTA} ORDER BY p.nombre COLLATE NOCASE`, [c.get('empresa')])).map((p) => visible(p, c.get('usuario').rol))));
productos.get('/:id', async (c) => {
  const e = c.get('empresa');
  const { rol } = c.get('usuario');
  const p = await db.uno<Producto>(`${LISTA} AND p.id = ?`, [e, idDe(c)]);
  if (!p) throw new ErrorApi(404, 'No se encontró el registro.');
  const movimientos = await db.todos('SELECT id, fecha, tipo, cantidad, queda, detalle, venta_id, compra_id, usuario FROM movimientos WHERE producto_id = ? AND empresa_id = ? ORDER BY id DESC LIMIT 200', [p.id, e]);
  // Quien vende ve solo sus ventas: el total del negocio no se le envía.
  const mes = rol === 'vendedor' ? null : await db.uno("SELECT COALESCE(SUM(l.cantidad), 0) cantidad, COALESCE(SUM(l.total), 0) total, COALESCE(SUM(l.total - l.impuesto - l.costo), 0) ganancia FROM venta_lineas l JOIN ventas v ON v.id = l.venta_id WHERE l.producto_id = ? AND l.empresa_id = ? AND v.anulada = '' AND v.fecha > ?", [p.id, e, sumarDias(hoy(), -30)]);
  return c.json({ ...visible(p, rol), movimientos, mes });
});
productos.post('/', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const { inicial, ...d } = await leerCuerpo(c, datos.extend({ inicial: cantidad.default(0) }));
  const id = await transaccion(async (t) => {
    await barrasLibre(t, e, d.barras);
    const nuevo = await insertar(t, 'productos', e, { ...d, codigo: await nuevoCodigo(t, e, d.categoria_id) });
    if (d.inventario && inicial) await mover(t, e, c.get('usuario'), nuevo, inicial, 'inicial');
    return nuevo;
  });
  return c.json({ id }, 201);
});
/** Varios de una vez, desde un archivo. Lo que ya existe se deja como está: subir el mismo archivo otra vez no repite nada. */
productos.post('/subir', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const { lista } = await leerCuerpo(c, z.object({ lista: z.array(datos.omit({ categoria_id: true, activo: true }).extend({ categoria: texto(60), inicial: cantidad.default(0) })).min(1).max(500) }));
  const igual = (t: string) => t.toLocaleLowerCase('es');
  const r = await transaccion(async (t) => {
    const hay = await t.todos<{ nombre: string; barras: string }>('SELECT nombre, barras FROM productos WHERE empresa_id = ?', [e]);
    const nombres = new Set(hay.map((p) => igual(p.nombre))), barras = new Set(hay.map((p) => p.barras).filter(Boolean));
    const nuevos = lista.filter((p) => {
      if (nombres.has(igual(p.nombre)) || (p.barras && barras.has(p.barras))) return false;
      nombres.add(igual(p.nombre));
      if (p.barras) barras.add(p.barras);
      return true;
    });
    const categorias = await t.todos<{ id: number; nombre: string; letras: string; siguiente: number }>('SELECT id, nombre, letras, siguiente FROM categorias WHERE empresa_id = ?', [e]);
    let creadas = 0;
    for (const [clave, suyos] of Map.groupBy(nuevos, (p) => igual(p.categoria))) {
      let k = categorias.find((x) => igual(x.nombre) === clave);
      if (!k) {
        const letras = letrasDe(suyos[0]!.categoria, categorias.map((x) => x.letras));
        k = { id: await insertar(t, 'categorias', e, { nombre: suyos[0]!.categoria, letras }), nombre: suyos[0]!.categoria, letras, siguiente: 1 };
        categorias.push(k);
        creadas += 1;
      }
      // Todo en pocas consultas: la base en la nube limita cuánto puede durar una transacción.
      for (let i = 0; i < suyos.length; i += 100) {
        const grupo = suyos.slice(i, i + 100);
        await t.correr(`INSERT INTO productos (empresa_id, categoria_id, codigo, nombre, barras, unidad, precio, costo, tasa, inventario, existencia, minimo, nota) VALUES ${grupo.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
          grupo.flatMap((p, n) => [e, k.id, codigoDe(k.letras, k.siguiente + i + n), p.nombre, p.barras, p.unidad, p.precio, p.costo, p.tasa, p.inventario, p.inventario ? p.inicial : 0, p.minimo, p.nota]));
      }
      await t.correr('UPDATE categorias SET siguiente = siguiente + ? WHERE id = ? AND empresa_id = ?', [suyos.length, k.id, e]);
    }
    // Solo los recién creados tienen existencia sin ningún movimiento.
    if (nuevos.length) await t.correr(`INSERT INTO movimientos (empresa_id, producto_id, fecha, tipo, cantidad, queda, usuario) SELECT empresa_id, id, ?, 'inicial', existencia, existencia, ? FROM productos p
      WHERE empresa_id = ? AND existencia <> 0 AND NOT EXISTS (SELECT 1 FROM movimientos m WHERE m.producto_id = p.id)`, [new Date().toISOString(), c.get('usuario').nombre, e]);
    if (nuevos.length) await auditar(t, c.get('usuario'), 'Subió productos', String(nuevos.length));
    return { creados: nuevos.length, repetidos: lista.length - nuevos.length, categorias: creadas };
  });
  return c.json(r, 201);
});
productos.put('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  const d = await leerCuerpo(c, datos);
  await transaccion(async (t) => {
    const antes = await obtener<Producto>(t, 'productos', e, id);
    await barrasLibre(t, e, d.barras, id);
    if (!d.inventario && antes.existencia !== 0) throw new ErrorApi(409, 'Todavía tiene existencia. Déjela en cero antes de dejar de llevar su inventario.');
    // En otra categoría le toca otro código. Las facturas ya hechas conservan el que tenía.
    const codigo = d.categoria_id === antes.categoria_id ? antes.codigo : await nuevoCodigo(t, e, d.categoria_id);
    await actualizar(t, 'productos', e, id, { ...d, codigo });
    if (antes.precio !== d.precio || antes.costo !== d.costo) await auditar(t, c.get('usuario'), 'Cambió precio o costo', d.nombre);
  });
  return c.json({ ok: true });
});
productos.delete('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  await transaccion(async (t) => {
    const p = await obtener<Producto>(t, 'productos', e, id);
    if (await t.uno('SELECT 1 x FROM venta_lineas WHERE producto_id = ? UNION ALL SELECT 1 FROM compra_lineas WHERE producto_id = ? UNION ALL SELECT 1 FROM cotizacion_lineas WHERE producto_id = ? LIMIT 1', [id, id, id])) throw new ErrorApi(409, 'Ya tiene ventas, compras o cotizaciones. Edítelo y desactívelo para que no aparezca al facturar.');
    await t.correr('DELETE FROM movimientos WHERE producto_id = ? AND empresa_id = ?', [id, e]);
    await t.correr('DELETE FROM productos WHERE id = ? AND empresa_id = ?', [id, e]);
    await auditar(t, c.get('usuario'), 'Borró un producto', p.nombre);
  });
  return c.json({ ok: true });
});

/** `conto` fija lo que hay de verdad; `entro` y `salio` suman o restan. */
productos.post('/:id/ajuste', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  const d = await leerCuerpo(c, z.object({ modo: z.enum(['conto', 'entro', 'salio']), cantidad, motivo: z.enum(Object.keys(MOTIVOS) as [Motivo, ...Motivo[]]), nota: opcional(200) }));
  const queda = await transaccion(async (t) => {
    const p = await obtener<Producto>(t, 'productos', e, id);
    if (!p.inventario) throw new ErrorApi(409, 'Este producto no lleva inventario.');
    const cambio = d.modo === 'conto' ? d.cantidad - p.existencia : d.modo === 'entro' ? d.cantidad : -d.cantidad;
    if (!cambio) throw new ErrorApi(422, d.modo === 'conto' ? 'La existencia ya es esa: no hay nada que ajustar.' : 'La cantidad debe ser mayor que cero.');
    const q = await mover(t, e, c.get('usuario'), id, cambio, 'ajuste', { detalle: [MOTIVOS[d.motivo], d.nota].filter(Boolean).join(': '), negativo: await vendeSinExistencia(t, e) });
    await auditar(t, c.get('usuario'), 'Ajustó el inventario', `${p.nombre}: ${formatoCantidad(cambio)}`);
    return q;
  });
  return c.json({ queda });
});

export const categorias = new Hono<Entorno>();
const categoria = z.object({ nombre: texto(60), letras: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{2,5})?$/, 'deben ser de 2 a 5 letras o números, sin tildes').default('') });
async function categoriaLibre(q: Consultas, empresa: number, d: z.output<typeof categoria>, id = 0): Promise<string> {
  const otras = await q.todos<{ nombre: string; letras: string }>('SELECT nombre, letras FROM categorias WHERE empresa_id = ? AND id <> ?', [empresa, id]);
  if (otras.some((o) => o.nombre.toLocaleLowerCase('es') === d.nombre.toLocaleLowerCase('es'))) throw new ErrorApi(409, 'Ya hay una categoría con ese nombre.');
  const usa = otras.find((o) => o.letras === d.letras);
  if (usa) throw new ErrorApi(409, `${usa.nombre} ya usa las letras ${d.letras}.`);
  return d.letras || letrasDe(d.nombre, otras.map((o) => o.letras));
}
categorias.get('/', async (c) => c.json(await db.todos('SELECT k.id, k.nombre, k.letras, k.siguiente, COUNT(p.id) productos FROM categorias k LEFT JOIN productos p ON p.categoria_id = k.id WHERE k.empresa_id = ? GROUP BY k.id ORDER BY k.nombre', [c.get('empresa')])));
categorias.post('/', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const d = await leerCuerpo(c, categoria);
  return c.json({ id: await transaccion(async (t) => insertar(t, 'categorias', e, { nombre: d.nombre, letras: await categoriaLibre(t, e, d) })) }, 201);
});
categorias.put('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  const d = await leerCuerpo(c, categoria);
  await transaccion(async (t) => {
    const antes = await obtener<{ letras: string; siguiente: number }>(t, 'categorias', e, id);
    const letras = await categoriaLibre(t, e, { ...d, letras: d.letras || antes.letras }, id);
    if (letras !== antes.letras && antes.siguiente > 1) throw new ErrorApi(409, 'Ya hay códigos con esas letras: solo se puede cambiar el nombre.');
    await actualizar(t, 'categorias', e, id, { nombre: d.nombre, letras });
  });
  return c.json({ ok: true });
});
categorias.delete('/:id', permitir('admin'), async (c) => {
  const e = c.get('empresa');
  const id = idDe(c);
  await transaccion(async (t) => {
    const k = await obtener<{ nombre: string }>(t, 'categorias', e, id);
    if (await t.uno('SELECT 1 x FROM productos WHERE categoria_id = ? LIMIT 1', [id])) throw new ErrorApi(409, 'Todavía tiene productos. Páselos a otra categoría primero.');
    await t.correr('DELETE FROM categorias WHERE id = ? AND empresa_id = ?', [id, e]);
    await auditar(t, c.get('usuario'), 'Borró una categoría', k.nombre);
  });
  return c.json({ ok: true });
});
