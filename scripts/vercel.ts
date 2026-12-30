// Arma .vercel/output (Build Output API v3) para publicar con: npx vercel deploy --prebuilt --prod
// Así solo se sube el resultado compilado: ni el código fuente, ni data/, ni .env salen de este equipo.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { config, RAIZ } from '../server/config.ts';
import { SEGURIDAD } from '../server/encabezados.ts';

const salida = join(RAIZ, '.vercel', 'output');
const funcion = join(salida, 'functions', 'api.func');
rmSync(salida, { recursive: true, force: true });
await build({ configFile: join(RAIZ, 'vite.config.ts') });
mkdirSync(funcion, { recursive: true });
cpSync(join(RAIZ, 'dist'), join(salida, 'static'), { recursive: true });
await build({
  configFile: false, root: RAIZ, publicDir: false,
  // Contra Turso basta el cliente HTTP; el normal trae un binario propio de cada sistema operativo.
  resolve: { alias: [{ find: /^@libsql\/client$/, replacement: '@libsql/client/http' }] },
  ssr: { noExternal: true, target: 'node' },
  build: { ssr: join(RAIZ, 'server', 'vercel.ts'), outDir: funcion, emptyOutDir: false, target: 'node24', minify: false, rolldownOptions: { output: { entryFileNames: 'index.js' } } },
});
/** La dirección de antes lleva a la nueva. */
const ANTERIOR = 'caudalnegocios.vercel.app';
const mudanza = config.urlPublica && new URL(config.urlPublica).host !== ANTERIOR
  ? [{ src: '/((?!api(?:/|$)).*)', has: [{ type: 'host', value: ANTERIOR }], status: 307, headers: { location: `${config.urlPublica}/$1` } }] : [];
const json = (ruta: string, datos: unknown) => writeFileSync(ruta, JSON.stringify(datos, null, 2));
json(join(funcion, 'package.json'), { type: 'module' });
json(join(funcion, '.vc-config.json'), { runtime: 'nodejs24.x', handler: 'index.js', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 30, memory: 1024, regions: ['iad1'] });
json(join(salida, 'config.json'), {
  version: 3,
  routes: [
    ...mudanza,
    { src: '/api(?:/.*)?', dest: '/api' },
    { src: '/.*', headers: SEGURIDAD, continue: true },
    { handle: 'filesystem' },
    { src: '/assets/.*', status: 404, headers: { 'cache-control': 'no-store' } },
    { src: '/.*', dest: '/index.html' },
    // Solo los archivos que existen se guardan un año: un 404 guardado mientras se publica dejaría la página en blanco.
    { handle: 'hit' },
    { src: '/assets/.*', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
  ],
});
console.log('Listo: .vercel/output');
