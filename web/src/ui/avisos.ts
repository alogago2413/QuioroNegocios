import { useSyncExternalStore } from 'react';
export interface Aviso { id: number; texto: string; tono: 'ok' | 'error' }
let lista: Aviso[] = [];
let n = 0;
const oyentes = new Set<() => void>();
const cambiar = (x: Aviso[]) => { lista = x; oyentes.forEach((f) => f()); };
export const quitarAviso = (id: number) => cambiar(lista.filter((a) => a.id !== id));
/** Un error se queda hasta que la persona lo cierre o hasta que algo salga bien; lo demás se quita solo. */
export function avisar(texto: string, tono: Aviso['tono'] = 'ok') {
  const id = ++n;
  cambiar([...lista.filter((a) => a.texto !== texto && (tono === 'error' || a.tono !== 'error')).slice(-2), { id, texto, tono }]);
  if (tono !== 'error') setTimeout(() => quitarAviso(id), 4000);
}
export const usarAvisos = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => lista);
