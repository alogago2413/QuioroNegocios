import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { hoy, sumarDias } from '../../../shared/fechas.ts';
import { MEDIOS, type Medio } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { CampoMonto, Carga, Dinero, Encabezado, Vacio } from '../ui/base.tsx';
import { CampoFecha } from '../ui/fecha.tsx';

interface Caja { lista: { clase: 'venta' | 'prima' | 'abono' | 'gasto' | 'ingreso' | 'pago' | 'devolucion'; id: number; nombre: string; detalle: string; medio: Medio; monto: number }[]; medios: { medio: Medio; entra: number; sale: number }[]; credito: number }
const CLASE = { venta: 'Venta', prima: 'Prima', abono: 'Abono', gasto: 'Gasto', ingreso: 'Ingreso', pago: 'Pago a proveedor', devolucion: 'Devolución' } as const;
/** Cuánto efectivo debería haber en la gaveta. No se guarda: es una calculadora para cuadrar. */
function Cuadre({ movido }: { movido: number }) {
  const [fondo, setFondo] = useState(0);
  const [contado, setContado] = useState(0);
  const debe = fondo + movido, dif = contado - debe;
  return <section className="panel"><h2>Cuadrar el efectivo</h2><div className="campos"><div className="campo" data-media><label htmlFor="fondo">Con cuánto abrió</label><CampoMonto id="fondo" valor={fondo} cambiar={setFondo} /></div><div className="campo" data-media><label htmlFor="contado">Cuánto contó</label><CampoMonto id="contado" valor={contado} cambiar={setContado} /></div></div>
    <dl className="totales"><div><dt>Se movió hoy en efectivo</dt><dd><Dinero v={movido} /></dd></div><div className="total"><dt>Debería haber</dt><dd><Dinero v={debe} /></dd></div>{contado > 0 && <div role="status"><dt>{dif === 0 ? 'Está cuadrada' : dif > 0 ? 'Sobran' : 'Faltan'}</dt><dd><b><Dinero v={Math.abs(dif)} tono={dif < 0 ? 'negativo' : 'positivo'} /></b></dd></div>}</dl></section>;
}
export default function CajaPagina() {
  const [dia, setDia] = useState(hoy());
  const { data: d, error } = usar<Caja>(`/caja?fecha=${dia}`);
  const entra = d?.medios.reduce((t, m) => t + m.entra, 0) ?? 0, sale = d?.medios.reduce((t, m) => t + m.sale, 0) ?? 0;
  const efectivo = d?.medios.find((m) => m.medio === 'efectivo');
  return (
    <>
      <Encabezado titulo="Caja del día" bajada="El dinero que entró y salió de verdad, por forma de pago."><button type="button" className="icono" aria-label="Día anterior" onClick={() => setDia(sumarDias(dia, -1))}><ChevronLeft size={19} /></button><CampoFecha aria-label="Día" required valor={dia} cambiar={(f) => f && setDia(f)} /><button type="button" className="icono" aria-label="Día siguiente" disabled={dia >= hoy()} onClick={() => setDia(sumarDias(dia, 1))}><ChevronRight size={19} /></button></Encabezado>
      {!d ? <Carga error={error} /> : <>
        <div className="kpis"><div data-tono="heroe"><span className="rot">Quedó</span><span className="valor"><Dinero v={entra - sale} /></span></div><div data-tono="entra"><span className="rot">Entró</span><span className="valor"><Dinero v={entra} /></span></div><div data-tono="sale"><span className="rot">Salió</span><span className="valor"><Dinero v={sale} /></span></div><div data-tono="info"><span className="rot">{d.credito < 0 ? 'Devuelto de lo fiado' : 'Vendido a crédito'}</span><span className="valor"><Dinero v={Math.abs(d.credito)} /></span><small>No entra en la caja</small></div></div>
        <div className="dos"><section className="panel"><h2>Movimientos</h2>{d.lista.length === 0 ? <Vacio titulo="No hubo movimientos este día" /> : <ul className="lista">{d.lista.map((x, i) => {
          const a = x.clase === 'pago' ? `/compras/${x.id}` : x.clase === 'gasto' || x.clase === 'ingreso' ? '/gastos' : `/ventas/${x.id}`;
          return <li key={i}><Link className="crece sin-estilo" to={a}><b>{x.nombre}</b><small>{[CLASE[x.clase], x.detalle, MEDIOS[x.medio]].filter(Boolean).join(', ')}</small></Link><Dinero v={x.monto} tono="auto" /></li>;
        })}</ul>}</section>
          <div className="pila"><section className="panel"><h2>Por forma de pago</h2>{d.medios.length === 0 ? <p className="suave">Nada este día.</p> : <dl className="cuenta">{d.medios.map((m) => <div key={m.medio}><dt>{MEDIOS[m.medio]}</dt><dd><Dinero v={m.entra - m.sale} /></dd></div>)}</dl>}</section><Cuadre key={dia} movido={(efectivo?.entra ?? 0) - (efectivo?.sale ?? 0)} /></div></div></>}
    </>
  );
}
