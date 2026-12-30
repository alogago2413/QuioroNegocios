import { useDeferredValue, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { usar } from '../api.ts';
import { fechaTexto, usarNegocio } from '../contexto.ts';
import type { CotizacionFila } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { Buscar, EstadoCotizacion } from '../ui/negocio.tsx';

type Ver = 'todas' | CotizacionFila['estado'];
export default function Cotizaciones() {
  const { vende } = usarNegocio();
  const [ver, setVer] = useState<Ver>('pendiente');
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const q = useDeferredValue(texto.trim());
  const { data: d, error } = usar<{ cuantas: number; total: number; paginas: number; lista: CotizacionFila[] }>(`/cotizaciones?${new URLSearchParams({ q, ver, pagina: String(pagina) })}`);
  const alInicio = <T,>(f: (x: T) => void) => (x: T) => { f(x); setPagina(1); };
  return (
    <>
      <Encabezado titulo="Cotizaciones" bajada="Precios que le dio a alguien. Cuando acepte, factúrela sin volver a escribir nada.">{vende && <Link className="boton primario" to="/facturar"><Plus size={17} aria-hidden />Cotización nueva</Link>}</Encabezado>
      <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={alInicio(setVer)} opciones={[['pendiente', 'Pendientes'], ['facturada', 'Facturadas'], ['vencida', 'Vencidas'], ['todas', 'Todas']]} /><Buscar valor={texto} cambiar={alInicio(setTexto)} texto="Buscar número o cliente" /></div>
      {!d ? <Carga error={error} /> : <section className="panel tabla-panel">{d.lista.length === 0 ? <Vacio titulo={q || ver !== 'pendiente' ? 'No hay cotizaciones con estos filtros' : 'No hay cotizaciones pendientes'}>{vende && 'Agregue los productos como si fuera a facturar y escoja «Guardar como cotización».'}</Vacio> : <table className="tabla">
        <thead><tr><th>Para</th><th>Cotización</th><th>Fecha</th><th>Vale hasta</th><th>Estado</th><th className="num">Total</th></tr></thead>
        <tbody>{d.lista.map((c) => <tr key={c.id}><td><Link to={`/cotizaciones/${c.id}`}>{c.cliente}</Link></td><td>{c.numero}</td><td data-rot="Fecha">{fechaTexto(c.fecha)}</td><td data-rot="Vale hasta">{fechaTexto(c.vence)}</td><td><EstadoCotizacion e={c.estado} /></td><td className="num"><Dinero v={c.total} /></td></tr>)}</tbody></table>}
        {d.paginas > 1 && <div className="paginas"><button type="button" className="boton chico" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</button><span>Página {pagina} de {d.paginas}</span><button type="button" className="boton chico" disabled={pagina >= d.paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button></div>}</section>}
    </>
  );
}
