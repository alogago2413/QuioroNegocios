import type { Context } from 'hono';
import { config } from './config.ts';
import { db } from './db.ts';
import { ipDe } from './seguridad.ts';

export type ResultadoAcceso = 'entro' | 'clave' | 'bloqueado' | 'suspendida' | 'vencida';
const DIAS = 180;

const paises = new Intl.DisplayNames(['es'], { type: 'region' });
/** Ciudad y país que Vercel deduce de la IP. Es aproximado y no usa servicios de otros. Fuera de Vercel esos encabezados los podría inventar cualquiera. */
function lugarDe(c: Context): string {
  if (!config.enVercel) return '';
  const ciudad = c.req.header('x-vercel-ip-city') ?? '';
  const pais = c.req.header('x-vercel-ip-country') ?? '';
  let nombre = ciudad;
  try { nombre = decodeURIComponent(ciudad); } catch { /* se deja como llegó */ }
  return [nombre, /^[A-Z]{2}$/.test(pais) ? paises.of(pais) ?? pais : ''].filter(Boolean).join(', ').slice(0, 120);
}
/** «Chrome en Windows», a partir de lo que dice el navegador. */
export function equipoDe(ua: string): string {
  const navegador = ([[/Edg(e|A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/Firefox\/|FxiOS/, 'Firefox'], [/SamsungBrowser/, 'Samsung Internet'], [/Chrome\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']] as const).find(([r]) => r.test(ua))?.[1];
  const sistema = ([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux']] as const).find(([r]) => r.test(ua))?.[1];
  return navegador && sistema ? `${navegador} en ${sistema}` : navegador ?? sistema ?? 'Otro programa';
}
/** Deja constancia de cada intento de entrar. Un fallo aquí no debe impedir el ingreso. */
export async function anotarAcceso(c: Context, correo: string, userId: number | null, resultado: ResultadoAcceso): Promise<void> {
  try {
    await db.correr('INSERT INTO accesos (user_id, correo, fecha, resultado, ip, lugar, equipo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, correo, new Date().toISOString(), resultado, ipDe(c).slice(0, 60), lugarDe(c), equipoDe(c.req.header('user-agent') ?? '')]);
    await db.correr('DELETE FROM accesos WHERE fecha < ?', [new Date(Date.now() - DIAS * 86_400_000).toISOString()]);
  } catch (e) { console.error(JSON.stringify({ nivel: 'error', tarea: 'anotar acceso', error: (e as Error).name })); }
}
