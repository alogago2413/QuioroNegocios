import { useState } from 'react';
import { FileText, Receipt } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { conUnidad, formatoDinero } from '../../../shared/dinero.ts';
import { fechaLarga } from '../../../shared/fechas.ts';
import { nombreTasa } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { Cotizacion } from '../tipos.ts';
import { Carga, Dinero, Encabezado } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { VerCotizacion } from '../ui/documentos.tsx';
import { EstadoCotizacion, Volver } from '../ui/negocio.tsx';

export default function CotizacionPagina() {
  const { id } = useParams();
  const { vende } = usarNegocio();
  const navegar = useNavigate();
  const { data: q, error } = usar<Cotizacion>(`/cotizaciones/${id}`);
  const [que, setQue] = useState<'pdf' | 'borrar' | null>(null);
  if (!q) return <><Volver a="/cotizaciones">Cotizaciones</Volver><Carga error={error} /></>;
  const abierta = vende && !q.factura;
  return (
    <>
      <Volver a="/cotizaciones">Cotizaciones</Volver>
      <Encabezado titulo={`Cotización ${q.numero}`} bajada={<>{fechaLarga(q.fecha)} <EstadoCotizacion e={q.estado} /></>}>
        <button type="button" className="boton" onClick={() => setQue('pdf')}><FileText size={16} aria-hidden />Ver o compartir</button>
        {abierta && <Link className="boton primario" to={`/facturar?cotizacion=${q.id}`}><Receipt size={17} aria-hidden />Facturar o cambiar</Link>}
      </Encabezado>
      <div className="dos">
        <section className="panel tabla-panel"><table className="tabla"><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Precio</th><th className="num">Total</th></tr></thead>
          <tbody>{q.lineas.map((l) => <tr key={l.id}><td><Link to={`/productos/${l.producto_id}`}>{l.nombre}</Link><small>{[l.codigo, q.impuesto > 0 && `IVA ${nombreTasa(l.tasa)}`, l.descuento > 0 && `descuento de ${formatoDinero(l.descuento)}`].filter(Boolean).join(', ')}</small></td><td className="num" data-rot="Cantidad">{conUnidad(l.cantidad, l.unidad)}</td><td className="num" data-rot="Precio">{formatoDinero(l.precio)}</td><td className="num"><Dinero v={l.total} /></td></tr>)}</tbody></table></section>
        <div className="pila">
          <section className="panel"><h2>Totales</h2><dl className="totales">
            {q.descuento > 0 && <div><dt>Descuento</dt><dd><Dinero v={q.descuento} /></dd></div>}
            {q.impuesto > 0 && <><div><dt>Sin IVA</dt><dd><Dinero v={q.subtotal} /></dd></div><div><dt>IVA</dt><dd><Dinero v={q.impuesto} /></dd></div></>}
            <div className="total"><dt>Total</dt><dd><Dinero v={q.total} /></dd></div></dl></section>
          <section className="panel"><h2>Datos</h2><dl className="datos"><div><dt>Para</dt><dd>{q.cliente_id ? <Link to={`/clientes/${q.cliente_id}`}>{q.cliente}</Link> : q.cliente}</dd></div>{q.contacto?.telefono && <div><dt>Teléfono</dt><dd>{q.contacto.telefono}</dd></div>}<div><dt>Vale hasta</dt><dd>{fechaLarga(q.vence)}</dd></div>{q.factura && <div><dt>Factura</dt><dd><Link to={`/ventas/${q.factura.id}`}>{q.factura.numero}</Link></dd></div>}<div><dt>Atendió</dt><dd>{q.usuario}</dd></div>{q.nota && <div><dt>Nota</dt><dd>{q.nota}</dd></div>}</dl></section>
          {abierta && <button type="button" className="boton texto-peligro" onClick={() => setQue('borrar')}>Borrar la cotización</button>}
        </div>
      </div>
      {que === 'pdf' && <VerCotizacion q={q} cerrar={() => setQue(null)} />}
      {que === 'borrar' && <Borrar que={`la cotización ${q.numero}`} ruta={`/cotizaciones/${q.id}`} listo="Cotización borrada" cerrar={() => setQue(null)} despues={() => navegar('/cotizaciones', { replace: true })}>No se puede deshacer.</Borrar>}
    </>
  );
}
