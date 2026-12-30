import { serve } from '@hono/node-server';
import { crearApp } from './app.ts';
import { MARCA } from '../shared/marca.ts';
import { config } from './config.ts';
import { cliente, migrar } from './db.ts';
import { prepararCodigoInicial } from './routes/acceso.ts';
import { limpiarVencidos } from './seguridad.ts';

await migrar();
await limpiarVencidos();
const codigo = await prepararCodigoInicial();
const servidor = serve({ fetch: crearApp().fetch, hostname: config.host, port: config.puerto }, () => {
  const direccion = config.urlPublica || `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.puerto}`;
  console.log(`${MARCA} listo en ${direccion}`);
  if (codigo) console.log(`\n  Falta crear el superadministrador. Abra:\n  ${direccion}/iniciar#${codigo}\n`);
});

for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(senal, () => { servidor.close(() => { cliente.close(); process.exit(0); }); });
}
