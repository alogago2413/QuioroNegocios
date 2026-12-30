import { useDeferredValue, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { hoy } from '../../../shared/fechas.ts';
import { usar } from '../api.ts';
import { contar, fechaTexto, usarNegocio } from '../contexto.ts';
import type { Empleado, VentaFila } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { Buscar, EstadoVenta, esteMes, Fechas } from '../ui/negocio.tsx';

type Ver = 'todas' | 'contado' | 'credito' | 'devoluciones' | 'anuladas';
export default function Ventas() {
  const { vende } = usarNegocio();
  // El reporte por vendedor llega aquí con sus fechas y su persona.
  const [p] = useSearchParams();
  const [r, setR] = useState(() => { const desde = p.get('desde'), hasta = p.get('hasta'); return desde && hasta ? { desde, hasta } : esteMes(); });
  const [vendedor, setVendedor] = useState(p.get('vendedor') ?? '');
  const empleados = usar<Empleado[]>('/empleados').data ?? [];
  const [ver, setVer] = useState<Ver>('todas');
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const q = useDeferredValue(texto.trim());
  const { data: d, error } = usar<{ cuantas: number; devoluciones: number; total: number; paginas: number; lista: VentaFila[] }>(`/ventas?${new URLSearchParams({ ...r, q, ver, vendedor: vendedor || '0', pagina: String(pagina) })}`);
  const alInicio = <T,>(f: (x: T) => void) => (x: T) => { f(x); setPagina(1); };
  return (
    <>
      <Encabezado titulo="Facturas" bajada={d && <>{[(d.cuantas > d.devoluciones || !d.devoluciones) && contar(d.cuantas - d.devoluciones, 'factura'), d.devoluciones > 0 && contar(d.devoluciones, 'devolución', 'devoluciones')].filter(Boolean).join(' y ')} por <b><Dinero v={d.total} /></b></>}>{vende && <Link className="boton primario" to="/facturar"><Plus size={17} aria-hidden />Facturar</Link>}</Encabezado>
      <Fechas valor={r} cambiar={alInicio(setR)} />
      <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={alInicio(setVer)} opciones={[['todas', 'Todas'], ['contado', 'Contado'], ['credito', 'Crédito'], ['devoluciones', 'Devoluciones'], ['anuladas', 'Anuladas']]} /><div className="filtros">{empleados.length > 1 && <select aria-label="Vendedor" value={vendedor} onChange={(e) => alInicio(setVendedor)(e.target.value)}><option value="">Todos los vendedores</option>{empleados.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>}<Buscar valor={texto} cambiar={alInicio(setTexto)} texto="Buscar número o cliente" /></div></div>
      {!d ? <Carga error={error} /> : <section className="panel tabla-panel">{d.lista.length === 0 ? <Vacio titulo="No hay facturas con estos filtros" /> : <table className="tabla">
        <thead><tr><th>Cliente</th><th>Factura</th><th>Fecha</th><th>Vendedor</th><th>Estado</th><th className="num">Total</th></tr></thead>
        <tbody>{d.lista.map((v) => <tr key={v.id} data-anulada={v.anulada || undefined}><td><Link to={`/ventas/${v.id}`}>{v.cliente}</Link></td><td>{v.numero}</td><td>{v.fecha === hoy() ? `Hoy, ${v.hora}` : fechaTexto(v.fecha)}</td><td>{v.vendedor}</td><td><EstadoVenta v={v} /></td><td className="num"><Dinero v={v.total} />{v.saldo > 0 && <small>Debe <Dinero v={v.saldo} /></small>}</td></tr>)}</tbody></table>}
        {d.paginas > 1 && <div className="paginas"><button type="button" className="boton chico" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</button><span>Página {pagina} de {d.paginas}</span><button type="button" className="boton chico" disabled={pagina >= d.paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button></div>}</section>}
    </>
  );
}
