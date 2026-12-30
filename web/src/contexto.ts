import { createContext, useContext } from 'react';
import type { Empresa, Usuario } from './tipos.ts';

/** Quién usa el sistema y en cuál empresa. El servidor revisa los permisos; aquí solo se decide qué mostrar. */
export const Contexto = createContext<{ usuario: Usuario; empresa: Empresa } | null>(null);
export function usarNegocio() {
  const x = useContext(Contexto)!;
  return { ...x, admin: x.usuario.rol === 'admin', vende: x.usuario.rol !== 'consulta', veCostos: x.usuario.rol !== 'vendedor' };
}
export const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Todas las palabras escritas deben aparecer, en cualquier orden. */
export const coincide = (donde: string, busca: string) => { const d = sinTildes(donde); return sinTildes(busca).split(/\s+/).every((p) => d.includes(p)); };
export const fechaTexto = (iso: string) => iso.split('-').reverse().join('/');
export const cuando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-CR', { dateStyle: 'medium', timeStyle: 'short' }) : 'Nunca');
/** «1 factura», «3 facturas». */
export const contar = (n: number, uno: string, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`;
