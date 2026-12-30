// Entrada para Vercel: la misma aplicación, sin proceso permanente. La interfaz la sirve Vercel como archivos estáticos.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { crearApp } from './app.ts';
import { migrar } from './db.ts';
import { prepararCodigoInicial } from './routes/acceso.ts';
import { limpiarVencidos } from './seguridad.ts';

async function preparar(): Promise<void> { await migrar(); await limpiarVencidos(); await prepararCodigoInicial(); }

const atender = getRequestListener(crearApp().fetch);
let lista: Promise<void> | undefined;

export default async function manejar(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    // Una vez por instancia. Si la base no responde, la siguiente solicitud lo intenta de nuevo.
    await (lista ??= preparar());
  } catch (e) {
    lista = undefined;
    console.error(JSON.stringify({ nivel: 'error', tarea: 'arranque', error: (e as { code?: string }).code ?? (e as Error).name }));
    res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '5' });
    res.end(JSON.stringify({ error: 'La base de datos no responde. Pruebe de nuevo en un momento.' }));
    return;
  }
  await atender(req, res);
}
