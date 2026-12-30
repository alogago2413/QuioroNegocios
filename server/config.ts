import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MARCA = 'Caudal Negocios';
const env = process.env;
/** En Vercel no hay proceso permanente ni disco propio: cada solicitud se atiende y se congela. */
const enVercel = env.VERCEL === '1';

export const config = {
  host: env.HOST || '127.0.0.1',
  puerto: Number(env.PORT) || 8880,
  enVercel,
  produccion: enVercel || env.NODE_ENV === 'production',
  baseDatos: env.DATABASE_URL || env.TURSO_DATABASE_URL || 'file:./data/negocios.db',
  tokenBase: env.DATABASE_AUTH_TOKEN || env.TURSO_AUTH_TOKEN || undefined,
  urlPublica: (env.PUBLIC_URL || (enVercel && env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, ''),
  confiarProxy: enVercel || env.TRUST_PROXY === '1',
  /** Solo para crear el primer superadministrador donde no hay consola a la vista, como en Vercel. */
  codigoInicial: env.CODIGO_INICIAL || '',
  correo: {
    servidor: env.SMTP_HOST || '', puerto: Number(env.SMTP_PORT) || 587, usuario: env.SMTP_USER || '', clave: env.SMTP_PASS || '',
    remitente: env.SMTP_FROM || env.SMTP_USER || '',
  },
};

if (config.produccion && !config.urlPublica.startsWith('https://')) {
  throw new Error('En production debe definir PUBLIC_URL con https:// (vea docs/PUBLICAR.md).');
}
if (config.codigoInicial && config.codigoInicial.length < 16) throw new Error('CODIGO_INICIAL debe tener al menos 16 caracteres.');
if (enVercel && config.baseDatos.startsWith('file:')) throw new Error('En Vercel la base debe estar en Turso: defina TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.');
if (config.baseDatos.startsWith('file:')) {
  const ruta = resolve(RAIZ, config.baseDatos.slice(5));
  mkdirSync(dirname(ruta), { recursive: true });
  config.baseDatos = `file:${ruta.replaceAll('\\', '/')}`;
}
