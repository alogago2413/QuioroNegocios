import { useDeferredValue, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { usar } from '../api.ts';
import { fechaTexto, usarNegocio } from '../contexto.ts';
import type { CompraFila } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Vacio } from '../ui/base.tsx';
import { Buscar, esteMes, Fechas } from '../ui/negocio.tsx';

export const EstadoCompra = ({ k }: { k: CompraFila }) => (k.anulada ? <span className="estado" data-estado="excedido">Anulada</span> : k.saldo ? <span className="estado" data-estado="parcial">Por pagar</span> : <span className="estado" data-estado="hecho">Pagada</span>);
export default function Compras() {
  const { admin } = usarNegocio();
  const [r, setR] = useState(esteMes);
  const [texto, setTexto] = useState('');
  const { data, error } = usar<CompraFila[]>(`/compras?${new URLSearchParams({ ...r, q: useDeferredValue(texto.trim()) })}`);
  const vigentes = data?.filter((k) => !k.anulada) ?? [];
  const boton = admin && <Link className="boton primario" to="/compras/nueva"><Plus size={17} aria-hidden />Registrar compra</Link>;
  return (
    <>
      <Encabezado titulo="Compras" bajada={data && <>{vigentes.length === 1 ? '1 compra' : `${vigentes.length} compras`} por <b><Dinero v={vigentes.reduce((t, k) => t + k.total, 0)} /></b></>}>{boton}</Encabezado>
      <Fechas valor={r} cambiar={setR} />
      <div className="barra-filtros"><span /><Buscar valor={texto} cambiar={setTexto} texto="Buscar proveedor o factura" /></div>
      {!data ? <Carga error={error} /> : <section className="panel tabla-panel">{data.length === 0 ? <Vacio titulo="No hay compras en estas fechas" accion={boton}>Al registrar una compra, los productos entran al inventario y se actualiza su costo.</Vacio> : <table className="tabla">
        <thead><tr><th>Proveedor</th><th>Compra</th><th>Factura</th><th>Fecha</th><th>Estado</th><th className="num">Total</th></tr></thead>
        <tbody>{data.map((k) => <tr key={k.id} data-anulada={k.anulada || undefined}><td><Link to={`/compras/${k.id}`}>{k.proveedor}</Link></td><td>{k.numero}</td><td data-rot={k.factura ? 'Factura' : undefined}>{k.factura}</td><td>{fechaTexto(k.fecha)}</td><td><EstadoCompra k={k} /></td><td className="num"><Dinero v={k.total} />{k.saldo > 0 && <small>Faltan <Dinero v={k.saldo} /></small>}</td></tr>)}</tbody></table>}</section>}
    </>
  );
}
