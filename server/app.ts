import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { ZodError } from 'zod';
import { config, RAIZ } from './config.ts';
import { db } from './db.ts';
import { CSP, HSTS } from './encabezados.ts';
import { ErrorApi } from './errores.ts';
import { acceso } from './routes/acceso.ts';
import { admin } from './routes/admin.ts';
import { analisis } from './routes/analisis.ts';
import { compras, gastos } from './routes/compras.ts';
import { cotizaciones } from './routes/cotizaciones.ts';
import { empleados } from './routes/empleados.ts';
import { empresa } from './routes/empresa.ts';
import { clientes, proveedores } from './routes/personas.ts';
import { categorias, productos } from './routes/productos.ts';
import { cobranza, ventas } from './routes/ventas.ts';
import { exigirClavePropia, exigirEmpresa, exigirSesion, exigirSuperadmin, protegerCsrf, type Entorno } from './seguridad.ts';

export function crearApp() {
  const app = new Hono();

  app.onError((e, c) => {
    if (e instanceof ErrorApi) return c.json({ error: e.message }, e.estado);
    if (e instanceof ZodError) return c.json({ error: 'Los filtros de la consulta no son válidos.' }, 422);
    const id = crypto.randomUUID().slice(0, 8);
    // Sin cuerpo ni datos personales: solo ruta y error, con un código para rastrearlo.
    console.error(JSON.stringify({ nivel: 'error', id, metodo: c.req.method, ruta: c.req.path, error: e.message, pila: e.stack }));
    return c.json({ error: `Algo falló de nuestro lado. Código: ${id}` }, 500);
  });

  app.use(secureHeaders({
    contentSecurityPolicy: CSP,
    referrerPolicy: 'no-referrer', xFrameOptions: 'DENY',
    strictTransportSecurity: config.produccion ? HSTS : false,
  }));
  // Lo que se recibe sin haber entrado es siempre pequeño.
  app.use('/api/acceso/*', bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json({ error: 'La solicitud es demasiado grande.' }, 413) }));
  app.use('/api/*', bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: 'La solicitud es demasiado grande.' }, 413) }));
  app.use('/api/*', async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); });

  app.get('/api/salud', async (c) => { await db.uno('SELECT 1 x'); return c.json({ ok: true }); });

  const interna = new Hono<Entorno>();
  interna.use('*', protegerCsrf);
  interna.route('/acceso', acceso);
  interna.use('*', exigirSesion, exigirClavePropia);
  interna.use('/admin/*', exigirSuperadmin);
  interna.use('/admin', exigirSuperadmin);
  interna.route('/admin', admin);
  interna.use('*', exigirEmpresa);
  interna.route('/empresa', empresa);
  interna.route('/productos', productos);
  interna.route('/categorias', categorias);
  interna.route('/clientes', clientes);
  interna.route('/proveedores', proveedores);
  interna.route('/empleados', empleados);
  interna.route('/ventas', ventas);
  interna.route('/cotizaciones', cotizaciones);
  interna.route('/cobranza', cobranza);
  interna.route('/compras', compras);
  interna.route('/gastos', gastos);
  interna.route('/', analisis);
  app.route('/api', interna);
  app.all('/api/*', (c) => c.json({ error: 'Esa ruta no existe.' }, 404));

  // Interfaz compilada (npm run build). Los archivos con huella en el nombre se guardan en caché.
  const dist = join(RAIZ, 'dist');
  if (existsSync(join(dist, 'index.html'))) {
    app.use('/assets/*', async (c, next) => { await next(); if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable'); });
    app.use('*', async (c, next) => (c.req.path === '/' ? next() : serveStatic({ root: dist })(c, next)));
    app.get('/assets/*', (c) => c.text('No existe.', 404));
    // Se lee en cada visita para que una compilación nueva se vea sin reiniciar.
    app.get('*', (c) => { c.header('Cache-Control', 'no-cache'); return c.html(readFileSync(join(dist, 'index.html'), 'utf8')); });
  } else {
    app.get('/', (c) => c.text('Falta compilar la interfaz: npm run build (o use npm run dev).'));
  }
  return app;
}
