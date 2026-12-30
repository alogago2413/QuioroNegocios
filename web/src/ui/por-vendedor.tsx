import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { Link } from 'react-router';
import { usar } from '../api.ts';
import { contar } from '../contexto.ts';
import type { VentasDe } from '../tipos.ts';
import { Barra, Carga, Dinero, Vacio } from './base.tsx';
import { VerVendedores } from './documentos.tsx';
import type { Rango } from './negocio.tsx';

/** Cuánto vendió cada quien en las fechas escogidas. */
export function PorVendedor({ r }: { r: Rango }) {
  const { data: d, error } = usar<VentasDe[]>(`/reportes/vendedores?${new URLSearchParams({ ...r })}`);
  const [pdf, setPdf] = useState(false);
  if (!d) return <Carga error={error} />;
  if (!d.length) return <section className="panel"><Vacio titulo="No hubo ventas en estas fechas">Escoja otras fechas para ver quién vendió.</Vacio></section>;
  const suma = (k: 'total' | 'cuantas' | 'contado' | 'credito' | 'devuelto' | 'ganancia') => d.reduce((t, v) => t + v[k], 0);
  const total = suma('total'), cuantas = suma('cuantas'), mejor = d[0]!;
  const parte = (v: VentasDe) => (total > 0 ? `${Math.round(v.total / total * 100)} %` : '');
  const facturas = (v: VentasDe) => `/ventas?${new URLSearchParams({ ...r, vendedor: String(v.id ?? '') })}`;
  return <>
    <div className="kpis">
      <div data-tono="heroe"><span className="rot">Quien más vendió</span><span className="valor">{mejor.nombre}</span><small><Dinero v={mejor.total} />{parte(mejor) && `, ${parte(mejor)} del total`}</small></div>
      <div data-tono="entra"><span className="rot">Ventas de todos</span><span className="valor"><Dinero v={total} /></span><small>{contar(cuantas, 'factura')}</small></div>
      <div data-tono="info"><span className="rot">Promedio por factura</span><span className="valor"><Dinero v={cuantas ? Math.round(total / cuantas) : 0} /></span></div>
    </div>
    <section className="panel tabla-panel"><div className="panel-alto vende-alto" style={{ padding: '16px 20px 12px' }}><h2>Ventas por vendedor</h2><div className="acciones"><button type="button" className="boton chico" onClick={() => setPdf(true)}><FileText size={15} aria-hidden />Ver o compartir</button><a className="boton chico" href={`/api/exportar/vendedores?${new URLSearchParams({ ...r })}`} download><Download size={15} aria-hidden />Excel</a></div></div>
      <table className="tabla vendedores"><thead><tr><th>Vendedor</th><th className="num">Facturas</th><th className="num">Contado</th><th className="num">Crédito</th><th className="num">Devuelto</th><th className="num">Ganancia</th><th className="num">Total</th><th /></tr></thead>
        <tbody>{d.map((v) => <tr key={v.id ?? 0}><td><b>{v.nombre}</b><small>{parte(v)}</small><Barra valor={v.total} total={mejor.total} /></td><td className="num" data-rot="Facturas">{v.cuantas}</td><td className="num" data-rot="Contado"><Dinero v={v.contado} /></td><td className="num" data-rot="Crédito"><Dinero v={v.credito} /></td><td className="num" data-rot="Devuelto"><Dinero v={v.devuelto} /></td><td className="num" data-rot="Ganancia"><Dinero v={v.ganancia} tono="auto" /></td><td className="num" data-rot="Total"><Dinero v={v.total} /></td><td><Link className="boton chico" to={facturas(v)}>Ver facturas</Link></td></tr>)}</tbody>
        {d.length > 1 && <tfoot><tr><td>Total</td><td className="num" data-rot="Facturas">{cuantas}</td><td className="num" data-rot="Contado"><Dinero v={suma('contado')} /></td><td className="num" data-rot="Crédito"><Dinero v={suma('credito')} /></td><td className="num" data-rot="Devuelto"><Dinero v={suma('devuelto')} /></td><td className="num" data-rot="Ganancia"><Dinero v={suma('ganancia')} /></td><td className="num" data-rot="Total"><Dinero v={total} /></td><td /></tr></tfoot>}</table></section>
    <p className="suave">Ya se restaron las devoluciones y no cuentan las facturas anuladas.</p>
    {pdf && <VerVendedores lista={d} {...r} cerrar={() => setPdf(false)} />}
  </>;
}
