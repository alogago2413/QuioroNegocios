import type { ReactNode } from 'react';
import { usarAccion } from '../api.ts';
import { Confirmar } from './base.tsx';

/** Todo lo que se borra pasa por aquí: se dice qué se va y se pide confirmar. */
export function Borrar({ que, ruta, listo, cerrar, despues, children }: { que: string; ruta: string; listo: string; cerrar: () => void; despues?: () => void; children: ReactNode }) {
  const accion = usarAccion();
  return <Confirmar titulo={`Borrar ${que}`} boton="Borrar" cerrar={cerrar} ocupado={accion.isPending} aceptar={() => accion.mutate({ ruta, metodo: 'DELETE', listo }, { onSuccess: () => { cerrar(); despues?.(); } })}><p>{children}</p></Confirmar>;
}
