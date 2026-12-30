import { useState } from 'react';
import { conUnidad, formatoCantidad } from '../../../shared/dinero.ts';
import { parteDe, type Medio } from '../../../shared/negocio.ts';
import { usarAccion } from '../api.ts';
import type { Venta } from '../tipos.ts';
import { CampoMonto, Dinero, Ventana } from './base.tsx';
import { OPCIONES_MEDIO } from './negocio.tsx';

/** Devolver una parte de la factura: se escoge cuánto de cada producto y se ve qué pasa con el dinero. */
export function Devolver({ v, cerrar, listo }: { v: Venta; cerrar: () => void; listo: (id: number) => void }) {
  const accion = usarAccion();
  const [llave] = useState(() => crypto.randomUUID());
  const [cuanto, setCuanto] = useState<Record<number, number>>({});
  const [vuelve, setVuelve] = useState(true);
  const [medio, setMedio] = useState<Medio>('efectivo');
  const [nota, setNota] = useState('');
  const quedan = v.lineas.filter((l) => l.cantidad > l.devuelto);
  const elegidas = quedan.filter((l) => cuanto[l.id]);
  const pasada = elegidas.find((l) => cuanto[l.id]! > l.cantidad - l.devuelto);
  const total = elegidas.reduce((s, l) => s + parteDe(l.total, l.cantidad, l.devuelto, cuanto[l.id]!), 0);
  const rebaja = Math.min(total, v.saldo), entrega = total - rebaja;
  const enviar = () => accion.mutate({ ruta: `/ventas/${v.id}/devolver`, cuerpo: { llave, medio, vuelve, nota, lineas: elegidas.map((l) => ({ id: l.id, cantidad: cuanto[l.id] })) }, listo: 'Devolución registrada' }, { onSuccess: (r) => { cerrar(); listo(Number(r.id)); } });
  return (
    <Ventana titulo={`Devolución de la factura ${v.numero}`} cerrar={cerrar}>
      <form onSubmit={(ev) => { ev.preventDefault(); enviar(); }}>
        <div className="cuerpo campos">
          <ul className="lista devolver">{quedan.map((l) => { const max = l.cantidad - l.devuelto; return (
            <li key={l.id}><label className="crece" htmlFor={`dev${l.id}`}><b>{l.nombre}</b><small>{l.devuelto ? `Quedan ${conUnidad(max, l.unidad)} de ${formatoCantidad(l.cantidad)}` : `Llevó ${conUnidad(max, l.unidad)}`}</small></label>
              <CampoMonto id={`dev${l.id}`} tipo="cantidad" valor={cuanto[l.id] ?? 0} cambiar={(n) => setCuanto((a) => ({ ...a, [l.id]: n }))} /><button type="button" className="boton chico" aria-label={`Devolver todo: ${l.nombre}`} onClick={() => setCuanto((a) => ({ ...a, [l.id]: max }))}>Todo</button></li>); })}</ul>
          {pasada && <p className="nota-aviso" role="alert">De {pasada.nombre} solo se pueden devolver {formatoCantidad(pasada.cantidad - pasada.devuelto)}.</p>}
          <label className="interruptor"><input type="checkbox" checked={vuelve} onChange={(ev) => setVuelve(ev.target.checked)} /><span><b>Vuelve al inventario</b><small>Apáguelo si está dañado o vencido y no se puede vender.</small></span></label>
          {entrega > 0 && <div className="campo"><label htmlFor="dev-medio">Cómo le devuelve el dinero</label><select id="dev-medio" value={medio} onChange={(ev) => setMedio(ev.target.value as Medio)}>{OPCIONES_MEDIO.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>}
          <div className="campo"><label htmlFor="dev-nota">Motivo<i> (opcional)</i></label><input id="dev-nota" type="text" maxLength={300} autoComplete="off" value={nota} onChange={(ev) => setNota(ev.target.value)} /></div>
          {total > 0 && !pasada && <dl className="totales" role="status">{rebaja > 0 && <div><dt>Se le rebaja de lo que debe</dt><dd><Dinero v={rebaja} /></dd></div>}{entrega > 0 && <div><dt>Le devuelve en dinero</dt><dd><Dinero v={entrega} /></dd></div>}<div className="total"><dt>Total de la devolución</dt><dd><Dinero v={total} /></dd></div></dl>}
        </div>
        <footer><button type="button" className="boton" onClick={cerrar}>Cancelar</button><button type="submit" className="boton primario" disabled={accion.isPending || !elegidas.length || Boolean(pasada)}>{accion.isPending ? 'Guardando…' : 'Registrar devolución'}</button></footer>
      </form>
    </Ventana>
  );
}
