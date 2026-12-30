import { useEffect, useRef, useState } from 'react';
import { AVISO, INACTIVIDAD } from '../../../shared/sesion.ts';
import { pedir } from '../api.ts';
import { Ventana } from './base.tsx';

const USO = 'negocios-uso'; // compartido entre pestañas: usar una mantiene abiertas las demás
export const MOTIVO = 'negocios-cierre';
const usadoEn = () => Number(localStorage.getItem(USO)) || Date.now();
export const salir = (porInactividad = false) => {
  if (porInactividad) sessionStorage.setItem(MOTIVO, 'inactividad');
  void pedir('/acceso/salir', 'POST').catch(() => {}).finally(() => window.location.assign('/'));
};

/** Cierra la sesión si nadie usa el sistema. Solo cuenta lo que hace la persona, no las consultas automáticas. */
export function Inactividad() {
  const [faltan, setFaltan] = useState<number | null>(null);
  const avisando = useRef(false);
  const seguir = useRef(() => {});
  useEffect(() => {
    let renovado = 0;
    let anotado = 0;
    let cerrando = false;
    const usar = () => {
      const ahora = Date.now();
      if (ahora - anotado > 1_000) { anotado = ahora; localStorage.setItem(USO, String(ahora)); }
      if (ahora - renovado > 60_000) { renovado = ahora; void pedir('/acceso/seguir', 'POST').catch(() => {}); }
    };
    // Con el aviso a la vista hay que responderlo: mover el ratón por accidente no cuenta.
    const actividad = () => { if (!avisando.current && !cerrando && Date.now() - usadoEn() < INACTIVIDAD) usar(); };
    const revisar = () => {
      const quedan = INACTIVIDAD - (Date.now() - usadoEn());
      if (quedan <= 0) { if (!cerrando) { cerrando = true; salir(true); } return; }
      avisando.current = quedan <= AVISO;
      setFaltan(avisando.current ? Math.ceil(quedan / 1000) : null);
    };
    seguir.current = () => { renovado = 0; anotado = 0; usar(); revisar(); };
    seguir.current();
    const gestos = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'] as const;
    for (const g of gestos) window.addEventListener(g, actividad, { passive: true });
    // Al volver al teléfono o despertar el equipo se revisa de una vez.
    document.addEventListener('visibilitychange', revisar);
    const reloj = setInterval(revisar, 1_000);
    return () => { for (const g of gestos) window.removeEventListener(g, actividad); document.removeEventListener('visibilitychange', revisar); clearInterval(reloj); };
  }, []);
  if (faltan === null) return null;
  return <Ventana titulo="¿Sigue ahí?" cerrar={() => seguir.current()}><div className="cuerpo"><p>Por seguridad, la sesión se cierra en <b>{faltan} {faltan === 1 ? 'segundo' : 'segundos'}</b> porque no se ha usado.</p></div>
    <footer><button type="button" className="boton" onClick={() => salir()}>Salir</button><button type="button" className="boton primario" onClick={() => seguir.current()}>Seguir aquí</button></footer></Ventana>;
}
