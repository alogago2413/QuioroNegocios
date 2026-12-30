import { QueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { avisar } from './ui/avisos.ts';

export class ErrorRed extends Error { estado: number; constructor(estado: number, m: string) { super(m); this.estado = estado; } }

export async function pedir<T>(ruta: string, metodo = 'GET', cuerpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${ruta}`, { method: metodo, headers: { 'x-quioro': '1', ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  } catch { throw new ErrorRed(0, 'No hay conexión con el servidor. Revise su internet e intente de nuevo.'); }
  const datos = await r.json().catch(() => null) as (T & { error?: string }) | null;
  if (!r.ok) {
    if (r.status === 401 && !ruta.startsWith('/acceso')) void consultas.invalidateQueries({ queryKey: ['/acceso/estado'] });
    throw new ErrorRed(r.status, datos?.error ?? 'No se pudo completar la acción.');
  }
  return datos as T;
}
export const consultas = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 1 && !(e instanceof ErrorRed && e.estado >= 400 && e.estado < 500) } },
});
/** `cada`: milisegundos entre actualizaciones automáticas. */
export const usar = <T,>(ruta: string, activo = true, cada?: number) => useQuery<T>({ queryKey: [ruta], queryFn: () => pedir<T>(ruta), enabled: activo, refetchInterval: cada });

export interface Accion { ruta: string; metodo?: string; cuerpo?: unknown; listo?: string }
/** Ejecuta un cambio, refresca todo y avisa. Las cifras están muy relacionadas: refrescar todo evita datos viejos. */
export function usarAccion() {
  return useMutation({
    mutationFn: (a: Accion) => pedir<Record<string, unknown>>(a.ruta, a.metodo ?? 'POST', a.cuerpo),
    onSuccess: async (_, a) => { if (a.listo) avisar(a.listo); await consultas.invalidateQueries(); },
    onError: (e) => avisar(e.message, 'error'),
  });
}
